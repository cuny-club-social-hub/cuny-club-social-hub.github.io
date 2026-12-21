import { getSupabaseClient } from './supabaseClient';
import type { SessionContext } from '../types';
import type { EcosystemUser } from '../data/ecosystemStore';

export async function sessionFetch(path: string, options: RequestInit = {}) {
  const url = new URL(path, window.location.origin);
  if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/')) throw new Error('Invalid API destination.');
  const session = (await getSupabaseClient()?.auth.getSession())?.data.session;
  if (!session) throw new Error('Please sign in again.');
  const headers = new Headers(options.headers);
  headers.set('Authorization', 'Bearer ' + session.access_token);
  return fetch(url, { ...options, headers, redirect: 'error', cache: 'no-store' });
}

export async function loadPortalUser(): Promise<EcosystemUser> {
  const response = await sessionFetch('/api/auth/session');
  if (!response.ok) throw new Error('Session unavailable or account not approved.');
  const { user, memberships }: SessionContext = await response.json();
  return portalUser({user,memberships});
}

export function portalUser({user,memberships}: Pick<SessionContext, 'user' | 'memberships'>): EcosystemUser {
  const active = memberships.filter(m => m.status === 'Active' && m.clubStatus === 'Active');
  const leads = active.filter(m => m.officer);
  const clubs = leads.length ? leads : active;
  const admin = user.systemRole === 'SL_SUPER_ADMIN';
  // Scoped admins cannot inherit global admin access in the three-role UI.
  if (!admin && !clubs.length) throw new Error('No active club assignment.');
  return {
    userId: user.userId, email: user.email, name: user.name, title: user.title,
    departmentOrMajor: user.departmentOrMajor, avatarInitials: user.name.split(' ').map(x => x[0]).join('').slice(0,2),
    roleLayer: admin ? 'ADMIN' : leads.length ? 'LEADER' : 'MEMBER', isPlatformAdmin: admin,
    verifiedClubIds: active.map(m => m.clubId),
    associatedClubIds: clubs.map(m => m.clubId), associatedClubId: clubs[0]?.clubId,
    associatedClubName: clubs[0]?.clubName,
  };
}
