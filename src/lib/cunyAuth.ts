/**
 * Modular CUNY SSO & Institutional Authentication Module
 *
 * Prepared for CUNY IT Domain Registration & OIDC/SAML SSO Handover.
 * Provides configuration, status tracking, safe disabled redirection during pilot,
 * and standard Demo Personas for testing role-based workflows prior to IT approval.
 */

import { EcosystemUser, ecosystemStore, DEFAULT_PERSONAS, findPersonasByEmail } from '../data/ecosystemStore';
import { loadPortalUser } from './verifiedSession';
import { enrichUserWithRbac, RbacRoleDefinition, RBAC_ROLE_MATRIX } from '../utils/rbac';
import {
  verifiedPortal, getSupabaseClient,
  getActiveSupabaseCredentials,
  sendSupabaseEmailOtp,
  verifySupabaseEmailOtp,
} from './supabaseClient';

export type SsoRegistrationStatus = 'pending_it_registration' | 'pilot_review' | 'live_production';

export interface CunySsoConfig {
  /**
   * Current deployment status with Central CUNY IT.
   */
  status: SsoRegistrationStatus;

  /**
   * Flag indicating whether real external OIDC/SAML redirection is enabled.
   * Kept false during pilot demonstration to prevent unregistered domain errors.
   */
  isRedirectEnabled: boolean;

  /**
   * Official CUNY Login SSO Identity Provider authority endpoint.
   * Once registered with Microsoft Entra ID / CUNY Login, this will point to
   * the institutional login authority (e.g. login.microsoftonline.com / managelogin.cuny.edu).
   */
  authorityUrl: string;

  /**
   * Application / Client ID assigned by CUNY IT upon registration.
   */
  clientId: string;

  /**
   * Microsoft Entra ID (Azure AD) Tenant ID for CUNY SPS.
   */
  tenantId: string;

  /**
   * Designated production/staging redirect URI for authentication callback.
   */
  redirectUri: string;

  /**
   * Required OIDC scopes for institutional profile and group claim resolution.
   */
  scopes: string[];

  /**
   * Explanatory text for reviewers, auditors, and students.
   */
  pilotNotice: string;

  /**
   * Point of contact for institutional integration handover.
   */
  itContact: {
    department: string;
    office: string;
    email: string;
  };
}

/**
 * Institutional SSO Configuration Object
 *
 * TO ACTIVATE REAL CUNY SSO IN THE FUTURE:
 * 1. Register the production domain with CUNY Central IT (Microsoft Entra ID / CUNY Login).
 * 2. Set clientId and tenantId provided by CUNY IT.
 * 3. Change status to 'live_production' and isRedirectEnabled to true.
 */
export const CUNY_SSO_CONFIG: CunySsoConfig = {
  status: 'pending_it_registration',
  isRedirectEnabled: false, // Disabled to prevent unregistered domain errors on pilot
  authorityUrl: 'https://managelogin.cuny.edu/OIMSelfService/manageAuthentication',
  clientId: 'cuny-sps-club-social-hub-pilot', // Pending official CUNY IT application registration
  tenantId: 'cuny.edu',
  redirectUri: typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '',
  scopes: ['openid', 'profile', 'email', 'Directory.Read.All'],
  pilotNotice:
    'Pilot Preview — This is an unverified student prototype for testing and demonstration only. Official CUNY Login SSO is pending IT domain registration. Please do not enter real CUNY passwords or sensitive student information.',
  itContact: {
    department: 'CUNY SPS Office of Student Life',
    office: 'Student Life Technology & Governance',
    email: 'studentlife@sps.cuny.edu',
  },
};

/**
 * Explanatory content shown when CUNY Login button is clicked during pilot preview.
 */
