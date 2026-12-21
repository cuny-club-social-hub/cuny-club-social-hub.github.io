import { createClient } from '@supabase/supabase-js';
import type { User } from '../src/types.ts';

type Identity = { id: string; email?: string; email_confirmed_at?: string; is_anonymous?: boolean };
type Verify = (token: string) => Promise<Identity | null>;

export function projectVerifier(env: NodeJS.ProcessEnv): Verify | null {
  const url = env.VITE_SUPABASE_URL?.trim();
  const key = env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || !key) return null;
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return async token => {
    const { data, error } = await client.auth.getUser(token);
    if (error && (!error.status || error.status >= 500)) throw new Error('Auth unavailable');
    return error ? null : data.user;
  };
}

export async function authenticate(header: string | undefined, verify: Verify | null,
  users: () => User[], links: string | undefined) {
  const token = /^Bearer ([^\s,]+)$/i.exec(header ?? '')?.[1];
  if (!token) return { status: 401 } as const;
  if (!verify) return { status: 503 } as const;
  try {
    const identity = await verify(token);
    if (!identity || identity.is_anonymous || !identity.email_confirmed_at) return { status: 401 } as const;
    const email = identity.email?.trim().toLowerCase();
    if (!email || !/^[^@\s]+@(?:[a-z0-9-]+\.)*cuny\.edu$/.test(email)) return { status: 403 } as const;
    // Explicit provisioning prevents seeded demo accounts from being claimed by email alone.
    const mapping = JSON.parse(links || '{}');
    const target = Object.hasOwn(mapping, identity.id) && mapping[identity.id];
    const matches = users().filter(u => u.userId === target && u.email.toLowerCase() === email);
    if (matches.length !== 1 || matches[0].status !== 'Active') return { status: 403 } as const;
    return { status: 200, user: matches[0] } as const;
  } catch {
    return { status: 503 } as const;
  }
}
