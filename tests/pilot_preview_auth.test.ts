import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { PilotBanner } from '../src/components/PilotBanner';
import {
  AccessibilityMenu,
  A11Y_STORAGE_KEY,
  DEFAULT_A11Y_PREFS,
  loadAccessibilityPrefs,
} from '../src/components/AccessibilityMenu';
import { RoleLoginModal } from '../src/components/RoleLoginModal';
import { StudentDiscoveryApp } from '../src/components/StudentDiscoveryApp';
import { CunyEmailOtpModal } from '../src/components/CunyEmailOtpModal';
import {
  CUNY_SSO_CONFIG,
  DEMO_ROLES,
  initiateCunySso,
  activateDemoRole,
  isDemoMode,
  isValidCunyEmail,
  requestCunyEmailOtp,
  verifyCunyEmailOtp,
  getPendingEmailOtp,
  clearPendingEmailOtp,
} from '../src/lib/cunyAuth';
import {
  resolveDesignatedDashboard,
  RBAC_ROLE_MATRIX,
  canLeaderAccessClub,
  verifyRouteAccess,
} from '../src/utils/rbac';
import { ecosystemStore, EcosystemUser, SHARED_STUDENT_LIFE_TEMPLATES } from '../src/data/ecosystemStore';
import { CLUBS_DATA, DiscoveryEvent } from '../src/data/clubDiscoveryData';
import { ClubLeaderTasksBoard } from '../src/components/ClubLeaderTasksBoard';
import { ClubLeaderWorkspaceModal } from '../src/components/ClubLeaderWorkspaceModal';
import { CunyLoginPortalView } from '../src/components/CunyLoginPortalView';
import { AdminPortalView } from '../src/components/AdminPortalView';
import { MemberDashboardModal } from '../src/components/MemberDashboardModal';
import { ClubCommunityToolsPanel } from '../src/components/ClubCommunityToolsPanel';
import { DedicatedCalendarView } from '../src/components/DedicatedCalendarView';
import {
  getAllowedRsvpModes,
  resolveLocationOnFormatChange,
  sanitizeEventLocationForFormat,
} from '../src/utils/schoolCalendarSync';

// Ensure in-memory localStorage for Node test runner
if (typeof globalThis.localStorage === 'undefined' || !globalThis.localStorage?.getItem) {
  const store = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  } as any;
}

test('Requirement 1: Pilot Preview Banner renders required text and safety notice', () => {
  const html = renderToString(React.createElement(PilotBanner));

  assert.match(html, /Pilot Preview/i, 'Must contain "Pilot Preview" header');
  assert.match(
    html,
    /Student prototype for testing &amp; demonstration/i,
    'Must state student prototype for testing'
  );
  assert.match(
    html,
    /@login\.cuny\.edu/i,
    'Must mention @login.cuny.edu verification'
  );
});

