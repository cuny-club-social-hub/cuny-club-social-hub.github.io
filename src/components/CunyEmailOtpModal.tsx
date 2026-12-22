import { verifiedPortal } from '../lib/supabaseClient';
import { containModalFocus } from '../lib/containModalFocus';
import React, { useState, useEffect, useRef } from 'react';
import {
  Mail,
  KeyRound,
  Shield,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Clock,
  Sparkles,
  Copy,
  Check,
  RotateCcw,
  X,
  Info,
  Lock,
  ExternalLink,
  GraduationCap,
  Users
} from 'lucide-react';
import {
  requestCunyEmailOtp,
  verifyCunyEmailOtp,
  isValidCunyEmail,
  DEMO_ROLES,
  activateDemoRole, launchPreview,
  SSO_EXPLANATION
} from '../lib/cunyAuth';
import { EcosystemUser, ecosystemStore } from '../data/ecosystemStore';
import { resolveDesignatedDashboard } from '../utils/rbac';

interface CunyEmailOtpModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess?: (user: EcosystemUser) => void;
  onOpenRoleSwitcher?: () => void;
  initialEmail?: string;
}

type AuthStep = 'email_input' | 'otp_entry' | 'verified_success';

export function CunyEmailOtpModal({
  isOpen,
  onClose,
  onLoginSuccess,
  onOpenRoleSwitcher,
  initialEmail = '',
}: CunyEmailOtpModalProps) {
  const [activeTab, setActiveTab] = useState<'email_otp' | 'demo_roles'>('email_otp');
  const [step, setStep] = useState<AuthStep>('email_input');
  const [email, setEmail] = useState(initialEmail);
  const [otpCode, setOtpCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(30);
  const [verifiedUser, setVerifiedUser] = useState<EcosystemUser | null>(null);

  const otpInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Focus management & Escape key handling for modal accessibility
  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      requestAnimationFrame(() => {
        if (step === 'email_input') {
          emailInputRef.current?.focus();
        } else if (step === 'otp_entry') {
          otpInputRef.current?.focus();
        }
      });
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Countdown timer for resend
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (step === 'otp_entry' && countdown > 0) {
      timer = setTimeout(() => setCountdown((prev) => prev - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [step, countdown]);

  // Focus input when moving to OTP step
  useEffect(() => {
    if (step === 'otp_entry') {
      setTimeout(() => otpInputRef.current?.focus(), 150);
    }
  }, [step]);

  if (!isOpen) return null;

  const handleRequestOtp = async (targetEmail: string) => {
    setErrorMessage(null);
    const emailToVerify = targetEmail.trim().toLowerCase();

    if (!isValidCunyEmail(emailToVerify)) {
      setErrorMessage(
        'Please enter a valid CUNY institutional email (e.g. yourname##@login.cuny.edu or @cuny.edu). Personal emails (Gmail, Yahoo) are not accepted.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await requestCunyEmailOtp(emailToVerify);
      if (res.success) {
        setEmail(emailToVerify);
        setStep('otp_entry');
        setCountdown(30);
        setOtpCode('');
      } else {
        setErrorMessage(res.message);
      }
    } catch (err) {
      setErrorMessage('Failed to generate verification code. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage(null);

    if (otpCode.trim().length !== 6) {
      setErrorMessage('Please enter the complete 6-digit verification code.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await verifyCunyEmailOtp(email, otpCode);
      if (result.success && result.user) {
        setVerifiedUser(result.user);
        setStep('verified_success');

        // Automatically resolve destination after brief celebratory feedback
        setTimeout(() => {
          if (onLoginSuccess) {
            onLoginSuccess(result.user!);
          }
          const designated = resolveDesignatedDashboard(result.user!);
          window.location.hash = result.user!.roleLayer === 'MEMBER' ? 'member-hub' : designated.hash;
          onClose();
        }, 1600);
      } else {
        setErrorMessage(result.error || 'Invalid verification code. Please check your CUNY inbox or request a new code.');
      }
    } catch {
      setErrorMessage('Verification failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickLaunchRole = (role: 'MEMBER' | 'LEADER' | 'ADMIN') => {
    if (verifiedPortal) {
      launchPreview(role);
      return;
    }
    const user = activateDemoRole(role);
    if (onLoginSuccess) {
      onLoginSuccess(user);
    }
    const designated = resolveDesignatedDashboard(user);
    window.location.hash = designated.hash;
    onClose();
  };

  return (
    <div
      ref={containModalFocus}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cuny-otp-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 overflow-y-auto flex items-start sm:items-center justify-center p-2.5 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200 font-sans"
    >
      <div className="relative w-full max-w-xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[90vh]">
        {/* Top Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-950 via-[#0033A1] to-slate-900 text-white relative shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 sm:top-4 sm:right-4 p-1.5 sm:p-2 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <div className="flex items-center gap-3 pr-8 sm:pr-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-700 flex items-center justify-center text-white font-black text-lg shadow-md border border-white/20 shrink-0">
              CU
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                <h2 id="cuny-otp-modal-title" className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                  CUNY Institutional Verification
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-400 text-slate-950">
                  Institutional Verification
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-200 truncate">
                Direct verification via your official CUNY email inbox
              </p>
            </div>
          </div>
        </div>

        {/* Tab Selection Bar */}
        <div className="flex border-b border-slate-200 bg-slate-50 shrink-0 text-xs font-semibold px-2 sm:px-4 gap-1 pt-1 overflow-x-auto no-scrollbar flex-nowrap">
          <button
            type="button"
            onClick={() => setActiveTab('email_otp')}
            className={`shrink-0 py-2.5 px-3 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg cursor-pointer ${
              activeTab === 'email_otp'
                ? 'border-[#0033A1] text-[#0033A1] bg-white font-bold shadow-2xs'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Mail className="w-3.5 h-3.5 text-[#0033A1]" />
            <span>CUNY Email Verification</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('demo_roles')}
            className={`shrink-0 py-2.5 px-3 border-b-2 transition-all flex items-center gap-1.5 rounded-t-lg cursor-pointer ${
              activeTab === 'demo_roles'
                ? 'border-indigo-600 text-indigo-700 bg-white font-bold shadow-2xs'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            <span>Demo Preview</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1 text-slate-800 overscroll-contain">
          {/* TAB 1: CUNY EMAIL OTP */}
          {activeTab === 'email_otp' && (
            <div className="space-y-4">
              {/* STEP 1: Email Input */}
              {step === 'email_input' && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  <div>
                    <label htmlFor="cuny-otp-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                      Your Official CUNY Email:
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        ref={emailInputRef}
                        id="cuny-otp-email"
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setErrorMessage(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleRequestOtp(email);
                        }}
                        placeholder="e.g. first.last##@login.cuny.edu"
                        className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0033A1] font-medium"
                      />
                    </div>
                  </div>

                  {errorMessage && (
                    <div role="alert" className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-start gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isSubmitting || !email.trim()}
                    onClick={() => handleRequestOtp(email)}
                    className="on-dark w-full py-2.5 px-4 rounded-xl bg-[#0033A1] hover:bg-[#011D49] text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <span>{isSubmitting ? 'Sending Code...' : 'Send 6-Digit Verification Code →'}</span>
                  </button>
                </div>
              )}

              {/* STEP 2: 6-Digit OTP Code Entry */}
              {step === 'otp_entry' && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between text-xs pb-1 border-b border-slate-100">
                    <div>
                      <span className="text-slate-500">Sent code to: </span>
                      <strong className="text-slate-900">{email}</strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStep('email_input');
                        setErrorMessage(null);
                      }}
                      className="text-xs text-[#0033A1] font-semibold hover:underline cursor-pointer"
                    >
                      Change Email
                    </button>
                  </div>

                  <div className="p-3.5 rounded-xl bg-blue-50/90 border border-blue-200 text-blue-950 space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-blue-950">
                      <Mail className="w-4 h-4 text-[#0033A1] shrink-0" />
                      <span>Check your CUNY SPS inbox</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-700">
                      A 6-digit confirmation code has been dispatched to <strong className="text-slate-900">{email}</strong>.
                      Please open your official CUNY email (Outlook) and enter the 6 digits below.
                    </p>
                    <div className="text-[10px] text-slate-500 font-medium pt-0.5">
                      💡 Don't see it? Check your Outlook Junk folder or click Resend below.
                    </div>
                  </div>

                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    <div>
                      <label htmlFor="cuny-otp-code" className="block text-xs font-bold text-slate-700 mb-1.5 text-center">
                        Enter the 6-Digit Code:
                      </label>
                      <input
                        ref={otpInputRef}
                        id="cuny-otp-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                          setOtpCode(val);
                          setErrorMessage(null);
                        }}
                        placeholder="• • • • • •"
                        className="w-full max-w-[240px] mx-auto block text-center font-mono text-2xl tracking-[0.4em] py-2 px-3 bg-slate-50 border-2 border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-[#0033A1] font-extrabold"
                      />
                    </div>

                    {errorMessage && (
                      <div role="alert" className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-start gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                        <span>{errorMessage}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-xs pt-1">
                      <button
                        type="button"
                        disabled={countdown > 0 || isSubmitting}
                        onClick={() => handleRequestOtp(email)}
                        className={`flex items-center gap-1 font-semibold ${
                          countdown > 0 ? 'text-slate-400 cursor-not-allowed' : 'text-[#0033A1] hover:underline cursor-pointer'
                        }`}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{countdown > 0 ? `Resend in ${countdown}s` : 'Resend Code'}</span>
                      </button>

                      <span className="text-[11px] text-slate-400 font-medium">Official CUNY SPS Service</span>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting || otpCode.length !== 6}
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isSubmitting ? 'Verifying...' : 'Verify & Enter CUNY Hub →'}</span>
                    </button>
                  </form>
                </div>
              )}

              {/* STEP 3: Verified Success Screen */}
              {step === 'verified_success' && verifiedUser && (
                <div className="text-center py-6 space-y-3 animate-in zoom-in-95 duration-200">
                  <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center border-2 border-emerald-300 shadow-md">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Institutional Identity Verified!
                  </h3>
                  <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 max-w-sm mx-auto text-xs space-y-1">
                    <div className="font-bold text-emerald-950 text-sm">{verifiedUser.name}</div>
                    <div className="text-emerald-800 font-semibold">{verifiedUser.title}</div>
                    {verifiedUser.associatedClubName && (
                      <div className="text-emerald-700 text-[11px]">
                        Assigned Charter: {verifiedUser.associatedClubName}
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 animate-pulse pt-2">
                    Launching your designated workspace...
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: INSTANT DEMO PERSONAS */}
          {activeTab === 'demo_roles' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-950 space-y-1">
                <span className="font-bold flex items-center gap-1 text-indigo-900">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Demo Preview Roles:</span>
                </span>
                <p className="text-[11px] text-indigo-800">
                  Preview student, club leader, or admin screens immediately without requesting a code:
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {DEMO_ROLES.map((demo) => (
                  <button
                    key={demo.role}
                    type="button"
                    onClick={() => handleQuickLaunchRole(demo.role)}
                    className="p-3 rounded-xl border border-slate-200 bg-white hover:bg-indigo-50/80 hover:border-indigo-400 text-left transition-all group shadow-2xs cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-900">
                          Level {demo.clearanceLevel}
                        </span>
                        {demo.role === 'ADMIN' ? (
                          <Shield className="w-3.5 h-3.5 text-amber-500" />
                        ) : demo.role === 'LEADER' ? (
                          <Users className="w-3.5 h-3.5 text-indigo-600" />
                        ) : (
                          <GraduationCap className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                      </div>
                      <div className="text-xs font-bold text-slate-900 group-hover:text-indigo-950">
                        {demo.label}
                      </div>
                    </div>

                    <div className="mt-2.5 pt-1 border-t border-slate-100 flex items-center justify-between text-[10px] font-bold text-indigo-600 group-hover:text-indigo-700">
                      <span>Launch</span>
                      <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </button>
                ))}
              </div>

              {onOpenRoleSwitcher && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRoleSwitcher();
                    }}
                    className="text-xs font-bold text-indigo-700 hover:text-indigo-900 underline cursor-pointer"
                  >
                    Open Full Role Switcher &amp; Executive Directory →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 sm:p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] sm:text-xs text-slate-500 shrink-0">
          <span className="truncate pr-2">CUNY SPS Student Life Technology</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-200 text-slate-700 font-semibold transition-colors cursor-pointer shrink-0 text-xs"
          >
            Close &amp; Return
          </button>
        </div>
      </div>
    </div>
  );
}
