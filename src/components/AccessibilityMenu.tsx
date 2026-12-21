import { containModalFocus } from '../lib/containModalFocus';
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Eye, Type, Sun, Sparkles, RotateCcw, Check, X } from 'lucide-react';

export type ContrastMode = 'standard' | 'high' | 'warm';
export type FontScaleMode = 'normal' | 'large' | 'xlarge' | 'xxlarge' | 'maximum';
export type BrightnessLevel = 100 | 90 | 80 | 70;
export type SpacingMode = 'normal' | 'relaxed';

export interface AccessibilityPreferences {
  contrast: ContrastMode;
  fontSize: FontScaleMode;
  brightness: BrightnessLevel;
  spacing: SpacingMode;
  reduceMotion: boolean;
}

export const A11Y_STORAGE_KEY = 'cuny_hub_a11y_prefs_v1';

export const DEFAULT_A11Y_PREFS: AccessibilityPreferences = {
  contrast: 'standard',
  fontSize: 'normal',
  brightness: 100,
  spacing: 'normal',
  reduceMotion: false,
};

export function loadAccessibilityPrefs(): AccessibilityPreferences {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return DEFAULT_A11Y_PREFS;
  }
  try {
    const raw = localStorage.getItem(A11Y_STORAGE_KEY);
    if (!raw) {
      const osReduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      return { ...DEFAULT_A11Y_PREFS, reduceMotion: osReduced };
    }
    const parsed = JSON.parse(raw);
    return {
      contrast: ['standard', 'high', 'warm'].includes(parsed.contrast) ? parsed.contrast : 'standard',
      fontSize: ['normal', 'large', 'xlarge', 'xxlarge', 'maximum'].includes(parsed.fontSize)
        ? parsed.fontSize
        : 'normal',
      brightness: [100, 90, 80, 70].includes(Number(parsed.brightness))
        ? (Number(parsed.brightness) as BrightnessLevel)
        : 100,
      spacing: parsed.spacing === 'relaxed' ? 'relaxed' : 'normal',
      reduceMotion: Boolean(parsed.reduceMotion),
    };
  } catch {
    return DEFAULT_A11Y_PREFS;
  }
}

export function applyAccessibilityPrefsToDom(prefs: AccessibilityPreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.a11yContrast = prefs.contrast;
  root.dataset.a11yFont = prefs.fontSize;
  root.dataset.a11ySpacing = prefs.spacing;
  root.dataset.a11yMotion = prefs.reduceMotion ? 'reduce' : 'normal';
}

function UniversalAccessIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="4.5" r="2" />
      <path d="M5 8.5h14" />
      <path d="M12 8.5v5.5" />
      <path d="M9 20l3-6 3 6" />
    </svg>
  );
}

interface AccessibilityMenuProps {
  compact?: boolean;
  disableDimmer?: boolean;
}

const A11Y_SYNC_EVENT = 'cuny-a11y-prefs-sync';

