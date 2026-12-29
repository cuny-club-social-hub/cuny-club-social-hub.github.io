import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type {
  ClubMemberRecord,
  ExecutiveOfficerRecord,
  JoinClubRequest,
  BudgetRequest,
  CollaborationRequest,
} from '../data/ecosystemStore';

const env = (typeof import.meta !== 'undefined' && (import.meta as any).env) ? (import.meta as any).env : (typeof process !== 'undefined' ? process.env : {}) as Record<string, string | undefined>;

const preview = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('demo');
export const demoRole = preview === 'MEMBER' || preview === 'LEADER' || preview === 'ADMIN' ? preview : null;

export const verifiedPortal = env.VITE_VERIFIED_PORTAL === 'true';

export function getActiveSupabaseCredentials(): { url: string; anonKey: string; isConfigured: boolean } {
  if (demoRole) return { url: '', anonKey: '', isConfigured: false };
  let url = env.VITE_SUPABASE_URL || '';
  let anonKey = env.VITE_SUPABASE_ANON_KEY || '';

  if (typeof localStorage !== 'undefined') {
    const storedUrl = localStorage.getItem('cuny_supabase_url');
    const storedKey = localStorage.getItem('cuny_supabase_anon_key');
    if (!verifiedPortal && storedUrl && storedKey) {
      url = storedUrl;
      anonKey = storedKey;
    }
  }

  url = url.trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  anonKey = anonKey.trim();

  const isConfigured = Boolean(
    url &&
      anonKey &&
      url.startsWith('https://') &&
      !url.includes('your-supabase-project')
  );

  return { url, anonKey, isConfigured };
}

let dynamicClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  const { url, anonKey, isConfigured } = getActiveSupabaseCredentials();
  if (!isConfigured) return null;
  if (!dynamicClient) {
    dynamicClient = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        ...(verifiedPortal ? { storageKey: 'club-hub-verified', detectSessionInUrl: false } : {}),
        autoRefreshToken: true,
      },
    });
  }
  return dynamicClient;
}

export function saveCustomSupabaseCredentials(url: string, anonKey: string): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('cuny_supabase_url', url.trim());
    localStorage.setItem('cuny_supabase_anon_key', anonKey.trim());
    dynamicClient = null;
  }
}

export function clearCustomSupabaseCredentials(): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem('cuny_supabase_url');
    localStorage.removeItem('cuny_supabase_anon_key');
    dynamicClient = null;
  }
}

export const isSupabaseConfigured = getActiveSupabaseCredentials().isConfigured;

export const supabaseClient: SupabaseClient | null = getSupabaseClient();

/**
 * Dispatches a real 6-digit confirmation code directly to the student's email inbox via Supabase Auth.
 */
export async function sendSupabaseEmailOtp(email: string): Promise<{ success: boolean; message: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      success: false,
      message: 'Supabase email service is not connected.',
    };
  }

  try {
    const { error } = await client.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: {
        shouldCreateUser: true,
        emailRedirectTo: typeof window !== 'undefined' ? window.location.origin + window.location.pathname : undefined,
      },
    });

    if (error) {
      return {
        success: false,
        message: error.message || 'Supabase failed to dispatch email.',
      };
    }

    return {
      success: true,
      message: `A verification code has been dispatched to ${email}. Please check your CUNY inbox.`,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Error communicating with Supabase email service.',
    };
  }
}

/**
 * Validates a 6-digit verification code with Supabase Auth.
 */
export async function verifySupabaseEmailOtp(
  email: string,
  token: string
): Promise<{ success: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      success: false,
      error: 'Supabase email service is not connected.',
    };
  }

  try {
    const { data, error } = await client.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: token.trim(),
      type: 'email',
    });

    if (error || !data.session) {
      return {
        success: false,
        error: error?.message || 'Invalid or expired 6-digit verification code.',
      };
    }

    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Verification failed.',
    };
  }
}

// ==============================================================================
// 1. JOIN REQUESTS SYNC
// ==============================================================================

