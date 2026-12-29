/**
 * Ecosystem State & Role-Based Store for CUNY SPS Club Social Hub
 * Supports the 3 distinct access layers:
 *   - Layer 1: General Students / Public Visitors (No login required)
 *   - Layer 2: Club Members & Club Leaders / Executives (CUNY email login)
 *   - Layer 3: Student Association & Platform Admins (Parsh, Anthony)
 */

import {
  demoRole, verifiedPortal, getSupabaseClient, isSupabaseConfigured,
  fetchJoinRequestsFromSupabase,
  insertJoinRequest, decideJoinRequest,
  fetchBudgetRequestsFromSupabase,
  insertBudgetRequestToSupabase,
  updateBudgetRequestReviewInSupabase,
  fetchCollabRequestsFromSupabase,
  insertCollabRequestToSupabase,
  updateCollabRequestReviewInSupabase,
  fetchMembersFromSupabase,
  upsertMemberToSupabase,
  subscribeToRealtimeEcosystem,
} from '../lib/supabaseClient';
import {
  CLUBS_DATA,
  EVENTS_DATA,
  ClubDiscoveryItem,
  ClubChannel,
  DiscoveryEvent,
} from './clubDiscoveryData';
import {
  loadCustomEvents,
  saveCustomEvent,
  updateCustomEvent,
  deleteCustomEvent,
} from '../utils/schoolCalendarSync';

// Official CUNY Login account management entry point.
export const CUNY_SSO_LOGIN_URL = 'https://managelogin.cuny.edu/OIMSelfService/manageAuthentication';

export type UserRoleLayer = 'GUEST' | 'MEMBER' | 'LEADER' | 'ADMIN';

export interface EcosystemUser {
  verifiedClubIds?: string[];
  officerClubIds?: string[];
  userId: string;
  name: string;
  email: string;
  roleLayer: UserRoleLayer;
  title: string;
  departmentOrMajor: string;
  associatedClubId?: string;
  associatedClubName?: string;
  associatedClubIds?: string[];
  isPlatformAdmin?: boolean;
  avatarInitials: string;
  permissions?: string[];
  clearanceLevel?: number;
  rbacRoleTitle?: string;
}

export interface ClubMemberRecord {
  memberId: string;
  clubId: string;
  clubName: string;
  name: string;
  email: string;
  major?: string;
  role:
    | 'President / Co-Chair'
    | 'Vice President'
    | 'Treasurer'
    | 'Secretary'
    | 'Social Media Lead'
    | 'Active Member'
    | 'Member'
    | 'Faculty Advisor';
  joinedDate?: string;
  status: 'Active' | 'Alumni' | 'Pending' | 'Inactive';
}