export const SSO_EXPLANATION = {
  title: 'Official CUNY Login (Pending IT SSO Registration)',
  subtitle: 'Institutional Domain & Single Sign-On Registration in Progress',
  summary:
    'Institutional SSO via CUNY Login (login.cuny.edu / Microsoft Entra ID) is currently pending domain registration with CUNY Central IT. External redirection is disabled in this pilot build to prevent unregistered redirect URI errors.',
  safetyNotice:
    'Please do not enter real CUNY passwords, CUNYfirst credentials, or sensitive student records into this pilot prototype.',
  handoverChecklist: [
    {
      step: '1. Production Domain Whitelisting',
      desc: 'Register production GitHub Pages / custom domain in CUNY Microsoft Entra ID portal.',
      status: 'Pending IT Request',
    },
    {
      step: '2. Client ID & Secret Provisioning',
      desc: 'Obtain dedicated OAuth 2.0 / SAML 2.0 enterprise application credentials.',
      status: 'Ready for IT Provisioning',
    },
    {
      step: '3. Role Claims & Attribute Mapping',
      desc: 'Map @spsmail.cuny.edu and @login.cuny.edu claims directly to Level 1, 2, and 3 RBAC permissions.',
      status: 'Architecture Defined',
    },
  ],
  demoAlternative:
    'In the meantime, leadership, faculty advisors, and student reviewers can test all role-based views and permissions using the built-in Demo Role Switcher below.',
};

/**
 * Standard Demo Personas for testing role-based flows without real credentials.
 */
export interface DemoRoleOption {
  role: 'MEMBER' | 'LEADER' | 'ADMIN';
  label: string;
  persona: EcosystemUser;
  clearanceLevel: number;
  description: string;
  featuresUnlocked: string[];
}

export const DEMO_ROLES: DemoRoleOption[] = [
  {
    role: 'MEMBER',
    label: 'Student Member',
    persona: {
      userId: 'demo-student-generic',
      name: 'CUNY Student Member',
      email: 'pilot.fixturei@login.cuny.edu',
      roleLayer: 'MEMBER',
      title: 'Authenticated CUNY Student Member',
      departmentOrMajor: '',
      associatedClubId: 'club-ai',
      associatedClubName: 'Artificial Intelligence Club',
      avatarInitials: 'SM',
    },
    clearanceLevel: 1,
    description: 'Explore recognized student clubs, RSVP to campus events, submit join requests, and view member directory.',
    featuresUnlocked: [
      'Campus Club Directory & Channels',
      'One-Click Calendar Event RSVP & .ics',
      'In-App Club Membership Application',
      'Verified Student Discussions & Resources',
    ],
  },
  {
    role: 'LEADER',
    label: 'Club Leader',
    persona: {
      userId: 'demo-leader-executive',
      name: 'Club Executive Leader',
      email: 'club.leader@login.cuny.edu',
      roleLayer: 'LEADER',
      title: 'Club Executive Leader',
      departmentOrMajor: 'CUNY SPS Student',
      associatedClubId: 'club-ai',
      associatedClubName: 'Artificial Intelligence Club',
      avatarInitials: 'CL',
    },
    clearanceLevel: 2,
    description: 'Lead an organization with the Executive Workspace: review member applications, submit budget requests, and pitch cross-club collaborations.',
    featuresUnlocked: [
      'Club Leader Workspace Access',
      'Review & Approve Join Applications',
      'Submit & Track Club Budget Proposals',
      'Pitch Multi-Club Collaborations',
      'Add Events to Campus Calendar',
    ],
  },
  {
    role: 'ADMIN',
    label: 'Reviewer / Admin',
    persona: {
      userId: 'demo-admin-governance',
      name: 'Platform Administrator',
      email: 'admin.governance@login.cuny.edu',
      roleLayer: 'ADMIN',
      title: 'Platform Governance Administrator',
      departmentOrMajor: 'Student Association Executive Board',
      isPlatformAdmin: true,
      avatarInitials: 'PA',
    },
    clearanceLevel: 3,
    description: 'Institutional administration: review club funding requests, audit membership rosters, and manage student governance across recognized student clubs.',
    featuresUnlocked: [
      'Dedicated Admin Governance Portal',
      'Approve / Reject Club Budget Requests',
      'Full Cross-Club Roster Directory & Export',
      'Real-Time Audit Trail & System Analytics',
    ],
  },
];

/**
 * Initiates CUNY SSO authentication.
 * During pilot preview, this safely returns an explanation without redirecting to prevent unregistered domain errors.
 */
