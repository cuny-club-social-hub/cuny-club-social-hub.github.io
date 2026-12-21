/**
 * Role-Based Access Control (RBAC) Engine for CUNY SPS Club Social Hub
 *
 * Implements fine-grained permissions, clearance level verification,
 * dynamic post-SSO dashboard resolution, and strict route guards.
 */

import { UserRoleLayer, EcosystemUser, ecosystemStore } from '../data/ecosystemStore';

export type PermissionKey =
  // Level 3: Platform Governance & Staff Admin
  | 'access:admin_portal'
  | 'manage:all_budgets'
  | 'manage:governance'
  | 'audit:system_logs'
  | 'manage:club_charters'
  | 'override:permissions'
  // Level 2: Club Executive & Officers
  | 'access:leader_workspace'
  | 'review:join_requests'
  | 'submit:club_budget'
  | 'pitch:collaborations'
  | 'manage:club_roster'
  | 'edit:club_profile'
  // Level 1: Authenticated CUNY Student Members
  | 'access:member_hub'
  | 'view:catalog'
  | 'view:events'
  | 'submit:join_requests'
  | 'rsvp:events';

export interface RbacRoleDefinition {
  role: UserRoleLayer;
  title: string;
  clearanceLevel: number;
  description: string;
  designatedDashboard: 'admin-portal' | 'leader-portal' | 'student-discovery';
  designatedHash: string;
  allowedRoutes: ('admin-portal' | 'leader-portal' | 'student-discovery' | 'cuny-login')[];
  permissions: PermissionKey[];
}

export const RBAC_ROLE_MATRIX: Record<UserRoleLayer, RbacRoleDefinition> = {
  ADMIN: {
    role: 'ADMIN',
    title: 'Platform Governance Administrator',
    clearanceLevel: 3,
    description: 'Full institutional authority over budgets, cross-club governance, auditing, and platform moderation.',
    designatedDashboard: 'admin-portal',
    designatedHash: 'admin-portal',
    allowedRoutes: ['admin-portal', 'leader-portal', 'student-discovery', 'cuny-login'],
    permissions: [
      'access:admin_portal',
      'manage:all_budgets',
      'manage:governance',
      'audit:system_logs',
      'manage:club_charters',
      'override:permissions',
      'access:leader_workspace',
      'review:join_requests',
      'submit:club_budget',
      'pitch:collaborations',
      'manage:club_roster',
      'edit:club_profile',
      'access:member_hub',
      'view:catalog',
      'view:events',
      'submit:join_requests',
      'rsvp:events',
    ],
  },
  LEADER: {
    role: 'LEADER',
    title: 'Club Executive Board Officer',
    clearanceLevel: 2,
    description: 'Executive management permissions for assigned student organization (MSA or AI Club).',
    designatedDashboard: 'leader-portal',
    designatedHash: 'leader-portal',
    allowedRoutes: ['leader-portal', 'student-discovery', 'cuny-login'],
    permissions: [
      'access:leader_workspace',
      'review:join_requests',
      'submit:club_budget',
      'pitch:collaborations',
      'manage:club_roster',
      'edit:club_profile',
      'access:member_hub',
      'view:catalog',
      'view:events',
      'submit:join_requests',
      'rsvp:events',
    ],
  },
  MEMBER: {
    role: 'MEMBER',
    title: 'Authenticated CUNY Student Member',
    clearanceLevel: 1,
    description: 'Verified student access to explore organizations, RSVP, and submit club join requests.',
    designatedDashboard: 'student-discovery',
    designatedHash: '',
    allowedRoutes: ['student-discovery', 'cuny-login'],
    permissions: [
      'access:member_hub',
      'view:catalog',
      'view:events',
      'submit:join_requests',
      'rsvp:events',
    ],
  },
  GUEST: {
    role: 'GUEST',
    title: 'Public Visitor / Prospective Student',
    clearanceLevel: 0,
    description: 'Public read-only browsing of recognized clubs and OpenLab calendar events.',
    designatedDashboard: 'student-discovery',
    designatedHash: '',
    allowedRoutes: ['student-discovery', 'cuny-login'],
    permissions: [
      'view:catalog',
      'view:events',
    ],
  },
};

/**
 * Retrieves the complete array of permissions assigned to a given role.
 */
export function getRolePermissions(role: UserRoleLayer): PermissionKey[] {
  return RBAC_ROLE_MATRIX[role]?.permissions || RBAC_ROLE_MATRIX.GUEST.permissions;
}

/**
 * Checks whether a user possesses a specific RBAC permission.
 */
export function hasPermission(user: EcosystemUser | null, permission: PermissionKey): boolean {
  const role = user?.roleLayer || 'GUEST';
  const perms = getRolePermissions(role);
  return perms.includes(permission);
}

/**
 * Dynamically resolves the user's designated landing dashboard upon CUNY SSO authentication.
 * Club Leaders -> 'Leader Workspace' (#/leader-portal)
 * Admins -> 'Admin Portal' (#/admin-portal)
 * General Members -> 'Student Discovery' (#/)
 */
