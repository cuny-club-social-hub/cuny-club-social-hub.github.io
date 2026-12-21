import { containModalFocus } from '../lib/containModalFocus';
import React, { useState, useEffect, useRef } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { AlertTriangle, Play, X } from 'lucide-react';
import { AccessibilityMenu } from './AccessibilityMenu';

interface PilotBannerProps {
  showMobileControls?: boolean;
  onLearnMore?: () => void;
}

export function PilotBanner({ onLearnMore, showMobileControls = false }: PilotBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const [showDemoVideo, setShowDemoVideo] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [mobile, setMobile] = useState(false);
  const [needsPlay, setNeedsPlay] = useState(false);
  const playDemo = () => {
    const video = videoRef.current;
    if (video) void video.play().catch(() => {
      if (videoRef.current === video && video.paused) setNeedsPlay(true);
    });
  };
  const openDemo = () => {
    // Keep play() in the mobile browser's original tap event.
    flushSync(() => {
      setMobile(window.matchMedia('(pointer: coarse), (max-width: 900px)').matches);
      setNeedsPlay(false);
      setShowDemoVideo(true);
    });
    playDemo();
  };
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const triggerBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!showDemoVideo) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowDemoVideo(false);
        triggerBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showDemoVideo]);

  const closeModal = () => {
    setShowDemoVideo(false);
    requestAnimationFrame(() => triggerBtnRef.current?.focus());
  };

  const renderVideoModal = () => {
    if (!showDemoVideo) return null;
    const modalNode = (
      <div
        className="fixed inset-0 z-[120] bg-[#011D49]/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        onClick={closeModal}
      >
        <div
          ref={containModalFocus}
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-video-modal-title"
          className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="on-dark bg-[#0033A1] text-white px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Play className="w-4 h-4 text-[#FFB71B] fill-[#FFB71B] shrink-0" />
              <h2 id="demo-video-modal-title" className="text-xs sm:text-sm font-extrabold truncate">
                CUNY SPS Club Social Hub — Platform Demo Walkthrough
              </h2>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={closeModal}
              className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0"
              aria-label="Close demo video"
              title="Close demo video"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-slate-950 p-2 sm:p-3 flex items-center justify-center">
            <video
              src={mobile ? './demo-mobile.mp4' : './demo-video.mp4'}
              aria-label="Club Social Hub demo walkthrough"
              controls
              ref={videoRef}
              onPlaying={() => setNeedsPlay(false)}
              onError={() => setNeedsPlay(true)}
              playsInline
              preload="auto"
              className="w-full max-h-[calc(100dvh-11rem)] rounded-xl bg-black"
            >
              <track kind="captions" src="./demo-video.en.vtt" srcLang="en" label="English" default />
              Your browser does not support HTML5 video playback.
            </video>
          </div>
          <div className="flex items-center justify-center gap-4 p-2 text-sm">
            {needsPlay && (
              <button type="button" className="rounded bg-[#0033A1] px-4 py-3 text-white" onClick={playDemo}>Play demo</button>
            )}
            <a href="./demo-mobile.mp4" className="py-2 underline text-[#0033A1]">Open mobile video</a>
            <a href="./demo-video.mp4" className="py-2 underline text-[#0033A1]">Open HD video</a>
          </div>
        </div>
      </div>
    );
    return typeof document !== 'undefined' && document.body
      ? createPortal(modalNode, document.body)
      : modalNode;
  };

  const skipToMainLink = (
    <a
      href="#main-content"
      onClick={(event) => {
        const main = document.getElementById('main-content');
        if (main) {
          event.preventDefault();
          main.focus();
          main.scrollIntoView({ block: 'start' });
        }
      }}
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[120] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-[#0033A1] focus:text-white focus:text-xs focus:font-extrabold focus:shadow-xl focus:ring-2 focus:ring-[#FFB71B]"
    >
      Skip to main content
    </a>
  );

  if (dismissed) {
    return (
      <>
        {skipToMainLink}
        <div className="bg-[#FFB71B] text-[#011D49] border-b border-[#011D49]/15 px-3 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 z-50 relative font-sans">
          <div className="flex items-center gap-1.5 whitespace-normal break-words min-w-[180px] flex-1">
            <span className="on-dark w-1.5 h-1.5 rounded-full bg-[#011D49] shrink-0"></span>
            <span className="font-semibold text-[#011D49]">Pilot Prototype (CUNY SPS Student Life)</span>
            <span className="text-[#011D49] hidden sm:inline">— Sign in with @login.cuny.edu email verification.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 ml-auto">
            <AccessibilityHelp />
            <div className={showMobileControls ? 'block' : 'hidden md:block'}>
              <AccessibilityMenu compact />
            </div>
            <button
              ref={triggerBtnRef}
              type="button"
              onClick={openDemo}
              aria-label="Watch Demo — platform walkthrough"
              className="min-h-11 sm:min-h-0 on-dark inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#0033A1] hover:bg-[#011D49] text-white text-[10px] font-bold transition-colors cursor-pointer shadow-2xs"
            >
              <Play className="w-2.5 h-2.5 text-[#FFB71B] fill-[#FFB71B]" />
              <span>Watch Demo</span>
            </button>
            <button
              type="button"
              onClick={() => setDismissed(false)}
              aria-label="Expand pilot preview notice"
              className="text-[#011D49] hover:text-[#0033A1] px-1.5 py-0.5 rounded cursor-pointer text-[10px] font-semibold"
              title="Expand banner"
            >
              Expand Notice
            </button>
          </div>
        </div>
        {renderVideoModal()}
      </>
    );
  }

  return (
    <>
      {skipToMainLink}
      <aside
        role="region"
        aria-label="Pilot Prototype Notice"
        className="bg-[#FFB71B] text-[#011D49] border-b border-[#011D49]/15 px-3 sm:px-4 py-2 text-xs relative z-50 shadow-md font-sans"
      >
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2">
          <div className="flex items-start sm:items-center gap-2 sm:flex-1 sm:min-w-[260px]">
            <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-md bg-[#011D49]/10 border border-[#011D49]/30 flex items-center justify-center text-[#011D49] shrink-0 mt-0.5 sm:mt-0">
              <AlertTriangle className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </div>

            <div className="text-[11px] sm:text-xs leading-snug sm:leading-relaxed text-[#011D49] whitespace-normal break-words flex-1">
              <strong className="text-[#011D49] font-bold">Pilot Preview</strong>
              <span className="text-[#011D49] mx-1">—</span>
              <span>
                Student prototype for testing &amp; demonstration. Sign in with your official <strong>@login.cuny.edu</strong> email for secure verification.
              </span>
            </div>

            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="sm:hidden p-1 -mr-1 -mt-0.5 rounded-md text-[#011D49] hover:text-[#0033A1] hover:bg-[#011D49]/10 transition-colors cursor-pointer shrink-0"
              aria-label="Minimize pilot banner"
              title="Minimize banner"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0 sm:ml-auto">
            <AccessibilityHelp />
            <div className={showMobileControls ? 'block' : 'hidden md:block'}>
              <AccessibilityMenu />
            </div>
            <button
              ref={triggerBtnRef}
              type="button"
              onClick={openDemo}
              aria-label="Watch Demo — platform walkthrough"
              className="min-h-11 sm:min-h-0 on-dark inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#0033A1] hover:bg-[#011D49] text-white text-[11px] sm:text-xs font-bold transition-colors cursor-pointer shadow-xs"
              title="Watch platform demo video"
            >
              <Play className="w-3 h-3 text-[#FFB71B] fill-[#FFB71B] shrink-0" />
              <span>Watch Demo</span>
            </button>

            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="hidden sm:inline-flex p-1 rounded-md text-[#011D49] hover:text-[#0033A1] hover:bg-[#011D49]/10 transition-colors cursor-pointer"
              aria-label="Minimize pilot banner"
              title="Minimize banner"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>
      {renderVideoModal()}
    </>
  );
}

function AccessibilityHelp() {
  const panel = useRef<HTMLDialogElement>(null);
  const title = React.useId();
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => panel.current?.showModal()}
        className="min-h-7 text-xs font-bold underline underline-offset-2 cursor-pointer">
        Accessibility help
      </button>
      <dialog ref={panel} aria-labelledby={title}
        className="m-auto w-[min(30rem,92vw)] max-h-[88dvh] overflow-y-auto rounded-2xl bg-white text-slate-900 p-6 shadow-xl backdrop:bg-slate-950/70">
        <h2 id={title} className="text-xl font-bold">Accessibility statement</h2>
        <div className="mt-4 space-y-3 text-sm leading-relaxed">
          <p>Club Social Hub is a student prototype. We aim to meet WCAG 2.2 Level AA. Testing is ongoing, including keyboard and screen reader checks.</p>
          <p>Use Tab and Shift+Tab to move between controls. Press Escape to close this window. English captions are available in the demo player.</p>
        </div>
        <form method="dialog" className="mt-5">
          <button className="on-dark rounded-lg bg-[#0033A1] text-white px-5 py-2 font-bold cursor-pointer">Close</button>
        </form>
      </dialog>
    </>
  );
}
