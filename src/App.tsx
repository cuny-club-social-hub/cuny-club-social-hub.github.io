/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { StudentDiscoveryApp } from './components/StudentDiscoveryApp';
import { AdminPortalView, ClubLeaderWorkspaceModal } from './components/LazyPortals';
import { RoleLoginModal } from './components/RoleLoginModal';
import { CunyLoginPortalView } from './components/CunyLoginPortalView';
import { PilotBanner } from './components/PilotBanner';
import { CunyEmailOtpModal } from './components/CunyEmailOtpModal';
import { ecosystemStore, EcosystemUser } from './data/ecosystemStore';
import {
  enrichUserWithRbac,
  resolveDesignatedDashboard,
  verifyRouteAccess,
} from './utils/rbac';
import { Shield, AlertCircle, CheckCircle2, X } from 'lucide-react';

import { verifiedPortal, getSupabaseClient } from './lib/supabaseClient';
import { loadPortalUser } from './lib/verifiedSession';

export default function App() {
  const [restoring, setRestoring] = useState(verifiedPortal);
  const [currentUser, setCurrentUser] = useState<EcosystemUser | null>(() => {
    const raw = ecosystemStore.getCurrentUser();
    return raw ? enrichUserWithRbac(raw) : null;
  });
  const [appMode, setAppMode] = useState<'student-discovery' | 'admin-portal' | 'leader-portal' | 'cuny-login'>('student-discovery');
  const [cunyLoginEmail, setCunyLoginEmail] = useState('');
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [showEmailOtpModal, setShowEmailOtpModal] = useState(false);
  const [rbacNotice, setRbacNotice] = useState<{
    message: string;
    type: 'success' | 'warning';
  } | null>(null);

  useEffect(() => {
    const page = appMode === 'admin-portal' ? 'Admin portal'
      : appMode === 'leader-portal' ? 'Club leader workspace'
      : appMode === 'cuny-login' ? 'Sign in' : null;
    if (page) document.title = `${page} — CUNY SPS Club Social Hub`;
  }, [appMode]);

  // Auto-dismiss RBAC notice after 7 seconds
  useEffect(() => {
    if (rbacNotice) {
      const timer = setTimeout(() => setRbacNotice(null), 7000);
      return () => clearTimeout(timer);
    }
  }, [rbacNotice]);

  /**
   * RBAC Post-SSO Recovery:
   * Inspects localStorage for pending CUNY SSO sessions.
   * Retrieves user roles/permissions and applies RBAC dynamic redirection.
   */
  const checkPendingSso = () => {
    try {
      const pendingUserStr = localStorage.getItem('cuny_sso_pending_user');
      if (pendingUserStr) {
        const pendingUser: EcosystemUser = JSON.parse(pendingUserStr);
        localStorage.removeItem('cuny_sso_pending_user');

        // 1. Retrieve roles and permissions via RBAC engine
        const enriched = enrichUserWithRbac(pendingUser);
        ecosystemStore.setCurrentUser(enriched);
        setCurrentUser(enriched);
        setShowRoleModal(false);

        // 2. Resolve designated dashboard based on clearance level and privileges
        const designated = resolveDesignatedDashboard(enriched);
        window.location.hash = designated.hash;
        setAppMode(designated.targetRoute);

        // 3. User feedback
        setRbacNotice({
          type: 'success',
          message: `Signed in as ${enriched.name} (${enriched.title || enriched.rbacRoleTitle}). Opened ${designated.label}.`,
        });
      }
    } catch (e) {
      console.error('Error recovering pending CUNY SSO user', e);
    }
  };

  useEffect(() => {
    if (verifiedPortal) {
      const client = getSupabaseClient();
      if (!client) { setRestoring(false); return; }
      let version = 0;
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        const id = ++version;
        if (!session) {
          ecosystemStore.setCurrentUser(null);
          setRestoring(false);
          return;
        }
        // Fetch outside Supabase's auth callback lock.
        setTimeout(async () => {
          if (version !== id) return;
          const user = await loadPortalUser().catch(() => null);
          if (version === id) {
            ecosystemStore.setCurrentUser(user ? enrichUserWithRbac(user) : null);
            setRestoring(false);
          }
        }, 0);
      });
      return () => { version++; data.subscription.unsubscribe(); };
    }
    checkPendingSso();

    const handlePageShow = () => {
      checkPendingSso();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkPendingSso();
      }
    };

    const handleWindowFocus = () => {
      checkPendingSso();
    };

    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, []);

  useEffect(() => {
    const unsub = ecosystemStore.subscribe(() => {
      const user = ecosystemStore.getCurrentUser();
      const enriched = user ? enrichUserWithRbac(user) : null;
      setCurrentUser(enriched);

      if (user?.roleLayer !== 'ADMIN' && appMode === 'admin-portal') {
        window.location.hash = '';
        setAppMode('student-discovery');
      }
      if (user?.roleLayer !== 'LEADER' && user?.roleLayer !== 'ADMIN' && appMode === 'leader-portal') {
        window.location.hash = '';
        setAppMode('student-discovery');
      }
    });
    return () => unsub();
  }, [appMode]);

  /**
   * RBAC Route Guard:
   * Inspects URL hash changes and validates user permissions.
   * Redirects unauthorized users to their designated fallback dashboard.
   */
  useEffect(() => {
    if (restoring) return;
    const handleHash = () => {
      const hash = window.location.hash.toLowerCase();
      if (hash === '#cuny-login' || hash === '#login.cuny.edu' || hash === '#login') {
        setAppMode('cuny-login');
        return;
      }

      // Enforce Role-Based Access Control (RBAC) Route Guard
      const accessCheck = verifyRouteAccess(hash, currentUser);
      if (!accessCheck.allowed) {
        console.warn(`[RBAC Route Guard] ${accessCheck.reason}`);
        setRbacNotice({
          type: 'warning',
          message: accessCheck.reason || 'Access restricted: Your account does not have permission for this workspace.',
        });
        window.location.hash = accessCheck.fallbackHash;
        setAppMode(accessCheck.fallbackRoute);
        return;
      }

      if (hash === '#admin-portal' || hash === '#admin') {
        setAppMode('admin-portal');
      } else if (hash === '#leader-portal' || hash === '#leader') {
        setAppMode('leader-portal');
      } else {
        setAppMode('student-discovery');
      }
    };

    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, [currentUser, restoring]);

  const openSignIn = () => {
    if (verifiedPortal) handleRedirectToCunyLogin('');
    else setShowRoleModal(true);
  };

  const handleOpenAdminPortal = () => {
    if (currentUser?.roleLayer === 'ADMIN') {
      window.location.hash = 'admin-portal';
      setAppMode('admin-portal');
    } else {
      openSignIn();
    }
  };

  const handleOpenLeaderPortal = () => {
    if (currentUser?.roleLayer === 'LEADER' || currentUser?.roleLayer === 'ADMIN') {
      window.location.hash = 'leader-portal';
      setAppMode('leader-portal');
    } else {
      handleRedirectToCunyLogin('');
    }
  };

  const handleExitAdminPortal = () => {
    window.location.hash = '';
    setAppMode('student-discovery');
  };

  const handleRedirectToCunyLogin = (email: string) => {
    setCunyLoginEmail(email);
    setShowRoleModal(false);
    setShowEmailOtpModal(true);
  };

  // Top Global RBAC Security Banner
  const renderRbacBanner = () => {
    if (!rbacNotice) return null;
    const isSuccess = rbacNotice.type === 'success';
    return (
      <div
        role={isSuccess ? 'status' : 'alert'}
        className={`fixed top-0 left-0 right-0 z-50 px-4 py-2.5 text-xs font-semibold shadow-lg flex items-center justify-between transition-all duration-300 ${
          isSuccess
            ? 'bg-emerald-700 text-white border-b border-emerald-800'
            : 'bg-amber-600 text-white border-b border-amber-700'
        }`}
      >
        <div className="flex items-center gap-2 max-w-5xl mx-auto flex-1">
          {isSuccess ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-amber-200 shrink-0" />
          )}
          <span>{rbacNotice.message}</span>
        </div>
        <button
          onClick={() => setRbacNotice(null)}
          className="p-1 rounded-md hover:bg-[#0033A1]/20 text-white/80 hover:text-white transition-colors cursor-pointer"
          aria-label="Dismiss notice"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  // Full-page CUNY Login Gateway Mode (Institutional Email Verification)
  if (appMode === 'cuny-login') {
    return (
      <>
        <PilotBanner showMobileControls />
        {renderRbacBanner()}
        <CunyLoginPortalView
          initialEmail={cunyLoginEmail}
          onLoginSuccess={(user) => {
            const enriched = enrichUserWithRbac(user);
            ecosystemStore.setCurrentUser(enriched);
            setCurrentUser(enriched);
            const designated = resolveDesignatedDashboard(enriched);
            window.location.hash = designated.hash;
            setAppMode(designated.targetRoute);
            setRbacNotice({
              type: 'success',
              message: `CUNY Verified: Welcome ${enriched.name}. Opened ${designated.label}.`,
            });
          }}
          onCancel={() => {
            window.location.hash = '';
            setAppMode('student-discovery');
          }}
        />
        <CunyEmailOtpModal
          isOpen={showEmailOtpModal}
          onClose={() => setShowEmailOtpModal(false)}
          initialEmail={cunyLoginEmail}
          onLoginSuccess={(u) => {
            const enriched = enrichUserWithRbac(u);
            ecosystemStore.setCurrentUser(enriched);
            setCurrentUser(enriched);
            const designated = resolveDesignatedDashboard(enriched);
            window.location.hash = designated.hash;
            setAppMode(designated.targetRoute);
          }}
          onOpenRoleSwitcher={openSignIn}
        />
      </>
    );
  }

  // Admin Portal Mode (Dedicated Governance Portal for Parsh and Anthony)
  if (appMode === 'admin-portal' && currentUser?.roleLayer === 'ADMIN') {
    return (
      <>
        <PilotBanner showMobileControls />
        {renderRbacBanner()}
        <AdminPortalView
          currentAdmin={currentUser}
          onOpenLeaderPortal={verifyRouteAccess('#leader-portal', currentUser).allowed ? handleOpenLeaderPortal : undefined}
          onExitToStudentView={handleExitAdminPortal}
        />
        <RoleLoginModal
          isOpen={showRoleModal}
          onClose={() => setShowRoleModal(false)}
          currentUser={currentUser}
          onSelectUser={(u) => {
            if (u) {
              const enriched = enrichUserWithRbac(u);
              ecosystemStore.setCurrentUser(enriched);
              setCurrentUser(enriched);
              const designated = resolveDesignatedDashboard(enriched);
              window.location.hash = enriched.roleLayer === 'MEMBER' ? 'member-hub' : designated.hash;
              setAppMode(designated.targetRoute);
            } else {
              ecosystemStore.setCurrentUser(null);
              setCurrentUser(null);
              window.location.hash = '';
              setAppMode('student-discovery');
            }
          }}
          onRequestCunyLogin={handleRedirectToCunyLogin}
        />
        <CunyEmailOtpModal
          isOpen={showEmailOtpModal}
          onClose={() => setShowEmailOtpModal(false)}
          initialEmail={cunyLoginEmail}
          onLoginSuccess={(u) => {
            const enriched = enrichUserWithRbac(u);
            ecosystemStore.setCurrentUser(enriched);
            setCurrentUser(enriched);
            const designated = resolveDesignatedDashboard(enriched);
            window.location.hash = designated.hash;
            setAppMode(designated.targetRoute);
          }}
          onOpenRoleSwitcher={openSignIn}
        />
      </>
    );
  }

  // Leader Portal Mode (Dedicated Executive Workspace for Club Officers)
  if (appMode === 'leader-portal' && (currentUser?.roleLayer === 'LEADER' || currentUser?.roleLayer === 'ADMIN')) {
    return (
      <>
        <PilotBanner showMobileControls />
        {renderRbacBanner()}
        <ClubLeaderWorkspaceModal
          initialTab={new URLSearchParams(window.location.search).get('tab') === 'media' ? 'media-docs' : 'tasks'}
          isOpen={true}
          isPageMode={true}
          onOpenAdminPortal={currentUser.roleLayer === 'ADMIN' ? handleOpenAdminPortal : undefined}
          onClose={() => {
            window.location.hash = '';
            setAppMode('student-discovery');
          }}
          currentUser={currentUser}
        />
        <RoleLoginModal
          isOpen={showRoleModal}
          onClose={() => setShowRoleModal(false)}
          currentUser={currentUser}
          onSelectUser={(u) => {
            if (u) {
              const enriched = enrichUserWithRbac(u);
              ecosystemStore.setCurrentUser(enriched);
              setCurrentUser(enriched);
              const designated = resolveDesignatedDashboard(enriched);
              window.location.hash = enriched.roleLayer === 'MEMBER' ? 'member-hub' : designated.hash;
              setAppMode(designated.targetRoute);
            } else {
              ecosystemStore.setCurrentUser(null);
              setCurrentUser(null);
              window.location.hash = '';
              setAppMode('student-discovery');
            }
          }}
          onRequestCunyLogin={handleRedirectToCunyLogin}
        />
        <CunyEmailOtpModal
          isOpen={showEmailOtpModal}
          onClose={() => setShowEmailOtpModal(false)}
          initialEmail={cunyLoginEmail}
          onLoginSuccess={(u) => {
            const enriched = enrichUserWithRbac(u);
            ecosystemStore.setCurrentUser(enriched);
            setCurrentUser(enriched);
            const designated = resolveDesignatedDashboard(enriched);
            window.location.hash = designated.hash;
            setAppMode(designated.targetRoute);
          }}
          onOpenRoleSwitcher={openSignIn}
        />
      </>
    );
  }

  // Student Discovery App Mode (Public Student Catalog & Community Directory)
  return (
    <>
      <PilotBanner />
      {renderRbacBanner()}
      <StudentDiscoveryApp
        currentUser={currentUser}
        onOpenRoleModal={openSignIn}
        onOpenAdminPortal={handleOpenAdminPortal}
        onOpenLeaderPortal={handleOpenLeaderPortal}
        onOpenCunyLogin={() => handleRedirectToCunyLogin('')}
      />
      <RoleLoginModal
        isOpen={showRoleModal}
        onClose={() => setShowRoleModal(false)}
        currentUser={currentUser}
        onSelectUser={(u) => {
          if (u) {
            const enriched = enrichUserWithRbac(u);
            ecosystemStore.setCurrentUser(enriched);
            setCurrentUser(enriched);
            const designated = resolveDesignatedDashboard(enriched);
            window.location.hash = enriched.roleLayer === 'MEMBER' ? 'member-hub' : designated.hash;
            setAppMode(designated.targetRoute);
          } else {
            ecosystemStore.setCurrentUser(null);
            setCurrentUser(null);
            window.location.hash = '';
            setAppMode('student-discovery');
          }
        }}
        onRequestCunyLogin={handleRedirectToCunyLogin}
      />
      <CunyEmailOtpModal
        isOpen={showEmailOtpModal}
        onClose={() => setShowEmailOtpModal(false)}
        initialEmail={cunyLoginEmail}
        onLoginSuccess={(u) => {
          const enriched = enrichUserWithRbac(u);
          ecosystemStore.setCurrentUser(enriched);
          setCurrentUser(enriched);
          const designated = resolveDesignatedDashboard(enriched);
          window.location.hash = designated.hash;
          setAppMode(designated.targetRoute);
        }}
        onOpenRoleSwitcher={openSignIn}
      />
    </>
  );
}
