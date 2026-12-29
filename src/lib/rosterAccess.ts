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
  if (removal.kind === 'member' && removal.person.status === 'Active') {
    return saveClubPerson(removal.person.clubId, '', '', removal.person.role, {member:removal.person,action:'remove'});
  }
  const client = getSupabaseClient();
  if (demoRole || !client) throw new Error('Live roster unavailable.');
  const { data, error } = await client.rpc('revoke_roster_access', rosterChange(removal));
  if (error || data !== true) throw new Error('Roster change was not confirmed.');
}

export type ClubAction = 'remove' | 'demote' | 'replace';
export const rosterEmail = (email: string) => email.trim().toLowerCase()
  .replace(/@(cuny\.edu|stu-mail\.sps\.cuny\.edu)$/, '@login.cuny.edu');

export class RosterError extends Error {}

export async function saveClubPerson(club: string, name: string, email: string, role: string,
  target?: { member: ClubMemberRecord; action: ClubAction }) {
  const client = getSupabaseClient();
  if (!client || demoRole || (target && target.member.clubId !== club)) throw new Error();
  const {data, error} = target
    ? await client.rpc('change_club_roster_person', {
        p_club: club, p_id: target.member.memberId, p_email: target.member.email,
        p_role: target.member.role, p_action: target.action, p_new_name: name, p_new_email: email,
      })
    : await client.rpc('add_club_roster_person', {p_club:club,p_name:name,p_email:email,p_role:role});
  if (error?.code === '42501') throw new RosterError('Check your club permissions. You cannot change your own role.');
  if (error) throw new Error();
  if (data === 'exists') throw new RosterError('That email is already on the roster in this role or another leadership position.');
  if (data === 'review') throw new RosterError('Conflicting or inactive records need admin review. No changes were made.');
  if (data === 'stale') throw new RosterError('This entry changed. Refresh the roster before continuing.');
  if (!['changed','added','promoted'].includes(data)) throw new Error();
}