export function initiateCunySso(): {
  allowed: boolean;
  message: string;
  config: CunySsoConfig;
} {
  if (CUNY_SSO_CONFIG.isRedirectEnabled && CUNY_SSO_CONFIG.status === 'live_production') {
    // When live in production:
    if (typeof window !== 'undefined') {
      window.location.href = CUNY_SSO_CONFIG.authorityUrl;
    }
    return {
      allowed: true,
      message: 'Redirecting to official CUNY Login identity provider...',
      config: CUNY_SSO_CONFIG,
    };
  }

  // Pilot preview safe interception:
  return {
    allowed: false,
    message: SSO_EXPLANATION.summary,
    config: CUNY_SSO_CONFIG,
  };
}

/**
 * Activates a demo persona with full RBAC clearance for safe local evaluation.
 */
export function launchPreview(role: 'MEMBER' | 'LEADER' | 'ADMIN') {
  const route = { MEMBER: 'member-hub', LEADER: 'leader-portal', ADMIN: 'admin-portal' }[role];
  window.location.assign('./?demo=' + role + '#' + route);
}

export function activateDemoRole(role: 'MEMBER' | 'LEADER' | 'ADMIN', userOverride?: EcosystemUser): EcosystemUser {
  const selectedPersona = userOverride || DEMO_ROLES.find((d) => d.role === role)?.persona || DEMO_ROLES[0].persona;
  const enriched = enrichUserWithRbac(selectedPersona);
  ecosystemStore.setCurrentUser(enriched);
  return enriched;
}

/**
 * Exits demo mode and resets session back to public student visitor.
 */
export function exitDemoMode(): void {
  ecosystemStore.logout();
  if (typeof window !== 'undefined') {
    window.location.hash = '';
  }
}

/**
 * Determines whether the active session is running in Demo Mode.
 */
export function isDemoMode(user?: EcosystemUser | null): boolean {
  // During pilot preview, all mock sessions operate in demo mode
  return Boolean(user || ecosystemStore.getCurrentUser());
}

/**
 * Returns true when the user is signed in using a built-in Demo Preview persona
 * rather than a verified institutional email OTP session.
 */
export function isDemoPersona(user?: EcosystemUser | null): boolean {
  const active = user ?? ecosystemStore.getCurrentUser();
  return Boolean(active?.userId?.startsWith('demo-'));
}

// ==============================================================================
// CUNY INSTITUTIONAL EMAIL OTP VERIFICATION ENGINE
// Direct institutional authentication via official CUNY email inbox
// ==============================================================================

export const CUNY_INSTITUTIONAL_DOMAINS = [
  'spsmail.cuny.edu',
  'stu-mail.sps.cuny.edu',
  'sps.cuny.edu',
  'login.cuny.edu',
  'cuny.edu',
  'alumni.cuny.edu',
];

/**
 * Validates whether an email address belongs to a recognized CUNY institutional domain.
 */
export function isValidCunyEmail(email: string): boolean {
  if (!email || !email.includes('@')) return false;
  const parts = email.trim().toLowerCase().split('@');
  if (parts.length !== 2) return false;
  const domain = parts[1];

  return (
    CUNY_INSTITUTIONAL_DOMAINS.includes(domain) ||
    domain.endsWith('.cuny.edu') ||
    domain === 'cuny.edu'
  );
}

export interface PendingEmailOtp {
  email: string;
  code: string;
  expiresAt: number;
  generatedAt: number;
}

const OTP_STORAGE_KEY = 'cuny_pending_email_otp_v1';