export function resolveDesignatedDashboard(user: EcosystemUser | null): {
  targetRoute: 'admin-portal' | 'leader-portal' | 'student-discovery';
  hash: string;
  roleTitle: string;
  clearanceLevel: number;
  label: string;
  associatedClubName?: string;
} {
  const role = user?.roleLayer || 'GUEST';
  const roleDef = RBAC_ROLE_MATRIX[role];

  let label = roleDef.title;
  if (role === 'LEADER' && user?.associatedClubName) {
    label = `${user.title} (${user.associatedClubName})`;
  } else if (role === 'ADMIN') {
    label = `${user?.name || 'Administrator'} (Level 3 Governance)`;
  }

  return {
    targetRoute: roleDef.designatedDashboard,
    hash: user?.verifiedClubIds && role === 'MEMBER' ? 'member-hub' : roleDef.designatedHash,
    roleTitle: roleDef.title,
    clearanceLevel: roleDef.clearanceLevel,
    label,
    associatedClubName: user?.associatedClubName,
  };
}

/**
 * Route Guard: Verifies whether the user is authorized to access a requested hash/route.
 * If unauthorized, enforces security by rejecting access and providing the safe fallback route.
 */
export function verifyRouteAccess(
  requestedRouteOrHash: string,
  user: EcosystemUser | null
): {
  allowed: boolean;
  reason?: string;
  fallbackRoute: 'admin-portal' | 'leader-portal' | 'student-discovery';
  fallbackHash: string;
} {
  const normalized = requestedRouteOrHash.replace('#', '').toLowerCase();
  const designated = resolveDesignatedDashboard(user);

  // Admin Portal Route Guard
  if (normalized === 'admin-portal' || normalized === 'admin') {
    if (!hasPermission(user, 'access:admin_portal')) {
      return {
        allowed: false,
        reason: 'RBAC Access Denied: Viewing the Admin Portal requires Level 3 Platform Governance administrator credentials.',
        fallbackRoute: designated.targetRoute,
        fallbackHash: designated.hash,
      };
    }
  }

  // Leader Workspace Route Guard
  if (normalized === 'leader-portal' || normalized === 'leader') {
    if (!hasPermission(user, 'access:leader_workspace')) {
      return {
        allowed: false,
        reason: 'RBAC Access Denied: The Leader Workspace requires Level 2 Club Executive credentials.',
        fallbackRoute: designated.targetRoute,
        fallbackHash: designated.hash,
      };
    }
  }

  // Member Hub Route Guard (L-02)
  if (normalized === 'member-hub' || normalized === 'member') {
    if (!hasPermission(user, 'access:member_hub')) {
      return {
        allowed: false,
        reason: 'RBAC Access Denied: Please sign in with a CUNY institutional account to open the Member Hub.',
        fallbackRoute: designated.targetRoute,
        fallbackHash: designated.hash,
      };
    }
  }

  return {
    allowed: true,
    fallbackRoute: designated.targetRoute,
    fallbackHash: designated.hash,
  };
}

/**
 * Scoped Leader Access Guard:
 * Checks whether an authenticated user is permitted to manage or view a specific club's workspace.
 * - ADMIN (Level 3): Permitted to view and manage all clubs (institutional oversight).
 * - LEADER (Level 2): Permitted ONLY to view and manage their strictly assigned club (associatedClubId).
 *   Leaders of AI Club cannot access MSA or any other club's leader portal.
 * - MEMBER / GUEST: Permitted 0 club leader workspaces.
 */
export function canLeaderAccessClub(user: EcosystemUser | null, clubId: string): boolean {
  if (!user) return false;
  if (user.roleLayer === 'ADMIN') return true;
  if (user.roleLayer === 'LEADER') {
    if (user.associatedClubId && user.associatedClubId === clubId) return true;
    if (user.associatedClubIds && user.associatedClubIds.includes(clubId)) return true;
    if (user.verifiedClubIds) return false;
    // Check dynamic executive officer registry in ecosystemStore
    try {
      const activeOfficers = ecosystemStore.getActiveExecutiveOfficers();
      const normUser = (user.email || '').trim().toLowerCase();
      const normUserPrefix = normUser.split('@')[0].replace(/\d+$/, '');
      return activeOfficers.some((o) => {
        if (o.status !== 'Active') return false;
        if (o.associatedClubId !== clubId) return false;
        const oEmail = (o.email || '').trim().toLowerCase();
        if (oEmail === normUser) return true;
        if (normUser.includes('@') && oEmail.includes('@')) {
          const oPrefix = oEmail.split('@')[0].replace(/\d+$/, '');
          return normUserPrefix === oPrefix;
        }
        return false;
      });
    } catch {
      // fallback
    }
  }
  return false;
}

/**
 * Enriches a user object with their resolved RBAC profile metadata.
 */
export function enrichUserWithRbac(user: EcosystemUser): EcosystemUser & {
  permissions: PermissionKey[];
  clearanceLevel: number;
  rbacRoleTitle: string;
} {
  const roleDef = RBAC_ROLE_MATRIX[user.roleLayer] || RBAC_ROLE_MATRIX.MEMBER;
  return {
    ...user,
    permissions: roleDef.permissions,
    clearanceLevel: roleDef.clearanceLevel,
    rbacRoleTitle: roleDef.title,
  };
}
