import { createClient } from '@supabase/supabase-js';

type Identity = { id: string; email?: string; email_confirmed_at?: string; is_anonymous?: boolean };
type Profile = { email: string; name: string; role_layer: string; is_platform_admin?: boolean;
  associated_club_id?: string; associated_club_ids?: string[]; title?: string; department_or_major?: string };
type Row = { id: string; email: string; name: string; club_id: string; role: string; status: string; joined_date?: string };
type Directory = { profiles: Profile[]; roster: Row[]; clubs: {id:string; name:string; short_code?:string; status:string}[] };
type Provider = {
  verify: (token: string) => Promise<Identity | null>;
  directory: (token: string, email: string) => Promise<Directory>;
};

const STUDENT_EQUIVALENT_DOMAINS = new Set([
  'login.cuny.edu',
  'cuny.edu',
  'stu-mail.sps.cuny.edu',
]);

/**
 * Canonicalizes the 3 interchangeable CUNY student email domains
 * (@login.cuny.edu, @cuny.edu, @stu-mail.sps.cuny.edu) to <local>@login.cuny.edu.
 */
export function normalizeCunyEmail(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  const at = trimmed.indexOf('@');
  if (at <= 0) return trimmed;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  return STUDENT_EQUIVALENT_DOMAINS.has(domain) ? `${local}@login.cuny.edu` : trimmed;
}

function equivalentEmailFilter(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.indexOf('@');
  const local = at > 0 ? trimmed.slice(0, at) : trimmed;
  const domain = at > 0 ? trimmed.slice(at + 1) : '';
  const escape = (v: string) => v.replace(/[\\_%]/g, c => '\\' + c);
  if (at > 0 && STUDENT_EQUIVALENT_DOMAINS.has(domain)) {
    return Array.from(STUDENT_EQUIVALENT_DOMAINS)
      .map(d => `email.ilike.${escape(`${local}@${d}`)}`)
      .join(',');
  }
  return `email.ilike.${escape(trimmed)}`;
}

export function projectVerifier(env: { VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string }): Provider | null {
  const url = env.VITE_SUPABASE_URL?.trim();
  const key = env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || !key) return null;
  const auth = { persistSession:false, autoRefreshToken:false, detectSessionInUrl:false };
  const verifier = createClient(url, key, { auth });
  return {
    async verify(token) {
      const { data, error } = await verifier.auth.getUser(token);
      if (error && (!error.status || error.status >= 500)) throw new Error('Auth unavailable');
      return error ? null : data.user;
    },
    async directory(token,email) {
      // Each request uses the caller's JWT and therefore the caller's RLS policies.
      const db = createClient(url,key,{ auth, global:{headers:{Authorization:'Bearer '+token}} });
      const orFilter = equivalentEmailFilter(email);
      const [profiles, roster, clubs] = await Promise.all([
        db.from('profiles').select('email,name,role_layer,is_platform_admin,associated_club_id,associated_club_ids,title,department_or_major').or(orFilter).limit(2).throwOnError(),
        db.from('club_memberships').select('id,email,name,club_id,role,status,joined_date').or(orFilter).throwOnError(),
        db.from('clubs').select('id,name,short_code,status').eq('status','Active').throwOnError(),
      ]);
      return {profiles:profiles.data,roster:roster.data,clubs:clubs.data};
    },
  };
}

function grant(fields: {
  membershipId:string; userId:string; clubId:string; role:'CLUB_LEAD'|'EDITOR'|'VIEWER';
  officerTitle:string; officer:boolean; authorizedAt:string; clubName:string; clubShortCode:string;
}) {
  return {...fields, status:'Active' as const, clubStatus:'Active' as const, authorizedBy:'Supabase'};
}

const officerTitles = new Set(['President / Co-Chair','Vice President','Treasurer','Secretary','Social Media Lead','Faculty Advisor']);

export async function authenticate(header: string | undefined, provider: Provider | null) {
  const token = /^Bearer ([^\s,]+)$/i.exec(header ?? '')?.[1];
  if (!token) return { status: 401 } as const;
  if (!provider) return { status: 503 } as const;
  try {
    const identity = await provider.verify(token);
    if (!identity?.id || identity.is_anonymous || !identity.email_confirmed_at) return { status: 401 } as const;
    const email = identity.email?.trim().toLowerCase();
    if (!email || !/^[^@\s*]+@(?:[a-z0-9-]+\.)*cuny\.edu$/.test(email)) return { status: 403 } as const;
    const canonicalEmail = normalizeCunyEmail(email);
    const {profiles,roster,clubs} = await provider.directory(token,email);
    const profile = profiles[0];
    if (profiles.length > 1 || (profile && (normalizeCunyEmail(profile.email) !== canonicalEmail || profile.role_layer === 'GUEST')))
      return {status:403} as const;
    const admin = profile?.is_platform_admin === true || profile?.role_layer === 'ADMIN';
    const assigned = new Set(profile?.role_layer === 'LEADER' ?
      [profile.associated_club_id,...(profile.associated_club_ids ?? [])] : []);
    const memberships: ReturnType<typeof grant>[] = [];
    const mine = roster.filter(r => normalizeCunyEmail(r.email) === canonicalEmail);
    for (const club of clubs) {
      if (club.status !== 'Active') continue;
      const rows = mine.filter(r => r.club_id === club.id);
      const active = rows.filter(r => r.status === 'Active');
      if (active.length !== 1) continue;
      const row = active[0];
      const title = row.role;
      const officer = assigned.has(club.id) || officerTitles.has(title);
      const role: 'CLUB_LEAD' | 'EDITOR' | 'VIEWER' = title === 'President / Co-Chair' ? 'CLUB_LEAD'
        : title === 'Social Media Lead' ? 'EDITOR' : 'VIEWER';
      memberships.push(grant({
        membershipId:row.id, userId:identity.id, clubId:club.id, role,
        officerTitle:title, officer, authorizedAt:row.joined_date ?? '',
        clubName:club.name, clubShortCode:club.short_code || club.id,
      }));
    }
    if (!admin && !memberships.length) return {status:403} as const;
    const user = {
      userId:identity.id, identitySubject:identity.id, email, name:profile?.name || mine[0]?.name || email,
      title:profile?.title || memberships.find(m=>m.officer)?.officerTitle || (admin?'Platform administrator':'Club member'),
      departmentOrMajor:profile?.department_or_major || '', systemRole:admin?'SL_SUPER_ADMIN':'STANDARD_USER',
      status:'Active',lastLoginAt:new Date().toISOString(),
    } as const;

    return {status:200,user,memberships} as const;
  } catch {
    return {status:503} as const;
  }
}
