import React, { useEffect, useState, useCallback } from 'react';
import { AsciiDecodeText } from './AsciiDecodeText';
import { usePreferences } from '../../context';

const BOOT_SESSION_KEY = 'rvp_boot_seen';

interface BootIntroProps {
  forceShow?: boolean;
}

/**
 * Lightweight terminal-style boot sequence (~1.8s) shown once per session.
 * Real hero content remains rendered underneath so Lighthouse LCP is unaffected.
 * Skipped completely under prefers-reduced-motion or Calm mode; skippable via click/keypress.
 */
export const BootIntro: React.FC<BootIntroProps> = ({ forceShow = false }) => {
  const { calmMode } = usePreferences();

  const [visible, setVisible] = useState<boolean>(() => {
    if (forceShow) return true;
    if (typeof window === 'undefined') return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '')) return false;
    try {
      return sessionStorage.getItem(BOOT_SESSION_KEY) !== '1';
    } catch {
      return false;
    }
  });

  const [fading, setFading] = useState(false);

  const dismiss = useCallback(() => {
    try {
      sessionStorage.setItem(BOOT_SESSION_KEY, '1');
    } catch {}
    setFading(true);
    window.setTimeout(() => {
      setVisible(false);
    }, 320);
  }, []);

  useEffect(() => {
    if (!visible || calmMode) return;

    const fadeTimer = window.setTimeout(() => {
      dismiss();
    }, 1480);

    const onKeyDown = () => dismiss();
    window.addEventListener('keydown', onKeyDown, { once: true });

    return () => {
      window.clearTimeout(fadeTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, calmMode, dismiss]);

  if (!visible || calmMode) return null;

  return (
    <div
      role="status"
      aria-label="Archive initialization sequence"
      onClick={dismiss}
      className={`fixed inset-0 z-[70] flex items-center justify-center bg-paper-bg-base/92 backdrop-blur-xs px-6 transition-opacity duration-300 ease-out cursor-pointer select-none ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="max-w-md w-full rounded border border-paper-border-strong bg-paper-bg-subtle p-5 sm:p-6 shadow-2xl font-mono text-xs space-y-2.5">
        <div className="flex items-center justify-between text-[10px] text-ink-muted border-b border-paper-border-subtle pb-2">
          <span>PARDESHI RESEARCH ARCHIVE // BOOT</span>
          <span className="text-academic-amber">OFFLINE READY</span>
        </div>

        <div className="space-y-1.5 text-ink-secondary">
          <div>
            <span className="text-academic-amber">&gt;</span> mounting archive…{' '}
            <span className="text-emerald-400">ok</span>
          </div>
          <div>
            <span className="text-academic-amber">&gt;</span> verifying topological invariants…{' '}
            <span className="text-emerald-400">ok</span>
          </div>
        </div>

        <div className="pt-2 border-t border-paper-border-subtle">
          <div className="text-[10px] text-ink-muted mb-1">IDENTITY ANCHOR</div>
          <div className="font-serif text-xl sm:text-2xl font-black tracking-tight text-ink-primary">
            <AsciiDecodeText
              text="RAJVEERSIN(h)"
              durationMs={620}
              triggerOnHover={false}
              triggerOnMount
            />
          </div>
        </div>

        <div className="text-[10px] text-ink-dim pt-1">
          Click or press any key to skip
        </div>
      </div>
    </div>
  );
};
