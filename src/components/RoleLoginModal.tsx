import { containModalFocus } from '../lib/containModalFocus';
import React, { useState, useEffect } from 'react';
import {
  Shield,
  Users,
  GraduationCap,
  KeyRound,
  CheckCircle2,
  X,
  ArrowRight,
  Sparkles,
  Lock,
  Building2,
  ChevronRight,
  LogOut,
  Mail,
  Award,
  AlertTriangle,
  Info,
  Clock
} from 'lucide-react';
import {
  ecosystemStore,
  EcosystemUser,
  DEFAULT_PERSONAS,
  UserRoleLayer,
  findPersonasByEmail,
  isCunyEmailAddress,
} from '../data/ecosystemStore';
import { enrichUserWithRbac } from '../utils/rbac';
import { DEMO_ROLES, activateDemoRole, SSO_EXPLANATION, CUNY_SSO_CONFIG } from '../lib/cunyAuth';

interface RoleLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: EcosystemUser | null;
  onSelectUser: (user: EcosystemUser | null) => void;
  onRequestCunyLogin?: (email: string) => void;
}

export function RoleLoginModal({
  isOpen,
  onClose,
  currentUser,
  onSelectUser,
  onRequestCunyLogin,
}: RoleLoginModalProps) {
  const [selectedTab, setSelectedTab] = useState<'demo-switcher' | 'leader' | 'admin'>('demo-switcher');
  const [cunyEmail, setCunyEmail] = useState('');
  const [errorNotice, setErrorNotice] = useState('');
  const [ssoInfoNotice, setSsoInfoNotice] = useState<string | null>(null);

  // Live detection of matching personas for current email input
  const matchingPersonas = findPersonasByEmail(cunyEmail);
  const isRecognizedEmail = matchingPersonas.length > 0;
  const isRecognizedCunyDomain = isCunyEmailAddress(cunyEmail);

  // Handle Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setErrorNotice('');
      setSsoInfoNotice(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleGuestContinue = () => {
    ecosystemStore.setCurrentUser(null);
    onSelectUser(null);
    onClose();
  };

  const handleSelectDemoRole = (role: 'MEMBER' | 'LEADER' | 'ADMIN', userOverride?: EcosystemUser) => {
    const enriched = activateDemoRole(role, userOverride);
    onSelectUser(enriched);
    onClose();
  };

  /**
   * Explains pending CUNY SSO status without broken external redirection.
   */
  const handleSimulateCunyLogin = (emailToUse: string = cunyEmail) => {
    setErrorNotice('');
    const trimmed = emailToUse.trim();

    if (!trimmed || !trimmed.includes('@')) {
      setErrorNotice('Please provide your CUNY email address (e.g. name@login.cuny.edu or name@stu-mail.sps.cuny.edu).');
      return;
    }

    if (!isCunyEmailAddress(trimmed)) {
      setErrorNotice('Please enter an official CUNY email address ending in @login.cuny.edu, @stu-mail.sps.cuny.edu, @spsmail.cuny.edu, or @cuny.edu.');
      return;
    }

    if (!ecosystemStore.isEmailAuthorizedForExecutive(trimmed)) {
      setErrorNotice('Access Denied: This email is not listed on the active CUNY SPS Executive Officer Registry. Please contact Student Life or your club administrator.');
      return;
    }

    const matched = findPersonasByEmail(trimmed);
    const targetUser: EcosystemUser = matched[0] || {
      userId: `cuny-user-${Date.now()}`,
      name: trimmed.split('@')[0].replace('.', ' '),
      email: trimmed.toLowerCase(),
      roleLayer: 'MEMBER',
      title: 'Authenticated CUNY Student Member',
      departmentOrMajor: 'CUNY SPS Degree Program',
      avatarInitials: trimmed.slice(0, 2).toUpperCase(),
    };

    const enriched = enrichUserWithRbac(targetUser);
    onSelectUser(enriched);
    onClose();
  };

  const adminPersonas = DEFAULT_PERSONAS.filter((p) => p.roleLayer === 'ADMIN');
  const leaderPersonas = DEFAULT_PERSONAS.filter((p) => p.roleLayer === 'LEADER');

  return (
    <div role="dialog" aria-modal="true" aria-label="Institutional access and demo roles" ref={containModalFocus} className="fixed inset-0 z-50 overflow-y-auto flex items-start sm:items-center justify-center p-2.5 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200 font-sans">
      <div className="relative w-full max-w-2xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[90vh]">
        {/* Header */}
        <div className="p-3.5 sm:p-5 bg-gradient-to-r from-slate-950 via-[#0033A1] to-slate-900 text-white relative shrink-0">
          <button
            onClick={onClose}
            className="absolute top-3 right-3 sm:top-4 sm:right-4 p-1.5 sm:p-2 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <div className="flex items-center gap-3 mb-2">
            <div className="w-11 h-11 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center text-amber-300 shadow-inner">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold tracking-tight">Institutional Access &amp; Demo Role Switcher</h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950">
                  Pilot Build
                </span>
              </div>
              <p className="text-xs text-slate-200">
                Official CUNY Login SSO pending IT domain registration · Test role-based views below
              </p>
            </div>
          </div>

          {/* Current Session Banner */}
          {currentUser ? (
            <div className="mt-3 p-3 bg-white/10 rounded-xl border border-white/15 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 truncate pr-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
                <span className="truncate">
                  Active Demo Session: <strong className="text-white">{currentUser.name}</strong> •{' '}
                  <span className="text-amber-200 font-semibold">{currentUser.rbacRoleTitle || currentUser.title}</span>
                  {currentUser.associatedClubName && ` (${currentUser.associatedClubName})`}
                </span>
              </div>
              <button
                onClick={() => {
                  ecosystemStore.logout();
                  onSelectUser(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-200 border border-red-400/30 font-medium transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Exit Demo
              </button>
            </div>
          ) : (
            <div className="mt-2 text-xs text-slate-200 flex items-center gap-1.5 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              Public catalog active. Select a demo role below to explore student, executive, and admin features:
            </div>
          )}
        </div>

        {/* Role Selection Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 flex-shrink-0 text-xs font-semibold">
          <button
            onClick={() => setSelectedTab('demo-switcher')}
            className={`flex-1 py-3 px-2 sm:px-3 text-center border-b-2 transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              selectedTab === 'demo-switcher'
                ? 'border-[#0033A1] text-[#0033A1] bg-white shadow-xs font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>Enter Demo Preview</span>
          </button>

          <button
            onClick={() => setSelectedTab('leader')}
            className={`flex-1 py-3 px-2 sm:px-3 text-center border-b-2 transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              selectedTab === 'leader'
                ? 'border-indigo-600 text-indigo-700 bg-white shadow-xs font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Users className="w-4 h-4 text-indigo-600" />
            <span>Club Leaders</span>
          </button>

          <button
            onClick={() => setSelectedTab('admin')}
            className={`flex-1 py-3 px-2 sm:px-3 text-center border-b-2 transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              selectedTab === 'admin'
                ? 'border-amber-600 text-amber-700 bg-white shadow-xs font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Shield className="w-4 h-4 text-amber-600" />
            <span>Reviewer / Admin</span>
          </button>
        </div>

        {/* Tab Contents */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* TAB 1: Enter Demo Preview (Role Switcher) */}
          {selectedTab === 'demo-switcher' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3">
                {DEMO_ROLES.map((demo) => {
                  const isCurrent = currentUser?.roleLayer === demo.role;
                  return (
                    <div
                      key={demo.role}
                      className={`p-4 rounded-2xl border-2 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                        isCurrent
                          ? 'border-emerald-500 bg-emerald-50/50 shadow-sm'
                          : 'border-slate-200 hover:border-indigo-400 bg-white hover:bg-indigo-50/30 shadow-xs'
                      }`}
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                              demo.role === 'ADMIN'
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : demo.role === 'LEADER'
                                ? 'bg-indigo-100 text-indigo-900 border border-indigo-300'
                                : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                            }`}
                          >
                            Access Level {demo.clearanceLevel}
                          </span>
                        </div>

                        <div className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                          <span>{demo.label}</span>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-600 text-white">
                              Active Role
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-600 leading-normal">
                          {demo.description}
                        </p>

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {demo.featuresUnlocked.map((f, i) => (
                            <span
                              key={i}
                              className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium"
                            >
                              ✓ {f}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="self-stretch sm:self-center shrink-0 pt-2 sm:pt-0">
                        <button
                          type="button"
                          onClick={() => handleSelectDemoRole(demo.role, demo.persona)}
                          className={`w-full sm:w-auto px-4 py-2.5 rounded-xl font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                            isCurrent
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                              : demo.role === 'ADMIN'
                              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                              : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isCurrent ? 'Re-enter Workspace' : `Test as ${demo.label}`}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Public Guest Option */}
              <div className="p-3 bg-slate-100 rounded-xl flex items-center justify-between text-xs text-slate-700">
                <span className="font-medium">Want to browse as an unauthenticated prospective student?</span>
                <button
                  type="button"
                  onClick={handleGuestContinue}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold transition-colors cursor-pointer"
                >
                  Browse as Public Visitor
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: Club Leader / Executive */}
          {selectedTab === 'leader' && (
            <div className="space-y-5">
              {/* CUNY Login (Pending IT Registration) Notice */}
              <div className="p-4 rounded-xl bg-gradient-to-br from-indigo-50/80 via-sky-50/50 to-white border-2 border-indigo-200/80 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-xs">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">CUNY Login (Pending IT SSO Registration)</h4>
                      <p className="text-[11px] text-slate-600">
                        Type an officer email to simulate institutional login and enter the executive workspace.
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                    No External Redirect
                  </span>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSimulateCunyLogin(cunyEmail);
                  }}
                  className="space-y-3 pt-1"
                >
                  <div>
                    <label htmlFor="RoleLoginModal-cunyEmail" className="block text-xs font-bold text-slate-700 mb-1">
                      Enter CUNY Email Address:
                    </label>
                    <div className="relative">
                      <input id="RoleLoginModal-cunyEmail"
                        type="email"
                        required
                        placeholder="e.g. firstname.lastname##@login.cuny.edu"
                        value={cunyEmail}
                        onChange={(e) => {
                          setCunyEmail(e.target.value);
                          setErrorNotice('');
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none font-medium pr-10"
                      />
                      <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-semibold pointer-events-none">
                        CUNY
                      </span>
                    </div>
                  </div>

                  {errorNotice && (
                    <div role="alert" className="p-2.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-semibold">
                      {errorNotice}
                    </div>
                  )}

                  {isRecognizedEmail && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-950 space-y-1.5 animate-in fade-in duration-200">
                      <div className="flex items-center gap-2 font-bold text-emerald-800">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Matching Executive Board Profile Detected:</span>
                      </div>
                      <div className="pl-6 text-xs space-y-1">
                        {matchingPersonas.map((persona, idx) => (
                          <div key={idx} className="flex items-center justify-between">
                            <div>
                              <span className="font-bold text-slate-900">{persona.name}</span> —{' '}
                              <span className="text-indigo-800 font-semibold">{persona.title}</span>{' '}
                              {persona.associatedClubName && (
                                <span className="text-slate-600">({persona.associatedClubName})</span>
                              )}
                            </div>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0 ml-2">
                              Level {persona.roleLayer === 'ADMIN' ? 3 : 2}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {matchingPersonas.length > 1 ? (
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[11px] font-bold text-slate-600 block">Select Access Level to Launch:</span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {matchingPersonas.map((persona, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleSelectDemoRole(persona.roleLayer as 'MEMBER' | 'LEADER' | 'ADMIN', persona)}
                            className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                            <span>Launch as {persona.roleLayer === 'ADMIN' ? 'Admin (Level 3)' : 'Leader (Level 2)'}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <button
                        type="submit"
                        className="flex-1 py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs sm:text-sm shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-amber-300" />
                        <span>Launch in Demo Mode as {isRecognizedEmail ? matchingPersonas[0].name : 'Student Member'}</span>
                      </button>
                    </div>
                  )}
                </form>
              </div>

              {/* Verified Executive Officers List for Quick 1-Click Testing */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                    Verified Executive Officers (1-Click Demo Testing):
                  </span>
                  <span className="text-[10px] text-slate-500">Instant Demo Clearance</span>
                </div>

                <div className="space-y-3">
                  {/* AI Club Executive Board */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-indigo-700 flex items-center gap-1">
                        <Award className="w-3.5 h-3.5 text-indigo-600" /> AI Club Executive Board
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-semibold">
                        3 Officers
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      {leaderPersonas
                        .filter((p) => p.associatedClubId === 'club-ai')
                        .map((persona) => (
                          <button
                            key={persona.userId}
                            onClick={() => handleSelectDemoRole('LEADER', persona)}
                            className="text-left p-2.5 rounded-xl border border-indigo-100 hover:border-indigo-400 bg-white hover:bg-indigo-50/50 transition-all flex items-center justify-between group shadow-2xs cursor-pointer"
                          >
                            <div className="min-w-0 pr-1">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-indigo-900 truncate">
                                {persona.name}
                              </div>
                              <div className="text-[11px] text-indigo-600 font-semibold truncate">
                                {persona.title.replace('AI Club ', '')}
                              </div>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 flex-shrink-0" />
                          </button>
                        ))}
                    </div>
                  </div>

                  {/* MSA Executive Board */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                        <Award className="w-3.5 h-3.5 text-emerald-600" /> MSA Executive Board
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                        5 Officers
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {leaderPersonas
                        .filter((p) => p.associatedClubId === 'club-msa')
                        .map((persona) => (
                          <button
                            key={persona.userId}
                            onClick={() => handleSelectDemoRole('LEADER', persona)}
                            className="text-left p-2.5 rounded-xl border border-emerald-100 hover:border-emerald-400 bg-white hover:bg-emerald-50/50 transition-all flex items-center justify-between group shadow-2xs cursor-pointer"
                          >
                            <div className="min-w-0 pr-1">
                              <div className="text-xs font-bold text-slate-900 group-hover:text-emerald-900 truncate">
                                {persona.name}
                              </div>
                              <div className="text-[11px] text-emerald-700 font-semibold truncate">
                                {persona.title.replace('MSA ', '')}
                              </div>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 flex-shrink-0" />
                          </button>
                        ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Platform Admins */}
          {selectedTab === 'admin' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200/80">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-600 text-white flex items-center justify-center flex-shrink-0 mt-0.5 font-bold shadow-2xs">
                    <Shield className="w-4 h-4 text-white" />
                  </div>
                  <div className="text-xs text-slate-700 space-y-1">
                    <h4 className="font-bold text-slate-900 text-sm">Reviewer / Admin Governance Portal</h4>
                    <p>
                      Institutional governance portal for Student Life and Student Association administrators. Click any administrator below to launch the Level 3 Admin Portal in Demo Mode without requiring real credentials.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                  Select Administrative Officer (1-Click Demo Launch):
                </span>

                <div className="grid grid-cols-1 gap-2.5">
                  {adminPersonas.map((admin) => (
                    <button
                      key={admin.userId}
                      onClick={() => handleSelectDemoRole('ADMIN', admin)}
                      className="text-left p-3.5 rounded-xl border-2 border-slate-200 hover:border-amber-500 bg-white hover:bg-amber-50/60 transition-all flex items-center justify-between group shadow-xs cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-sm border border-amber-300/50">
                          {admin.avatarInitials}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-slate-900 group-hover:text-amber-900">{admin.name}</div>
                          <div className="text-xs text-amber-700 font-medium">{admin.title}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] uppercase font-bold tracking-wider py-1 px-2.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                          Launch Admin
                        </span>
                        <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-amber-600 transition-transform group-hover:translate-x-1" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 bg-slate-100 rounded-xl text-[11px] text-slate-600 flex items-center gap-2">
                <Lock className="w-4 h-4 text-slate-500 flex-shrink-0" />
                <span>Production OIDC SSO will be enabled once CUNY Central IT issues enterprise credentials.</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 flex-shrink-0">
          <span>CUNY SPS Office of Student Life • Pilot Demonstration</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-200 text-slate-700 font-medium transition-colors cursor-pointer"
          >
            Cancel &amp; Browse Public Catalog
          </button>
        </div>
      </div>
    </div>
  );
}