export async function fetchJoinRequestsFromSupabase(): Promise<JoinClubRequest[] | null> {
  if (!supabaseClient) return null;
  try {
    const { data, error } = await supabaseClient
      .from('join_requests')
      .select('*')
      .order('submitted_at', { ascending: false });

    if (error) {
      console.warn('[Supabase] Failed to fetch join requests:', error.message);
      return null;
    }

    return (data || []).map((row) => ({
      id: row.id,
      clubId: row.club_id,
      clubName: row.club_name,
      studentName: row.student_name,
      studentEmail: row.student_email,
      major: row.major,
      interestReason: row.interest_reason,
      submittedAt: row.submitted_at,
      status: row.status,
      reviewedBy: row.reviewed_by || undefined,
      reviewedAt: row.reviewed_at || undefined,
    }));
  } catch (err) {
    console.warn('[Supabase] Error fetching join requests:', err);
    return null;
  }
}

export async function insertJoinRequest(req: JoinClubRequest, signedIn: boolean): Promise<boolean> {
  if (!supabaseClient) return false;
  try {
    if (signedIn) {
      const { data, error } = await supabaseClient.auth.getSession();
      if (error || !data.session || data.session.user.email?.toLowerCase() !== req.studentEmail.toLowerCase()) return false;
    }
    // Public callers have INSERT only. Never request the inserted row back.
    const { error } = await supabaseClient.from('join_requests').insert({
      id: req.id, club_id: req.clubId, club_name: req.clubName,
      student_name: req.studentName, student_email: req.studentEmail,
      major: req.major, interest_reason: req.interestReason, status: 'Pending',
    });
    return !error;
  } catch {
    return false;
  }
}

export async function decideJoinRequest(id: string, clubId: string, status: 'Approved' | 'Rejected') {
  if (!supabaseClient) return false;
  try {
    // PostgreSQL supplies the reviewer, timestamp and approved roster entry.
    const { data, error } = await supabaseClient.from('join_requests')
      .update({ status }).eq('id', id).eq('club_id', clubId).eq('status', 'Pending')
      .select('id').maybeSingle();
    return !error && data?.id === id;
  } catch {
    return false;
  }
}

// ==============================================================================
// 2. BUDGET REQUESTS SYNC
// ==============================================================================

export async function fetchBudgetRequestsFromSupabase(): Promise<BudgetRequest[] | null> {
  if (!supabaseClient) return null;
  try {
    const { data, error } = await supabaseClient
      .from('budget_requests')
      .select('*')
      .order('submitted_at', { ascending: false });

    if (error) {
      console.warn('[Supabase] Failed to fetch budget requests:', error.message);
      return null;
    }

    return (data || []).map((row) => ({
      id: row.id,
      clubId: row.club_id,
      clubName: row.club_name,
      submittedBy: row.submitted_by,
      submitterEmail: row.submitter_email,
      title: row.title,
      amount: Number(row.amount),
      category: row.category,
      justification: row.justification,
      intendedEventDate: row.intended_event_date || undefined,
      submittedAt: row.submitted_at,
      status: row.status,
      adminDecisionNotes: row.admin_decision_notes || undefined,
      reviewedBy: row.reviewed_by || undefined,
      reviewedAt: row.reviewed_at || undefined,
    }));
  } catch (err) {
    console.warn('[Supabase] Error fetching budget requests:', err);
    return null;
  }
}

