import type { ClubMemberRecord, ExecutiveOfficerRecord } from '../data/ecosystemStore';
import { demoRole, getSupabaseClient } from './supabaseClient';

export type RosterRemoval =
  | { kind: 'member'; person: ClubMemberRecord }
  | { kind: 'remove' | 'revoke'; person: ExecutiveOfficerRecord };

export function rosterChange(removal: RosterRemoval) {
  if (removal.kind === 'member') {
    const { memberId, email, clubId } = removal.person;
    return { p_action: 'member', p_record_id: memberId, p_email: email, p_club_id: clubId };
  }
  const { profileId, email, associatedClubId, roleLayer } = removal.person;
  if (!profileId || (roleLayer === 'LEADER' && !associatedClubId)) throw new Error('Refresh the roster.');
  return {
    p_action: roleLayer === 'ADMIN' ? 'admin' : removal.kind === 'revoke' ? 'graduate' : 'leader',
    p_record_id: profileId,
    p_email: email,
    p_club_id: roleLayer === 'ADMIN' ? null : associatedClubId,
  };
}

export async function revokeRosterAccess(removal: RosterRemoval) {
  const client = getSupabaseClient();
  if (demoRole || !client) throw new Error('Live roster unavailable.');
  const { data, error } = await client.rpc('revoke_roster_access', rosterChange(removal));
  if (error || data !== true) throw new Error('Roster change was not confirmed.');
}