export interface JoinClubRequest {
  id: string;
  clubId: string;
  clubName: string;
  studentName: string;
  studentEmail: string;
  major: string;
  interestReason: string;
  submittedAt: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface BudgetRequest {
  id: string;
  clubId: string;
  clubName: string;
  submittedBy: string;
  submitterEmail: string;
  title: string;
  amount: number;
  category: 'Event Supplies & Refreshments' | 'Guest Speaker Honorarium' | 'Software & Compute Licenses' | 'Marketing & Merchandise' | 'Conference & Competition Travel';
  justification: string;
  intendedEventDate?: string;
  submittedAt: string;
  status: 'Submitted' | 'Under Review' | 'Approved' | 'Rejected';
  adminDecisionNotes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface CollaborationRequest {
  id: string;
  initiatingClubId: string;
  initiatingClubName: string;
  targetClubId: string;
  targetClubName: string;
  submittedBy: string;
  submitterEmail: string;
  eventTitle: string;
  proposedDate: string;
  proposedFormat: 'Virtual (Zoom)' | 'In-Person (Manhattan Campus)' | 'Hybrid';
  pitchDescription: string;
  expectedAttendees: number;
  submittedAt: string;
  status: 'Pending' | 'Accepted' | 'Declined';
  responseNotes?: string;
  respondedBy?: string;
  respondedAt?: string;
}

export type TaskColumnStatus = 'todo' | 'in_progress' | 'review' | 'done';

export interface ClubLeaderTask {
  id: string;
  clubId: string;
  title: string;
  description?: string;
  assigneeName: string;
  status: TaskColumnStatus;
  priority: 'Low' | 'Medium' | 'High';
  dueDate: string;
  category: 'Event Operations' | 'Communications' | 'Finance & Governance' | 'Outreach';
  order: number;
}

export interface ClubGovernanceMeta {
  clubId: string;
  budgetCap: number;
  budgetSpent: number;
  advisorName: string;
  suspended: boolean;
}

export interface SpaceBookingRequest {
  id: string;
  clubId: string;
  clubName: string;
  eventTitle: string;
  date: string;
  startTime: string;
  endTime: string;
  room: string;
  expectedAttendance: number;
  setupNeeds: string;
  estimatedCost: number;
  submittedBy: string;
  submitterEmail: string;
  submittedAt: string;
  status: 'Submitted' | 'Approved' | 'Changes Requested' | 'Declined';
  adminFeedback?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface PlatformAnnouncement {
  id: string;
  title: string;
  message: string;
  deadline?: string;
  priority: 'Normal' | 'Important' | 'Critical';
  pinned: boolean;
  postedBy: string;
  createdAt: string;
}

export interface MemberQuestion {
  id: string;
  clubId: string;
  clubName: string;
  studentName: string;
  studentEmail: string;
  subject: string;
  question: string;
  status: 'Waiting for reply' | 'Answered';
  reply?: string;
  repliedBy?: string;
  repliedAt?: string;
  createdAt: string;
}

export interface BlogComment {
  id: string;
  authorName: string;
  authorEmail: string;
  text: string;
  createdAt: string;
}

export interface BlogPost {
  id: string;
  clubId: string;
  clubName: string;
  title: string;
  content: string;
  coverImageUrl?: string;
  coverAltText?: string;
  tags: string[];
  status: 'Draft' | 'Published';
  authorName: string;
  createdAt: string;
  updatedAt: string;
  comments: BlogComment[];
}

export interface ForumReply {
  id: string;
  authorName: string;
  authorEmail: string;
  message: string;
  createdAt: string;
}

export interface ForumThread {
  id: string;
  clubId: string;
  title: string;
  topic: 'Question' | 'Discussion' | 'Resource Share' | 'Event Ideas';
  message: string;
  authorName: string;
  authorEmail: string;
  pinned: boolean;
  locked: boolean;
  reported?: boolean;
  replies: ForumReply[];
  createdAt: string;
}

export interface ClubResourceItem {
  id: string;
  clubId: string;
  title: string;
  description: string;
  resourceType: 'Link' | 'Document';
  urlOrRef: string;
  addedBy: string;
  createdAt: string;
}

export interface EventRsvpRecord {
  id: string;
  eventId: string;
  clubId: string;
  userEmail: string;
  userName: string;
  mode: 'In-Person' | 'Online';
  checkedIn?: boolean;
  createdAt: string;
}

export interface ClubBroadcastMessage {
  id: string;
  clubId: string;
  clubName: string;
  subject: string;
  priority: 'Normal' | 'Important';
  message: string;
  shareToWhatsapp?: boolean;
  sentBy: string;
  createdAt: string;
}

export const SHARED_STUDENT_LIFE_TEMPLATES: Omit<ClubResourceItem, 'clubId' | 'addedBy' | 'createdAt'>[] = [
  {
    id: 'sl-tpl-1',
    title: 'CUNY SPS Activities & Events Guidelines',
    description: 'Official Student Life policies for Event Request submissions, Student Activity Fees (SAF) fiscal rules, and club programming.',
    resourceType: 'Link',
    urlOrRef: 'https://sps.cuny.edu/student-success/student-life/activities-and-events-guidelines',
  },
  {
    id: 'sl-tpl-2',
    title: 'OpenLab Accessibility Documentation',
    description: 'Official SPS OpenLab help guide covering alt-text, video captions, readable formatting, and accessible site publishing.',
    resourceType: 'Link',
    urlOrRef: 'https://openlab.sps.cuny.edu/help-documentation/accessibility-of-the-openlab/',
  },
  {
    id: 'sl-tpl-3',
    title: 'CUNY SPS Club & Organization Toolkit',
    description: 'Official handbook and starter toolkit for recognized CUNY SPS clubs, officers, and Student Life advisement.',
    resourceType: 'Link',
    urlOrRef: 'https://sps.cuny.edu/student-success/student-life/student-clubs-and-organizations/club-and-organization-toolkit',
  },
];

// Preloaded Institutional Personas for 3 Access Layers
export interface ExecutiveOfficerRecord {
  profileId?: string; // Stable database ID, separate from the per-club display key.
  id: string;
  name: string;
  email: string;
  roleLayer: 'LEADER' | 'ADMIN';
  title: string;
  departmentOrMajor: string;
  associatedClubId?: string;
  associatedClubName?: string;
  status: 'Active' | 'Graduated';
  addedAt: string;
  graduatedAt?: string;
}

export const INITIAL_EXECUTIVE_OFFICERS: ExecutiveOfficerRecord[] = [
  // Layer 3: Student Association & Platform Admins
  {
    id: 'exec-admin-parsh',
    name: 'Sample Person 1',
    email: 'pilot.fixturea@login.cuny.edu',
    roleLayer: 'ADMIN',
    title: 'Student Association Co-Chair / Platform Admin',
    departmentOrMajor: 'Student Association Executive Board',
    status: 'Active',
    addedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exec-admin-anthony',
    name: 'Sample Person 2',
    email: 'pilot.fixtureb@login.cuny.edu',
    roleLayer: 'ADMIN',
    title: 'Student Life Systems Admin',
    departmentOrMajor: 'Office of Student Life',
    status: 'Active',
    addedAt: '2026-09-01T00:00:00.000Z',
  },

  // Layer 2: Club Leaders / Executives - AI Club
  {
    id: 'exec-ai-abdul',
    name: 'Sample Person 3',
    email: 'pilot.fixturec@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'AI Club President',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-ai',
    associatedClubName: 'Artificial Intelligence Club',
    status: 'Active',
    addedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exec-ai-mehreen',
    name: 'Sample Person 4',
    email: 'pilot.fixtured@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'AI Club Secretary',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-ai',
    associatedClubName: 'Artificial Intelligence Club',
    status: 'Active',
    addedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exec-ai-alina',
    name: 'Sample Person 5',
    email: 'pilot.fixturee@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'AI Club Treasurer',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-ai',
    associatedClubName: 'Artificial Intelligence Club',
    status: 'Active',
    addedAt: '2026-09-01T00:00:00.000Z',
  },

  // Layer 2: Club Leaders / Executives - MSA
  {
    id: 'exec-msa-abdul',
    name: 'Sample Person 3',
    email: 'pilot.fixturec@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'MSA President',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-msa',
    associatedClubName: 'Muslim Students Association (MSA)',
    status: 'Active',
    addedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exec-msa-mehreen',
    name: 'Sample Person 4',
    email: 'pilot.fixtured@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'MSA Treasurer',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-msa',
    associatedClubName: 'Muslim Students Association (MSA)',
    status: 'Active',
    addedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exec-msa-vasilah',
    name: 'Sample Person 6',
    email: 'pilot.fixturef@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'MSA Vice President',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-msa',
    associatedClubName: 'Muslim Students Association (MSA)',
    status: 'Active',
    addedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exec-msa-sarosh',
    name: 'Sample Person 7',
    email: 'pilot.fixtureg@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'MSA Secretary',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-msa',
    associatedClubName: 'Muslim Students Association (MSA)',
    status: 'Active',
    addedAt: '2026-09-01T00:00:00.000Z',
  },
  {
    id: 'exec-msa-asma',
    name: 'Sample Person 8',
    email: 'pilot.fixtureh@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'MSA Marketing Lead & Social Media Coordinator',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-msa',
    associatedClubName: 'Muslim Students Association (MSA)',
    status: 'Active',
    addedAt: '2026-09-01T00:00:00.000Z',
  },
];

export const DEFAULT_PERSONAS: EcosystemUser[] = [
  // Layer 3: Student Association & Platform Admins
  {
    userId: 'admin-parsh',
    name: 'Sample Person 1',
    email: 'pilot.fixturea@login.cuny.edu',
    roleLayer: 'ADMIN',
    title: 'Student Association Co-Chair / Platform Admin',
    departmentOrMajor: 'Student Association Executive Board',
    isPlatformAdmin: true,
    avatarInitials: 'PL',
  },
  {
    userId: 'admin-anthony',
    name: 'Sample Person 2',
    email: 'pilot.fixtureb@login.cuny.edu',
    roleLayer: 'ADMIN',
    title: 'Student Life Systems Admin',
    departmentOrMajor: 'Office of Student Life',
    isPlatformAdmin: true,
    avatarInitials: 'AS',
  },

  // Layer 2: Club Leaders / Executives - AI Club
  {
    userId: 'lead-ai-abdul',
    name: 'Sample Person 3',
    email: 'pilot.fixturec@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'AI Club President',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-ai',
    associatedClubIds: ['club-ai', 'club-msa'],
    associatedClubName: 'AI Club',
    avatarInitials: 'AR',
  },
  {
    userId: 'lead-ai-mehreen',
    name: 'Sample Person 4',
    email: 'pilot.fixtured@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'AI Club Secretary',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-ai',
    associatedClubIds: ['club-ai', 'club-msa'],
    associatedClubName: 'AI Club',
    avatarInitials: 'MG',
  },
  {
    userId: 'lead-ai-alina',
    name: 'Sample Person 5',
    email: 'pilot.fixturee@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'AI Club Treasurer',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-ai',
    associatedClubIds: ['club-ai'],
    associatedClubName: 'AI Club',
    avatarInitials: 'AR',
  },

  // Layer 2: Club Leaders / Executives - MSA
  {
    userId: 'lead-msa-abdul',
    name: 'Sample Person 3',
    email: 'pilot.fixturec@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'MSA President',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-msa',
    associatedClubIds: ['club-msa', 'club-ai'],
    associatedClubName: 'Muslim Students Association (MSA)',
    avatarInitials: 'AR',
  },
  {
    userId: 'lead-msa-mehreen',
    name: 'Sample Person 4',
    email: 'pilot.fixtured@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'MSA Treasurer',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-msa',
    associatedClubIds: ['club-msa', 'club-ai'],
    associatedClubName: 'Muslim Students Association (MSA)',
    avatarInitials: 'MG',
  },
  {
    userId: 'lead-msa-vasilah',
    name: 'Sample Person 6',
    email: 'pilot.fixturef@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'MSA Vice President',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-msa',
    associatedClubName: 'Muslim Students Association (MSA)',
    avatarInitials: 'VS',
  },
  {
    userId: 'lead-msa-sarosh',
    name: 'Sample Person 7',
    email: 'pilot.fixtureg@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'MSA Secretary',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-msa',
    associatedClubName: 'Muslim Students Association (MSA)',
    avatarInitials: 'SK',
  },
  {
    userId: 'lead-msa-mehreen',
    name: 'Sample Person 4',
    email: 'pilot.fixtured@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'MSA Treasurer',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-msa',
    associatedClubName: 'Muslim Students Association (MSA)',
    avatarInitials: 'MG',
  },
  {
    userId: 'lead-msa-asma',
    name: 'Sample Person 8',
    email: 'pilot.fixtureh@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'Marketing Lead & Social Media Coordinator',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-msa',
    associatedClubName: 'Muslim Students Association (MSA)',
    avatarInitials: 'AE',
  },
];

// Official Verified Member Directory Rosters (Zero Dummy Records)
const INITIAL_MEMBERS: ClubMemberRecord[] = [
  // AI Club Verified Executive Board
  {
    memberId: 'mem-ai-001',
    clubId: 'club-ai',
    clubName: 'AI Club',
    name: 'Sample Person 3',
    email: 'pilot.fixturec@login.cuny.edu',
    role: 'President / Co-Chair',
    status: 'Active',
  },
  {
    memberId: 'mem-ai-002',
    clubId: 'club-ai',
    clubName: 'AI Club',
    name: 'Sample Person 4',
    email: 'pilot.fixtured@login.cuny.edu',
    role: 'Secretary',
    status: 'Active',
  },
  {
    memberId: 'mem-ai-003',
    clubId: 'club-ai',
    clubName: 'AI Club',
    name: 'Sample Person 5',
    email: 'pilot.fixturee@login.cuny.edu',
    role: 'Treasurer',
    status: 'Active',
  },

  // MSA Verified Executive Board
  {
    memberId: 'mem-msa-001',
    clubId: 'club-msa',
    clubName: 'Muslim Students Association (MSA)',
    name: 'Sample Person 3',
    email: 'pilot.fixturec@login.cuny.edu',
    role: 'President / Co-Chair',
    status: 'Active',
  },
  {
    memberId: 'mem-msa-002',
    clubId: 'club-msa',
    clubName: 'Muslim Students Association (MSA)',
    name: 'Sample Person 6',
    email: 'pilot.fixturef@login.cuny.edu',
    role: 'Vice President',
    status: 'Active',
  },
  {
    memberId: 'mem-msa-003',
    clubId: 'club-msa',
    clubName: 'Muslim Students Association (MSA)',
    name: 'Sample Person 7',
    email: 'pilot.fixtureg@login.cuny.edu',
    role: 'Secretary',
    status: 'Active',
  },
  {
    memberId: 'mem-msa-004',
    clubId: 'club-msa',
    clubName: 'Muslim Students Association (MSA)',
    name: 'Sample Person 4',
    email: 'pilot.fixtured@login.cuny.edu',
    role: 'Treasurer',
    status: 'Active',
  },
  {
    memberId: 'mem-msa-005',
    clubId: 'club-msa',
    clubName: 'Muslim Students Association (MSA)',
    name: 'Sample Person 8',
    email: 'pilot.fixtureh@login.cuny.edu',
    role: 'Social Media Lead',
    status: 'Active',
  },
  // Demo Student Member scoped strictly to AI Club (must request & be approved to join any other club)
  {
    memberId: 'mem-demo-ai-001',
    clubId: 'club-ai',
    clubName: 'Artificial Intelligence Club',
    name: 'CUNY Student Member',
    email: 'pilot.fixturei@login.cuny.edu',
    role: 'Member',
    status: 'Active',
  },
];

// Clean queues: Start fresh without fabricated dummy requests
const INITIAL_JOIN_REQUESTS: JoinClubRequest[] = [];
const INITIAL_BUDGET_REQUESTS: BudgetRequest[] = [];
const INITIAL_COLLAB_REQUESTS: CollaborationRequest[] = [];

// Clean queues: Start fresh without fabricated dummy tasks
const INITIAL_CLUB_TASKS: ClubLeaderTask[] = [];

/**
 * Find all matching personas for an email (case-insensitive & trimmed).
 * Checks the live dynamic executive roster governed by Platform Admins.
 * Only verified emails on the active executive roster receive Level 2/3 executive privileges.
 */
export function findPersonasByEmail(email: string): EcosystemUser[] {
  if (!email) return [];
  const normalized = email.trim().toLowerCase();
  const stripDigits = (s: string) => s.replace(/\d+$/, '');

  // 1. Live dynamic executive officers in ecosystemStore
  try {
    const activeOfficers = ecosystemStore.getActiveExecutiveOfficers();
    const execMatches = activeOfficers.filter((o) => {
      const oEmail = o.email.trim().toLowerCase();
      if (oEmail === normalized) return true;
      if (normalized.includes('@') && oEmail.includes('@')) {
        const normUser = normalized.split('@')[0];
        const oUser = oEmail.split('@')[0];
        if (normUser === oUser) return true;
        return stripDigits(normUser) === stripDigits(oUser);
      }
      return false;
    });

    if (execMatches.length > 0) {
      const allClubIds = Array.from(new Set(execMatches.map((o) => o.associatedClubId).filter(Boolean) as string[]));
      const allClubNames = Array.from(new Set(execMatches.map((o) => o.associatedClubName).filter(Boolean) as string[]));

      return execMatches.map((o) => ({
        userId: o.id,
        name: o.name,
        email: normalized,
        roleLayer: o.roleLayer,
        title: o.title,
        departmentOrMajor: o.departmentOrMajor,
        associatedClubId: o.associatedClubId,
        associatedClubIds: allClubIds,
        associatedClubName: o.associatedClubName,
        isPlatformAdmin: o.roleLayer === 'ADMIN',
        avatarInitials: o.name
          .split(' ')
          .map((n) => n[0])
          .join('')
          .slice(0, 2)
          .toUpperCase() || 'EX',
      }));
    }
  } catch {
    // fallback to initial list if store initializing
    const execMatches = INITIAL_EXECUTIVE_OFFICERS.filter((o) => o.status === 'Active' && o.email.toLowerCase() === normalized);
    if (execMatches.length > 0) {
      const allClubIds = Array.from(new Set(execMatches.map((o) => o.associatedClubId).filter(Boolean) as string[]));
      return execMatches.map((o) => ({
        userId: o.id,
        name: o.name,
        email: normalized,
        roleLayer: o.roleLayer,
        title: o.title,
        departmentOrMajor: o.departmentOrMajor,
        associatedClubId: o.associatedClubId,
        associatedClubIds: allClubIds,
        associatedClubName: o.associatedClubName,
        isPlatformAdmin: o.roleLayer === 'ADMIN',
        avatarInitials: o.name.slice(0, 2).toUpperCase(),
      }));
    }
  }

  return [];
}

/**
 * Validates whether an email belongs to CUNY SPS / CUNY identity system
 */
export function isCunyEmailAddress(email: string): boolean {
  if (!email || !email.includes('@')) return false;
  const domain = email.trim().toLowerCase().split('@')[1];
  return (
    domain === 'login.cuny.edu' ||
    domain === 'stu-mail.sps.cuny.edu' ||
    domain === 'spsmail.cuny.edu' ||
    domain === 'cuny.edu' ||
    domain.endsWith('.cuny.edu')
  );
}

const STORAGE_KEYS = {
  CURRENT_USER: 'cuny_hub_current_user_v16',
  MEMBERS: 'cuny_hub_members_v12',
  JOIN_REQUESTS: 'cuny_hub_join_requests_v11',
  BUDGET_REQUESTS: 'cuny_hub_budget_requests_v10',
  COLLAB_REQUESTS: 'cuny_hub_collab_requests_v10',
  TASKS: 'cuny_hub_tasks_v2',
  EXECUTIVE_OFFICERS: 'cuny_hub_executive_officers_v5',
  CLUB_SOCIALS: 'cuny_hub_club_socials_v2',
  CUSTOM_CLUBS: 'cuny_hub_custom_clubs_v2',
  CLUB_GOVERNANCE: 'cuny_hub_club_governance_v1',
  SPACE_REQUESTS: 'cuny_hub_space_requests_v2',
  ANNOUNCEMENTS: 'cuny_hub_announcements_v2',
  QUESTIONS: 'cuny_hub_questions_v2',
  BLOG_POSTS: 'cuny_hub_blog_posts_v2',
  FORUM_THREADS: 'cuny_hub_forum_threads_v2',
  CLUB_RESOURCES: 'cuny_hub_club_resources_v1',
  EVENT_RSVPS: 'cuny_hub_event_rsvps_v2',
  BROADCASTS: 'cuny_hub_broadcasts_v2',
  CLUB_PROFILES: 'cuny_hub_club_profiles_v1',
};

function isCleanJoinRequest(r: JoinClubRequest): boolean {
  const email = (r.studentEmail || '').trim().toLowerCase();
  const name = (r.studentName || '').trim();
  if (r.id === 'req-join-1796363222944-db3y') return false;
  if (!isCunyEmailAddress(email)) return false;
  if (/\bqa\s*test\b/i.test(name)) return false;
  return true;
}

const INITIAL_ANNOUNCEMENTS: PlatformAnnouncement[] = [];

const INITIAL_FORUM_THREADS: ForumThread[] = [];

const INITIAL_BLOG_POSTS: BlogPost[] = [];

class EcosystemStore {
  private currentUser: EcosystemUser | null = null;
  private members: ClubMemberRecord[] = INITIAL_MEMBERS;
  private joinRequests: JoinClubRequest[] = INITIAL_JOIN_REQUESTS;
  private budgetRequests: BudgetRequest[] = INITIAL_BUDGET_REQUESTS;
  private collabRequests: CollaborationRequest[] = INITIAL_COLLAB_REQUESTS;
  private tasks: ClubLeaderTask[] = INITIAL_CLUB_TASKS;
  private executiveOfficers: ExecutiveOfficerRecord[] = INITIAL_EXECUTIVE_OFFICERS;
  private clubSocials: Record<string, { whatsapp?: string; instagram?: string; website?: string; facebook?: string; linkedin?: string }> = {};
  private customClubs: ClubDiscoveryItem[] = [];
  private clubGovernance: Record<string, ClubGovernanceMeta> = {};
  private clubProfileOverrides: Record<string, Partial<Pick<ClubDiscoveryItem, 'name' | 'category' | 'description' | 'contactEmail' | 'whoItWelcomes'>>> = {};
  private spaceRequests: SpaceBookingRequest[] = [];
  private announcements: PlatformAnnouncement[] = INITIAL_ANNOUNCEMENTS;
  private questions: MemberQuestion[] = [];
  private blogPosts: BlogPost[] = INITIAL_BLOG_POSTS;
  private forumThreads: ForumThread[] = INITIAL_FORUM_THREADS;
  private clubResources: ClubResourceItem[] = [];
  private eventRsvps: EventRsvpRecord[] = [];
  private broadcasts: ClubBroadcastMessage[] = [];
  private listeners: Set<() => void> = new Set();
  private realtimeUnsubscribe: (() => void) | null = null;
  private isSyncingWithCloud = false;
  private cloudSyncConnected = false;

  private sessionVersion = 0;

  private sharedEvents: DiscoveryEvent[] = [];
  private refreshSequence = 0;

  public getHubEvents() {
    return isSupabaseConfigured ? this.sharedEvents : loadCustomEvents();
  }

  public async refreshHub() {
    const sb = getSupabaseClient();
    if (!sb) return true;
    const sequence = ++this.refreshSequence;
    const [clubs, events, threads] = await Promise.all([
      sb.from('clubs').select('id,status,faculty_advisor,semester_budget_allocated,tagline,meeting_schedule,instagram_url,hub_profile'),
      sb.from('club_events').select('id,club_id,title,description,event_date,start_time,format,location,external_url').eq('approval_status','Approved').order('event_date'),
      this.currentUser ? sb.from('forum_threads').select('*,forum_replies(*)').order('created_at',{ascending:false}) : null
    ]);
    if (sequence !== this.refreshSequence) return false;
    for (const c of clubs.data ?? []) {
      this.clubGovernance[c.id] = { ...this.getClubGovernance(c.id), suspended:c.status==='Inactive',
        advisorName:c.faculty_advisor || '', budgetCap:Number(c.semester_budget_allocated ?? 500) };
      const profile = c.hub_profile || {};
      const club = CLUBS_DATA.find(item=>item.clubId===c.id);
      if (club && typeof profile.description === 'string') club.description = profile.description;
      if (club && typeof profile.contactEmail === 'string') club.contactEmail = profile.contactEmail;
      const channels = { ...profile, instagram:c.instagram_url };
      for (const key of ['instagram','website','facebook','linkedin','whatsapp'] as const) {
        if (typeof channels[key] === 'string' && (!channels[key] || /^https?:\/\//i.test(channels[key]))) {
          (this.clubSocials[c.id] ??= {})[key] = channels[key];
        }
      }
      this.pages[c.id] = { tagline:c.tagline || '', schedule:c.meeting_schedule || '', instagram:c.instagram_url || '' };
    }
    this.applyClubSocialsToCatalog();
    if (events.data) this.sharedEvents = events.data.map(e => ({
      eventId:e.id, clubId:e.club_id, clubName:CLUBS_DATA.find(c=>c.clubId===e.club_id)?.name || e.club_id,
      title:e.title, description:e.description || '', date:e.event_date, time:e.start_time,
      format:e.format, location:e.location, url:/^https?:\/\//i.test(e.external_url) ? e.external_url : undefined
    }));
    if (threads?.data) this.forumThreads = threads.data.map(t => ({
      id:t.id, clubId:t.club_id, title:t.title, topic:t.category, message:t.body,
      authorName:t.author_name, authorEmail:t.author_email, pinned:t.is_pinned, locked:t.is_locked,
      reported:t.reported, createdAt:t.created_at,
      replies:t.forum_replies.map((r:Record<string,string>) => ({
        id:r.id, authorName:r.author_name, authorEmail:r.author_email, message:r.body, createdAt:r.created_at
      })).sort((a:ForumReply,b:ForumReply)=>a.createdAt.localeCompare(b.createdAt))
    }));
    this.notify();
    return !(events.error || clubs.error || threads?.error);
  }

  public pages: Record<string,{tagline:string; schedule:string; instagram:string}> = {};

  public async writeHub(action: (client: NonNullable<ReturnType<typeof getSupabaseClient>>) => PromiseLike<{error:unknown}>) {
    const sb = getSupabaseClient();
    if (!sb) return !verifiedPortal || Boolean(demoRole);
    const version = this.sessionVersion;
    try {
      const result = await action(sb);
      if (result.error || version !== this.sessionVersion) return false;
      ++this.refreshSequence;
      return true;
    } catch { return false; }
  }

  private clearSessionData() {
    this.sessionVersion++;
    this.refreshSequence++;
    this.forumThreads = [];
    this.sharedEvents = [];
    this.realtimeUnsubscribe?.();
    this.realtimeUnsubscribe = null;
    this.cloudSyncConnected = false;
    this.members = [];
    this.joinRequests = [];
    this.budgetRequests = [];
    this.collabRequests = [];
  }

  constructor() {
    if (verifiedPortal) this.clearSessionData();
    if (typeof window !== 'undefined' && isSupabaseConfigured) {
      window.addEventListener('focus', () => {
        if (!document.querySelector('form :focus')) void this.refreshHub();
      });
      void this.refreshHub();
    }
    if (verifiedPortal) return;
    this.loadFromStorage();
    if (typeof window !== 'undefined' && isSupabaseConfigured) {
      this.initSupabaseSync();
    }
  }

  public isCloudSyncActive(): boolean {
    return isSupabaseConfigured && this.cloudSyncConnected;
  }

  public getIsSyncing(): boolean {
    return this.isSyncingWithCloud;
  }

  private async initSupabaseSync() {
    const version = this.sessionVersion;
    await this.syncFromSupabase();
    if (version !== this.sessionVersion) return;

    if (this.realtimeUnsubscribe) {
      this.realtimeUnsubscribe();
    }

    this.realtimeUnsubscribe = subscribeToRealtimeEcosystem(() => {
      if (version !== this.sessionVersion) return;
      this.syncFromSupabase();
    });
  }

  public async syncFromSupabase() {
    const version = this.sessionVersion;
    if (!isSupabaseConfigured || (verifiedPortal && !this.currentUser)) {
      this.cloudSyncConnected = false;
      return;
    }
    this.isSyncingWithCloud = true;
    this.notify();

    try {
      const [remoteJoins, remoteBudgets, remoteCollabs] = await Promise.all([
        fetchJoinRequestsFromSupabase(),
        fetchBudgetRequestsFromSupabase(),
        fetchCollabRequestsFromSupabase(),

      ]);

      if (version !== this.sessionVersion) return;
      const anySuccess =
        remoteJoins !== null ||
        remoteBudgets !== null ||
        remoteCollabs !== null;

      this.cloudSyncConnected = anySuccess;

      if (remoteJoins !== null) {
        this.joinRequests = remoteJoins.filter(isCleanJoinRequest);
      }
      if (remoteBudgets !== null) {
        this.budgetRequests = remoteBudgets.filter((b) => !/\bqa\s*test\b/i.test(b.title || '') && !/\bqa\s*test\b/i.test(b.submittedBy || ''));
      }
      if (remoteCollabs !== null) {
        this.collabRequests = remoteCollabs.filter((c) => !/\bqa\s*test\b/i.test(c.eventTitle || '') && !/\bqa\s*test\b/i.test(c.submittedBy || ''));
      }
      this.saveToStorage();
    } catch (err) {
      this.cloudSyncConnected = false;
      console.warn('[Cloud Sync] Error during background synchronization:', err);
    } finally {
      this.isSyncingWithCloud = false;
      this.notify();
    }
  }

  private loadFromStorage() {
    if (typeof window === 'undefined') return;
    try {
      const savedUser = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
      if (!verifiedPortal && savedUser) {
        this.currentUser = JSON.parse(savedUser);
        if (this.currentUser?.departmentOrMajor === 'Information Systems, B.S.') {
          this.currentUser = { ...this.currentUser, departmentOrMajor: '' };
          localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(this.currentUser));
        }
      }

      const savedMembers = localStorage.getItem(STORAGE_KEYS.MEMBERS);
      if (savedMembers) {
        const parsedMembers: ClubMemberRecord[] = JSON.parse(savedMembers);
        // Clean up temporary v35 demo Anime membership seed if present in stale localStorage
        const cleanedMembers = Array.isArray(parsedMembers)
          ? parsedMembers.filter(
              (m) =>
                m.memberId !== 'mem-demo-anime-001'
            )
          : INITIAL_MEMBERS;
        // Ensure Demo Student Member AI Club membership is present when migrating older localStorage caches
        const hasDemoAi = cleanedMembers.some(
          (m) =>
            m.memberId === 'mem-demo-ai-001' ||
            (m.clubId === 'club-ai' && m.email.toLowerCase() === 'pilot.fixturei@login.cuny.edu')
        );
        if (!hasDemoAi) {
          const seed = INITIAL_MEMBERS.find((m) => m.memberId === 'mem-demo-ai-001');
          if (seed) cleanedMembers.push(seed);
        }
        this.members = cleanedMembers;
      }

      const savedJoins = localStorage.getItem(STORAGE_KEYS.JOIN_REQUESTS);
      if (savedJoins) {
        const parsedJoins: JoinClubRequest[] = JSON.parse(savedJoins);
        this.joinRequests = Array.isArray(parsedJoins)
          ? parsedJoins.filter(isCleanJoinRequest)
          : INITIAL_JOIN_REQUESTS;
      }

      const savedBudgets = localStorage.getItem(STORAGE_KEYS.BUDGET_REQUESTS);
      if (savedBudgets) this.budgetRequests = JSON.parse(savedBudgets);

      const savedCollabs = localStorage.getItem(STORAGE_KEYS.COLLAB_REQUESTS);
      if (savedCollabs) this.collabRequests = JSON.parse(savedCollabs);

      const savedTasks = localStorage.getItem(STORAGE_KEYS.TASKS);
      if (savedTasks) this.tasks = JSON.parse(savedTasks);

      const savedExec = localStorage.getItem(STORAGE_KEYS.EXECUTIVE_OFFICERS);
      if (savedExec) {
        try {
          this.executiveOfficers = JSON.parse(savedExec);
        } catch {
          this.executiveOfficers = INITIAL_EXECUTIVE_OFFICERS;
        }
      }

      const savedSocials = localStorage.getItem(STORAGE_KEYS.CLUB_SOCIALS);
      if (savedSocials) {
        try {
          this.clubSocials = JSON.parse(savedSocials);
          this.applyClubSocialsToCatalog();
        } catch {
          this.clubSocials = {};
        }
      }

      const savedClubs = localStorage.getItem(STORAGE_KEYS.CUSTOM_CLUBS);
      if (savedClubs) {
        try {
          this.customClubs = JSON.parse(savedClubs);
          this.applyCustomClubsToCatalog();
        } catch {
          this.customClubs = [];
        }
      }

      const loadJson = <T,>(key: string, fallback: T): T => {
        try {
          const raw = localStorage.getItem(key);
          return raw ? (JSON.parse(raw) as T) : fallback;
        } catch {
          return fallback;
        }
      };

      const loadedGov = loadJson<Record<string, ClubGovernanceMeta>>(STORAGE_KEYS.CLUB_GOVERNANCE, {});
      this.clubGovernance = Object.fromEntries(
        Object.entries(loadedGov).map(([cid, meta]) => [
          cid,
          {
            ...meta,
            budgetCap: Math.min(500, Math.max(0, Number(meta?.budgetCap ?? 500))),
          },
        ])
      );
      this.clubProfileOverrides = loadJson(STORAGE_KEYS.CLUB_PROFILES, {});
      this.applyClubProfilesToCatalog();
      const loadedSpaces = loadJson<SpaceBookingRequest[]>(STORAGE_KEYS.SPACE_REQUESTS, []);
      this.spaceRequests = Array.isArray(loadedSpaces)
        ? loadedSpaces.filter(
            (s) => !(s.eventTitle === 'AI workshop' && s.date === '2026-12-02')
          )
        : [];
      const loadedAnnouncements = loadJson<PlatformAnnouncement[]>(STORAGE_KEYS.ANNOUNCEMENTS, INITIAL_ANNOUNCEMENTS);
      this.announcements = Array.isArray(loadedAnnouncements)
        ? loadedAnnouncements.filter(
            (a) => a.id !== 'ann-initial-1' && a.title !== 'Spring Event & SAF Budget Request Deadlines'
          )
        : INITIAL_ANNOUNCEMENTS;
      this.questions = loadJson(STORAGE_KEYS.QUESTIONS, []);
      const loadedBlogs = loadJson(STORAGE_KEYS.BLOG_POSTS, INITIAL_BLOG_POSTS);
      this.blogPosts = Array.isArray(loadedBlogs)
        ? loadedBlogs.filter(
            (p) => p.id !== 'blog-ai-1' && p.title !== 'Welcome to the AI Club Build Semester'
          )
        : INITIAL_BLOG_POSTS;
      const loadedThreads = loadJson<ForumThread[]>(STORAGE_KEYS.FORUM_THREADS, INITIAL_FORUM_THREADS);
      this.forumThreads = Array.isArray(loadedThreads)
        ? loadedThreads.filter(
            (t) =>
              t.id !== 'thread-ai-1' &&
              t.title !== 'Workshop Topic Vote: What should we build in December?' &&
              !(t.title === 'AI workshop' && t.authorName === 'Club Executive Leader')
          )
        : INITIAL_FORUM_THREADS;
      this.clubResources = loadJson(STORAGE_KEYS.CLUB_RESOURCES, []);
      this.eventRsvps = loadJson(STORAGE_KEYS.EVENT_RSVPS, []);
      this.broadcasts = loadJson(STORAGE_KEYS.BROADCASTS, []);
    } catch (e) {
      console.warn('Failed to load ecosystem data from localStorage', e);
    }
  }

  private applyClubProfilesToCatalog() {
    Object.entries(this.clubProfileOverrides).forEach(([clubId, patch]) => {
      const club = CLUBS_DATA.find((c) => c.clubId === clubId);
      if (!club) return;
      if (patch.name !== undefined) club.name = patch.name;
      if (patch.category !== undefined) club.category = patch.category;
      if (patch.description !== undefined) club.description = patch.description;
      if (patch.contactEmail !== undefined) club.contactEmail = patch.contactEmail;
      if (patch.whoItWelcomes !== undefined) club.whoItWelcomes = patch.whoItWelcomes;
    });
  }

  private applyCustomClubsToCatalog() {
    this.customClubs.forEach((club) => {
      const idx = CLUBS_DATA.findIndex((c) => c.clubId === club.clubId);
      if (idx === -1) {
        CLUBS_DATA.push(club);
      } else {
        CLUBS_DATA[idx] = club;
      }
    });
  }

  private formatSocialUrl(platform: 'whatsapp' | 'instagram' | 'website' | 'facebook' | 'linkedin', input: string): string {
    const trimmed = input.trim();
    if (!trimmed) return '';
    if (platform === 'whatsapp') {
      if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
      if (trimmed.startsWith('chat.whatsapp.com/')) return `https://${trimmed}`;
      return `https://${trimmed}`;
    }
    if (platform === 'instagram') {
      if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
      const cleanHandle = trimmed.replace(/^@/, '').replace(/\/$/, '');
      if (cleanHandle.includes('instagram.com/')) return `https://${cleanHandle}`;
      return `https://www.instagram.com/${cleanHandle}/`;
    }
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
    return `https://${trimmed}`;
  }

  private applyClubSocialsToCatalog() {
    Object.entries(this.clubSocials).forEach(([clubId, socials]) => {
      const club = CLUBS_DATA.find((c) => c.clubId === clubId);
      if (!club) return;

      let updatedChannels: ClubChannel[] = club.channels ? [...club.channels] : [];

      // WhatsApp
      if (socials.whatsapp !== undefined) {
        updatedChannels = updatedChannels.filter((ch) => ch.platform !== 'whatsapp');
        const formatted = this.formatSocialUrl('whatsapp', socials.whatsapp);
        if (formatted) {
          updatedChannels.push({
            platform: 'whatsapp',
            actionLabel: 'Join WhatsApp',
            url: formatted,
            badge: 'Verified Official Link',
            description: 'Official club community chat for meeting alerts and peer collaboration.',
          });
        }
      }

      // Instagram
      if (socials.instagram !== undefined) {
        updatedChannels = updatedChannels.filter((ch) => ch.platform !== 'instagram');
        const formatted = this.formatSocialUrl('instagram', socials.instagram);
        if (formatted) {
          updatedChannels.push({
            platform: 'instagram',
            actionLabel: 'Follow on Instagram',
            url: formatted,
            badge: 'Verified Official Link',
            description: 'Official club Instagram profile for watch parties and event announcements.',
          });
        }
      }

      // Website
      if (socials.website !== undefined) {
        updatedChannels = updatedChannels.filter((ch) => ch.platform !== 'website');
        const formatted = this.formatSocialUrl('website', socials.website);
        if (formatted) {
          updatedChannels.push({
            platform: 'website',
            actionLabel: 'Visit Official Website',
            url: formatted,
            badge: 'Verified Official Link',
            description: 'Official club website or OpenLab student community portal.',
          });
        }
      }

      // Facebook (optional custom link added by officer/admin)
      if (socials.facebook !== undefined) {
        updatedChannels = updatedChannels.filter((ch) => ch.platform !== 'facebook');
        const formatted = this.formatSocialUrl('facebook', socials.facebook);
        if (formatted) {
          updatedChannels.push({
            platform: 'facebook',
            actionLabel: 'Follow on Facebook',
            url: formatted,
            badge: 'Verified Official Link',
            description: 'Official club Facebook page for community updates.',
          });
        }
      }

      // LinkedIn (optional custom link added by officer/admin)
      if (socials.linkedin !== undefined) {
        updatedChannels = updatedChannels.filter((ch) => ch.platform !== 'linkedin');
        const formatted = this.formatSocialUrl('linkedin', socials.linkedin);
        if (formatted) {
          updatedChannels.push({
            platform: 'linkedin',
            actionLabel: 'Connect on LinkedIn',
            url: formatted,
            badge: 'Verified Official Link',
            description: 'Official club LinkedIn community page.',
          });
        }
      }

      club.channels = updatedChannels;
    });
  }

  private saveToStorage() {
    if (verifiedPortal) { this.notify(); return; }
    if (typeof window === 'undefined') return;
    try {
      if (!verifiedPortal && this.currentUser) {
        localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(this.currentUser));
      } else {
        localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
      }
      localStorage.setItem(STORAGE_KEYS.MEMBERS, JSON.stringify(this.members));
      localStorage.setItem(STORAGE_KEYS.JOIN_REQUESTS, JSON.stringify(this.joinRequests));
      localStorage.setItem(STORAGE_KEYS.BUDGET_REQUESTS, JSON.stringify(this.budgetRequests));
      localStorage.setItem(STORAGE_KEYS.COLLAB_REQUESTS, JSON.stringify(this.collabRequests));
      localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(this.tasks));
      localStorage.setItem(STORAGE_KEYS.EXECUTIVE_OFFICERS, JSON.stringify(this.executiveOfficers));
      localStorage.setItem(STORAGE_KEYS.CLUB_SOCIALS, JSON.stringify(this.clubSocials));
      localStorage.setItem(STORAGE_KEYS.CUSTOM_CLUBS, JSON.stringify(this.customClubs));
      localStorage.setItem(STORAGE_KEYS.CLUB_GOVERNANCE, JSON.stringify(this.clubGovernance));
      localStorage.setItem(STORAGE_KEYS.CLUB_PROFILES, JSON.stringify(this.clubProfileOverrides));
      localStorage.setItem(STORAGE_KEYS.SPACE_REQUESTS, JSON.stringify(this.spaceRequests));
      localStorage.setItem(STORAGE_KEYS.ANNOUNCEMENTS, JSON.stringify(this.announcements));
      localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(this.questions));
      localStorage.setItem(STORAGE_KEYS.BLOG_POSTS, JSON.stringify(this.blogPosts));
      localStorage.setItem(STORAGE_KEYS.FORUM_THREADS, JSON.stringify(this.forumThreads));
      localStorage.setItem(STORAGE_KEYS.CLUB_RESOURCES, JSON.stringify(this.clubResources));
      localStorage.setItem(STORAGE_KEYS.EVENT_RSVPS, JSON.stringify(this.eventRsvps));
      localStorage.setItem(STORAGE_KEYS.BROADCASTS, JSON.stringify(this.broadcasts));
    } catch (e) {
      console.warn('Failed to save ecosystem data to localStorage', e);
    }
    this.notify();
  }

