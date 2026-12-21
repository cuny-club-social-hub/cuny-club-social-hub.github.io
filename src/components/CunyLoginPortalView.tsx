import { verifiedPortal } from '../lib/supabaseClient';
import React, { useState } from 'react';
import {
  ExternalLink,
  Shield,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  AlertTriangle,
  Sparkles,
  Info,
  Clock,
  Lock,
  Mail,
  Check,
  Copy,
  AlertCircle,
  KeyRound
} from 'lucide-react';
import { ecosystemStore, EcosystemUser } from '../data/ecosystemStore';
import { enrichUserWithRbac, resolveDesignatedDashboard } from '../utils/rbac';
import {
  SSO_EXPLANATION,
  activateDemoRole,
  DEMO_ROLES,
  requestCunyEmailOtp,
  verifyCunyEmailOtp,
  isValidCunyEmail
} from '../lib/cunyAuth';

interface CunyLoginPortalViewProps {
  initialEmail?: string;
  onLoginSuccess?: (user: EcosystemUser) => void;
  onCancel?: () => void;
}

export function CunyLoginPortalView({ onLoginSuccess, onCancel, initialEmail = '' }: CunyLoginPortalViewProps) {
  const [showRedirectNotice, setShowRedirectNotice] = useState(false);
  const [email, setEmail] = useState(initialEmail);
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifiedNotice, setVerifiedNotice] = useState<string | null>(null);

  const [pendingUser, setPendingUser] = useState<EcosystemUser | null>(() => {
    try {
      const stored = localStorage.getItem('cuny_sso_pending_user');
      if (stored) {
        const parsed = JSON.parse(stored);
        return enrichUserWithRbac(parsed);
      }
      return null;
    } catch {
      return null;
    }
  });

  const handleDisabledRedirect = () => {
    setShowRedirectNotice(true);
  };

  const handleLaunchDemoUser = (userToUse: EcosystemUser) => {
    const enriched = enrichUserWithRbac(userToUse);
    ecosystemStore.setCurrentUser(enriched);
    if (onLoginSuccess) {
      onLoginSuccess(enriched);
    }
  };

  const handleSendCode = async (targetEmail: string) => {
    setOtpError(null);
    const cleanEmail = targetEmail.trim().toLowerCase();

    if (!isValidCunyEmail(cleanEmail)) {
      setOtpError('Please enter a valid CUNY institutional email (e.g. yourname##@login.cuny.edu).');
      return;
    }

    const res = await requestCunyEmailOtp(cleanEmail);
    if (res.success) {
      setEmail(cleanEmail);
      setOtpSent(true);
      setOtpCode('');
    } else {
      setOtpError(res.message);
    }
  };

  const handleVerifyCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setOtpError(null);

    if (otpCode.trim().length !== 6) {
      setOtpError('Please enter the 6-digit verification code.');
      return;
    }

    setIsVerifying(true);
    const result = await verifyCunyEmailOtp(email, otpCode);
    setIsVerifying(false);

    if (result.success && result.user) {
      setVerifiedNotice(`Identity verified as ${result.user.name}!`);
      setTimeout(() => {
        if (onLoginSuccess) {
          onLoginSuccess(result.user!);
        }
        const designated = resolveDesignatedDashboard(result.user!);
        window.location.hash = designated.hash;
      }, 1200);
    } else {
      setOtpError(result.error || 'Verification code failed. Please check your CUNY inbox or request a new code.');
    }
  };

  return (
    <div role="main" id="main-content" tabIndex={-1} className="on-dark min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-4 sm:p-6 text-center font-sans">
      <div className="on-dark w-full max-w-lg bg-slate-950 border border-slate-800 rounded-3xl p-5 sm:p-8 shadow-2xl space-y-5">
        {/* CUNY Crest Badge */}
        <div className="on-dark mx-auto w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#0033A1] border-2 border-blue-400/30 flex items-center justify-center font-black text-xl sm:text-2xl text-white shadow-lg">
          CU
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Official CUNY Email Verification Active</span>
          </div>

          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
            Official CUNY SPS Verification
          </h1>

          <p className="text-xs sm:text-sm text-slate-300">
            Direct institutional authentication via your official CUNY inbox.
          </p>
        </div>

        {/* Institutional Email OTP Card */}
        <div className="on-dark p-4 rounded-2xl bg-slate-900 border border-blue-500/30 text-left space-y-3 shadow-inner">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-amber-400" />
              <span className="font-bold text-xs text-white">Sign In with @login.cuny.edu:</span>
            </div>
            <span className="text-[10px] text-emerald-400 font-bold">Verified Inbox</span>
          </div>

          {verifiedNotice ? (
            <div className="on-dark p-3 rounded-xl bg-emerald-950/80 border border-emerald-500/40 text-center text-xs text-emerald-200 font-bold flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>{verifiedNotice}</span>
            </div>
          ) : !otpSent ? (
            <div className="space-y-2.5">
              <div className="flex gap-2">
                <input aria-label="CUNY email address" autoComplete="email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setOtpError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSendCode(email);
                  }}
                  placeholder="e.g. first.last##@login.cuny.edu"
                  className="on-dark flex-1 min-w-0 px-3 py-1.5 text-xs bg-slate-800 border border-slate-700 text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0033A1] placeholder:text-slate-500"
                />
                <button
                  type="button"
                  disabled={!email.trim()}
                  onClick={() => handleSendCode(email)}
                  className="on-dark px-3.5 py-1.5 rounded-lg bg-[#0033A1] hover:bg-blue-600 text-white text-xs font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Send Code →
                </button>
              </div>

              {otpError && (
                <div className="on-dark p-2 rounded-lg bg-red-950/60 border border-red-500/40 text-red-200 text-[11px] flex items-start gap-1">
                  <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                  <span>{otpError}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400 truncate pr-2">Code sent to: <strong className="text-white">{email}</strong></span>
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtpError(null);
                  }}
                  className="text-xs text-blue-400 hover:underline shrink-0 cursor-pointer"
                >
                  Change
                </button>
              </div>

              <div className="on-dark p-3 rounded-xl bg-blue-950/60 border border-blue-500/30 text-blue-200 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-white">
                  <Mail className="w-3.5 h-3.5 text-blue-400" />
                  <span>Check your CUNY inbox</span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-300">
                  We sent a 6-digit confirmation code to <strong className="text-white">{email}</strong>. Check your inbox and spam folder, then enter the code below.
                </p>
              </div>

              <form onSubmit={handleVerifyCode} className="space-y-2">
                <div className="flex gap-2">
                  <input aria-label="Enter 6-digit code" autoComplete="one-time-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setOtpCode(val);
                      setOtpError(null);
                    }}
                    placeholder="Enter 6-digit code"
                    className="on-dark flex-1 px-3 py-1.5 text-xs font-mono font-bold tracking-widest bg-slate-800 border border-slate-700 text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={isVerifying || otpCode.length !== 6}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-50 flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isVerifying ? 'Verifying...' : 'Verify'}</span>
                  </button>
                </div>

                {otpError && (
                  <div className="on-dark p-2 rounded-lg bg-red-950/60 border border-red-500/40 text-red-200 text-[11px] flex items-start gap-1">
                    <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                    <span>{otpError}</span>
                  </div>
                )}
              </form>
            </div>
          )}
        </div>

        {/* 1-Click Demo Personas */}
        <div hidden={verifiedPortal} className="space-y-1.5 text-left">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            Explore with Preloaded Personas (Demo Mode):
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {DEMO_ROLES.map((d) => (
              <button
                key={d.role}
                type="button"
                onClick={() => handleLaunchDemoUser(d.persona)}
                className="on-dark p-3 rounded-xl bg-[#0033A1] hover:bg-[#011D49] border border-[#0033A1] hover:border-indigo-400 text-xs transition-all cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="text-[10px] font-bold text-indigo-300 uppercase">{d.label}</div>
                  <div className="text-[11px] text-slate-300 mt-0.5 font-medium">Level {d.clearanceLevel} Access</div>
                </div>
                <div className="mt-2 text-[10px] text-slate-400 font-medium">Test Role →</div>
              </button>
            ))}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2 pt-1">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="on-dark w-full py-2 px-4 rounded-xl bg-[#0033A1] hover:bg-[#011D49] text-slate-400 hover:text-white font-semibold text-xs border border-slate-800 transition-colors cursor-pointer"
            >
              Cancel &amp; Return to Public Hub
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
