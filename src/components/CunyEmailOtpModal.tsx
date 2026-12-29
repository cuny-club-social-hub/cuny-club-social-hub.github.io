import { verifiedPortal } from '../lib/supabaseClient';
import { containModalFocus } from '../lib/containModalFocus';
import React, { useState, useEffect, useRef } from 'react';
import {
  Mail,
  Shield,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Sparkles,
  RotateCcw,
  X,
  GraduationCap,
  Users
} from 'lucide-react';
import {
  requestCunyEmailOtp,
  verifyCunyEmailOtp,
  isValidCunyEmail,
  DEMO_ROLES,
  activateDemoRole, launchPreview,
} from '../lib/cunyAuth';
import { EcosystemUser } from '../data/ecosystemStore';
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
  const [selection,setSelection] = useState([0,0]);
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
      otpInputRef.current?.focus();
    } else if (step==='email_input') {
      emailInputRef.current?.focus();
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
        setSelection([0,0]);
        requestAnimationFrame(()=>otpInputRef.current?.focus());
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
    if (isSubmitting) return;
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
        requestAnimationFrame(() => {
          otpInputRef.current?.focus();
          otpInputRef.current?.select();
        });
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

  const demo = activeTab === 'demo_roles';
  const heading = demo ? 'Explore the Hub' : step === 'otp_entry' ? 'Check your inbox' :
    step === 'verified_success' ? 'You’re signed in' : 'Sign in to the Hub';
  const error = errorMessage && (
    <p role="alert" id="otp-error" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
      <AlertCircle size={18} className="shrink-0" aria-hidden="true" />{errorMessage}
    </p>
  );
  return (
    <div ref={containModalFocus} role="dialog" aria-modal="true" aria-labelledby="cuny-otp-modal-title"
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed inset-0 z-[100000] flex justify-center overflow-y-auto bg-[#061939]/70 p-3 backdrop-blur-sm font-sans">
      <div className="relative my-auto w-full max-w-[476px] min-w-0 rounded-3xl bg-white shadow-2xl">
        <header className="on-dark relative isolate overflow-hidden rounded-t-3xl bg-gradient-to-br from-[#001d52] via-[#0033a1] to-[#1559c7] px-5 py-6 sm:px-8 sm:py-8 text-white">
          <svg viewBox="0 0 180 126" aria-hidden="true" className="pointer-events-none absolute -right-1 bottom-0 -z-10 hidden h-full max-w-[38%] sm:block">
            <circle cx="105" cy="115" r="103" stroke="#fff" opacity=".13" fill="none"/>
            <circle cx="105" cy="115" r="82" stroke="#fff" opacity=".17" fill="none"/>
            <path d="M0 99 Q31 76 33 96 T12 93 Q10 75 63 76" stroke="#9ecbff" strokeWidth="1.6" strokeDasharray="4 4" fill="none"/>
            <g transform="rotate(-10 94 75)">
              <path d="M52 65L89 36Q94 32 99 36L136 65V108H52Z" fill="#ffb71b"/>
              <rect x="62" y="42" width="64" height="58" rx="6" fill="white"/>
              <path d="M75 56H111M75 65H101" stroke="#94baff" strokeWidth="4" strokeLinecap="round"/>
              <path d="M52 64L94 88L136 64V104Q136 110 130 110H58Q52 110 52 104Z" fill="#85baff"/>
              <path d="M54 108L89 81Q94 77 99 81L134 108Q132 110 128 110H60Q56 110 54 108" fill="#c3e0ff"/>
            </g>
            <path d="M45 33l2 7 7 2-7 2-2 7-2-7-7-2 7-2zM141 45l1 5 5 1-5 2-1 5-2-5-5-2 5-1z" fill="#ffcf58"/>
          </svg>
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-100">
            <Shield size={16} className="text-amber-300" aria-hidden="true"/>
            {demo ? 'CUNY SPS' : 'Institutional Verification'}
          </div>
          <h2 id="cuny-otp-modal-title" className="mt-2 max-w-[78%] text-2xl sm:text-[1.75rem] leading-tight font-bold tracking-tight">{heading}</h2>
          <button type="button" aria-label="Close" onClick={onClose}
            className="absolute top-2 right-2 grid size-11 place-items-center rounded-full text-white hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#002875]">
            <X size={21} aria-hidden="true"/>
          </button>
        </header>
        <div className="px-4 pb-5 pt-5 sm:px-8 sm:pb-7 space-y-6">
          {step !== 'verified_success' && (
            <div role="group" aria-label="Sign-in options" className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 text-xs sm:text-sm">
              {(['email_otp','demo_roles'] as const).map(tab => (
                <button type="button" key={tab} disabled={isSubmitting} aria-pressed={tab===activeTab}
                  onClick={()=>setActiveTab(tab)}
                  className="inline-flex justify-center items-center gap-1.5 min-h-11 px-2.5 py-2 text-center leading-snug rounded-xl font-semibold text-slate-700 hover:text-blue-900 aria-pressed:bg-white aria-pressed:text-[#0033a1] aria-pressed:shadow-sm">
                  {tab==='email_otp' ? <Mail size={16} aria-hidden="true"/> : <Sparkles size={16} aria-hidden="true"/>}
                  {tab==='email_otp' ? 'CUNY email' : 'Demo preview'}
                </button>
              ))}
            </div>
          )}
          {!demo && step === 'email_input' && (
            <form className="space-y-5" noValidate onSubmit={e=>{e.preventDefault(); if (!isSubmitting) void handleRequestOtp(email);}}>
              <div>
                <label htmlFor="cuny-otp-email" className="text-sm font-bold text-slate-900">CUNY email address</label>
                <input ref={emailInputRef} id="cuny-otp-email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
                  value={email} readOnly={isSubmitting} required aria-invalid={!!errorMessage}
                  onChange={e=>{setEmail(e.target.value);setErrorMessage(null)}}
                  placeholder="your.name@login.cuny.edu" aria-describedby="otp-email-hint"
                  className="mt-2 w-full rounded-xl border border-slate-400 bg-white px-4 py-3 text-base text-slate-900"/>
                <p id="otp-email-hint" className="mt-2 text-sm text-slate-600">We’ll email you a six-digit code to sign in.</p>
              </div>
              {error}
              <button className="otp-primary disabled:border disabled:border-slate-300 disabled:text-slate-700" disabled={isSubmitting || !email.trim()}>
                {isSubmitting ? 'Sending code…' : 'Send verification code'} <ArrowRight size={18} aria-hidden="true"/>
              </button>
            </form>
          )}
          {!demo && step === 'otp_entry' && (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <div id="otp-recipient" className="text-sm leading-6 text-slate-600">
                We sent a six-digit code to
                <div className="flex items-center flex-wrap gap-x-3">
                  <strong className="text-slate-900 [overflow-wrap:anywhere]">{email}</strong>
                  <button type="button" onClick={()=>{setStep('email_input');setOtpCode('');setErrorMessage(null)}}
                    disabled={isSubmitting} className="py-1 text-[#0033a1] underline underline-offset-4 font-semibold">Change email</button>
                </div>
              </div>
              <div>
                <label htmlFor="cuny-otp-code" className="block mb-2 text-sm font-bold text-slate-900">Verification code</label>
                <div className="otp-digits">
                  <input id="cuny-otp-code" ref={otpInputRef} type="text" inputMode="numeric" autoComplete="one-time-code"
                    required readOnly={isSubmitting} value={otpCode} aria-invalid={!!errorMessage}
                    aria-describedby={errorMessage ? 'otp-recipient otp-error' : 'otp-recipient'}
                    onChange={e=>{setOtpCode(e.target.value.replace(/\D/g,'').slice(0,6));setErrorMessage(null)}}
                    onSelect={e=>setSelection([e.currentTarget.selectionStart ?? 0,e.currentTarget.selectionEnd ?? 0])}
                    onClick={e=>{
                      const field=e.currentTarget;
                      const rect=field.getBoundingClientRect();
                      if(e.detail===1 && field.selectionStart===field.selectionEnd){
                        const index=Math.min(otpCode.length,Math.floor(6*(e.clientX-rect.left)/rect.width));
                        field.setSelectionRange(index,index+1);
                      }
                    }}
                    onPaste={e=>{
                      const digits=e.clipboardData.getData('text').replace(/\D/g,'');
                      if(digits.length===6){e.preventDefault();setOtpCode(digits);setSelection([6,6]);setErrorMessage(null);}
                    }}/>
                  {Array.from({length:6},(_,i)=>(
                    <span key={i} aria-hidden="true" data-filled={!!otpCode[i]}
                      data-current={i===Math.min(selection[0],5) || (i>selection[0] && i<selection[1])}>
                      {otpCode[i] || '–'}
                    </span>
                  ))}
                </div>
              </div>
              {error}
              <button type="submit" className="otp-primary disabled:border disabled:border-slate-300 disabled:text-slate-700" disabled={isSubmitting || otpCode.length!==6}>
                {isSubmitting ? 'Verifying…' : 'Verify and sign in'} <ArrowRight size={18} aria-hidden="true"/>
              </button>
              <div className="border-t border-slate-200 pt-4 flex flex-wrap justify-between items-center gap-2 text-sm">
                <div className="text-slate-600">
                  <p className="font-semibold text-slate-800">Didn’t get a code?</p>
                  <p className="text-xs mt-1">Check your Outlook junk folder.</p>
                </div>
                <button type="button" disabled={countdown>0 || isSubmitting} onClick={()=>handleRequestOtp(email)}
                  className="inline-flex items-center justify-center gap-2 min-h-11 rounded-xl border border-blue-200 bg-blue-50 px-3 font-semibold text-[#0033a1] hover:bg-blue-100 disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-600">
                  <RotateCcw size={15} aria-hidden="true"/>{countdown>0 ? `Resend in ${countdown}s` : 'Resend code'}
                </button>
              </div>
            </form>
          )}
          {!demo && step==='verified_success' && verifiedUser && (
            <div role="status" className="text-center py-3 space-y-2">
              <CheckCircle2 className="mx-auto text-emerald-700" size={40} aria-hidden="true"/>
              <p className="font-bold text-slate-900">Welcome, {verifiedUser.name}</p>
              <p className="text-sm text-slate-600">Opening your workspace…</p>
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

      </div>
    </div>
  );
}