export async function insertBudgetRequestToSupabase(req: BudgetRequest): Promise<boolean> {
  if (!supabaseClient) return false;
  try {
    const { error } = await supabaseClient.from('budget_requests').insert({
      id: req.id,
      club_id: req.clubId,
      club_name: req.clubName,
      submitted_by: req.submittedBy,
      submitter_email: req.submitterEmail,
      title: req.title,
      amount: req.amount,
      category: req.category,
      justification: req.justification,
      intended_event_date: req.intendedEventDate || null,
      submitted_at: req.submittedAt,
      status: 'Submitted',
    });

    if (error) {
      console.warn('[Supabase] Error inserting budget request:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] Exception inserting budget request:', err);
    return false;
  }
}

export async function updateBudgetRequestReviewInSupabase(
  req: Pick<BudgetRequest, 'id' | 'amount' | 'status' | 'adminDecisionNotes' | 'reviewedBy' | 'reviewedAt'>
): Promise<boolean> {
  if (!supabaseClient) return false;
  try {
    const { error } = await supabaseClient
      .from('budget_requests')
      .update({
        amount: req.amount,
        status: req.status,
        admin_decision_notes: req.adminDecisionNotes || null,
        reviewed_by: req.reviewedBy || null,
        reviewed_at: req.reviewedAt || null,
      })
      .eq('id', req.id)
      .select('id')
      .single();

    if (error) {
      console.warn('[Supabase] Error updating budget request review:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] Exception updating budget request review:', err);
    return false;
  }
}

// ==============================================================================
// 3. COLLABORATION REQUESTS SYNC
// ==============================================================================

export async function fetchCollabRequestsFromSupabase(): Promise<CollaborationRequest[] | null> {
  if (!supabaseClient) return null;
  try {
    const { data, error } = await supabaseClient
      .from('collaboration_requests')
      .select('*')
      .order('submitted_at', { ascending: false });

    if (error) {
      console.warn('[Supabase] Failed to fetch collab requests:', error.message);
      return null;
    }

    return (data || []).map((row) => ({
      id: row.id,
      initiatingClubId: row.initiating_club_id,
      initiatingClubName: row.initiating_club_name,
      targetClubId: row.target_club_id,
      targetClubName: row.target_club_name,
      submittedBy: row.submitted_by,
      submitterEmail: row.submitter_email,
      eventTitle: row.event_title,
      proposedDate: row.proposed_date,
      proposedFormat: row.proposed_format,
      pitchDescription: row.pitch_description,
      expectedAttendees: Number(row.expected_attendees || 30),
      submittedAt: row.submitted_at,
      status: row.status,
      responseNotes: row.response_notes || undefined,
      respondedBy: row.responded_by || undefined,
      respondedAt: row.responded_at || undefined,
    }));
  } catch (err) {
    console.warn('[Supabase] Error fetching collab requests:', err);
    return null;
  }
}

export async function insertCollabRequestToSupabase(req: CollaborationRequest): Promise<boolean> {
  if (!supabaseClient) return false;
  try {
    const { error } = await supabaseClient.from('collaboration_requests').insert({
      id: req.id,
      initiating_club_id: req.initiatingClubId,
      initiating_club_name: req.initiatingClubName,
      target_club_id: req.targetClubId,
      target_club_name: req.targetClubName,
      submitted_by: req.submittedBy,
      submitter_email: req.submitterEmail,
      event_title: req.eventTitle,
      proposed_date: req.proposedDate,
      proposed_format: req.proposedFormat,
      pitch_description: req.pitchDescription,
      expected_attendees: req.expectedAttendees,
      submitted_at: req.submittedAt,
      status: 'Pending',
    });

    if (error) {
      console.warn('[Supabase] Error inserting collab request:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] Exception inserting collab request:', err);
    return false;
  }
}

export async function updateCollabRequestReviewInSupabase(
  req: Pick<CollaborationRequest, 'id' | 'status' | 'responseNotes' | 'respondedBy' | 'respondedAt'>
): Promise<boolean> {
  if (!supabaseClient) return false;
  try {
    const { error } = await supabaseClient
      .from('collaboration_requests')
      .update({
        status: req.status,
        response_notes: req.responseNotes || null,
        responded_by: req.respondedBy || null,
        responded_at: req.respondedAt || null,
      })
      .eq('id', req.id)
      .select('id')
      .single();

    if (error) {
      console.warn('[Supabase] Error updating collab request review:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] Exception updating collab request review:', err);
    return false;
  }
}

// ==============================================================================
// 4. MEMBERSHIP ROSTERS SYNC
// ==============================================================================

export async function fetchMembersFromSupabase(clubId?: string): Promise<ClubMemberRecord[] | null> {
  if (!supabaseClient) return null;
  try {
    const query = supabaseClient.from('club_memberships')
      .select('id,club_id,club_name,name,email,major,role,joined_date,status');
    if (clubId) query.eq('club_id',clubId);
    const { data, error } = await query
      .order('name', { ascending: true });

    if (error) {
      console.warn('[Supabase] Failed to fetch memberships:', error.message);
      return null;
    }

    return (data || []).map((row) => ({
      memberId: row.id,
      clubId: row.club_id,
      clubName: row.club_name,
      name: row.name,
      email: row.email,
      major: row.major || 'CUNY SPS Student',
      role: row.role,
      joinedDate: row.joined_date,
      status: row.status,
    }));
  } catch (err) {
    console.warn('[Supabase] Error fetching memberships:', err);
    return null;
  }
}

export async function upsertMemberToSupabase(member: ClubMemberRecord): Promise<boolean> {
  if (!supabaseClient) return false;
  try {
    const { error } = await supabaseClient.from('club_memberships').upsert({
      id: member.memberId,
      club_id: member.clubId,
      club_name: member.clubName,
      name: member.name,
      email: member.email,
      major: member.major,
      role: member.role,
      joined_date: member.joinedDate,
      status: member.status,
    });

    if (error) {
      console.warn('[Supabase] Error upserting membership:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[Supabase] Exception upserting membership:', err);
    return false;
  }
}

export async function upsertMembersBatchToSupabase(
  members: ClubMemberRecord[]
): Promise<{ ok: boolean; count: number; error?: string }> {
  if (!supabaseClient || members.length === 0) return { ok: false, count: 0 };
  try {
    const rows = members.map((member) => ({
      id: member.memberId,
      club_id: member.clubId,
      club_name: member.clubName,
      name: member.name,
      email: member.email.trim().toLowerCase(),
      major: member.major || null,
      role: member.role,
      joined_date: member.joinedDate || new Date().toISOString().slice(0, 10),
      status: member.status,
    }));
    const { error } = await supabaseClient
      .from('club_memberships')
      .upsert(rows, { onConflict: 'id' });
    if (error) {
      console.warn('[Supabase] Error batch upserting memberships:', error.message);
      return { ok: false, count: 0, error: error.message };
    }
    return { ok: true, count: rows.length };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[Supabase] Exception batch upserting memberships:', msg);
    return { ok: false, count: 0, error: msg };
  }
}

export async function fetchExecutiveProfilesFromSupabase(
  clubNameLookup: Record<string, string> = {}
): Promise<ExecutiveOfficerRecord[] | null> {
  if (!supabaseClient) return null;
  try {
    const { data, error } = await supabaseClient
      .from('profiles')
      .select('id,email,name,role_layer,title,department_or_major,associated_club_id,associated_club_ids,is_platform_admin,created_at')
      .order('role_layer', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      console.warn('[Supabase] Failed to fetch executive profiles:', error.message);
      return null;
    }

    const records: ExecutiveOfficerRecord[] = [];
    for (const row of data || []) {
      const isAdmin = row.is_platform_admin === true || row.role_layer === 'ADMIN';
      const isLeader = row.role_layer === 'LEADER';
      if (!isAdmin && !isLeader) continue;

      if (isAdmin) {
        records.push({
          id: row.id,
          profileId: row.id,
          name: row.name,
          email: row.email,
          roleLayer: 'ADMIN',
          title: row.title || 'Platform Administrator',
          departmentOrMajor: row.department_or_major || 'Student Association Executive Board',
          status: 'Active',
          addedAt: row.created_at || new Date().toISOString(),
        });
      }

      const clubIds = Array.from(new Set<string>([
        ...(row.associated_club_ids ?? []),
        ...(row.associated_club_id ? [row.associated_club_id] : []),
      ]));

      if (isLeader || (isAdmin && clubIds.length > 0)) {
        for (const cid of clubIds) {
          records.push({
            id: `${row.id}-${cid}`,
            profileId: row.id,
            name: row.name,
            email: row.email,
            roleLayer: 'LEADER',
            title: row.title || 'Club Executive Leader',
            departmentOrMajor: row.department_or_major || 'CUNY SPS Student',
            associatedClubId: cid,
            associatedClubName: clubNameLookup[cid] || cid,
            status: 'Active',
            addedAt: row.created_at || new Date().toISOString(),
          });
        }
      }
    }
    return records;
  } catch (err) {
    console.warn('[Supabase] Error fetching executive profiles:', err);
    return null;
  }
}

export async function upsertExecutiveProfilesToSupabase(
  officers: ExecutiveOfficerRecord[]
): Promise<{ ok: boolean; count: number; error?: string }> {
  if (!supabaseClient || officers.length === 0) return { ok: false, count: 0 };
  try {
    // Group by email so a multi-club leader produces 1 profiles row with associated_club_ids
    const byEmail = new Map<
      string,
      {
        id: string;
        email: string;
        name: string;
        role_layer: 'ADMIN' | 'LEADER' | 'MEMBER';
        title: string;
        department_or_major: string;
        associated_club_id: string | null;
        associated_club_ids: string[];
        is_platform_admin: boolean;
        avatar_initials: string;
      }
    >();

    for (const o of officers) {
      const email = o.email.trim().toLowerCase();
      const existing = byEmail.get(email);
      const isAdmin = o.roleLayer === 'ADMIN';
      const clubId = o.associatedClubId || null;
      if (!existing) {
        byEmail.set(email, {
          id: o.id,
          email,
          name: o.name,
          role_layer: o.status === 'Active' ? (isAdmin ? 'ADMIN' : 'LEADER') : 'MEMBER',
          title: o.title,
          department_or_major: o.departmentOrMajor || 'CUNY SPS Student',
          associated_club_id: isAdmin ? null : clubId,
          associated_club_ids: !isAdmin && clubId ? [clubId] : [],
          is_platform_admin: o.status === 'Active' && isAdmin,
          avatar_initials: o.name
            .split(' ')
            .map((p) => p[0] || '')
            .join('')
            .slice(0, 2)
            .toUpperCase(),
        });
      } else {
        if (o.status === 'Active' && isAdmin) {
          existing.role_layer = 'ADMIN';
          existing.is_platform_admin = true;
        }
        if (clubId && !existing.associated_club_ids.includes(clubId)) {
          existing.associated_club_ids.push(clubId);
          if (!existing.associated_club_id && !existing.is_platform_admin) {
            existing.associated_club_id = clubId;
          }
        }
      }
    }

    const rows = Array.from(byEmail.values());
    const { error } = await supabaseClient
      .from('profiles')
      .upsert(rows, { onConflict: 'email' });
    if (error) {
      console.warn('[Supabase] Error batch upserting profiles:', error.message);
      return { ok: false, count: 0, error: error.message };
    }
    return { ok: true, count: rows.length };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[Supabase] Exception batch upserting profiles:', msg);
    return { ok: false, count: 0, error: msg };
  }
}

// ==============================================================================
// 5. REAL-TIME MULTI-DEVICE SUBSCRIPTIONS
// ==============================================================================

export function subscribeToRealtimeEcosystem(
  onUpdate: (table: string, eventType: string, payload: any) => void
): () => void {
  if (!supabaseClient) return () => {};

  const channel = supabaseClient
    .channel('cuny-hub-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'join_requests' },
      (payload) => onUpdate('join_requests', payload.eventType, payload)
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'budget_requests' },
      (payload) => onUpdate('budget_requests', payload.eventType, payload)
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'collaboration_requests' },
      (payload) => onUpdate('collaboration_requests', payload.eventType, payload)
    )
    .subscribe();

  return () => {
    supabaseClient?.removeChannel(channel);
  };
}