export function AccessibilityMenu({ compact = false, disableDimmer = false }: AccessibilityMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [prefs, setPrefs] = useState<AccessibilityPreferences>(() => loadAccessibilityPrefs());
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    applyAccessibilityPrefsToDom(prefs);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(A11Y_STORAGE_KEY, JSON.stringify(prefs));
      } catch {
        // ignore storage quota errors
      }
    }
  }, [prefs]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleSync = (e: Event) => {
      const detail = (e as CustomEvent<AccessibilityPreferences>).detail;
      if (detail) {
        setPrefs((prev) =>
          prev.contrast === detail.contrast &&
          prev.fontSize === detail.fontSize &&
          prev.brightness === detail.brightness &&
          prev.spacing === detail.spacing &&
          prev.reduceMotion === detail.reduceMotion
            ? prev
            : detail
        );
      }
    };
    window.addEventListener(A11Y_SYNC_EVENT, handleSync);
    return () => window.removeEventListener(A11Y_SYNC_EVENT, handleSync);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    closeBtnRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const broadcastPrefs = (next: AccessibilityPreferences) => {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(A11Y_SYNC_EVENT, { detail: next }));
    }
  };

  const updatePref = <K extends keyof AccessibilityPreferences>(
    key: K,
    value: AccessibilityPreferences[K],
    announcement: string
  ) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value };
      broadcastPrefs(next);
      return next;
    });
    setLiveAnnouncement(announcement);
  };

  const handleReset = () => {
    setPrefs(DEFAULT_A11Y_PREFS);
    broadcastPrefs(DEFAULT_A11Y_PREFS);
    setLiveAnnouncement('Display and accessibility settings reset to default.');
  };

  const hasCustomPrefs =
    prefs.contrast !== 'standard' ||
    prefs.fontSize !== 'normal' ||
    prefs.brightness !== 100 ||
    prefs.spacing !== 'normal' ||
    prefs.reduceMotion;

  const closeDialog = () => {
    setIsOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  // Safe fixed brightness dimmer (portaled to document.body in browser so header backdrop-filter never clips it)
  const dimmerOpacity = !disableDimmer && prefs.brightness < 100 ? ((100 - prefs.brightness) / 100) * 0.85 : 0;

  const renderInTopLayer = (node: React.ReactNode) =>
    typeof document !== 'undefined' && document.body ? createPortal(node, document.body) : node;

  return (
    <>
      {dimmerOpacity > 0 &&
        renderInTopLayer(
          <div
            aria-hidden="true"
            data-testid="a11y-brightness-dimmer"
            className="pointer-events-none fixed inset-0 z-[90] bg-slate-950 transition-opacity duration-150"
            style={{ opacity: Number(dimmerOpacity.toFixed(3)) }}
          />
        )}

      {/* Screen-reader polite status announcer */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label="Open Accessibility and Display Controls (Contrast, Font Size, Brightness)"
        title="Accessibility & Display Controls (Contrast, Font Size, Brightness)"
        className={
          compact
            ? 'inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white hover:bg-slate-100 text-[#011D49] border border-[#011D49]/30 text-[10px] font-bold transition-colors cursor-pointer shadow-2xs shrink-0'
            : 'inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-lg bg-white hover:bg-slate-100 text-[#011D49] border border-[#011D49]/35 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer shadow-xs shrink-0'
        }
      >
        <UniversalAccessIcon className={compact ? 'w-3 h-3 text-[#0033A1]' : 'w-3.5 h-3.5 text-[#0033A1] shrink-0'} />
        <span>Accessibility</span>
        {hasCustomPrefs && (
          <span
            className="w-2 h-2 rounded-full bg-[#0033A1] shrink-0"
            title="Custom accessibility display settings active"
          />
        )}
      </button>

      {isOpen &&
        renderInTopLayer(
          <div
            className="fixed inset-0 z-[9999] bg-[#011D49]/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-6 overflow-y-auto"
            style={{
              paddingTop: 'max(12px, env(safe-area-inset-top, 12px))',
              paddingBottom: 'max(12px, env(safe-area-inset-bottom, 12px))',
            }}
            onClick={closeDialog}
          >
            <div
              ref={containModalFocus}
              role="dialog"
              aria-modal="true"
              aria-labelledby="a11y-dialog-title"
              aria-describedby="a11y-dialog-desc"
              className="a11y-dialog-panel bg-white text-slate-900 rounded-2xl border-2 border-slate-300 shadow-2xl w-full max-w-lg flex flex-col overflow-hidden my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div role="status" className="sr-only" aria-atomic="true">{liveAnnouncement}</div>
              {/* Header (always visible, never scrolled off-screen) */}
              <div className="on-dark bg-[#0033A1] text-white px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <UniversalAccessIcon className="w-4 h-4 text-[#FFB71B]" />
                  </div>
                  <div className="min-w-0">
                    <h2 id="a11y-dialog-title" className="text-sm sm:text-base font-extrabold leading-snug">
                      Accessibility &amp; Display Controls
                    </h2>
                    <p id="a11y-dialog-desc" className="text-[11px] text-white/85 leading-tight mt-0.5">
                      WCAG 2.1 AA · Low-vision &amp; neurodivergent reading preferences
                    </p>
                  </div>
                </div>

                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={closeDialog}
                  className="p-1.5 rounded-lg text-white/85 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0"
                  aria-label="Close accessibility controls"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body Controls (scrolls cleanly inside viewport on phones) */}
              <div className="p-4 sm:p-5 space-y-4 sm:space-y-5 flex-1 min-h-0 overflow-y-auto text-xs">
              {/* 1. Contrast Mode */}
              <fieldset className="space-y-2">
                <legend className="font-extrabold text-slate-900 flex items-center gap-1.5 text-xs">
                  <Eye className="w-4 h-4 text-[#0033A1]" />
                  <span>Color Contrast &amp; Glare Mode</span>
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'standard',
                        label: 'Standard',
                        sub: 'CUNY 2025 AA',
                      },
                      {
                        id: 'high',
                        label: 'High Contrast',
                        sub: 'Sharp borders (AAA)',
                      },
                      {
                        id: 'warm',
                        label: 'Warm Paper',
                        sub: 'Low-glare sensory',
                      },
                    ] as const
                  ).map((opt) => {
                    const active = prefs.contrast === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          updatePref('contrast', opt.id, `Contrast mode set to ${opt.label}.`)
                        }
                        className={`p-3 rounded-xl border-2 text-left transition-colors cursor-pointer flex flex-col justify-between gap-1 ${
                          active
                            ? 'border-[#0033A1] bg-blue-50/70 text-[#011D49]'
                            : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-extrabold text-xs">{opt.label}</span>
                          {active && <Check className="w-3.5 h-3.5 text-[#0033A1] shrink-0" />}
                        </div>
                        <span className="text-[11px] text-slate-600">{opt.sub}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {/* 2. Font Size */}
              <fieldset className="space-y-2">
                <legend className="font-extrabold text-slate-900 flex items-center gap-1.5 text-xs">
                  <Type className="w-4 h-4 text-[#0033A1]" />
                  <span>Text &amp; Interface Size</span>
                </legend>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2">
                  {(
                    [
                      { id: 'normal', label: 'Default (100%)' },
                      { id: 'large', label: 'Large (112%)' },
                      { id: 'xlarge', label: 'Extra Large (125%)' },
                      { id: 'xxlarge', label: 'Very Large (150%)' },
                      { id: 'maximum', label: 'Maximum (200%)' },
                    ] as const
                  ).map((opt) => {
                    const active = prefs.fontSize === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          updatePref('fontSize', opt.id, `Text size set to ${opt.label}.`)
                        }
                        className={`px-2 sm:px-3 py-2 sm:py-2.5 rounded-xl border-2 text-[11px] sm:text-xs leading-tight font-bold text-center transition-colors cursor-pointer flex items-center justify-center ${
                          active
                            ? 'border-[#0033A1] bg-blue-50/70 text-[#011D49]'
                            : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                        }`}
                      >
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {/* 3. Screen Brightness / Glare Control */}
              <fieldset className="space-y-2">
                <legend className="font-extrabold text-slate-900 flex items-center gap-1.5 text-xs">
                  <Sun className="w-4 h-4 text-[#0033A1]" />
                  <span>Screen Brightness &amp; Light Sensitivity</span>
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { level: 100, label: '100%' },
                      { level: 90, label: '90%' },
                      { level: 80, label: '80%' },
                      { level: 70, label: '70%' },
                    ] as const
                  ).map((opt) => {
                    const active = prefs.brightness === opt.level;
                    return (
                      <button
                        key={opt.level}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          updatePref('brightness', opt.level, `Screen brightness set to ${opt.label}.`)
                        }
                        className={`min-w-0 whitespace-nowrap flex items-center justify-center px-2.5 py-2.5 rounded-xl border-2 font-bold text-center transition-colors cursor-pointer ${
                          active
                            ? 'border-[#0033A1] bg-blue-50/70 text-[#011D49]'
                            : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {/* 4. Neurodivergent Focus: Reading Spacing & Motion */}
              <fieldset className="space-y-2">
                <legend className="font-extrabold text-slate-900 flex items-center gap-1.5 text-xs">
                  <Sparkles className="w-4 h-4 text-[#0033A1]" />
                  <span>Neurodivergent &amp; Sensory Comfort</span>
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={prefs.spacing === 'relaxed'}
                    onClick={() => {
                      const next = prefs.spacing === 'relaxed' ? 'normal' : 'relaxed';
                      updatePref(
                        'spacing',
                        next,
                        next === 'relaxed'
                          ? 'Relaxed reading spacing enabled.'
                          : 'Standard reading spacing restored.'
                      );
                    }}
                    className={`p-3 rounded-xl border-2 text-left transition-colors cursor-pointer ${
                      prefs.spacing === 'relaxed'
                        ? 'border-[#0033A1] bg-blue-50/70 text-[#011D49]'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 font-extrabold">
                      <span>Relaxed Text Spacing</span>
                      <span>{prefs.spacing === 'relaxed' ? 'On' : 'Off'}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Wider letter, word, and line spacing for dyslexia &amp; visual tracking
                    </p>
                  </button>

                  <button
                    type="button"
                    aria-pressed={prefs.reduceMotion}
                    onClick={() => {
                      const next = !prefs.reduceMotion;
                      updatePref(
                        'reduceMotion',
                        next,
                        next ? 'Reduced motion enabled.' : 'Standard motion restored.'
                      );
                    }}
                    className={`p-3 rounded-xl border-2 text-left transition-colors cursor-pointer ${
                      prefs.reduceMotion
                        ? 'border-[#0033A1] bg-blue-50/70 text-[#011D49]'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 font-extrabold">
                      <span>Pause Animations</span>
                      <span>{prefs.reduceMotion ? 'On' : 'Off'}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Stops pulsing status dots and movement transitions for focus comfort
                    </p>
                  </button>
                </div>
              </fieldset>
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={handleReset}
                disabled={!hasCustomPrefs}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed text-slate-800 text-xs font-bold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to Default</span>
              </button>

              <button
                type="button"
                onClick={closeDialog}
                className="on-dark px-4 py-2 rounded-xl bg-[#0033A1] hover:bg-[#011D49] text-white text-xs font-bold transition-colors cursor-pointer ml-auto"
              >
                Done
              </button>
            </div>
          </div>
        </div>
        )}
    </>
  );
}