export function getPendingEmailOtp(): PendingEmailOtp | null {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(OTP_STORAGE_KEY) : null;
    if (!raw) return null;
    const parsed: PendingEmailOtp = JSON.parse(raw);
    if (Date.now() > parsed.expiresAt) {
      clearPendingEmailOtp();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingEmailOtp(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(OTP_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

/**
 * Request a 6-digit verification code sent to an official CUNY email.
 * Production Institutional Student Authentication via direct inbox dispatch.
 */
export async function requestCunyEmailOtp(email: string): Promise<{
  success: boolean;
  message: string;
  isRealEmailDispatched: boolean;
  expiresInMinutes: number;
}> {
  const normalized = email.trim().toLowerCase();

  if (!isValidCunyEmail(normalized)) {
    return {
      success: false,
      message:
        'Institutional Email Required: Please enter your official CUNY email (e.g. yourname##@login.cuny.edu). Only recognized CUNY domains can be verified.',
      isRealEmailDispatched: false,
      expiresInMinutes: 0,
    };
  }

  if (verifiedPortal && !getSupabaseClient()) {
    return { success: false, message: 'Email verification is unavailable.', isRealEmailDispatched: false, expiresInMinutes: 0 };
  }
  // Strict Roster Security Policy:
  // Only active executive officers or approved club members on a roster can receive a verification code.
  // Unlisted @login.cuny.edu accounts (e.g. students from other CUNY campuses) are blocked.
  const isAuthorizedExec = ecosystemStore.isEmailAuthorizedForExecutive(normalized);
  const isAuthorizedMember = ecosystemStore.isEmailAuthorizedForMember(normalized);
  if (!verifiedPortal && !isAuthorizedExec && !isAuthorizedMember) {
    return {
      success: false,
      message:
        'Access Denied: This email is not listed on the active CUNY SPS Executive Officer Registry or an approved Club Member Roster. Please contact Student Life or your club administrator.',
      isRealEmailDispatched: false,
      expiresInMinutes: 0,
    };
  }

  // 1. If Supabase is connected, dispatch REAL email via Supabase Auth
  const { isConfigured } = getActiveSupabaseCredentials();
  if (isConfigured) {
    const sbRes = await sendSupabaseEmailOtp(normalized);
    if (!sbRes.success) {
      return {
        success: false,
        message: sbRes.message,
        isRealEmailDispatched: false,
        expiresInMinutes: 0,
      };
    }
    return {
      success: true,
      message: `A 6-digit confirmation code has been sent to ${normalized}. Please check your CUNY SPS inbox (and junk folder).`,
      isRealEmailDispatched: true,
      expiresInMinutes: 60,
    };
  }

  // 2. If Supabase is NOT configured yet:
  // Store a pending OTP locally for Dev/Mock verification,
  // BUT NEVER DISPLAY THE CODE IN THE USER INTERFACE!
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

  const pendingOtp: PendingEmailOtp = {
    email: normalized,
    code,
    expiresAt,
    generatedAt: Date.now(),
  };

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(OTP_STORAGE_KEY, JSON.stringify(pendingOtp));
    }
  } catch {
    // fallback
  }

  // Log to browser console ONLY for developers inspecting DevTools, NEVER in the DOM/UI!
  if (typeof console !== 'undefined' && console.info) {
    console.info(`[CUNY Auth Dev] Verification code generated for ${normalized}. (Code is stored securely in local session, never displayed in UI)`);
  }

  return {
    success: true,
    message: `Verification code generated for ${normalized}.`,
    isRealEmailDispatched: false,
    expiresInMinutes: 10,
  };
}

/**
 * Verifies the entered 6-digit code and resolves the student/officer persona.
 */
export async function verifyCunyEmailOtp(
  email: string,
  enteredCode: string
): Promise<{
  success: boolean;
  user?: EcosystemUser;
  error?: string;
}> {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanedCode = enteredCode.trim();

  if (verifiedPortal) {
    const client = getSupabaseClient();
    if (!client || !isValidCunyEmail(normalizedEmail)) return { success: false, error: 'CUNY verification required.' };
    const result = await verifySupabaseEmailOtp(normalizedEmail, cleanedCode);
    if (!result.success) return result;
    try {
      const user = await loadPortalUser();
      if (user.email.toLowerCase() !== normalizedEmail) throw new Error();
      return { success: true, user: enrichUserWithRbac(user) };
    } catch {
      await client.auth.signOut({ scope: 'local' });
      return { success: false, error: 'Could not confirm an approved portal account. Contact Student Life.' };
    }
  }
  // 1. Check with Supabase Auth if configured
  const { isConfigured } = getActiveSupabaseCredentials();
  if (isConfigured) {
    const sbVerify = await verifySupabaseEmailOtp(normalizedEmail, cleanedCode);
    if (!sbVerify.success) {
      return {
        success: false,
        error: sbVerify.error || 'Invalid 6-digit code. Please check your CUNY inbox or request a new code.',
      };
    }
  } else {
    // 2. Check local pending OTP
    const pending = getPendingEmailOtp();

    if (!pending) {
      return {
        success: false,
        error: 'No active verification code found or code has expired. Please request a new code.',
      };
    }

    if (pending.email !== normalizedEmail) {
      return {
        success: false,
        error: 'Verification email mismatch. Please request a new code for this email.',
      };
    }

    if (Date.now() > pending.expiresAt) {
      clearPendingEmailOtp();
      return {
        success: false,
        error: 'Verification code has expired. Please request a fresh 6-digit code.',
      };
    }

    if (pending.code !== cleanedCode) {
      return {
        success: false,
        error: 'Invalid 6-digit code. Please check your CUNY inbox or enter the code you received.',
      };
    }
  }

  // Success! Resolve persona
  clearPendingEmailOtp();

  // Strict Roster Security Policy (Executives + Approved Club Members):
  const isAuthorizedExec = ecosystemStore.isEmailAuthorizedForExecutive(normalizedEmail);
  const isAuthorizedMember = ecosystemStore.isEmailAuthorizedForMember(normalizedEmail);
  if (!verifiedPortal && !isAuthorizedExec && !isAuthorizedMember) {
    return {
      success: false,
      error:
        'Access Denied: This email is not listed on the active CUNY SPS Executive Officer Registry or an approved Club Member Roster. Please contact Student Life or your club administrator.',
    };
  }

  const matchingPersonas = findPersonasByEmail(normalizedEmail);
  let resolvedUser: EcosystemUser;

  if (matchingPersonas.length > 0) {
    const allClubIds = Array.from(new Set(matchingPersonas.flatMap((p) => p.associatedClubIds || (p.associatedClubId ? [p.associatedClubId] : []))));
    const allClubNames = Array.from(new Set(matchingPersonas.map((p) => p.associatedClubName).filter(Boolean) as string[]));
    const combinedTitles = Array.from(new Set(matchingPersonas.map((p) => p.title).filter(Boolean))).join(' & ');

    const isAdmin = matchingPersonas.some((p) => p.roleLayer === 'ADMIN');
    const isLeader = matchingPersonas.some((p) => p.roleLayer === 'LEADER');
    const primaryPersona = matchingPersonas.find((p) => p.roleLayer === 'ADMIN') || matchingPersonas[0];

    resolvedUser = {
      ...primaryPersona,
      roleLayer: isAdmin ? 'ADMIN' : (isLeader ? 'LEADER' : primaryPersona.roleLayer),
      email: normalizedEmail,
      title: matchingPersonas.length > 1 ? combinedTitles : primaryPersona.title,
      associatedClubId: primaryPersona.associatedClubId || matchingPersonas.find((p) => p.associatedClubId)?.associatedClubId,
      associatedClubIds: allClubIds.length > 0 ? allClubIds : (primaryPersona.associatedClubId ? [primaryPersona.associatedClubId] : undefined),
      associatedClubName: allClubNames.join(' & ') || primaryPersona.associatedClubName,
      isPlatformAdmin: isAdmin,
    };
  } else {
    // Resolve approved Club Member from verified roster entries
    const memberRecords = ecosystemStore.getActiveMemberRecordsByEmail(normalizedEmail);
    const primaryMember = memberRecords[0];
    const memberClubIds = Array.from(new Set(memberRecords.map((m) => m.clubId)));
    const memberClubNames = Array.from(new Set(memberRecords.map((m) => m.clubName)));

    const namePrefix = normalizedEmail.split('@')[0];
    const formattedName =
      primaryMember?.name ||
      namePrefix
        .split(/[._-]/)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');

    const initials = formattedName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    resolvedUser = {
      userId: primaryMember?.memberId || `user-sps-${Date.now()}`,
      name: formattedName || 'CUNY SPS Student Member',
      email: normalizedEmail,
      roleLayer: 'MEMBER',
      title: 'Verified CUNY SPS Club Member',
      departmentOrMajor: primaryMember?.major || 'CUNY SPS Student',
      associatedClubId: memberClubIds[0],
      associatedClubIds: memberClubIds.length > 0 ? memberClubIds : undefined,
      associatedClubName: memberClubNames.join(' & ') || undefined,
      avatarInitials: initials || 'CS',
    };
  }

  const enriched = enrichUserWithRbac(resolvedUser);
  ecosystemStore.setCurrentUser(enriched);

  return {
    success: true,
    user: enriched,
  };
}