  private notify() {
    this.listeners.forEach((listener) => {
      try {
        listener();
      } catch (err) {
        console.error(err);
      }
    });
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  // Auth & Session
  public getCurrentUser(): EcosystemUser | null {
    return this.currentUser;
  }

  public getRoleLayer(): UserRoleLayer {
    return this.currentUser?.roleLayer ?? 'GUEST';
  }

  public setCurrentUser(user: EcosystemUser | null) {
    const changed = this.currentUser?.userId !== user?.userId || this.currentUser?.roleLayer !== user?.roleLayer
      || JSON.stringify(this.currentUser?.associatedClubIds) !== JSON.stringify(user?.associatedClubIds);
    if (verifiedPortal && changed) this.clearSessionData();
    this.currentUser = user;
    if (changed) void this.refreshHub();
    this.saveToStorage();
    if (verifiedPortal && changed && user) void this.initSupabaseSync();
  }

  public logout() {
    if (demoRole) {
      window.location.replace('./#cuny-login');
      return;
    }
    if (verifiedPortal) void getSupabaseClient()?.auth.signOut({ scope: 'local' });
    this.setCurrentUser(null);
  }

  // ==============================================================================
  // EXECUTIVE OFFICERS & ACCESS CONTROL (Graduation & Handover Management)
  // ==============================================================================
  public getExecutiveOfficers(): ExecutiveOfficerRecord[] {
    return [...this.executiveOfficers];
  }

  public getActiveExecutiveOfficers(): ExecutiveOfficerRecord[] {
    return this.executiveOfficers.filter((o) => o.status === 'Active');
  }

  public addExecutiveOfficer(
    officer: Omit<ExecutiveOfficerRecord, 'id' | 'addedAt' | 'status'>
  ): ExecutiveOfficerRecord {
    const newOfficer: ExecutiveOfficerRecord = {
      ...officer,
      id: `exec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'Active',
      addedAt: new Date().toISOString(),
    };
    this.executiveOfficers = [newOfficer, ...this.executiveOfficers];
    this.saveToStorage();
    return newOfficer;
  }

  public removeExecutiveOfficer(officerId: string): boolean {
    const idx = this.executiveOfficers.findIndex((o) => o.id === officerId);
    if (idx === -1) return false;
    this.executiveOfficers[idx] = {
      ...this.executiveOfficers[idx],
      status: 'Graduated',
      graduatedAt: new Date().toISOString(),
    };
    this.saveToStorage();
    return true;
  }

  public deleteExecutiveOfficer(officerId: string): boolean {
    const before = this.executiveOfficers.length;
    this.executiveOfficers = this.executiveOfficers.filter((o) => o.id !== officerId);
    if (this.executiveOfficers.length === before) return false;
    this.saveToStorage();
    return true;
  }

  public replaceExecutiveOfficer(
    outgoingOfficerId: string,
    incoming: { name: string; email: string; title: string; departmentOrMajor?: string }
  ): { success: boolean; newOfficer?: ExecutiveOfficerRecord } {
    const outgoing = this.executiveOfficers.find((o) => o.id === outgoingOfficerId);
    if (!outgoing) return { success: false };

    // 1. Mark outgoing officer as Graduated (revokes executive access)
    this.removeExecutiveOfficer(outgoingOfficerId);

    // 2. Authorize newly elected incoming officer with active access
    const newOfficer = this.addExecutiveOfficer({
      name: incoming.name.trim(),
      email: incoming.email.trim().toLowerCase(),
      title: incoming.title.trim() || outgoing.title,
      departmentOrMajor: incoming.departmentOrMajor || outgoing.departmentOrMajor || 'CUNY SPS Student',
      roleLayer: outgoing.roleLayer,
      associatedClubId: outgoing.associatedClubId,
      associatedClubName: outgoing.associatedClubName,
    });

    return { success: true, newOfficer };
  }

  public isEmailAuthorizedForExecutive(email: string): boolean {
    if (!email) return false;
    const normalized = email.trim().toLowerCase();
    const stripDigits = (s: string) => s.replace(/\d+$/, '');
    const active = this.getActiveExecutiveOfficers();
    return active.some((o) => {
      const oEmail = o.email.trim().toLowerCase();
      if (oEmail === normalized) return true;
      if (normalized.includes('@') && oEmail.includes('@')) {
        const normUser = normalized.split('@')[0];
        const oUser = oEmail.split('@')[0];
        if (normUser === oUser) return true;
        return stripDigits(normUser) === stripDigits(oUser);
      }
      return false;
    });
  }

  public findPersonasByEmail(email: string): EcosystemUser[] {
    return findPersonasByEmail(email);
  }

  // Export Executive Roster Data (matches exact Executive Roster Table columns; Actions added automatically in UI)
  public exportExecutiveOfficersCsv(clubFilter?: string): string {
    const records = this.executiveOfficers.filter((exec) => {
      if (!clubFilter || clubFilter === 'all') return true;
      if (clubFilter === 'admin') return exec.roleLayer === 'ADMIN';
      return exec.associatedClubId === clubFilter;
    });
    const headers = ['Executive Officer', 'Official CUNY Email', 'Charter / Organization', 'Access Role', 'Status'];
    const rows = records.map((o) => [
      `"${o.name.replace(/"/g, '""')}"`,
      o.email,
      `"${(o.associatedClubName || (o.roleLayer === 'ADMIN' ? 'Student Association / Platform' : 'Independent')).replace(/"/g, '""')}"`,
      `"${o.roleLayer === 'ADMIN' ? 'Level 3 Admin' : 'Level 2 Leader'}"`,
      o.status === 'Active' ? 'Active' : 'Graduated',
    ]);
    return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
  }

  public importExecutiveOfficersCsv(
    defaultClubId: string,
    rawInput: string
  ): { added: number; skipped: number; invalid: string[]; error?: string } {
    const fallbackClub = CLUBS_DATA.find((c) => c.clubId === defaultClubId) || CLUBS_DATA[0];
    if (!rawInput.trim()) {
      return { added: 0, skipped: 0, invalid: [] };
    }

    if (!rawInput.includes('@')) {
      return {
        added: 0,
        skipped: 0,
        invalid: [],
        error:
          'No email addresses were found in this file. Please upload an executive roster CSV containing an Official CUNY Email column (@login.cuny.edu or @sps.cuny.edu).',
      };
    }

    let added = 0;
    let skipped = 0;
    const invalid: string[] = [];

    const cleanedRaw = rawInput.replace(/^\uFEFF/, '');
    const lines = cleanedRaw
      .split(/\r\n|\r|\n/)
      .flatMap((line) => (line.includes(';') && !line.includes(',') ? line.split(';') : [line]))
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      return { added: 0, skipped: 0, invalid: [] };
    }

    let startIndex = 0;
    let firstNameIdx = -1;
    let lastNameIdx = -1;
    let nameIdx = -1;
    let emailColIdx = -1;
    let charterColIdx = -1;
    let roleColIdx = -1;
    let statusColIdx = -1;

    const firstCols = this.splitCsvRow(lines[0]);
    if (firstCols.length > 1 && !lines[0].includes('@')) {
      startIndex = 1;
      firstCols.forEach((h, idx) => {
        const low = h.toLowerCase();
        if (emailColIdx === -1 && (low.includes('email') || low.includes('mail'))) emailColIdx = idx;
        else if (charterColIdx === -1 && (low.includes('charter') || low.includes('organization') || low.includes('club'))) charterColIdx = idx;
        else if (roleColIdx === -1 && (low.includes('access') || low.includes('role') || low.includes('level') || low.includes('title') || low.includes('position'))) roleColIdx = idx;
        else if (statusColIdx === -1 && low.includes('status')) statusColIdx = idx;
        else if (firstNameIdx === -1 && low.includes('first')) firstNameIdx = idx;
        else if (lastNameIdx === -1 && low.includes('last')) lastNameIdx = idx;
        else if (nameIdx === -1 && (low.includes('executive') || low.includes('officer') || low.includes('name'))) nameIdx = idx;
      });
    }

    for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i];
      const cols = this.splitCsvRow(line);
      if (cols.length === 0) continue;

      if (/^(executive\s*officer|full\s*name|first\s*name|official\s*cuny\s*email|email)/i.test(line) && !line.includes('@')) {
        continue;
      }

      // Support comma-separated email-only lists
      const allAreEmails = cols.length > 1 && cols.every((c) => !c || c.includes('@'));
      if (allAreEmails) {
        for (const em of cols.filter(Boolean)) {
          const cleanEm = em.trim().toLowerCase();
          if (!isCunyEmailAddress(cleanEm)) {
            invalid.push(em);
            continue;
          }
          const exists = this.executiveOfficers.some(
            (o) => o.status === 'Active' && o.email.toLowerCase() === cleanEm && o.associatedClubId === fallbackClub.clubId
          );
          if (exists) {
            skipped++;
            continue;
          }
          const derived =
            cleanEm
              .split('@')[0]
              .replace(/\d+$/, '')
              .split(/[._-]/)
              .filter(Boolean)
              .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
              .join(' ') || 'Club Executive';
          this.addExecutiveOfficer({
            name: derived,
            email: cleanEm,
            roleLayer: 'LEADER',
            title: `${fallbackClub.shortCode} Club Leader`,
            departmentOrMajor: 'CUNY SPS Student',
            associatedClubId: fallbackClub.clubId,
            associatedClubName: fallbackClub.name,
          });
          this.addClubMember({
            clubId: fallbackClub.clubId,
            name: derived,
            email: cleanEm,
            role: 'President / Co-Chair',
          });
          added++;
        }
        continue;
      }

      const detectedEmailIdx =
        emailColIdx >= 0 && cols[emailColIdx]?.includes('@')
          ? emailColIdx
          : cols.findIndex((c) => c.includes('@'));

      if (detectedEmailIdx === -1) {
        if (cols.some(Boolean)) invalid.push(cols[0]);
        continue;
      }

      const rawEmail = cols[detectedEmailIdx];
      const cleanEmail = rawEmail.trim().toLowerCase();
      if (!isCunyEmailAddress(cleanEmail)) {
        invalid.push(rawEmail);
        continue;
      }

      let name = '';
      if (firstNameIdx >= 0 || lastNameIdx >= 0) {
        name = [cols[firstNameIdx] || '', cols[lastNameIdx] || ''].filter(Boolean).join(' ').trim();
      } else if (nameIdx >= 0 && nameIdx !== detectedEmailIdx) {
        name = (cols[nameIdx] || '').trim();
      } else {
        name = (detectedEmailIdx > 0 ? cols[0] : cols[1] && !cols[1].includes('@') ? cols[1] : '').trim();
      }
      if (!name) {
        name =
          cleanEmail
            .split('@')[0]
            .replace(/\d+$/, '')
            .split(/[._-]/)
            .filter(Boolean)
            .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
            .join(' ') || 'Club Executive';
      }

      const rawCharter = charterColIdx >= 0 ? (cols[charterColIdx] || '').trim() : '';
      const rawRole = roleColIdx >= 0 ? (cols[roleColIdx] || '').trim() : '';
      const rawStatus = statusColIdx >= 0 ? (cols[statusColIdx] || '').trim().toLowerCase() : '';

      const isPlatformAdmin =
        /\b(level\s*3|admin|administrator)\b/i.test(rawRole) ||
        (!rawRole && /student\s*association|platform/i.test(rawCharter));

      const roleLayer: 'LEADER' | 'ADMIN' = isPlatformAdmin ? 'ADMIN' : 'LEADER';
      const resolvedStatus: 'Active' | 'Graduated' =
        /graduat|revok|inactive/i.test(rawStatus) ? 'Graduated' : 'Active';

      let rowClub = fallbackClub;
      if (rawCharter && roleLayer === 'LEADER') {
        const lowCharter = rawCharter.toLowerCase();
        const matched = CLUBS_DATA.find(
          (c) =>
            c.clubId.toLowerCase() === lowCharter ||
            c.name.toLowerCase() === lowCharter ||
            c.shortCode.toLowerCase() === lowCharter ||
            c.name.toLowerCase().includes(lowCharter) ||
            lowCharter.includes(c.name.toLowerCase())
        );
        if (matched) rowClub = matched;
      }

      const resolvedTitle =
        roleLayer === 'ADMIN'
          ? !rawRole || /level\s*3|^admin$/i.test(rawRole)
            ? 'Student Association Platform Admin'
            : rawRole
          : !rawRole || /level\s*2|^leader$/i.test(rawRole)
          ? `${rowClub.shortCode} Club Leader`
          : rawRole;

      const existingIdx = this.executiveOfficers.findIndex(
        (o) =>
          o.email.trim().toLowerCase() === cleanEmail &&
          (roleLayer === 'ADMIN' ? o.roleLayer === 'ADMIN' : o.associatedClubId === rowClub.clubId)
      );

      if (existingIdx >= 0) {
        const existing = this.executiveOfficers[existingIdx];
        if (existing.status === resolvedStatus) {
          if (rawRole && !/level\s*[23]/i.test(rawRole)) {
            this.executiveOfficers[existingIdx] = { ...existing, title: resolvedTitle, name: name || existing.name };
            this.saveToStorage();
          }
          skipped++;
          continue;
        }
        this.executiveOfficers[existingIdx] = {
          ...existing,
          name: name || existing.name,
          title: resolvedTitle,
          status: resolvedStatus,
          graduatedAt: resolvedStatus === 'Graduated' ? new Date().toISOString() : undefined,
        };
        this.saveToStorage();
        added++;
        continue;
      }

      const newOfficer: ExecutiveOfficerRecord = {
        id: `exec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        email: cleanEmail,
        roleLayer,
        title: resolvedTitle,
        departmentOrMajor: roleLayer === 'ADMIN' ? 'Student Association Executive Board' : 'CUNY SPS Student',
        ...(roleLayer === 'LEADER'
          ? { associatedClubId: rowClub.clubId, associatedClubName: rowClub.name }
          : {}),
        status: resolvedStatus,
        addedAt: new Date().toISOString(),
        ...(resolvedStatus === 'Graduated' ? { graduatedAt: new Date().toISOString() } : {}),
      };

      this.executiveOfficers = [newOfficer, ...this.executiveOfficers];
      this.saveToStorage();

      if (roleLayer === 'LEADER' && resolvedStatus === 'Active') {
        this.addClubMember({
          clubId: rowClub.clubId,
          name,
          email: cleanEmail,
          role: this.classifyCsvRosterRole(resolvedTitle).membershipRole,
        });
      }

      added++;
    }

    return { added, skipped, invalid };
  }

  // Fetch a roster only while its authorized screen is open. RLS enforces row scope.
  public openRoster(clubId?: string) {
    const user = this.currentUser;
    if (!verifiedPortal || !user || !(user.isPlatformAdmin || (clubId && user.roleLayer === 'LEADER' && user.associatedClubIds?.includes(clubId)))) return;
    const version = this.sessionVersion;
    let closed = false;
    void fetchMembersFromSupabase(clubId).then(rows => {
      if (closed || version !== this.sessionVersion) return;
      this.members = rows ?? [];
      this.notify();
    });
    return () => {
      closed = true;
      if (version === this.sessionVersion) { this.members = []; this.notify(); }
    };
  }

  // Members & Rosters
  public getMembers(clubId?: string): ClubMemberRecord[] {
    if (clubId) {
      return this.members.filter((m) => m.clubId === clubId);
    }
    return this.members;
  }

  public getClubMembershipCounts(): Record<string, number> {
    const counts: Record<string, number> = {};
    this.members.forEach((m) => {
      counts[m.clubId] = (counts[m.clubId] || 0) + 1;
    });
    return counts;
  }

  public getActiveMemberRecordsByEmail(email: string): ClubMemberRecord[] {
    if (!email) return [];
    const normalized = email.trim().toLowerCase();
    return this.members.filter(
      (m) => m.status === 'Active' && m.email.trim().toLowerCase() === normalized
    );
  }

  public isEmailAuthorizedForMember(email: string): boolean {
    return this.getActiveMemberRecordsByEmail(email).length > 0;
  }

  public addClubMember(data: {
    clubId: string;
    name: string;
    email: string;
    major?: string;
    role?: ClubMemberRecord['role'];
  }): { success: boolean; member?: ClubMemberRecord; error?: string } {
    const cleanEmail = data.email.trim().toLowerCase();
    if (!isCunyEmailAddress(cleanEmail)) {
      return { success: false, error: `Invalid CUNY email: ${cleanEmail}` };
    }
    const club = CLUBS_DATA.find((c) => c.clubId === data.clubId);
    if (!club) {
      return { success: false, error: 'Selected club not found.' };
    }
    const existing = this.members.find(
      (m) => m.clubId === data.clubId && m.email.trim().toLowerCase() === cleanEmail
    );
    if (existing) {
      if (existing.status !== 'Active') {
        const reactivated: ClubMemberRecord = {
          ...existing,
          name: data.name.trim() || existing.name,
          major: data.major?.trim() || existing.major,
          role: data.role || existing.role,
          status: 'Active',
        };
        this.members = this.members.map((m) => (m.memberId === existing.memberId ? reactivated : m));
        this.saveToStorage();
        if (isSupabaseConfigured) upsertMemberToSupabase(reactivated);
        return { success: true, member: reactivated };
      }
      return { success: false, error: `${cleanEmail} is already active in ${club.name}.` };
    }

    const derivedName =
      data.name.trim() ||
      cleanEmail
        .split('@')[0]
        .replace(/\d+$/, '')
        .split(/[._-]/)
        .filter(Boolean)
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(' ');

    const newMember: ClubMemberRecord = {
      memberId: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      clubId: club.clubId,
      clubName: club.name,
      name: derivedName || 'CUNY SPS Student',
      email: cleanEmail,
      major: data.major?.trim() || 'CUNY SPS Student',
      role: data.role || 'Active Member',
      joinedDate: new Date().toISOString().split('T')[0],
      status: 'Active',
    };

    this.members = [newMember, ...this.members];
    this.saveToStorage();
    if (isSupabaseConfigured) {
      upsertMemberToSupabase(newMember);
    }
    return { success: true, member: newMember };
  }

  private splitCsvRow(line: string): string[] {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  }

  private classifyCsvRosterRole(rawRole: string): {
    roleLabel: string;
    membershipRole: ClubMemberRecord['role'];
    clearance: 'MEMBER' | 'LEADER' | 'ADMIN';
  } {
    const trimmed = (rawRole || '').trim();
    if (!trimmed) return { roleLabel: 'Member', membershipRole: 'Member', clearance: 'MEMBER' };
    const low = trimmed.toLowerCase();
    if (low === 'member' || low === 'active member' || low === 'student' || low === 'student member') {
      return { roleLabel: trimmed, membershipRole: 'Member', clearance: 'MEMBER' };
    }
    if (low === 'admin' || low === 'administrator' || low === 'platform admin' || low === 'sa admin') {
      return { roleLabel: trimmed, membershipRole: 'Active Member', clearance: 'ADMIN' };
    }
    const membershipRole: ClubMemberRecord['role'] = /\b(faculty|advisor)\b/i.test(low)
      ? 'Faculty Advisor'
      : /\b(vice\s*president|vp)\b/i.test(low)
        ? 'Vice President'
        : /\b(treasurer)\b/i.test(low)
          ? 'Treasurer'
          : /\b(secretary)\b/i.test(low)
            ? 'Secretary'
            : /\b(leader|president|chair|founder)\b/i.test(low)
              ? 'President / Co-Chair'
              : /\b(social|media|marketing|communications?|content)\b/i.test(low)
                ? 'Social Media Lead'
                : 'Active Member';
    if (
      /\b(leader|president|vice\s*president|vp|secretary|treasurer|officer|chair|co-chair|coordinator|lead|executive|director|board|captain|founder)\b/i.test(
        low
      )
    ) {
      return { roleLabel: trimmed, membershipRole, clearance: 'LEADER' };
    }
    return { roleLabel: trimmed, membershipRole, clearance: 'MEMBER' };
  }

  public importClubMembersCsv(
    clubId: string,
    rawInput: string
  ): { added: number; skipped: number; invalid: string[]; leadersAssigned?: number; error?: string } {
    const club = CLUBS_DATA.find((c) => c.clubId === clubId);
    if (!club || !rawInput.trim()) {
      return { added: 0, skipped: 0, invalid: [], leadersAssigned: 0 };
    }

    let added = 0;
    let skipped = 0;
    let leadersAssigned = 0;
    const invalid: string[] = [];

    const cleanedRaw = rawInput.replace(/^\uFEFF/, '');
    const rawLines = cleanedRaw
      .split(/\r\n|\r|\n/)
      .flatMap((line) => (line.includes(';') && !line.includes(',') ? line.split(';') : [line]))
      .map((l) => l.trim())
      .filter(Boolean);
    const lines = rawLines;

    if (lines.length === 0) {
      return { added: 0, skipped: 0, invalid: [] };
    }

    // If multi-column CSV without a single '@' anywhere, fail fast with a clear explanation
    if (!rawInput.includes('@')) {
      return {
        added: 0,
        skipped: 0,
        invalid: [],
        error:
          'No email addresses were found in this file. Please upload a student roster CSV containing a CUNY Email column (@login.cuny.edu or @stu-mail.sps.cuny.edu).',
      };
    }

    let startIndex = 0;
    let firstNameIdx = -1;
    let lastNameIdx = -1;
    let nameIdx = -1;
    let emailColIdx = -1;
    let roleColIdx = -1;
    let majorColIdx = -1;
    let statusColIdx = -1;
    let clubNameColIdx = -1;

    const firstCols = this.splitCsvRow(lines[0]);
    if (firstCols.length > 1 && !lines[0].includes('@')) {
      startIndex = 1;
      firstCols.forEach((h, idx) => {
        const low = h.toLowerCase();
        if (emailColIdx === -1 && (low.includes('email') || low.includes('mail'))) emailColIdx = idx;
        else if (roleColIdx === -1 && (low.includes('role') || low.includes('position') || low.includes('title') || low.includes('access'))) roleColIdx = idx;
        else if (clubNameColIdx === -1 && low.includes('club')) clubNameColIdx = idx;
        else if (statusColIdx === -1 && low === 'status') statusColIdx = idx;
        else if (firstNameIdx === -1 && low.includes('first')) firstNameIdx = idx;
        else if (lastNameIdx === -1 && low.includes('last')) lastNameIdx = idx;
        else if (nameIdx === -1 && (low.includes('name') || low.includes('student'))) nameIdx = idx;
        else if (majorColIdx === -1 && (low.includes('major') || low.includes('program') || low.includes('degree'))) majorColIdx = idx;
      });
    }

    for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i];
      const cols = this.splitCsvRow(line);
      if (cols.length === 0) continue;

      // Skip secondary header lines cleanly
      if (/^(full\s*name|first\s*name|email|student)/i.test(line) && !line.includes('@')) continue;

      // Support comma-separated email-only lists (e.g. "a@login.cuny.edu, b@stu-mail.sps.cuny.edu")
      const allAreEmails = cols.length > 1 && cols.every((c) => !c || c.includes('@'));
      if (allAreEmails) {
        for (const em of cols.filter(Boolean)) {
          const res = this.addClubMember({ clubId, name: '', email: em });
          if (res.success) added++;
          else if (res.error?.includes('already active')) skipped++;
          else invalid.push(em);
        }
        continue;
      }

      const detectedEmailIdx =
        emailColIdx >= 0 && cols[emailColIdx]?.includes('@')
          ? emailColIdx
          : cols.findIndex((c) => c.includes('@'));

      if (detectedEmailIdx === -1) {
        if (cols.some(Boolean)) invalid.push(cols[0]);
        continue;
      }

      const email = cols[detectedEmailIdx];
      let name = '';
      if (firstNameIdx >= 0 || lastNameIdx >= 0) {
        name = [cols[firstNameIdx] || '', cols[lastNameIdx] || ''].filter(Boolean).join(' ').trim();
      } else if (nameIdx >= 0 && nameIdx !== detectedEmailIdx) {
        name = cols[nameIdx] || '';
      } else {
        name = detectedEmailIdx > 0 ? cols[0] : (cols[1] && !cols[1].includes('@') ? cols[1] : '');
      }

      let rawRole = roleColIdx >= 0 ? cols[roleColIdx] || '' : '';
      let detectedInlineRoleIdx = -1;
      if (roleColIdx === -1 && startIndex === 0) {
        detectedInlineRoleIdx = cols.findIndex((c, idx) => {
          if (idx === detectedEmailIdx || c === name || !c) return false;
          const low = c.trim().toLowerCase();
          return (
            low === 'member' ||
            low === 'active member' ||
            low === 'admin' ||
            low === 'administrator' ||
            /\b(leader|president|vice\s*president|vp|secretary|treasurer|officer|chair|co-chair|coordinator|executive|director)\b/i.test(low)
          );
        });
        if (detectedInlineRoleIdx >= 0) {
          rawRole = cols[detectedInlineRoleIdx];
        }
      }

      const roleInfo = this.classifyCsvRosterRole(rawRole);

      const major =
        majorColIdx >= 0
          ? cols[majorColIdx] || ''
          : startIndex === 0
          ? cols.find(
              (c, idx) =>
                idx !== detectedEmailIdx &&
                idx !== detectedInlineRoleIdx &&
                idx !== statusColIdx &&
                idx !== clubNameColIdx &&
                c !== name &&
                c.length > 1
            ) || ''
          : '';

      const rawClubCol = clubNameColIdx >= 0 ? (cols[clubNameColIdx] || '').trim() : '';
      let rowClub = club;
      if (rawClubCol) {
        const lowClub = rawClubCol.toLowerCase();
        const matchedClub = CLUBS_DATA.find(
          (c) =>
            c.clubId.toLowerCase() === lowClub ||
            c.name.toLowerCase() === lowClub ||
            c.shortCode.toLowerCase() === lowClub ||
            c.name.toLowerCase().includes(lowClub) ||
            lowClub.includes(c.name.toLowerCase())
        );
        if (matchedClub) rowClub = matchedClub;
      }

      const rawStatus = statusColIdx >= 0 ? (cols[statusColIdx] || '').trim().toLowerCase() : '';
      const resolvedStatus: 'Active' | 'Inactive' = rawStatus === 'inactive' ? 'Inactive' : 'Active';

      const res = this.addClubMember({
        clubId: rowClub.clubId,
        name,
        email,
        major,
        role: roleInfo.membershipRole,
      });
      const cleanEmail = email.trim().toLowerCase();
      let rowAccepted = false;

      if (res.success) {
        if (resolvedStatus === 'Inactive' && res.member) {
          this.members = this.members.map((m) =>
            m.memberId === res.member!.memberId ? { ...m, status: 'Inactive' } : m
          );
          this.saveToStorage();
        }
        added++;
        rowAccepted = true;
      } else if (res.error?.includes('already active')) {
        // If already on roster and CSV provides an updated role or status, update in-place
        if (rawRole.trim() || rawStatus) {
          this.members = this.members.map((m) =>
            m.clubId === rowClub.clubId && m.email.toLowerCase() === cleanEmail
              ? {
                  ...m,
                  role: rawRole.trim() ? roleInfo.membershipRole : m.role,
                  major: major.trim() || m.major,
                  status: rawStatus ? resolvedStatus : m.status,
                }
              : m
          );
          this.saveToStorage();
        }
        skipped++;
        rowAccepted = true;
      } else {
        invalid.push(email);
      }

      // Automatically provision Club Leader or Admin portal access when Role Designation specifies Leader/Officer/Admin
      if (rowAccepted && resolvedStatus === 'Active' && (roleInfo.clearance === 'LEADER' || roleInfo.clearance === 'ADMIN')) {
        const alreadyExec = this.executiveOfficers.some(
          (o) =>
            o.status === 'Active' &&
            o.email.trim().toLowerCase() === cleanEmail &&
            (roleInfo.clearance === 'ADMIN'
              ? o.roleLayer === 'ADMIN'
              : o.associatedClubId === rowClub.clubId)
        );
        if (!alreadyExec) {
          const resolvedName =
            res.member?.name ||
            this.members.find((m) => m.clubId === rowClub.clubId && m.email.toLowerCase() === cleanEmail)?.name ||
            name.trim() ||
            'CUNY SPS Officer';
          this.addExecutiveOfficer({
            name: resolvedName,
            email: cleanEmail,
            roleLayer: roleInfo.clearance,
            title:
              roleInfo.roleLabel.toLowerCase() === 'leader'
                ? `${rowClub.shortCode} Club Leader`
                : roleInfo.roleLabel,
            departmentOrMajor: major.trim() || 'CUNY SPS Student',
            ...(roleInfo.clearance === 'LEADER'
              ? { associatedClubId: rowClub.clubId, associatedClubName: rowClub.name }
              : {}),
          });
          leadersAssigned++;
        }
      }
    }

    return { added, skipped, invalid, leadersAssigned };
  }

  public removeClubMember(memberId: string): boolean {
    const before = this.members.length;
    this.members = this.members.filter((m) => m.memberId !== memberId);
    if (this.members.length === before) return false;
    this.saveToStorage();
    return true;
  }

  // Student -> Club Join Requests
  public getJoinRequests(clubId?: string): JoinClubRequest[] {
    if (clubId) {
      return this.joinRequests.filter((r) => r.clubId === clubId);
    }
    return this.joinRequests;
  }

  public async submitJoinRequest(req: Omit<JoinClubRequest, 'id' | 'submittedAt' | 'status' | 'reviewedBy' | 'reviewedAt'>) {
    if (this.currentUser && this.currentUser.email.trim().toLowerCase() !== req.studentEmail.trim().toLowerCase()) return false;
    const newReq: JoinClubRequest = {
      ...req,
      id: `req-join-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      submittedAt: new Date().toISOString(),
      status: 'Pending',
    };
    const version = this.sessionVersion;
    if (isSupabaseConfigured) {
      if (!(await insertJoinRequest(newReq, Boolean(this.currentUser)))) return false;
      if (version !== this.sessionVersion || !this.currentUser) return true;
    } else if (verifiedPortal) return false;
    this.joinRequests = [newReq, ...this.joinRequests.filter(r => r.id !== newReq.id)];
    this.saveToStorage();
    return true;
  }

  public async reviewJoinRequest(id: string, status: 'Approved' | 'Rejected', reviewerName: string) {
    const pending = this.joinRequests.find(r => r.id === id && r.status === 'Pending');
    if (!pending) return false;
    if (isSupabaseConfigured) {
      const saved = await decideJoinRequest(id, pending.clubId, status);
      await this.syncFromSupabase();
      return saved;
    }
    if (verifiedPortal) return false;
    // Offline demo only. Connected approvals are handled atomically in PostgreSQL.
    this.joinRequests = this.joinRequests.map((r) => {
      if (r.id === id) {
        return {
          ...r,
          status,
          reviewedBy: reviewerName,
          reviewedAt: new Date().toISOString(),
        };
      }
      return r;
    });

    // If approved, automatically add student to Club Members roster!
    if (status === 'Approved') {
      const targetReq = this.joinRequests.find((r) => r.id === id);
      if (targetReq && !this.members.some((m) => m.email.toLowerCase() === targetReq.studentEmail.toLowerCase() && m.clubId === targetReq.clubId)) {
        const newlyCreatedMember: ClubMemberRecord = {
          memberId: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          clubId: targetReq.clubId,
          clubName: targetReq.clubName,
          name: targetReq.studentName,
          email: targetReq.studentEmail,
          major: targetReq.major,
          role: 'Active Member',
          joinedDate: new Date().toISOString().split('T')[0],
          status: 'Active',
        };
        this.members = [...this.members, newlyCreatedMember];
      }
    }

    this.saveToStorage();

    return true;
  }

  // Club Leader -> Admin Budget Requests
  public getBudgetRequests(clubId?: string): BudgetRequest[] {
    if (clubId) {
      return this.budgetRequests.filter((b) => b.clubId === clubId);
    }
    return this.budgetRequests;
  }

  public submitBudgetRequest(req: Omit<BudgetRequest, 'id' | 'submittedAt' | 'status'>): BudgetRequest {
    const newReq: BudgetRequest = {
      ...req,
      id: `bgt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      submittedAt: new Date().toISOString(),
      status: 'Submitted',
    };
    this.budgetRequests = [newReq, ...this.budgetRequests];
    this.saveToStorage();
    if (isSupabaseConfigured) {
      insertBudgetRequestToSupabase(newReq);
    }
    return newReq;
  }

  public reviewBudgetRequest(
    id: string,
    status: 'Approved' | 'Rejected' | 'Under Review',
    reviewerName: string,
    adminNotes?: string,
    approvedAmount?: number
  ): { success: boolean; error?: string } {
    if (status === 'Rejected' && (!adminNotes || !adminNotes.trim())) {
      return { success: false, error: 'A feedback note is required when declining a budget request.' };
    }
    const target = this.budgetRequests.find((b) => b.id === id);
    if (!target) {
      return { success: false, error: 'Budget request not found.' };
    }

    const finalAmount =
      status === 'Approved' && typeof approvedAmount === 'number' && !Number.isNaN(approvedAmount) && approvedAmount > 0
        ? approvedAmount
        : target.amount;

    if (status === 'Approved') {
      const otherApprovedTotal = this.budgetRequests
        .filter((b) => b.clubId === target.clubId && b.id !== id && b.status === 'Approved')
        .reduce((sum, b) => sum + b.amount, 0);
      const clubCap = this.getClubGovernance(target.clubId).budgetCap;
      if (otherApprovedTotal + finalAmount > clubCap) {
        return {
          success: false,
          error: `Exceeds the $${clubCap.toFixed(2)} semester budget cap for ${target.clubName} ($${Math.max(0, clubCap - otherApprovedTotal).toFixed(2)} remaining).`,
        };
      }
    }

    let targetUpdated: BudgetRequest | undefined;
    this.budgetRequests = this.budgetRequests.map((b) => {
      if (b.id === id) {
        targetUpdated = {
          ...b,
          amount: finalAmount,
          status,
          adminDecisionNotes: adminNotes?.trim() || b.adminDecisionNotes,
          reviewedBy: reviewerName,
          reviewedAt: new Date().toISOString(),
        };
        return targetUpdated;
      }
      return b;
    });

    if (targetUpdated) {
      const totalApprovedSpent = this.budgetRequests
        .filter((b) => b.clubId === targetUpdated!.clubId && b.status === 'Approved')
        .reduce((sum, b) => sum + b.amount, 0);
      const gov = this.getClubGovernance(targetUpdated.clubId);
      this.updateClubGovernance(targetUpdated.clubId, {
        budgetCap: Math.min(500, gov.budgetCap),
        budgetSpent: totalApprovedSpent,
      });
    }

    this.saveToStorage();

    if (isSupabaseConfigured && targetUpdated) {
      updateBudgetRequestReviewInSupabase(targetUpdated);
    }
    return { success: true };
  }

  // Club Leader -> Other Clubs Collaboration Requests
  public getCollaborationRequests(clubId?: string): CollaborationRequest[] {
    if (clubId) {
      return this.collabRequests.filter(
        (c) => c.initiatingClubId === clubId || c.targetClubId === clubId
      );
    }
    return this.collabRequests;
  }

  public submitCollaborationRequest(
    req: Omit<CollaborationRequest, 'id' | 'submittedAt' | 'status'>
  ): CollaborationRequest {
    const newReq: CollaborationRequest = {
      ...req,
      id: `collab-${Date.now()}`,
      submittedAt: new Date().toISOString(),
      status: 'Pending',
    };
    this.collabRequests = [newReq, ...this.collabRequests];
    this.saveToStorage();
    if (isSupabaseConfigured) {
      insertCollabRequestToSupabase(newReq);
    }
    return newReq;
  }

  public reviewCollaborationRequest(
    id: string,
    status: 'Accepted' | 'Declined',
    responderName: string,
    responseNotes?: string
  ) {
    let targetUpdated: CollaborationRequest | undefined;

    this.collabRequests = this.collabRequests.map((c) => {
      if (c.id === id) {
        targetUpdated = {
          ...c,
          status,
          responseNotes: responseNotes ?? c.responseNotes,
          respondedBy: responderName,
          respondedAt: new Date().toISOString(),
        };
        return targetUpdated;
      }
      return c;
    });
    this.saveToStorage();

    if (isSupabaseConfigured && targetUpdated) {
      updateCollabRequestReviewInSupabase(targetUpdated);
    }
  }

  // Export Roster Data (matches exact Roster Table columns; Actions column is added automatically in UI)
  public exportMembersCsv(clubId?: string): string {
    const records = this.getMembers(clubId);
    const headers = ['Student Name', 'CUNY Email', 'Club Organization', 'Role Designation', 'Status'];
    const rows = records.map((r) => [
      `"${r.name.replace(/"/g, '""')}"`,
      r.email,
      `"${r.clubName.replace(/"/g, '""')}"`,
      `"${(r.role || 'Member').replace(/"/g, '""')}"`,
      r.status,
    ]);
    return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
  }

  public exportEmailsText(clubId?: string): string {
    const records = this.getMembers(clubId);
    return Array.from(new Set(records.map((r) => r.email))).join('; ');
  }

  // Club Operations Tasks (Kanban / Drag-and-Drop)
  public getClubTasks(clubId?: string): ClubLeaderTask[] {
    if (!clubId || clubId === 'all') {
      return [...this.tasks].sort((a, b) => a.order - b.order);
    }
    return this.tasks.filter((t) => t.clubId === clubId).sort((a, b) => a.order - b.order);
  }

  public addClubTask(task: Omit<ClubLeaderTask, 'id' | 'order'>): ClubLeaderTask {
    const clubTasks = this.getClubTasks(task.clubId);
    const newTask: ClubLeaderTask = {
      ...task,
      id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      order: clubTasks.length,
    };
    this.tasks = [newTask, ...this.tasks];
    this.saveToStorage();
    return newTask;
  }

  public updateClubTask(id: string, updates: Partial<ClubLeaderTask>): void {
    this.tasks = this.tasks.map((t) => (t.id === id ? { ...t, ...updates } : t));
    this.saveToStorage();
  }

  public moveClubTask(id: string, newStatus: TaskColumnStatus, targetIndex?: number): void {
    const task = this.tasks.find((t) => t.id === id);
    if (!task) return;

    task.status = newStatus;
    if (typeof targetIndex === 'number') {
      task.order = targetIndex;
    }
    this.saveToStorage();
  }

  public deleteClubTask(id: string): void {
    this.tasks = this.tasks.filter((t) => t.id !== id);
    this.saveToStorage();
  }

  // ============================================================================
  // Club Social Accounts & Communication Channels
  // ============================================================================
  public getClubSocials(clubId: string): { whatsapp: string; instagram: string; website: string; facebook?: string; linkedin?: string } {
    const club = CLUBS_DATA.find((c) => c.clubId === clubId);
    const existing = this.clubSocials[clubId] || {};

    const findChannelUrl = (platform: 'whatsapp' | 'instagram' | 'website' | 'facebook' | 'linkedin') => {
      return club?.channels?.find((ch) => ch.platform === platform)?.url || '';
    };

    return {
      whatsapp: existing.whatsapp !== undefined ? existing.whatsapp : findChannelUrl('whatsapp'),
      instagram: existing.instagram !== undefined ? existing.instagram : findChannelUrl('instagram'),
      website: existing.website !== undefined ? existing.website : findChannelUrl('website'),
      facebook: existing.facebook !== undefined ? existing.facebook : findChannelUrl('facebook'),
      linkedin: existing.linkedin !== undefined ? existing.linkedin : findChannelUrl('linkedin'),
    };
  }

  public async publishChannels(clubId:string, socials: Parameters<typeof this.updateClubSocials>[1],
    page?: {tagline:string; schedule:string; description:string; contactEmail:string}) {
    const profile:Record<string,string> = {};
    for (const key of ['website','facebook','linkedin','whatsapp'] as const) {
      if (socials[key] !== undefined) profile[key] = this.formatSocialUrl(key,socials[key]);
    }
    if (page) {
      profile.description = page.description;
      profile.contactEmail = page.contactEmail;
    }
    const instagram = this.formatSocialUrl('instagram',socials.instagram || '');
    if (!await this.writeHub(sb=>sb.rpc('hub_public_page',{target:clubId, details:profile, instagram,
        heading:page?.tagline ?? null, schedule:page?.schedule ?? null}))) return false;
    if (page) this.pages[clubId] = { ...page, instagram };
    return this.updateClubSocials(clubId,socials).success;
  }

  public updateClubSocials(
    clubId: string,
    socials: { whatsapp?: string; instagram?: string; website?: string; facebook?: string; linkedin?: string }
  ): { success: boolean; club?: ClubDiscoveryItem } {
    const club = CLUBS_DATA.find((c) => c.clubId === clubId);
    if (!club) return { success: false };

    this.clubSocials[clubId] = {
      ...(this.clubSocials[clubId] || {}),
      whatsapp: socials.whatsapp !== undefined ? this.formatSocialUrl('whatsapp', socials.whatsapp) : this.clubSocials[clubId]?.whatsapp,
      instagram: socials.instagram !== undefined ? this.formatSocialUrl('instagram', socials.instagram) : this.clubSocials[clubId]?.instagram,
      website: socials.website !== undefined ? this.formatSocialUrl('website', socials.website) : this.clubSocials[clubId]?.website,
      facebook: socials.facebook !== undefined ? this.formatSocialUrl('facebook', socials.facebook) : this.clubSocials[clubId]?.facebook,
      linkedin: socials.linkedin !== undefined ? this.formatSocialUrl('linkedin', socials.linkedin) : this.clubSocials[clubId]?.linkedin,
    };

    this.applyClubSocialsToCatalog();
    this.saveToStorage();
    return { success: true, club };
  }

  // ============================================================================
  // School Calendar & Events Management
  // ============================================================================
  public getAllEvents(): DiscoveryEvent[] {
    const custom = this.getHubEvents();
    return [...custom, ...EVENTS_DATA];
  }

  public getClubEvents(clubId: string): DiscoveryEvent[] {
    return this.getAllEvents().filter((e) => e.clubId === clubId);
  }

  public async addEvent(event: DiscoveryEvent) {
    if ((isSupabaseConfigured || (verifiedPortal && !demoRole)) && !await this.writeHub(sb=>sb.from('club_events').insert({ id:event.eventId, club_id:event.clubId, title:event.title, description:event.description,
      event_date:event.date, start_time:event.time, format:event.format, location:event.location, external_url:event.url }).select('id').single())) return null;
    const updated = isSupabaseConfigured ? (this.sharedEvents = [event,...this.sharedEvents]) : saveCustomEvent(event);
    this.notify();
    return updated;
  }

  public async updateEvent(eventId: string, updates: Partial<DiscoveryEvent>) {
    if ((isSupabaseConfigured || (verifiedPortal && !demoRole)) && !await this.writeHub(sb=>sb.from('club_events').update({ title:updates.title, description:updates.description, event_date:updates.date,
      start_time:updates.time, format:updates.format, location:updates.location, external_url:updates.url ?? null }).eq('id',eventId).select('id').single())) return null;
    const updated = isSupabaseConfigured ? (this.sharedEvents = this.sharedEvents.map(e=>e.eventId===eventId?{...e,...updates}:e)) : updateCustomEvent(eventId, updates);
    this.notify();
    return updated;
  }

  public async deleteEvent(eventId: string) {
    if ((isSupabaseConfigured || (verifiedPortal && !demoRole)) && !await this.writeHub(sb=>sb.from('club_events').delete().eq('id',eventId).select('id').single())) return null;
    const updated = isSupabaseConfigured ? (this.sharedEvents = this.sharedEvents.filter(e=>e.eventId!==eventId)) : deleteCustomEvent(eventId);
    this.notify();
    return updated;
  }

  // ============================================================================
  // Club Catalog Management (Admin Platform Authority)
  // ============================================================================
  public addClub(data: {
    name: string;
    shortCode: string;
    category: string;
    description: string;
    contactEmail: string;
    whoItWelcomes?: string;
    accentColor?: string;
    joinUrl?: string;
    whatsapp?: string;
    instagram?: string;
    website?: string;
  }): ClubDiscoveryItem {
    const slug = data.shortCode.toLowerCase().replace(/[^a-z0-9]/g, '-');
    const clubId = `club-${slug}-${Date.now().toString(36).slice(-4)}`;

    const channels: ClubChannel[] = [];
    if (data.whatsapp?.trim()) {
      channels.push({
        platform: 'whatsapp',
        actionLabel: 'Join WhatsApp',
        url: this.formatSocialUrl('whatsapp', data.whatsapp),
        badge: 'Verified Official Link',
        description: 'Official club community chat for meeting alerts and peer collaboration.',
      });
    }
    if (data.instagram?.trim()) {
      channels.push({
        platform: 'instagram',
        actionLabel: 'Follow on Instagram',
        url: this.formatSocialUrl('instagram', data.instagram),
        badge: 'Verified Official Link',
        description: 'Official club Instagram profile for announcements and recaps.',
      });
    }
    if (data.website?.trim()) {
      channels.push({
        platform: 'website',
        actionLabel: 'Visit Official Website',
        url: this.formatSocialUrl('website', data.website),
        badge: 'Verified Official Link',
        description: 'Official club website or OpenLab student community portal.',
      });
    }

    const newClub: ClubDiscoveryItem = {
      clubId,
      name: data.name.trim(),
      shortCode: data.shortCode.trim().toUpperCase(),
      category: data.category || 'Academic & Professional',
      description: data.description.trim(),
      contactEmail: data.contactEmail.trim().toLowerCase(),
      whoItWelcomes:
        data.whoItWelcomes?.trim() ||
        `Welcomes all undergraduate, graduate, online, and hybrid CUNY SPS students interested in ${data.name.trim()}.`,
      accentColor: data.accentColor || '#0033A1',
      isFeatured: false,
      joinUrl: data.joinUrl?.trim() || 'https://sps.cuny.edu/student-success/student-life/student-clubs-and-organizations',
      channels,
      logoUrl: undefined,
      logoSource: 'Official CUNY SPS Student Organization',
    };

    this.customClubs = [...this.customClubs.filter((c) => c.clubId !== clubId), newClub];
    const existingIndex = CLUBS_DATA.findIndex((c) => c.clubId === clubId);
    if (existingIndex === -1) {
      CLUBS_DATA.push(newClub);
    } else {
      CLUBS_DATA[existingIndex] = newClub;
    }

    this.saveToStorage();
    return newClub;
  }

  public deleteClub(clubId: string): boolean {
    this.customClubs = this.customClubs.filter((c) => c.clubId !== clubId);
    const idx = CLUBS_DATA.findIndex((c) => c.clubId === clubId);
    if (idx !== -1) {
      CLUBS_DATA.splice(idx, 1);
    }
    this.saveToStorage();
    return true;
  }

  public updateClubProfile(
    clubId: string,
    updates: Partial<Pick<ClubDiscoveryItem, 'name' | 'category' | 'description' | 'contactEmail' | 'whoItWelcomes'>>
  ): { success: boolean; club?: ClubDiscoveryItem } {
    const club = CLUBS_DATA.find((c) => c.clubId === clubId);
    if (!club) return { success: false };

    this.clubProfileOverrides[clubId] = {
      ...(this.clubProfileOverrides[clubId] || {}),
      ...updates,
    };
    this.applyClubProfilesToCatalog();
    this.saveToStorage();
    return { success: true, club };
  }

  public getClubGovernance(clubId: string): ClubGovernanceMeta {
    const approvedSpent = this.budgetRequests
      .filter((b) => b.clubId === clubId && b.status === 'Approved')
      .reduce((sum, b) => sum + b.amount, 0);
    const stored = this.clubGovernance[clubId];
    const cap = stored ? Math.min(500, Math.max(0, Number(stored.budgetCap ?? 500))) : 500;
    return {
      clubId,
      budgetCap: cap,
      budgetSpent: approvedSpent > 0 ? approvedSpent : (stored?.budgetSpent || 0),
      advisorName: stored?.advisorName || '',
      suspended: Boolean(stored?.suspended),
    };
  }

  public async updateClubGovernance(
    clubId: string,
    updates: Partial<Omit<ClubGovernanceMeta, 'clubId'>>
  ) {
    const current = this.getClubGovernance(clubId);
    const clampedCap =
      updates.budgetCap !== undefined
        ? Math.min(500, Math.max(0, updates.budgetCap))
        : current.budgetCap;
    const next: ClubGovernanceMeta = { ...current, ...updates, budgetCap: clampedCap, clubId };
    if (!await this.writeHub(sb=>sb.rpc('hub_governance',{target:clubId, inactive:updates.suspended ?? null,
      advisor:updates.advisorName ?? null, cap:updates.budgetCap === undefined ? null : clampedCap}))) return null;
    this.clubGovernance[clubId] = next;
    this.saveToStorage();
    return next;
  }

  public isClubSuspended(clubId: string): boolean {
    return Boolean(this.clubGovernance[clubId]?.suspended);
  }

  public getActiveCatalogClubs(): ClubDiscoveryItem[] {
    return CLUBS_DATA.filter((c) => !this.isClubSuspended(c.clubId));
  }

  // ============================================================================
  // Space & Event Venue Requests (O-08 / A-05) with Double-Booking Prevention
  // ============================================================================
  public getSpaceRequests(clubId?: string): SpaceBookingRequest[] {
    if (clubId) return this.spaceRequests.filter((r) => r.clubId === clubId);
    return this.spaceRequests;
  }

  public submitSpaceRequest(
    req: Omit<SpaceBookingRequest, 'id' | 'submittedAt' | 'status'>
  ): SpaceBookingRequest {
    const created: SpaceBookingRequest = {
      ...req,
      id: `space-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      submittedAt: new Date().toISOString(),
      status: 'Submitted',
    };
    this.spaceRequests = [created, ...this.spaceRequests];
    this.saveToStorage();
    return created;
  }

  private parseTimeMinutes(timeStr: string): number {
    const m = (timeStr || '').trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
    if (!m) return NaN;
    let h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    const mer = m[3]?.toUpperCase();
    if (mer === 'PM' && h < 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
    return h * 60 + min;
  }

  public reviewSpaceRequest(
    id: string,
    status: 'Approved' | 'Changes Requested' | 'Declined',
    reviewerName: string,
    adminFeedback?: string
  ): { success: boolean; error?: string } {
    const target = this.spaceRequests.find((r) => r.id === id);
    if (!target) return { success: false, error: 'Request not found.' };

    if ((status === 'Declined' || status === 'Changes Requested') && (!adminFeedback || !adminFeedback.trim())) {
      return { success: false, error: 'Please include a feedback note for the club officers.' };
    }

    if (status === 'Approved') {
      const normalizedRoom = target.room.trim().toLowerCase();
      if (normalizedRoom && normalizedRoom !== 'any room' && !normalizedRoom.includes('virtual') && !normalizedRoom.includes('zoom')) {
        const startA = this.parseTimeMinutes(target.startTime);
        const endA = this.parseTimeMinutes(target.endTime);
        const conflict = this.spaceRequests.find((other) => {
          if (other.id === target.id || other.status !== 'Approved') return false;
          if (other.date !== target.date) return false;
          if (other.room.trim().toLowerCase() !== normalizedRoom) return false;
          const startB = this.parseTimeMinutes(other.startTime);
          const endB = this.parseTimeMinutes(other.endTime);
          if (Number.isNaN(startA) || Number.isNaN(endA) || Number.isNaN(startB) || Number.isNaN(endB)) {
            return true;
          }
          return startA < endB && startB < endA;
        });
        if (conflict) {
          return {
            success: false,
            error: `Room conflict: "${conflict.room}" is already approved for "${conflict.eventTitle}" (${conflict.startTime}–${conflict.endTime}) on ${conflict.date}.`,
          };
        }
      }
    }

    this.spaceRequests = this.spaceRequests.map((r) =>
      r.id === id
        ? {
            ...r,
            status,
            adminFeedback: adminFeedback?.trim() || r.adminFeedback,
            reviewedBy: reviewerName,
            reviewedAt: new Date().toISOString(),
          }
        : r
    );
    this.saveToStorage();
    return { success: true };
  }

  // ============================================================================
  // Platform-Wide Announcements (A-07)
  // ============================================================================
  public getAnnouncements(): PlatformAnnouncement[] {
    return [...this.announcements].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }

  public addAnnouncement(
    data: Omit<PlatformAnnouncement, 'id' | 'createdAt'>
  ): PlatformAnnouncement {
    const created: PlatformAnnouncement = {
      ...data,
      id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    this.announcements = [created, ...this.announcements];
    this.saveToStorage();
    return created;
  }

  public togglePinAnnouncement(id: string): void {
    this.announcements = this.announcements.map((a) =>
      a.id === id ? { ...a, pinned: !a.pinned } : a
    );
    this.saveToStorage();
  }

  public deleteAnnouncement(id: string): void {
    this.announcements = this.announcements.filter((a) => a.id !== id);
    this.saveToStorage();
  }

  // ============================================================================
  // Member Questions & Officer Inbox (O-05 / M-04)
  // ============================================================================
  public getQuestions(clubId?: string, studentEmail?: string): MemberQuestion[] {
    return this.questions.filter((q) => {
      if (clubId && q.clubId !== clubId) return false;
      if (studentEmail && q.studentEmail.toLowerCase() !== studentEmail.toLowerCase()) return false;
      return true;
    });
  }

  public submitQuestion(
    data: Omit<MemberQuestion, 'id' | 'status' | 'createdAt'>
  ): MemberQuestion {
    const created: MemberQuestion = {
      ...data,
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'Waiting for reply',
      createdAt: new Date().toISOString(),
    };
    this.questions = [created, ...this.questions];
    this.saveToStorage();
    return created;
  }

  public replyToQuestion(id: string, replyText: string, officerName: string): boolean {
    if (!replyText.trim()) return false;
    this.questions = this.questions.map((q) =>
      q.id === id
        ? {
            ...q,
            status: 'Answered',
            reply: replyText.trim(),
            repliedBy: officerName,
            repliedAt: new Date().toISOString(),
          }
        : q
    );
    this.saveToStorage();
    return true;
  }

  // ============================================================================
  // Club Blog & Comments (O-06 / M-06)
  // ============================================================================
  public getBlogPosts(clubId?: string, publishedOnly = false): BlogPost[] {
    return this.blogPosts.filter((b) => {
      if (clubId && b.clubId !== clubId) return false;
      if (publishedOnly && b.status !== 'Published') return false;
      return true;
    });
  }

  public saveBlogPost(
    post: Omit<BlogPost, 'id' | 'createdAt' | 'updatedAt' | 'comments'> & { id?: string }
  ): BlogPost {
    const now = new Date().toISOString();
    if (post.id) {
      let updated: BlogPost | undefined;
      this.blogPosts = this.blogPosts.map((b) => {
        if (b.id === post.id) {
          updated = { ...b, ...post, updatedAt: now };
          return updated;
        }
        return b;
      });
      this.saveToStorage();
      if (updated) return updated;
    }
    const created: BlogPost = {
      ...post,
      id: `blog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: now,
      updatedAt: now,
      comments: [],
    };
    this.blogPosts = [created, ...this.blogPosts];
    this.saveToStorage();
    return created;
  }

  public deleteBlogPost(postId: string): void {
    this.blogPosts = this.blogPosts.filter((b) => b.id !== postId);
    this.saveToStorage();
  }

  public addBlogComment(
    postId: string,
    comment: Omit<BlogComment, 'id' | 'createdAt'>
  ): BlogComment | null {
    if (!comment.text.trim()) return null;
    const created: BlogComment = {
      ...comment,
      text: comment.text.trim(),
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    this.blogPosts = this.blogPosts.map((b) =>
      b.id === postId ? { ...b, comments: [...b.comments, created] } : b
    );
    this.saveToStorage();
    return created;
  }

  public deleteBlogComment(postId: string, commentId: string): void {
    this.blogPosts = this.blogPosts.map((b) =>
      b.id === postId ? { ...b, comments: b.comments.filter((c) => c.id !== commentId) } : b
    );
    this.saveToStorage();
  }

  // ============================================================================
  // Club Forums & Moderation (O-07 / M-05)
  // ============================================================================
  public getForumThreads(clubId?: string): ForumThread[] {
    const list = clubId ? this.forumThreads.filter((t) => t.clubId === clubId) : this.forumThreads;
    return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }

  public async publishForumThread(
    data: Omit<ForumThread, 'id' | 'pinned' | 'locked' | 'replies' | 'createdAt'>
  ) {
    const id = `thread-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (!await this.writeHub(sb=>sb.from('forum_threads').insert({id,club_id:data.clubId,title:data.title,
      category:data.topic,body:data.message,author_name:data.authorName,author_email:data.authorEmail}))) return null;
    return this.createForumThread(data, id);
  }

  public createForumThread(
    data: Omit<ForumThread, 'id' | 'pinned' | 'locked' | 'replies' | 'createdAt'>,
    id = `thread-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  ) {
    const created: ForumThread = {
      ...data,
      id,
      pinned: false,
      locked: false,
      replies: [],
      createdAt: new Date().toISOString(),
    };
    this.forumThreads = [created, ...this.forumThreads];
    this.saveToStorage();
    return created;
  }

  public async publishForumReply(
    threadId: string,
    reply: Omit<ForumReply, 'id' | 'createdAt'>
  ) {
    const id = `frep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (!await this.writeHub(sb=>sb.from('forum_replies').insert({id,thread_id:threadId,body:reply.message.trim(),
      author_name:reply.authorName,author_email:reply.authorEmail}))) return {success:false,error:'Reply could not be saved. Check access or refresh.'};
    return this.addForumReply(threadId, reply, id);
  }

  public addForumReply(
    threadId: string,
    reply: Omit<ForumReply, 'id' | 'createdAt'>,
    id = `frep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  ) {
    const target = this.forumThreads.find((t) => t.id === threadId);
    if (!target) return { success: false, error: 'Thread not found.' };
    if (target.locked) return { success: false, error: 'This thread is locked by club moderators.' };
    if (!reply.message.trim()) return { success: false, error: 'Reply cannot be empty.' };

    const created: ForumReply = {
      ...reply,
      message: reply.message.trim(),
      id,
      createdAt: new Date().toISOString(),
    };
    this.forumThreads = this.forumThreads.map((t) =>
      t.id === threadId ? { ...t, replies: [...t.replies, created] } : t
    );
    this.saveToStorage();
    return { success: true };
  }

  public async togglePinForumThread(threadId: string) {
    if (!await this.writeHub(sb=>sb.from('forum_threads').update({is_pinned:!this.forumThreads.find(t=>t.id===threadId)?.pinned}).eq('id',threadId).select('id').single())) return false;
    this.forumThreads = this.forumThreads.map((t) =>
      t.id === threadId ? { ...t, pinned: !t.pinned } : t
    );
    this.saveToStorage();
    return true;
  }

  public async toggleLockForumThread(threadId: string) {
    if (!await this.writeHub(sb=>sb.from('forum_threads').update({is_locked:!this.forumThreads.find(t=>t.id===threadId)?.locked}).eq('id',threadId).select('id').single())) return false;
    this.forumThreads = this.forumThreads.map((t) =>
      t.id === threadId ? { ...t, locked: !t.locked } : t
    );
    this.saveToStorage();
    return true;
  }

  public async reportForumThread(threadId: string) {
    if (!await this.writeHub(sb=>sb.rpc('hub_report_thread',{target:threadId}))) return false;
    this.forumThreads = this.forumThreads.map((t) =>
      t.id === threadId ? { ...t, reported: true } : t
    );
    this.saveToStorage();
    return true;
  }

  public async deleteForumReply(threadId: string, replyId: string) {
    if (!await this.writeHub(sb=>sb.from('forum_replies').delete().eq('id',replyId).eq('thread_id',threadId).select('id').single())) return false;
    this.forumThreads = this.forumThreads.map((t) =>
      t.id === threadId ? { ...t, replies: t.replies.filter((r) => r.id !== replyId) } : t
    );
    this.saveToStorage();
    return true;
  }

  public editForumReply(threadId: string, replyId: string, message: string): void {
    if (!message.trim()) return;
    this.forumThreads = this.forumThreads.map((t) =>
      t.id === threadId
        ? { ...t, replies: t.replies.map((r) => (r.id === replyId ? { ...r, message: message.trim() } : r)) }
        : t
    );
    this.saveToStorage();
  }

  // ============================================================================
  // Club Resources (O-10 / M-07)
  // ============================================================================
  public getClubResources(clubId: string): ClubResourceItem[] {
    return this.clubResources.filter((r) => r.clubId === clubId);
  }

  public addClubResource(
    res: Omit<ClubResourceItem, 'id' | 'createdAt'>
  ): ClubResourceItem {
    const created: ClubResourceItem = {
      ...res,
      id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    this.clubResources = [created, ...this.clubResources];
    this.saveToStorage();
    return created;
  }

  public deleteClubResource(id: string): void {
    this.clubResources = this.clubResources.filter((r) => r.id !== id);
    this.saveToStorage();
  }

  // ============================================================================
  // Event RSVPs, Attendance & Analytics (M-08 / O-11 / A-03)
  // ============================================================================
  public getEventRsvps(eventId?: string): EventRsvpRecord[] {
    if (eventId) return this.eventRsvps.filter((r) => r.eventId === eventId);
    return this.eventRsvps;
  }

  public getClubRsvps(clubId: string): EventRsvpRecord[] {
    return this.eventRsvps.filter((r) => r.clubId === clubId);
  }

  public getUserRsvpForEvent(eventId: string, userEmail?: string): EventRsvpRecord | undefined {
    if (!userEmail) return undefined;
    const norm = userEmail.trim().toLowerCase();
    return this.eventRsvps.find((r) => r.eventId === eventId && r.userEmail.toLowerCase() === norm);
  }

  public toggleEventRsvp(
    eventId: string,
    clubId: string,
    userEmail: string,
    userName: string,
    mode: 'In-Person' | 'Online'
  ): EventRsvpRecord {
    const norm = userEmail.trim().toLowerCase();
    const existing = this.eventRsvps.find((r) => r.eventId === eventId && r.userEmail.toLowerCase() === norm);
    if (existing) {
      const updated = { ...existing, mode };
      this.eventRsvps = this.eventRsvps.map((r) => (r.id === existing.id ? updated : r));
      this.saveToStorage();
      return updated;
    }
    const created: EventRsvpRecord = {
      id: `rsvp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      eventId,
      clubId,
      userEmail: norm,
      userName,
      mode,
      checkedIn: false,
      createdAt: new Date().toISOString(),
    };
    this.eventRsvps = [created, ...this.eventRsvps];
    this.saveToStorage();
    return created;
  }

  public cancelEventRsvp(eventId: string, userEmail: string): void {
    const norm = userEmail.trim().toLowerCase();
    this.eventRsvps = this.eventRsvps.filter(
      (r) => !(r.eventId === eventId && r.userEmail.toLowerCase() === norm)
    );
    this.saveToStorage();
  }

  public toggleRsvpCheckIn(rsvpId: string): void {
    this.eventRsvps = this.eventRsvps.map((r) =>
      r.id === rsvpId ? { ...r, checkedIn: !r.checkedIn } : r
    );
    this.saveToStorage();
  }

  public exportEventAnalyticsCsv(clubId?: string): string {
    const events = clubId ? this.getClubEvents(clubId) : this.getAllEvents();
    const headers = ['Event ID', 'Club', 'Title', 'Date', 'Format', 'Total RSVPs', 'In-Person', 'Online', 'Checked In'];
    const rows = events.map((ev) => {
      const rsvps = this.getEventRsvps(ev.eventId);
      const inPerson = rsvps.filter((r) => r.mode === 'In-Person').length;
      const online = rsvps.filter((r) => r.mode === 'Online').length;
      const checkedIn = rsvps.filter((r) => r.checkedIn).length;
      return [
        ev.eventId,
        `"${ev.clubName.replace(/"/g, '""')}"`,
        `"${ev.title.replace(/"/g, '""')}"`,
        ev.date,
        ev.format,
        rsvps.length,
        inPerson,
        online,
        checkedIn,
      ].join(',');
    });
    return [headers.join(','), ...rows].join('\n');
  }

  public exportGovernanceReportCsv(clubFilter = 'all'): string {
    const targetClubs = clubFilter === 'all' ? CLUBS_DATA : CLUBS_DATA.filter((c) => c.clubId === clubFilter);
    const headers = ['Club ID', 'Club Name', 'Category', 'Active Members', 'Scheduled Events', 'Session RSVPs', 'Approved spending ($)', 'Remaining ($)', 'Budget Cap ($)', 'Status'];
    const rows = targetClubs.map((club) => {
      const memberCount = this.getMembers(club.clubId).length;
      const eventCount = this.getClubEvents(club.clubId).length;
      const rsvpCount = this.getClubRsvps(club.clubId).length;
      const gov = this.getClubGovernance(club.clubId);
      return [
        club.clubId,
        `"${club.name.replace(/"/g, '""')}"`,
        `"${club.category.replace(/"/g, '""')}"`,
        memberCount,
        eventCount,
        rsvpCount,
        gov.budgetSpent,
        gov.budgetCap - gov.budgetSpent,
        gov.budgetCap,
        gov.suspended ? 'Suspended' : 'Active',
      ].join(',');
    });
    return [headers.join(','), ...rows].join('\n');
  }

  // ============================================================================
  // Broadcasts (O-12)
  // ============================================================================
  public getBroadcasts(clubId?: string): ClubBroadcastMessage[] {
    if (clubId) return this.broadcasts.filter((b) => b.clubId === clubId);
    return this.broadcasts;
  }

  public sendBroadcast(
    data: Omit<ClubBroadcastMessage, 'id' | 'createdAt'>
  ): ClubBroadcastMessage {
    const created: ClubBroadcastMessage = {
      ...data,
      id: `bc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    this.broadcasts = [created, ...this.broadcasts];
    this.saveToStorage();
    return created;
  }

  // ============================================================================
  // Member Dashboard Helpers (M-01 / M-02 / M-03)
  // ============================================================================
  public getUserMemberClubs(email?: string): ClubDiscoveryItem[] {
    if (!email) return [];
    const norm = email.trim().toLowerCase();
    const clubIds = new Set<string>();
    this.members.forEach((m) => {
      if (m.email.toLowerCase() === norm && m.status !== 'Alumni') {
        clubIds.add(m.clubId);
      }
    });
    this.joinRequests.forEach((r) => {
      if (r.studentEmail.toLowerCase() === norm && r.status === 'Approved') {
        clubIds.add(r.clubId);
      }
    });
    return CLUBS_DATA.filter((c) => clubIds.has(c.clubId));
  }

  public isUserMemberOfClub(user: EcosystemUser | null, clubId: string): boolean {
    if (!user || !clubId) return false;
    if (user.userId === 'demo-student-generic' && clubId === 'club-ai') return true;
    return this.getUserMemberClubs(user.email).some((c) => c.clubId === clubId);
  }

  public getUserJoinRequestStatus(email?: string, clubId?: string): 'Member' | 'Pending' | 'Approved' | 'Rejected' | null {
    if (!email || !clubId) return null;
    const norm = email.trim().toLowerCase();
    if (this.members.some((m) => m.clubId === clubId && m.email.toLowerCase() === norm && m.status !== 'Alumni')) {
      return 'Member';
    }
    const req = this.joinRequests.find((r) => r.clubId === clubId && r.studentEmail.toLowerCase() === norm);
    return req ? req.status : null;
  }
}

export const ecosystemStore = new EcosystemStore();