test('Requirement 2: Plan B CUNY Email Verification button is featured and replaces broken SSO Part A', () => {
  const html = renderToString(React.createElement(StudentDiscoveryApp));

  // "Sign in with CUNY Email" is prominently rendered
  assert.match(html, /Sign in with CUNY Email/i, 'Sign in with CUNY Email button must be visible in UI');

  // Broken SSO redirection warning button must be completely removed from user UI
  assert.doesNotMatch(html, /Pending IT SSO/i, 'Pending IT SSO badge must not appear in primary UI');
  assert.doesNotMatch(html, /href="https:\/\/managelogin\.cuny\.edu/i, 'Must not directly trigger unhandled external navigation');

  // External SSO redirect is blocked safely
  const ssoAttempt = initiateCunySso();
  assert.equal(ssoAttempt.allowed, false, 'External redirection must be disabled in pilot build');
});

test('Requirement 3: Demo Role Switcher provides Student Member, Club Leader, and Reviewer/Admin roles', () => {
  assert.ok(DEMO_ROLES.length >= 3, 'Must support at least 3 distinct demo roles');

  const memberRole = DEMO_ROLES.find((r) => r.role === 'MEMBER');
  const leaderRole = DEMO_ROLES.find((r) => r.role === 'LEADER');
  const adminRole = DEMO_ROLES.find((r) => r.role === 'ADMIN');

  assert.ok(memberRole, 'Must include Student Member role');
  assert.ok(leaderRole, 'Must include Club Leader role');
  assert.ok(adminRole, 'Must include Reviewer / Admin role');

  // Check RBAC Clearance Matrix
  assert.equal(RBAC_ROLE_MATRIX.MEMBER.clearanceLevel, 1);
  assert.equal(RBAC_ROLE_MATRIX.LEADER.clearanceLevel, 2);
  assert.equal(RBAC_ROLE_MATRIX.ADMIN.clearanceLevel, 3);
});

test('Requirement 3: RoleLoginModal renders Enter Demo Preview and Role Switcher options', () => {
  const modalHtml = renderToString(
    React.createElement(RoleLoginModal, {
      isOpen: true,
      onClose: () => {},
      currentUser: null,
      onSelectUser: () => {},
    })
  );

  assert.match(modalHtml, /Enter Demo Preview/i, 'Must provide "Enter Demo Preview" option');
  assert.match(modalHtml, /Student Member/i, 'Must offer Student Member clearance');
  assert.match(modalHtml, /Club Leader/i, 'Must offer Club Leader clearance');
  assert.match(modalHtml, /Reviewer \/ Admin/i, 'Must offer Reviewer/Admin clearance');
});

test('Requirement 3: Demo Mode indicator is displayed in header when active with switch/exit controls', () => {
  const demoUser = activateDemoRole('LEADER');
  assert.equal(isDemoMode(demoUser), true, 'Must register as demo mode');

  const html = renderToString(
    React.createElement(StudentDiscoveryApp, {
      currentUser: demoUser,
    })
  );

  assert.match(html, /Demo Mode/i, 'Must render Demo Mode badge in header');
  assert.match(html, /Club Executive Leader/i, 'Must display active demo persona name');
  assert.match(html, /Leader/i, 'Must display Leader Workspace control');
});

test('Requirement: Draggable Tasks Board enables Kanban workflow and touch listeners', () => {
  // Add a fresh task (board starts clean with 0 pre-seeded dummy tasks)
  const newTask = ecosystemStore.addClubTask({
    clubId: 'club-ai',
    title: 'Automated Test Deliverable',
    description: 'Verifying Kanban drag-and-drop store mechanics',
    assigneeName: 'Sample Person 3',
    priority: 'High',
    category: 'Event Operations',
    dueDate: '2026-12-15',
    status: 'todo',
  });
  assert.ok(newTask.id, 'New task must receive an ID');

  const afterAdd = ecosystemStore.getClubTasks('club-ai');
  assert.ok(afterAdd.some((t) => t.id === newTask.id), 'Newly added task must exist in store');

  // Move task in store
  ecosystemStore.moveClubTask(newTask.id, 'in_progress');
  const updatedTasks = ecosystemStore.getClubTasks('club-ai');
  const updatedTask = updatedTasks.find((t) => t.id === newTask.id);
  assert.equal(updatedTask?.status, 'in_progress', 'Task status must update upon move');

  // Test React rendering of ClubLeaderTasksBoard while card is present
  const mockUser: EcosystemUser = {
    userId: 'user-abdul-ai',
    name: 'Sample Person 3',
    email: 'pilot.fixturec@login.cuny.edu',
    title: 'AI Club President',
    roleLayer: 'LEADER',
    departmentOrMajor: 'CUNY SPS Student',
    avatarInitials: 'AR',
    associatedClubId: 'club-ai',
    associatedClubName: 'Artificial Intelligence Club',
  };

  const html = renderToString(
    React.createElement(ClubLeaderTasksBoard, {
      clubId: 'club-ai',
      clubName: 'Artificial Intelligence Club',
      currentUser: mockUser,
    })
  );

  // Kanban Columns & Attributes
  assert.match(html, /To Do/i, 'Must render To Do column');
  assert.match(html, /In Progress/i, 'Must render In Progress column');
  assert.match(html, /Under Review/i, 'Must render Under Review column');
  assert.match(html, /Completed/i, 'Must render Completed column');
  assert.match(html, /draggable="true"/i, 'Cards must have HTML5 draggable attribute enabled');
  assert.match(html, /data-column-id="todo"/i, 'Columns must have data-column-id for touch drop identification');
  assert.match(html, /Filter tasks or assignees/i, 'Search bar must be present');

  // Clean up test task
  ecosystemStore.deleteClubTask(newTask.id);
  const afterDelete = ecosystemStore.getClubTasks('club-ai');
  assert.equal(afterDelete.some((t) => t.id === newTask.id), false, 'Deleted task must be removed');
});

test('Strict Executive Level Access: Single-club and multi-club leaders have strictly scoped club workspace access', () => {
  const msaLeader: EcosystemUser = {
    userId: 'user-vasilah-msa',
    name: 'Sample Person 6',
    email: 'pilot.fixturef@login.cuny.edu',
    title: 'MSA Vice President',
    roleLayer: 'LEADER',
    departmentOrMajor: 'CUNY SPS Student',
    avatarInitials: 'VS',
    associatedClubId: 'club-msa',
    associatedClubIds: ['club-msa'],
    associatedClubName: 'Muslim Students Association (MSA)',
  };

  const aiLeaderOnly: EcosystemUser = {
    userId: 'user-alina-ai',
    name: 'Sample Person 5',
    email: 'pilot.fixturee@login.cuny.edu',
    title: 'AI Club Treasurer',
    roleLayer: 'LEADER',
    departmentOrMajor: 'CUNY SPS Student',
    avatarInitials: 'AR',
    associatedClubId: 'club-ai',
    associatedClubIds: ['club-ai'],
    associatedClubName: 'Artificial Intelligence Club',
  };

  const multiClubPresident: EcosystemUser = {
    userId: 'user-abdul-multi',
    name: 'Sample Person 3',
    email: 'pilot.fixturec@login.cuny.edu',
    title: 'AI Club President & MSA President',
    roleLayer: 'LEADER',
    departmentOrMajor: 'CUNY SPS Student',
    avatarInitials: 'AR',
    associatedClubId: 'club-ai',
    associatedClubIds: ['club-ai', 'club-msa'],
    associatedClubName: 'AI Club & MSA',
  };

  const multiClubMehreen: EcosystemUser = {
    userId: 'user-mehreen-multi',
    name: 'Sample Person 4',
    email: 'pilot.fixtured@login.cuny.edu',
    title: 'AI Club Secretary & MSA Treasurer',
    roleLayer: 'LEADER',
    departmentOrMajor: 'CUNY SPS Student',
    avatarInitials: 'MG',
    associatedClubId: 'club-ai',
    associatedClubIds: ['club-ai', 'club-msa'],
    associatedClubName: 'AI Club & MSA',
  };

  const platformAdmin: EcosystemUser = {
    userId: 'user-parsh-admin',
    name: 'Sample Person 1',
    email: 'pilot.fixturea@login.cuny.edu',
    title: 'Student Association Co-Chair',
    roleLayer: 'ADMIN',
    departmentOrMajor: 'Student Association Executive Board',
    avatarInitials: 'PL',
  };

  // 1. Single-club MSA Leader can access MSA leader portal, CANNOT access AI Club or Gaming Club
  assert.equal(canLeaderAccessClub(msaLeader, 'club-msa'), true, 'MSA Leader must have access to MSA leader workspace');
  assert.equal(canLeaderAccessClub(msaLeader, 'club-ai'), false, 'MSA Leader MUST NOT access AI Club workspace');
  assert.equal(canLeaderAccessClub(msaLeader, 'club-gaming'), false, 'MSA Leader MUST NOT access Gaming Club workspace');

  // 2. Single-club AI Leader can access AI Club leader portal, CANNOT access MSA
  assert.equal(canLeaderAccessClub(aiLeaderOnly, 'club-ai'), true, 'AI Club Leader must have access to AI Club');
  assert.equal(canLeaderAccessClub(aiLeaderOnly, 'club-msa'), false, 'AI-only Leader MUST NOT access MSA workspace');
  assert.equal(canLeaderAccessClub(aiLeaderOnly, 'club-gaming'), false, 'AI-only Leader MUST NOT access Gaming Club workspace');

  // 3. Multi-club President Sample Person 3 can access BOTH AI Club AND MSA
  assert.equal(canLeaderAccessClub(multiClubPresident, 'club-ai'), true, 'Sample Person 3 must have access to AI Club');
  assert.equal(canLeaderAccessClub(multiClubPresident, 'club-msa'), true, 'Sample Person 3 must have access to MSA as President');
  assert.equal(canLeaderAccessClub(multiClubPresident, 'club-gaming'), false, 'Sample Person 3 MUST NOT access Gaming Club');
  assert.equal(canLeaderAccessClub(multiClubPresident, 'club-finance'), false, 'Sample Person 3 MUST NOT access Finance Club');

  // 4. Multi-club Executive Sample Person 4 can access BOTH AI Club (Secretary) AND MSA (Treasurer)
  assert.equal(canLeaderAccessClub(multiClubMehreen, 'club-ai'), true, 'Sample Person 4 must have access to AI Club');
  assert.equal(canLeaderAccessClub(multiClubMehreen, 'club-msa'), true, 'Sample Person 4 must have access to MSA as Treasurer');
  assert.equal(canLeaderAccessClub(multiClubMehreen, 'club-gaming'), false, 'Sample Person 4 MUST NOT access Gaming Club');

  // 5. Leaders CANNOT access Admin Portal (#admin-portal)
  const msaAdminAccess = verifyRouteAccess('#admin-portal', msaLeader);
  assert.equal(msaAdminAccess.allowed, false, 'MSA Leader MUST NOT have access to Admin Portal');
  const abdulAdminAccess = verifyRouteAccess('#admin-portal', multiClubPresident);
  assert.equal(abdulAdminAccess.allowed, false, 'Club President MUST NOT have access to Admin Portal');

  // 6. Platform Admin (Level 3) has access to Admin Portal and oversight of all clubs
  const adminAccess = verifyRouteAccess('#admin-portal', platformAdmin);
  assert.equal(adminAccess.allowed, true, 'Platform Admin must have access to Admin Portal');
  assert.equal(canLeaderAccessClub(platformAdmin, 'club-msa'), true, 'Admin can oversee MSA');
  assert.equal(canLeaderAccessClub(platformAdmin, 'club-ai'), true, 'Admin can oversee AI Club');

  // 7. Verify dynamic @login.cuny.edu executive officers roster resolution
  const resolvedMsa = ecosystemStore.findPersonasByEmail('pilot.fixturef@login.cuny.edu');
  assert.ok(resolvedMsa.length > 0, 'Must find Vasilah with @login.cuny.edu');
  assert.equal(resolvedMsa[0].associatedClubId, 'club-msa');

  const resolvedAbdul = ecosystemStore.findPersonasByEmail('pilot.fixturec@login.cuny.edu');
  assert.ok(resolvedAbdul.length >= 2, 'Sample Person 3 must have executive officer records for AI Club and MSA');
  const abdulClubs = resolvedAbdul.map((a) => a.associatedClubId);
  assert.ok(abdulClubs.includes('club-ai'), 'Must include club-ai');
  assert.ok(abdulClubs.includes('club-msa'), 'Must include club-msa');

  const resolvedMehreen = ecosystemStore.findPersonasByEmail('pilot.fixtured@login.cuny.edu');
  assert.ok(resolvedMehreen.length >= 2, 'Sample Person 4 must have executive officer records for AI Club and MSA');
  const mehreenClubs = resolvedMehreen.map((m) => m.associatedClubId);
  assert.ok(mehreenClubs.includes('club-ai'), 'Must include club-ai');
  assert.ok(mehreenClubs.includes('club-msa'), 'Must include club-msa');

  const resolvedAdmin = ecosystemStore.findPersonasByEmail('pilot.fixturea@login.cuny.edu');
  assert.ok(resolvedAdmin.length > 0, 'Must find Parsh with @login.cuny.edu');
  assert.equal(resolvedAdmin[0].roleLayer, 'ADMIN');
});

test('Privacy: Student and officer emails are NOT visibly printed on login modals or public rosters', () => {
  // 1. CunyEmailOtpModal must NOT display auto-fill email list
  const otpModalHtml = renderToString(
    React.createElement(CunyEmailOtpModal, {
      isOpen: true,
      onClose: () => {},
    })
  );

  assert.doesNotMatch(otpModalHtml, /Quick Test Accounts/i, 'Must not display quick test accounts section');
  assert.doesNotMatch(otpModalHtml, /abdul\.rahman45@login\.cuny\.edu/i, 'Must not print officer email addresses in OTP modal');
  assert.doesNotMatch(otpModalHtml, /vasilah\.siddiqui/i, 'Must not print officer email addresses in OTP modal');

  // 2. CunyLoginPortalView must NOT print sample emails
  const loginPortalHtml = renderToString(
    React.createElement(CunyLoginPortalView, {
      initialEmail: '',
    })
  );

  assert.doesNotMatch(loginPortalHtml, /Sample CUNY Accounts/i, 'Must not display sample CUNY accounts with emails');
  assert.doesNotMatch(loginPortalHtml, /abdul\.rahman45@login\.cuny\.edu/i, 'Must not display sample emails in login view');

  // 3. StudentDiscoveryApp public club detail roster must NOT expose personal student emails
  const discoveryHtml = renderToString(
    React.createElement(StudentDiscoveryApp)
  );

  assert.doesNotMatch(discoveryHtml, /mailto:ABDUL\.RAHMAN45/i, 'Public club directory must not expose officer mailto links');

  // 4. AdminPortalView must NOT display speculative compliance reports, fake co-chair counts, or roster count columns
  const adminPortalHtml = renderToString(
    React.createElement(AdminPortalView, {
      currentUser: {
        userId: 'admin-parsh',
        name: 'Parsh',
        email: 'pilot.fixturea@login.cuny.edu',
        roleLayer: 'ADMIN',
        title: 'Platform Admin',
        departmentOrMajor: 'Student Life',
        avatarInitials: 'PL',
      },
    })
  );

  assert.doesNotMatch(adminPortalHtml, /CUNY Central Compliance & Reports/i, 'Must not render compliance reports tab');
  assert.doesNotMatch(adminPortalHtml, /68.*Co-Chairs/i, 'Must not render fake 68 co-chairs metric');
  assert.doesNotMatch(adminPortalHtml, /Roster Count/i, 'Must not render unmaintainable roster count column');
  assert.doesNotMatch(adminPortalHtml, /Verified Leaders/i, 'Must not render unmaintainable verified leaders column');
  assert.match(adminPortalHtml, /Authorized Officers/i, 'Must render dynamic authorized officers card');
});

test('Requirement: Phone view responsiveness prevents horizontal cutoff', () => {
  const aiLeader: EcosystemUser = {
    userId: 'user-abdul-ai',
    name: 'Sample Person 3',
    email: 'pilot.fixturec@login.cuny.edu',
    title: 'AI Club President',
    roleLayer: 'LEADER',
    departmentOrMajor: 'CUNY SPS Student',
    avatarInitials: 'AR',
    associatedClubId: 'club-ai',
    associatedClubName: 'Artificial Intelligence Club',
  };

  const html = renderToString(
    React.createElement(ClubLeaderWorkspaceModal, {
      isOpen: true,
      currentUser: aiLeader,
      isPageMode: true,
      onClose: () => {},
    })
  );

  // Tab container must have overflow-x-auto, no-scrollbar, and flex-nowrap to prevent cutoff
  assert.match(html, /overflow-x-auto/i, 'Tab navigation bar must support smooth horizontal scrolling');
  assert.match(html, /flex-nowrap/i, 'Tabs must not break or truncate haphazardly');
  assert.match(html, /whitespace-nowrap/i, 'Tab buttons must have whitespace-nowrap to prevent squished labels');

  // Container must use responsive padding for mobile viewports
  assert.match(html, /p-0 sm:p-4 md:p-6/i, 'Page mode container must be full-bleed on mobile');
  assert.match(html, /rounded-none sm:rounded-2xl/i, 'Card must be edge-to-edge on mobile phones to maximize width');
});

test('Plan B: CUNY institutional email domain validation restricts access to authentic CUNY domains', () => {
  // Accepted institutional domains
  assert.equal(isValidCunyEmail('student.name@spsmail.cuny.edu'), true, 'Must accept @spsmail.cuny.edu');
  assert.equal(isValidCunyEmail('student.name@stu-mail.sps.cuny.edu'), true, 'Must accept @stu-mail.sps.cuny.edu');
  assert.equal(isValidCunyEmail('faculty@sps.cuny.edu'), true, 'Must accept @sps.cuny.edu');
  assert.equal(isValidCunyEmail('admin@login.cuny.edu'), true, 'Must accept @login.cuny.edu');
  assert.equal(isValidCunyEmail('pilot.fixturea@cuny.edu'), true, 'Must accept @cuny.edu');
  assert.equal(isValidCunyEmail('student@baruch.cuny.edu'), true, 'Must accept CUNY college subdomains');
  assert.equal(isValidCunyEmail('alumni.test@alumni.cuny.edu'), true, 'Must accept @alumni.cuny.edu');

  // Rejected personal and non-CUNY domains
  assert.equal(isValidCunyEmail('student@gmail.com'), false, 'Must reject @gmail.com');
  assert.equal(isValidCunyEmail('student@yahoo.com'), false, 'Must reject @yahoo.com');
  assert.equal(isValidCunyEmail('student@outlook.com'), false, 'Must reject @outlook.com');
  assert.equal(isValidCunyEmail(''), false, 'Must reject empty string');
  assert.equal(isValidCunyEmail('invalid-string'), false, 'Must reject invalid string');
});

test('Plan B: requestCunyEmailOtp generates a 6-digit verification code with 10-minute expiry', async () => {
  clearPendingEmailOtp();

  // Non-institutional email is rejected immediately
  const rejectRes = await requestCunyEmailOtp('impostor@gmail.com');
  assert.equal(rejectRes.success, false);
  assert.match(rejectRes.message, /Institutional Email Required/i);

  // Valid CUNY student email succeeds
  const testEmail = 'pilot.fixturec@login.cuny.edu';
  const res = await requestCunyEmailOtp(testEmail);

  assert.equal(res.success, true);
  assert.equal(res.expiresInMinutes, 10);

  // Verify storage has the code securely without displaying on screen
  const pending = getPendingEmailOtp();
  assert.ok(pending);
  assert.equal(pending.email, testEmail);
  assert.match(pending.code, /^\d{6}$/, 'Code must be exactly 6 digits');
  assert.ok(pending.expiresAt > Date.now());
});

test('Plan B: verifyCunyEmailOtp authenticates student and assigns RBAC clearance strictly based on dynamic executive roster', async () => {
  clearPendingEmailOtp();

  const testEmail = 'pilot.fixturec@login.cuny.edu';
  await requestCunyEmailOtp(testEmail);
  const correctCode = getPendingEmailOtp()!.code;

  // 1. Rejects wrong code
  const wrongCodeRes = await verifyCunyEmailOtp(testEmail, '000000');
  assert.equal(wrongCodeRes.success, false);
  assert.match(wrongCodeRes.error!, /Invalid 6-digit code/i);

  // 2. Rejects email mismatch
  const wrongEmailRes = await verifyCunyEmailOtp('other.student@login.cuny.edu', correctCode);
  assert.equal(wrongEmailRes.success, false);
  assert.match(wrongEmailRes.error!, /email mismatch/i);

  // 3. Validates correct code and resolves known leader persona (Sample Person 3)
  const successRes = await verifyCunyEmailOtp(testEmail, correctCode);
  assert.equal(successRes.success, true);
  assert.ok(successRes.user);
  assert.equal(successRes.user.email, testEmail);
  assert.equal(successRes.user.name, 'Sample Person 3');
  assert.equal(successRes.user.roleLayer, 'LEADER');
  assert.equal(successRes.user.clearanceLevel, 2);
  assert.equal(successRes.user.associatedClubId, 'club-ai');

  // Verify session saved in store
  assert.equal(ecosystemStore.getCurrentUser()?.email, testEmail);

  // 4. Non-executive or unlisted CUNY email is strictly rejected with Access Denied message
  clearPendingEmailOtp();
  const unlistedStudentEmail = 'regular.student99@login.cuny.edu';
  const rejectUnlisted = await requestCunyEmailOtp(unlistedStudentEmail);
  assert.equal(rejectUnlisted.success, false);
  assert.match(rejectUnlisted.message, /Access Denied: This email is not listed on the active CUNY SPS Executive Officer Registry/i);
});

test('Security & Handover: Admin can add, remove, and replace executive officers dynamically upon graduation', async () => {
  // 1. Test adding an executive officer
  const newOfficerEmail = 'incoming.president26@login.cuny.edu';
  assert.equal(ecosystemStore.isEmailAuthorizedForExecutive(newOfficerEmail), false);

  const added = ecosystemStore.addExecutiveOfficer({
    name: 'Tariq Al-Mansoor',
    email: newOfficerEmail,
    roleLayer: 'LEADER',
    title: 'AI Club Co-President',
    departmentOrMajor: 'Computer Science',
    associatedClubId: 'club-ai',
    associatedClubName: 'Artificial Intelligence Club',
  });

  assert.ok(added.id);
  assert.equal(ecosystemStore.isEmailAuthorizedForExecutive(newOfficerEmail), true);

  // 2. Test graduation handover (replace outgoing officer with incoming elected officer)
  const successorEmail = 'successor.student27@login.cuny.edu';
  const handoverResult = ecosystemStore.replaceExecutiveOfficer(added.id, {
    name: 'Zoya Chen',
    email: successorEmail,
    title: 'AI Club President',
  });

  assert.equal(handoverResult.success, true);
  assert.ok(handoverResult.newOfficer);

  // Outgoing officer's executive privileges are immediately revoked
  const allOfficers = ecosystemStore.getExecutiveOfficers();
  const outgoingRecord = allOfficers.find((o) => o.id === added.id);
  assert.equal(outgoingRecord?.status, 'Graduated', 'Outgoing officer status must be Graduated');
  assert.equal(ecosystemStore.isEmailAuthorizedForExecutive(newOfficerEmail), false, 'Outgoing officer must lose executive authorization');

  // Graduated officer CANNOT receive a verification code
  const graduatedOtpAttempt = await requestCunyEmailOtp(newOfficerEmail);
  assert.equal(graduatedOtpAttempt.success, false);
  assert.match(graduatedOtpAttempt.message, /Access Denied: This email is not listed on the active CUNY SPS Executive Officer Registry/i);

  // Incoming officer is immediately active and can receive code
  assert.equal(ecosystemStore.isEmailAuthorizedForExecutive(successorEmail), true, 'Incoming successor must be authorized');
  const incomingOtpAttempt = await requestCunyEmailOtp(successorEmail);
  assert.equal(incomingOtpAttempt.success, true);

  // 3. Test direct revocation & permanent removal from Official Club Executive Roster
  const revoked = ecosystemStore.removeExecutiveOfficer(handoverResult.newOfficer.id);
  assert.equal(revoked, true);
  assert.equal(ecosystemStore.isEmailAuthorizedForExecutive(successorEmail), false, 'Revoked officer loses executive privilege');
  const revokedOtpAttempt = await requestCunyEmailOtp(successorEmail);
  assert.equal(revokedOtpAttempt.success, false);
  assert.match(revokedOtpAttempt.message, /Access Denied: This email is not listed on the active CUNY SPS Executive Officer Registry/i);

  const deletedExec = ecosystemStore.deleteExecutiveOfficer(handoverResult.newOfficer.id);
  assert.equal(deletedExec, true, 'Admin must be able to permanently remove an executive from the roster');
  assert.equal(
    ecosystemStore.getExecutiveOfficers().some((o) => o.id === handoverResult.newOfficer!.id),
    false,
    'Deleted executive officer record must be removed from roster'
  );
  const deletedOutgoing = ecosystemStore.deleteExecutiveOfficer(added.id);
  assert.equal(deletedOutgoing, true, 'Admin can clean up archived/graduated entries');
});

test('RBAC Isolation & Level 2 Access: Sample Person 8 is strictly Level 2 MSA Marketing Lead & Social Media Coordinator', () => {
  const asmaPersonas = ecosystemStore.findPersonasByEmail('pilot.fixtureh@login.cuny.edu');
  assert.ok(asmaPersonas.length >= 1, 'Sample Person 8 must have records for Leader');
  const roles = asmaPersonas.map((p) => p.roleLayer);
  assert.equal(roles.includes('ADMIN'), false, 'Must NOT be in Reviewer/Admin Level 3');
  assert.ok(roles.includes('LEADER'), 'Must be in Level 2 Leader');

  const leaderPersona = asmaPersonas.find((p) => p.roleLayer === 'LEADER')!;
  assert.equal(leaderPersona.title, 'MSA Marketing Lead & Social Media Coordinator');
  assert.equal(leaderPersona.associatedClubId, 'club-msa');

  // Leader access validation
  assert.equal(canLeaderAccessClub(leaderPersona, 'club-msa'), true, 'Leader access allowed for MSA');
  assert.equal(canLeaderAccessClub(leaderPersona, 'club-ai'), false, 'Leader access isolated from unassigned clubs (AI Club)');
  assert.equal(verifyRouteAccess('#admin-portal', leaderPersona).allowed, false, 'Leader persona cannot enter Admin Portal');
});

test('Dynamic Officer Access: Emails added by admins receive leader page access restricted to their club', () => {
  const dynamicLeaderEmail = 'dynamic.leader2026@login.cuny.edu';
  ecosystemStore.addExecutiveOfficer({
    name: 'Dynamic Elected Officer',
    email: dynamicLeaderEmail,
    roleLayer: 'LEADER',
    title: 'MSA Vice President',
    departmentOrMajor: 'CUNY SPS Student',
    associatedClubId: 'club-msa',
    associatedClubName: 'Muslim Students Association (MSA)',
  });

  const matched = ecosystemStore.findPersonasByEmail(dynamicLeaderEmail);
  assert.ok(matched.length > 0, 'Must resolve dynamically added officer by email');
  assert.equal(matched[0].associatedClubId, 'club-msa');

  // Can access assigned club
  assert.equal(canLeaderAccessClub(matched[0], 'club-msa'), true, 'Must have access to assigned club workspace');
  // Denied access to other clubs
  assert.equal(canLeaderAccessClub(matched[0], 'club-ai'), false, 'Must be denied access to unassigned club workspace');
  // Denied access to admin view
  assert.equal(verifyRouteAccess('#admin-portal', matched[0]).allowed, false, 'Leader cannot access Admin Portal');
});

test('Strict Admin View: AdminPortalView blocks non-admin users from viewing admin governance', () => {
  const nonAdminLeader: EcosystemUser = {
    userId: 'test-leader',
    name: 'Test Leader',
    email: 'leader.test@login.cuny.edu',
    roleLayer: 'LEADER',
    title: 'Club Leader',
    departmentOrMajor: 'CUNY SPS',
    avatarInitials: 'TL',
  };

  const restrictedHtml = renderToString(
    React.createElement(AdminPortalView, {
      currentUser: nonAdminLeader,
    })
  );

  assert.match(restrictedHtml, /Access Restricted/i, 'Must display Access Restricted screen for non-admins');
  assert.match(restrictedHtml, /strictly restricted to Level 3 Platform Administrators/i);
  assert.doesNotMatch(restrictedHtml, /Platform Governance Portal • Full Admin Clearance/i, 'Must not render governance dashboard');
});

test('Clean Production UI: Modals do not contain Plan B artifacts or hardcoded persona names next to clearance levels', () => {
  const otpModalHtml = renderToString(
    React.createElement(CunyEmailOtpModal, {
      isOpen: true,
      onClose: () => {},
    })
  );

  assert.doesNotMatch(otpModalHtml, /Plan B/i, 'Must not render "Plan B" in OTP modal');
  assert.match(otpModalHtml, /Institutional Verification/i, 'Must render institutional badge');

  const roleModalHtml = renderToString(
    React.createElement(RoleLoginModal, {
      isOpen: true,
      onClose: () => {},
      currentUser: null,
      onSelectUser: () => {},
    })
  );

  assert.doesNotMatch(roleModalHtml, /Persona:\s*Taylor Jordan/i, 'Must not display persona name next to clearance level');
  assert.doesNotMatch(roleModalHtml, /Persona:\s*Sample Person 3/i, 'Must not display persona name next to clearance level');
  assert.doesNotMatch(roleModalHtml, /Persona:\s*Parshotam Lal/i, 'Must not display persona name next to clearance level');
});

test('Feature: Club Leader and Admin Social Media Management (WhatsApp, Instagram, Website)', () => {
  // 1. Leader updating their own club's social media
  const aiClubId = 'club-ai';
  ecosystemStore.updateClubSocials(aiClubId, {
    whatsapp: 'https://chat.whatsapp.com/TestAiChat123',
    instagram: '@cuny_sps_ai_club',
    website: 'https://openlab.sps.cuny.edu/ai-club/',
  });

  const aiSocials = ecosystemStore.getClubSocials(aiClubId);
  assert.equal(aiSocials.whatsapp, 'https://chat.whatsapp.com/TestAiChat123');
  assert.equal(aiSocials.instagram, 'https://www.instagram.com/cuny_sps_ai_club/');
  assert.equal(aiSocials.website, 'https://openlab.sps.cuny.edu/ai-club/');

  // Verify in-catalog channels reflect the updated social channels
  const updatedAiClub = CLUBS_DATA.find((c) => c.clubId === aiClubId)!;
  const whatsappChannel = updatedAiClub.channels.find((ch) => ch.platform === 'whatsapp');
  const instagramChannel = updatedAiClub.channels.find((ch) => ch.platform === 'instagram');
  const websiteChannel = updatedAiClub.channels.find((ch) => ch.platform === 'website');

  assert.ok(whatsappChannel, 'Must have WhatsApp channel');
  assert.equal(whatsappChannel?.url, 'https://chat.whatsapp.com/TestAiChat123');
  assert.ok(instagramChannel, 'Must have Instagram channel');
  assert.equal(instagramChannel?.url, 'https://www.instagram.com/cuny_sps_ai_club/');
  assert.ok(websiteChannel, 'Must have Website channel');
  assert.equal(websiteChannel?.url, 'https://openlab.sps.cuny.edu/ai-club/');

  // 2. Admin updating ANY club's social media (e.g. Disability Access Club)
  const dacClubId = 'club-disability-access';
  ecosystemStore.updateClubSocials(dacClubId, {
    whatsapp: 'https://chat.whatsapp.com/DacCommunityRoom',
    instagram: 'dac_cunysps',
    website: 'https://openlab.sps.cuny.edu/dac/',
  });

  const dacSocials = ecosystemStore.getClubSocials(dacClubId);
  assert.equal(dacSocials.whatsapp, 'https://chat.whatsapp.com/DacCommunityRoom');
  assert.equal(dacSocials.instagram, 'https://www.instagram.com/dac_cunysps/');
  assert.equal(dacSocials.website, 'https://openlab.sps.cuny.edu/dac/');

  // 3. Clear/remove a channel
  ecosystemStore.updateClubSocials(dacClubId, {
    whatsapp: '',
  });
  const updatedDacClub = CLUBS_DATA.find((c) => c.clubId === dacClubId)!;
  assert.equal(updatedDacClub.channels.some((ch) => ch.platform === 'whatsapp'), false, 'Empty string must remove channel');
});

test('Feature: Club Leader and Admin Event Creation and Calendar Publishing', () => {
  const customEventId = `event-custom-unit-test-${Date.now()}`;
  const testEvent: DiscoveryEvent = {
    eventId: customEventId,
    clubId: 'club-ai',
    clubName: 'Artificial Intelligence Club',
    title: 'Executive AI Prompt Hackathon',
    description: 'Hands-on session for CUNY SPS student developers.',
    date: '2026-12-15',
    time: '6:30 PM',
    format: 'Virtual',
    location: 'Zoom (Virtual)',
    url: 'https://openlab.sps.cuny.edu/ai-club/event/hackathon',
  };

  // Add event
  ecosystemStore.addEvent(testEvent);

  // Check event exists in all events and club events
  const aiEvents = ecosystemStore.getClubEvents('club-ai');
  const found = aiEvents.find((e) => e.eventId === customEventId);
  assert.ok(found, 'Must find newly created event in club events list');
  assert.equal(found?.title, 'Executive AI Prompt Hackathon');
  assert.equal(found?.time, '6:30 PM');

  // Delete event
  ecosystemStore.deleteEvent(customEventId);
  const aiEventsAfterDelete = ecosystemStore.getClubEvents('club-ai');
  assert.equal(aiEventsAfterDelete.some((e) => e.eventId === customEventId), false, 'Deleted event must be removed');
});

test('Feature: Admin Chartering and Adding New Clubs', () => {
  const newClubData = {
    name: 'Robotics & Hardware Society',
    shortCode: 'ROBO',
    category: 'Academic & Technology',
    description: 'Hands-on IoT, microcontroller, and robotics community for CUNY SPS engineers.',
    contactEmail: 'robotics@spsmail.cuny.edu',
    whoItWelcomes: 'Welcomes all students interested in embedded hardware and robotics.',
    whatsapp: 'https://chat.whatsapp.com/RoboBuildRoom',
    instagram: '@cuny_robotics',
    website: 'https://openlab.sps.cuny.edu/robotics/',
  };

  const createdClub = ecosystemStore.addClub(newClubData);

  assert.ok(createdClub.clubId.startsWith('club-robo-'), 'Must generate slug-based clubId');
  assert.equal(createdClub.name, 'Robotics & Hardware Society');
  assert.equal(createdClub.shortCode, 'ROBO');
  assert.equal(createdClub.category, 'Academic & Technology');
  assert.equal(createdClub.contactEmail, 'robotics@spsmail.cuny.edu');

  // Must exist in CLUBS_DATA
  const foundInCatalog = CLUBS_DATA.find((c) => c.clubId === createdClub.clubId);
  assert.ok(foundInCatalog, 'Chartered club must immediately exist in CLUBS_DATA');
  assert.equal(foundInCatalog?.channels.length, 3, 'Must have WhatsApp, Instagram, and Website channels');

  const insta = foundInCatalog?.channels.find((ch) => ch.platform === 'instagram');
  assert.equal(insta?.url, 'https://www.instagram.com/cuny_robotics/');

  // Clean up
  ecosystemStore.deleteClub(createdClub.clubId);
  assert.equal(CLUBS_DATA.some((c) => c.clubId === createdClub.clubId), false, 'Deleted club must be removed from catalog');
});

test('Leader Proposed Audit Features: Space bookings, Announcements, Member Hub tools, RSVPs, Contrast & Dialog Accessibility', () => {
  // 1. Public site fixes F-03, F-04, F-05 rendered checks
  const publicHtml = renderToString(React.createElement(StudentDiscoveryApp));
  assert.doesNotMatch(publicHtml, /bg-\[#25D366\]/, 'Low-contrast WhatsApp button background must be replaced');
  assert.match(publicHtml, /bg-\[#0F7A3E\]/, 'Accessible dark green WhatsApp button must be present');

  // 2. Budget decline requires feedback note (A-04)
  const bgt = ecosystemStore.submitBudgetRequest({
    clubId: 'club-ai',
    clubName: 'Artificial Intelligence Club',
    submittedBy: 'Sample Person 3',
    submitterEmail: 'pilot.fixturec@login.cuny.edu',
    title: 'Test Grant',
    amount: 100,
    category: 'Event Supplies & Refreshments',
    justification: 'Supplies for workshop',
  });
  const missingNoteRes = ecosystemStore.reviewBudgetRequest(bgt.id, 'Rejected', 'Parsh', '   ');
  assert.equal(missingNoteRes.success, false, 'Declining budget request without feedback note must fail');
  const validNoteRes = ecosystemStore.reviewBudgetRequest(bgt.id, 'Rejected', 'Parsh', 'Please clarify vendor.');
  assert.equal(validNoteRes.success, true, 'Declining budget request with feedback note must succeed');

  // 3. Space booking overlap prevention (A-05 / O-08)
  const sp1 = ecosystemStore.submitSpaceRequest({
    clubId: 'club-ai',
    clubName: 'Artificial Intelligence Club',
    eventTitle: 'AI Meetup A',
    date: '2026-12-10',
    startTime: '6:00 PM',
    endTime: '7:30 PM',
    room: 'Room 402',
    expectedAttendance: 30,
    setupNeeds: 'Projector',
    estimatedCost: 0,
    submittedBy: 'Sample Person 3',
    submitterEmail: 'pilot.fixturec@login.cuny.edu',
  });
  const sp2 = ecosystemStore.submitSpaceRequest({
    clubId: 'club-msa',
    clubName: 'Muslim Students Association (MSA)',
    eventTitle: 'MSA Study Night B',
    date: '2026-12-10',
    startTime: '6:30 PM',
    endTime: '8:00 PM',
    room: 'Room 402',
    expectedAttendance: 40,
    setupNeeds: 'Chairs',
    estimatedCost: 0,
    submittedBy: 'Sample Person 6',
    submitterEmail: 'pilot.fixturef@login.cuny.edu',
  });
  assert.equal(ecosystemStore.reviewSpaceRequest(sp1.id, 'Approved', 'Parsh', 'Approved').success, true);
  const overlapRes = ecosystemStore.reviewSpaceRequest(sp2.id, 'Approved', 'Parsh', 'Approve conflict');
  assert.equal(overlapRes.success, false, 'Must reject overlapping approved room bookings');

  // 4. Platform Announcements (A-07)
  const ann = ecosystemStore.addAnnouncement({
    title: 'Audit Policy Notice',
    message: 'All rooms booked 2 weeks ahead.',
    priority: 'Critical',
    pinned: true,
    postedBy: 'Parsh',
  });
  assert.ok(ecosystemStore.getAnnouncements().some((a) => a.id === ann.id && a.pinned));
  ecosystemStore.deleteAnnouncement(ann.id);

  // 5. Member Questions, Blog Comments, Forums, Resources, RSVPs & Broadcasts (O-05..O-12, M-01..M-08)
  const q = ecosystemStore.submitQuestion({
    clubId: 'club-ai',
    clubName: 'Artificial Intelligence Club',
    studentName: 'Jordan Student',
    studentEmail: 'jordan.student@spsmail.cuny.edu',
    subject: 'Beginner friendly?',
    question: 'Do I need Python first?',
  });
  assert.equal(q.status, 'Waiting for reply');
  assert.equal(ecosystemStore.replyToQuestion(q.id, 'No prerequisites needed!', 'Sample Person 3'), true);
  assert.equal(ecosystemStore.getQuestions('club-ai', 'jordan.student@spsmail.cuny.edu')[0].status, 'Answered');

  const post = ecosystemStore.saveBlogPost({
    clubId: 'club-ai',
    clubName: 'Artificial Intelligence Club',
    title: 'December Demo Day',
    content: 'Recap of December builds.',
    tags: ['Demo'],
    status: 'Published',
    authorName: 'Sample Person 3',
  });
  const draftPost = ecosystemStore.saveBlogPost({
    clubId: 'club-ai',
    clubName: 'Artificial Intelligence Club',
    title: 'Secret Internal Draft',
    content: 'Should not appear publicly.',
    tags: [],
    status: 'Draft',
    authorName: 'Sample Person 3',
  });
  const publishedHomeHtml = renderToString(React.createElement(StudentDiscoveryApp));
  assert.match(publishedHomeHtml, /December Demo Day/, 'Published blog post must appear on Home stories feed');
  assert.doesNotMatch(publishedHomeHtml, /Secret Internal Draft/, 'Draft blog post must remain hidden on Home feed');
  const publishedClubHtml = renderToString(
    React.createElement(StudentDiscoveryApp, { initialTab: 'club-profile' })
  );
  assert.match(publishedClubHtml, /December Demo Day/, 'Published blog post must appear on public club page');
  assert.doesNotMatch(publishedClubHtml, /Secret Internal Draft/, 'Draft blog post must remain hidden on public club page');
  const cmt = ecosystemStore.addBlogComment(post.id, {
    authorName: 'Jordan Student',
    authorEmail: 'jordan.student@spsmail.cuny.edu',
    text: 'Excited for this!',
  });
  assert.ok(cmt);
  ecosystemStore.deleteBlogComment(post.id, cmt!.id);
  ecosystemStore.deleteBlogPost(post.id);
  ecosystemStore.deleteBlogPost(draftPost.id);

  const thread = ecosystemStore.createForumThread({
    clubId: 'club-ai',
    title: 'Study Group Schedule',
    topic: 'Discussion',
    message: 'What days work best?',
    authorName: 'Jordan Student',
    authorEmail: 'jordan.student@spsmail.cuny.edu',
  });
  assert.equal(
    ecosystemStore.addForumReply(thread.id, {
      authorName: 'Sample Person 3',
      authorEmail: 'pilot.fixturec@login.cuny.edu',
      message: 'Thursdays at 7 PM!',
    }).success,
    true
  );

  const rsvp = ecosystemStore.toggleEventRsvp(
    'evt-test-ai',
    'club-ai',
    'jordan.student@spsmail.cuny.edu',
    'Jordan Student',
    'Online'
  );
  assert.equal(rsvp.mode, 'Online');
  assert.equal(ecosystemStore.getEventRsvps('evt-test-ai').length, 1);
  ecosystemStore.cancelEventRsvp('evt-test-ai', 'jordan.student@spsmail.cuny.edu');
  assert.equal(ecosystemStore.getEventRsvps('evt-test-ai').length, 0);

  const bc = ecosystemStore.sendBroadcast({
    clubId: 'club-ai',
    clubName: 'Artificial Intelligence Club',
    subject: 'Workshop Room Update',
    priority: 'Important',
    message: 'Zoom link posted inside portal.',
    shareToWhatsapp: true,
    sentBy: 'Sample Person 3',
  });
  assert.ok(ecosystemStore.getBroadcasts('club-ai').some((b) => b.id === bc.id));

  // 6. Member Hub route access check (L-02)
  assert.equal(verifyRouteAccess('#member-hub', null).allowed, false, 'Guests must sign in to open Member Hub');
  const memberUser: EcosystemUser = {
    userId: 'mem-1',
    name: 'Jordan Student',
    email: 'jordan.student@spsmail.cuny.edu',
    roleLayer: 'MEMBER',
    title: 'Student Member',
    departmentOrMajor: 'B.S. Information Systems',
    avatarInitials: 'JS',
  };
  assert.equal(verifyRouteAccess('#member-hub', memberUser).allowed, true, 'Authenticated members can open Member Hub');
});

test('Feature: Admin CSV Roster Import, Member Removal & Roster-Gated Member OTP Authentication', async () => {
  clearPendingEmailOtp();

  // 1. Bulk CSV import into AI Club roster (handles Name+Email+Major, bare @stu-mail.sps.cuny.edu, duplicates, and blocks non-CUNY)
  const csvSample = [
    'Full Name,Email,Major',
    'Maya Lin,maya.lin44@login.cuny.edu,B.S. Data Science',
    'omar.farooq@stu-mail.sps.cuny.edu',
    'outsider@gmail.com',
  ].join('\n');

  const importRes = ecosystemStore.importClubMembersCsv('club-ai', csvSample);
  assert.equal(importRes.added, 2, 'Must import 2 valid CUNY members');
  assert.equal(importRes.invalid.length, 1, 'Must reject non-CUNY email');

  // Unrelated CSV without email column fails clearly
  const unrelatedCsvRes = ecosystemStore.importClubMembersCsv(
    'club-anime',
    'pollster,published_date,sample_size\nEmerson College,2026-11-02,500'
  );
  assert.equal(unrelatedCsvRes.added, 0);
  assert.match(unrelatedCsvRes.error || '', /No email addresses were found/i);

  // CampusGroups/Microsoft Forms First Name + Last Name + quoted fields
  const cgCsv = [
    'First Name,Last Name,Email,Program',
    'Liam,"O\'Connor, Jr.",liam.oconnor12@login.cuny.edu,B.S. Nursing',
  ].join('\n');
  const cgRes = ecosystemStore.importClubMembersCsv('club-ai', cgCsv);
  assert.equal(cgRes.added, 1, 'Must parse First Name + Last Name + Email header mapping');
  const liam = ecosystemStore.getActiveMemberRecordsByEmail('liam.oconnor12@login.cuny.edu')[0];
  assert.equal(liam.name, "Liam O'Connor, Jr.");
  ecosystemStore.removeClubMember(liam.memberId);

  // Mac Excel UTF-8 BOM + CR-only (\r) line endings
  const macCsv = '\uFEFFFull Name,CUNY Email,Major\rJordan Alvarez,jordan.alvarez12@login.cuny.edu,B.S. Information Systems';
  const macRes = ecosystemStore.importClubMembersCsv('club-ai', macCsv);
  assert.equal(macRes.added, 1, 'Must handle UTF-8 BOM and CR-only line endings');
  const jordan = ecosystemStore.getActiveMemberRecordsByEmail('jordan.alvarez12@login.cuny.edu')[0];
  assert.equal(jordan.name, 'Jordan Alvarez');
  ecosystemStore.removeClubMember(jordan.memberId);

  // 2. Approved roster member can request & verify 6-digit OTP to access Member Hub
  const otpReq = await requestCunyEmailOtp('maya.lin44@login.cuny.edu');
  assert.equal(otpReq.success, true, 'Rostered SPS member must receive OTP');
  const code = getPendingEmailOtp()!.code;

  const verifyRes = await verifyCunyEmailOtp('maya.lin44@login.cuny.edu', code);
  assert.equal(verifyRes.success, true);
  assert.equal(verifyRes.user?.roleLayer, 'MEMBER');
  assert.equal(verifyRes.user?.name, 'Maya Lin');
  assert.equal(verifyRes.user?.associatedClubId, 'club-ai');

  // 3. Unlisted @login.cuny.edu student (e.g. from another CUNY college) is blocked
  clearPendingEmailOtp();
  const outsiderReq = await requestCunyEmailOtp('hunter.student99@login.cuny.edu');
  assert.equal(outsiderReq.success, false);
  assert.match(outsiderReq.message, /Access Denied/i);

  // 4. Removing member immediately revokes Member OTP access
  const mayaRecord = ecosystemStore.getActiveMemberRecordsByEmail('maya.lin44@login.cuny.edu')[0];
  assert.ok(mayaRecord);
  assert.equal(ecosystemStore.removeClubMember(mayaRecord.memberId), true);
  assert.equal(ecosystemStore.isEmailAuthorizedForMember('maya.lin44@login.cuny.edu'), false);
  const removedReq = await requestCunyEmailOtp('maya.lin44@login.cuny.edu');
  assert.equal(removedReq.success, false, 'Removed member must be blocked from OTP login');
  assert.match(removedReq.message, /Access Denied/i);

  // Clean up remaining test member
  const omarRecord = ecosystemStore.getActiveMemberRecordsByEmail('omar.farooq@stu-mail.sps.cuny.edu')[0];
  if (omarRecord) ecosystemStore.removeClubMember(omarRecord.memberId);

  // 5. Exported CSV & template match exact Roster Table columns (without Member ID / Actions) and Role Designation=Leader grants LEADER OTP portal access
  const exportedCsv = ecosystemStore.exportMembersCsv('club-ai');
  assert.doesNotMatch(exportedCsv.split('\n')[0], /Member ID/i, 'Exported CSV must not expose internal Member ID');
  assert.equal(
    exportedCsv.split('\n')[0],
    'Student Name,CUNY Email,Club Organization,Role Designation,Status',
    'Exported CSV must match exact 5 Roster Table columns'
  );

  const roleCsv = [
    'Student Name,CUNY Email,Club Organization,Role Designation,Status',
    'Nadia Leader,nadia.leader77@login.cuny.edu,Artificial Intelligence Club,Leader,Active',
  ].join('\n');
  const roleRes = ecosystemStore.importClubMembersCsv('club-ai', roleCsv);
  assert.equal(roleRes.added, 1);
  assert.equal(roleRes.leadersAssigned, 1);
  assert.equal(
    ecosystemStore.getMembers('club-ai').find((member) => member.email === 'nadia.leader77@login.cuny.edu')?.role,
    'President / Co-Chair',
    'Imported leader titles must use a role accepted by the membership schema'
  );

  clearPendingEmailOtp();
  const leaderOtp = await requestCunyEmailOtp('nadia.leader77@login.cuny.edu');
  assert.equal(leaderOtp.success, true);
  const leaderVerify = await verifyCunyEmailOtp('nadia.leader77@login.cuny.edu', getPendingEmailOtp()!.code);
  assert.equal(leaderVerify.success, true);
  assert.equal(leaderVerify.user?.roleLayer, 'LEADER', 'CSV row with Role=Leader must receive LEADER portal clearance');

  // Clean up test leader
  const nadiaMem = ecosystemStore.getActiveMemberRecordsByEmail('nadia.leader77@login.cuny.edu')[0];
  if (nadiaMem) ecosystemStore.removeClubMember(nadiaMem.memberId);
  const nadiaExec = ecosystemStore.getActiveExecutiveOfficers().find((o) => o.email === 'nadia.leader77@login.cuny.edu');
  if (nadiaExec) ecosystemStore.deleteExecutiveOfficer(nadiaExec.id);

  // 6. Executive Board CSV Export & Import matches exact 5 Executive Roster Table columns
  const exportedExecCsv = ecosystemStore.exportExecutiveOfficersCsv('all');
  assert.equal(
    exportedExecCsv.split('\n')[0],
    'Executive Officer,Official CUNY Email,Charter / Organization,Access Role,Status',
    'Executive CSV export must match exact 5 Executive Roster Table columns'
  );

  const execImportCsv = [
    'Executive Officer,Official CUNY Email,Charter / Organization,Access Role,Status',
    'Tariq Officer,tariq.officer88@login.cuny.edu,Muslim Student Association (MSA),Level 2 Leader,Active',
    'outsider@gmail.com',
  ].join('\n');
  const execImportRes = ecosystemStore.importExecutiveOfficersCsv('club-ai', execImportCsv);
  assert.equal(execImportRes.added, 1);
  assert.equal(execImportRes.invalid.length, 1);

  clearPendingEmailOtp();
  const tariqOtp = await requestCunyEmailOtp('tariq.officer88@login.cuny.edu');
  assert.equal(tariqOtp.success, true);
  const tariqVerify = await verifyCunyEmailOtp('tariq.officer88@login.cuny.edu', getPendingEmailOtp()!.code);
  assert.equal(tariqVerify.success, true);
  assert.equal(tariqVerify.user?.roleLayer, 'LEADER');
  assert.equal(tariqVerify.user?.associatedClubId, 'club-msa');

  // Clean up test executive
  const tariqExec = ecosystemStore.getActiveExecutiveOfficers().find((o) => o.email === 'tariq.officer88@login.cuny.edu');
  if (tariqExec) ecosystemStore.deleteExecutiveOfficer(tariqExec.id);
  const tariqMem = ecosystemStore.getActiveMemberRecordsByEmail('tariq.officer88@login.cuny.edu')[0];
  if (tariqMem) ecosystemStore.removeClubMember(tariqMem.memberId);
});

test('Requirement 27: Virtual events hide In-Person RSVP while Hybrid and In-Person events respect format', async () => {
  assert.deepEqual(getAllowedRsvpModes('Virtual', 'Zoom (Virtual)'), {
    allowInPerson: false,
    allowOnline: true,
  });
  assert.deepEqual(getAllowedRsvpModes('In-Person', 'Room 402'), {
    allowInPerson: true,
    allowOnline: false,
  });
  assert.deepEqual(getAllowedRsvpModes('Hybrid', 'Room 402 + Zoom'), {
    allowInPerson: true,
    allowOnline: true,
  });

  const animeMember: EcosystemUser = {
    userId: 'mem-anime-test',
    email: 'anime.tester@login.cuny.edu',
    name: 'Anime Tester',
    roleLayer: 'MEMBER',
    title: 'Student Member',
    departmentOrMajor: 'CUNY SPS Student',
    avatarInitials: 'AT',
  };

  // Without active roster membership or approved join request, student cannot access Anime Club Member Hub
  const blockedHtml = renderToString(
    React.createElement(MemberDashboardModal, {
      isOpen: true,
      onClose: () => {},
      currentUser: animeMember,
      isPageMode: true,
    })
  );
  assert.match(blockedHtml, /No enrolled clubs yet/);
  assert.match(blockedHtml, /Club Membership Required/);
  assert.doesNotMatch(blockedHtml, /Anime Club Meeting/);

  // Once added by Admin/Officer to Anime Club roster, member gains access to Anime Club Member Hub
  const addedAnimeRecord = ecosystemStore.addClubMember({
    clubId: 'club-anime',
    name: 'Anime Tester',
    email: 'anime.tester@login.cuny.edu',
    role: 'Member',
  });
  assert.ok(addedAnimeRecord.success && addedAnimeRecord.member, 'Anime member should be added for this test');
  const addedAnimeMemberId = addedAnimeRecord.member.memberId;

  const addedAnimeEventId = 'evt-anime-upcoming-rsvp-test';
  ecosystemStore.addEvent({
    eventId: addedAnimeEventId,
    clubId: 'club-anime',
    clubName: 'Anime Club',
    title: 'Anime Club Winter Watch Party',
    description: 'Upcoming Virtual screening for Anime Club members.',
    date: '2027-02-15',
    time: '7:00 PM',
    format: 'Virtual',
    location: 'Zoom (Virtual)',
  });

  const html = renderToString(
    React.createElement(MemberDashboardModal, {
      isOpen: true,
      onClose: () => {},
      currentUser: animeMember,
      isPageMode: true,
    })
  );

  // Past Dec 1 Anime Club Meeting is rolled off from Upcoming Events
  assert.doesNotMatch(html, /Anime Club Meeting/);
  assert.match(html, /Anime Club Winter Watch Party/);
  assert.match(html, /RSVP Online/);
  assert.doesNotMatch(html, /RSVP In-Person/);
  ecosystemStore.deleteEvent(addedAnimeEventId);

  assert.equal(
    SHARED_STUDENT_LIFE_TEMPLATES.some(
      (t) => t.urlOrRef === 'https://sps.cuny.edu/student-success/student-life/activities-and-events-guidelines'
    ),
    true
  );
  assert.equal(
    SHARED_STUDENT_LIFE_TEMPLATES.some(
      (t) => t.urlOrRef === 'https://openlab.sps.cuny.edu/help-documentation/accessibility-of-the-openlab/'
    ),
    true
  );

  // Member Hub Club Home & Events overview renders newly created Club Forum threads
  ecosystemStore.createForumThread({
    clubId: 'club-anime',
    title: 'Anime Ideas',
    topic: 'Discussion',
    message: 'Do you have any ideas for the upcoming event?',
    authorName: 'Anime Tester',
    authorEmail: 'anime.tester@login.cuny.edu',
  });
  const overviewHtml = renderToString(
    React.createElement(MemberDashboardModal, {
      isOpen: true,
      onClose: () => {},
      currentUser: animeMember,
      isPageMode: true,
    })
  );
  assert.match(overviewHtml, /Recent Club Forum Threads/);
  assert.match(overviewHtml, /Anime Ideas/);
  assert.match(overviewHtml, /Do you have any ideas for the upcoming event\?/);

  ecosystemStore.removeClubMember(addedAnimeMemberId);

  // Strict Member Isolation: Demo Student Member is enrolled ONLY in AI Club (not Anime Club)
  const demoMember = DEMO_ROLES[0].persona;
  const demoMemberHtml = renderToString(
    React.createElement(MemberDashboardModal, {
      isOpen: true,
      onClose: () => {},
      currentUser: demoMember,
      isPageMode: true,
    })
  );
  assert.match(demoMemberHtml, /Active member of 1 student organization/);
  assert.match(demoMemberHtml, /value="club-ai"[^>]*>Artificial Intelligence Club/);
  assert.doesNotMatch(demoMemberHtml, /value="club-anime"/);

  // Ask Officers inside Member Hub is strictly scoped to the enrolled club (no cross-club target dropdown)
  const aiClubItem = CLUBS_DATA.find((c) => c.clubId === 'club-ai') || CLUBS_DATA[0];
  const askHtml = renderToString(
    React.createElement(ClubCommunityToolsPanel, {
      club: aiClubItem,
      currentUser: demoMember,
      mode: 'member',
      activeSection: 'questions',
    })
  );
  assert.doesNotMatch(askHtml, /aria-label="Target club for question"/);
  assert.match(askHtml, /Ask Artificial Intelligence Club Officers/);

  // Strict Leader Isolation: AI Club Leader cannot access or modify Anime Club
  const demoLeader = DEMO_ROLES[1].persona;
  assert.equal(canLeaderAccessClub(demoLeader, 'club-ai'), true);
  assert.equal(canLeaderAccessClub(demoLeader, 'club-anime'), false);

  // Format changes automatically replace default Zoom placeholder and format priority gates RSVP buttons
  assert.equal(
    resolveLocationOnFormatChange('In-Person', 'Zoom (Virtual)'),
    'CUNY SPS Campus (119 W 31st St, Room TBD)'
  );
  assert.equal(
    resolveLocationOnFormatChange('Hybrid', 'CUNY SPS Campus (119 W 31st St, Room TBD)'),
    'CUNY SPS Campus + Zoom (Hybrid)'
  );
  assert.equal(
    sanitizeEventLocationForFormat('In-Person', 'Zoom (Virtual)'),
    'CUNY SPS Campus (119 W 31st St, Room TBD)'
  );
  assert.deepEqual(getAllowedRsvpModes('In-Person', 'Zoom (Virtual)'), {
    allowInPerson: true,
    allowOnline: false,
  });

  // Leader Workspace separates Executive Board from Regular Club Members
  const leaderWorkspaceHtml = renderToString(
    React.createElement(ClubLeaderWorkspaceModal, {
      isOpen: true,
      onClose: () => {},
      currentUser: demoLeader,
      isPageMode: true,
      initialTab: 'roster',
    })
  );
  assert.match(leaderWorkspaceHtml, /Club Executive Board/);
  assert.match(leaderWorkspaceHtml, /Regular Club Members/);
  assert.match(leaderWorkspaceHtml, /Sample Person 3/);
  assert.match(leaderWorkspaceHtml, /CUNY Student Member/);

  // Strict $500 Semester Budget Cap enforcement
  const bgt350 = ecosystemStore.submitBudgetRequest({
    clubId: 'club-anime',
    clubName: 'Anime Club',
    submittedBy: 'Anime Officer',
    submitterEmail: 'anime.officer@login.cuny.edu',
    title: 'Screenings',
    amount: 350,
    category: 'Event Supplies & Refreshments',
    justification: 'Supplies for screening night.',
  });
  const approve350 = ecosystemStore.reviewBudgetRequest(bgt350.id, 'Approved', 'Sample Person 1', 'Approved in full by Sample Person 1.');
  assert.equal(approve350.success, true);
  const animeGov = ecosystemStore.getClubGovernance('club-anime');
  assert.equal(animeGov.budgetCap, 500, 'Semester budget cap must stay $500');
  assert.equal(animeGov.budgetSpent, 350, 'Approved amount deducts from $500 cap via budgetSpent');

  const bgt200 = ecosystemStore.submitBudgetRequest({
    clubId: 'club-anime',
    clubName: 'Anime Club',
    submittedBy: 'Anime Officer',
    submitterEmail: 'anime.officer@login.cuny.edu',
    title: 'Extra Merch',
    amount: 200,
    category: 'Marketing & Merchandise',
    justification: 'Overflow request.',
  });
  const overCapRes = ecosystemStore.reviewBudgetRequest(bgt200.id, 'Approved', 'Sample Person 1', 'Try over cap');
  assert.equal(overCapRes.success, false, 'Must block approvals exceeding $500 semester cap');
  assert.match(overCapRes.error || '', /\$500\.00 semester budget cap/);

  // Parsh and Anthony are pre-authorized as Level 3 Admins from the start across CUNY domains
  for (const adminEmail of [
    'pilot.fixturea@login.cuny.edu',
    'pilot.fixturea@stu-mail.sps.cuny.edu',
    'pilot.fixtureb@login.cuny.edu',
    'pilot.fixtureb@sps.cuny.edu',
  ]) {
    clearPendingEmailOtp();
    assert.equal(ecosystemStore.isEmailAuthorizedForExecutive(adminEmail), true, `${adminEmail} must be pre-authorized`);
    const req = await requestCunyEmailOtp(adminEmail);
    assert.equal(req.success, true, `${adminEmail} must receive 6-digit passcode`);
    const pending = getPendingEmailOtp();
    assert.ok(pending?.code);
    const verified = await verifyCunyEmailOtp(adminEmail, pending.code);
    assert.equal(verified.success, true);
    assert.equal(verified.user?.roleLayer, 'ADMIN');
  }

  // Demo Student Member matches AI Club on public club profile too, while staying blocked from Anime Club
  assert.equal(ecosystemStore.isUserMemberOfClub(demoMember, 'club-ai'), true);
  assert.equal(ecosystemStore.isUserMemberOfClub(demoMember, 'club-anime'), false);
});

test('Accessibility & Neurodivergent Display Controls: Skip link, landmarks, contrast, font size, brightness, and reduced motion', () => {
  const bannerHtml = renderToString(React.createElement(PilotBanner));
  assert.match(bannerHtml, /href="#main-content"/, 'Must render Skip to main content keyboard link');
  assert.match(bannerHtml, /Skip to main content/i, 'Must include Skip to main content text for JAWS/VoiceOver');
  assert.match(
    bannerHtml,
    /Open Accessibility and Display Controls/i,
    'Must render Accessibility & Display Controls dialog trigger'
  );
  assert.match(bannerHtml, /aria-live="polite"/, 'Must include polite screen-reader live region');

  const discoveryHtml = renderToString(React.createElement(StudentDiscoveryApp));
  assert.match(discoveryHtml, /<main[^>]*id="main-content"/, 'Main content area must expose id="main-content" landmark');

  // Verify localStorage persistence & dimmer rendering
  const prevWindow = (globalThis as any).window;
  (globalThis as any).window = prevWindow || {};
  localStorage.setItem(
    A11Y_STORAGE_KEY,
    JSON.stringify({
      contrast: 'warm',
      fontSize: 'maximum',
      brightness: 80,
      spacing: 'relaxed',
      reduceMotion: true,
    })
  );

  const loaded = loadAccessibilityPrefs();
  assert.equal(loaded.contrast, 'warm');
  assert.equal(loaded.fontSize, 'maximum');
  assert.equal(loaded.brightness, 80);
  assert.equal(loaded.spacing, 'relaxed');
  assert.equal(loaded.reduceMotion, true);

  const dimmedHtml = renderToString(React.createElement(AccessibilityMenu));
  assert.match(dimmedHtml, /data-testid="a11y-brightness-dimmer"/, 'Must render safe brightness dimmer overlay when < 100%');

  // Clean up test prefs
  localStorage.removeItem(A11Y_STORAGE_KEY);
  assert.deepEqual(loadAccessibilityPrefs(), DEFAULT_A11Y_PREFS);
  if (!prevWindow) delete (globalThis as any).window;
});

test('VoiceOver Screen Reader Labels, Native Calendar Day Buttons, Wrapped PilotBanner & Decluttered Mobile Header', () => {
  // 1. PilotBanner wraps cleanly without truncating notice text at 125% Extra Large font scaling
  const bannerHtml = renderToString(React.createElement(PilotBanner));
  assert.match(bannerHtml, /flex-wrap/, 'PilotBanner container must allow flex-wrap');
  assert.match(bannerHtml, /whitespace-normal/, 'PilotBanner notice text must wrap with whitespace-normal');
  assert.doesNotMatch(
    bannerHtml,
    /leading-(?:tight|snug)[^"]*truncate/,
    'PilotBanner notice text must not use truncate that clips text to "P..." at 125% scaling'
  );

  // 2. Home view preserves full club names on Upcoming Campus Events buttons & marks dark Hero section with .on-dark
  const homeHtml = renderToString(React.createElement(StudentDiscoveryApp, { initialTab: 'home' }));
  assert.doesNotMatch(
    homeHtml,
    /View South Profile/,
    'Home Upcoming Campus Events must not truncate multi-word club names to their first word'
  );
  assert.match(
    homeHtml,
    /aria-label="View [^"]+ Profile"/,
    'Home Upcoming Campus Events club buttons must expose full club name in aria-label'
  );
  assert.match(
    homeHtml,
    /<section[^>]*class="[^"]*\bon-dark\b[^"]*"[^>]*style="background-image:url\(&#x27;\.\/img\/hero-cuny-students\.jpg&#x27;\)"/,
    'Homepage Hero section must carry .on-dark class so High Contrast mode keeps hero text legible'
  );
  // Mobile & Tablet header responsiveness across all screen sizes (<768px phone, 768-1279px tablet, >=1280px desktop)
  assert.match(
    homeHtml,
    /class="flex md:hidden items-center gap-1\.5 sm:gap-2 shrink-0 ml-auto"/,
    'Mobile header (<768px) must expose compact Accessibility + Hamburger cluster'
  );
  assert.match(
    homeHtml,
    /class="hidden md:flex items-center gap-1\.5 sm:gap-2 shrink-0 ml-auto"/,
    'Secondary header actions (PWA, Sign In, social links) must hide below 768px so they live in the drawer'
  );
  assert.match(
    homeHtml,
    /class="hidden xl:flex items-center gap-1[^"]*"[^>]*aria-label="Quick Navigation"/,
    'Inline center Quick Navigation must wait until xl (>=1280px) so tablet headers never collide with Brand Logo'
  );
  assert.match(
    homeHtml,
    /aria-label="Tablet Quick Navigation"/,
    'Tablet (768px-1279px) must render dedicated non-overlapping Quick Navigation sub-bar'
  );

  // Club Profile h1 is programmatically focusable (tabIndex={-1}) so VoiceOver immediately reads the club name upon opening any club
  const clubProfileHtml = renderToString(React.createElement(StudentDiscoveryApp, { initialTab: 'club-profile' }));
  assert.match(
    clubProfileHtml,
    /<h1[^>]*tabindex="-1"[^>]*>Artificial Intelligence Club<\/h1>/,
    'Club Profile h1 must have tabindex="-1" so VoiceOver announces the club name on navigation'
  );

  // 3. Club Directory cards expose unique VoiceOver aria-labels per club
  const clubsHtml = renderToString(React.createElement(StudentDiscoveryApp, { initialTab: 'clubs' }));
  assert.match(clubsHtml, /aria-label="View club — Animal Advocacy Club"/, 'View button must announce specific club name');
  assert.match(clubsHtml, /aria-label="Join Club — Animal Advocacy Club"/, 'Join button must announce specific club name');
  assert.match(clubsHtml, /aria-label="View club — Artificial Intelligence Club"/);
  assert.match(clubsHtml, /aria-label="Join Club — Artificial Intelligence Club"/);

  // 4. OpenLab & Student Resources cards expose unique aria-labels that match visible actions
  const resourcesHtml = renderToString(React.createElement(StudentDiscoveryApp, { initialTab: 'resources' }));
  assert.match(resourcesHtml, /aria-label="Read The Kiosk Student News"/);
  assert.match(resourcesHtml, /aria-label="Read Open Road Magazine"/);
  assert.match(resourcesHtml, /aria-label="View Official Directory — CUNY SPS Clubs"/);

  // 5. DedicatedCalendarView exposes aria-labels on <select> filters and native <button> elements on day cells
  const sampleEvent: DiscoveryEvent = {
    eventId: 'evt-a11y-cal-test',
    clubId: 'club-ai',
    clubName: 'Artificial Intelligence Club',
    title: 'VoiceOver Accessibility Workshop',
    description: 'Testing screen reader calendar navigation.',
    date: '2026-12-20',
    time: '6:00 PM',
    format: 'Virtual',
    location: 'Zoom (Virtual)',
  };
  const calHtml = renderToString(
    React.createElement(DedicatedCalendarView, {
      events: [sampleEvent],
      currentCampusDate: '2026-12-15',
    })
  );
  assert.match(
    calHtml,
    /<select[^>]*aria-label="Filter calendar events by student club"/,
    'Club filter dropdown must expose descriptive aria-label'
  );
  assert.match(
    calHtml,
    /<select[^>]*aria-label="Filter calendar events by meeting format"/,
    'Format filter dropdown must expose descriptive aria-label'
  );
  assert.match(
    calHtml,
    /<button type="button"[^>]*aria-label="[^"]*December 20, 2026[^"]*1 event: VoiceOver Accessibility Workshop"/,
    'Calendar day cells must be native <button> elements announcing full date and scheduled events'
  );
});

test('Pilot banner provides keyboard and caption guidance without the contact section', () => {
  const html = renderToString(React.createElement(PilotBanner));
  assert.match(html, /aria-haspopup="dialog"[^>]*>Accessibility help</);
  assert.match(html, /<dialog[^>]+aria-labelledby="([^"]+)"[^>]*><h2 id="\1"[^>]*>Accessibility statement/);
  assert.match(html, /English captions are available/);
  assert.doesNotMatch(html, /Report a barrier|href="mailto:studentlife@sps\.cuny\.edu\?subject=/);
});

test('Demo captions have ordered, non-overlapping cues covering the walkthrough', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync('public/demo-video.en.vtt', 'utf8').trim();
  const [header, ...cues] = source.split(/\r?\n\r?\n/);
  assert.equal(header, 'WEBVTT');
  let lastEnd = '';
  for (const cue of cues) {
    const [timing, ...lines] = cue.split(/\r?\n/);
    assert.match(timing, /^\d\d:\d\d:\d\d\.\d{3} --> \d\d:\d\d:\d\d\.\d{3}$/);
    const [start, end] = timing.split(' --> ');
    assert.ok(start >= lastEnd && end > start, timing);
    assert.ok(lines.join('').trim().length > 0);
    lastEnd = end;
  }
  assert.ok(lastEnd >= '00:04:44.000' && lastEnd <= '00:04:47.000');
});
