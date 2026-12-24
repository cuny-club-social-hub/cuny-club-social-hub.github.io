import { sessionMemberships } from './rbac.ts';
import { authenticate as resolveSession } from '../supabase/functions/portal-session/verify.ts';
export { projectVerifier, normalizeCunyEmail } from '../supabase/functions/portal-session/verify.ts';

export async function authenticate(...args: Parameters<typeof resolveSession>) {
  const result = await resolveSession(...args);
  if (result.status === 200) sessionMemberships.set(result.user, result.memberships);
  return result;
}
