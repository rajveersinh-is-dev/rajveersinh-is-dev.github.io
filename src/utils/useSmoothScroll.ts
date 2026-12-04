import { useEffect, useRef } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { subscribeFrame } from './rafScheduler';
import { usePreferences } from '../context';

let activeLenisInstance: Lenis | null = null;

/**
 * Imperative smooth scroll helper that routes through Lenis when active,
 * falling back cleanly to native scrollIntoView otherwise.
 */
export function scrollToElementOrId(target: string | HTMLElement, offset = -72): void {
  const el = typeof target === 'string' ? document.getElementById(target.replace(/^#/, '')) : target;
  if (!el) return;

  if (activeLenisInstance) {
    activeLenisInstance.scrollTo(el, { offset });
    return;
  }

  if (typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ behavior: 'smooth' });
  }
}

/**
 * Initializes Lenis smooth scrolling once and drives it through the shared rAF scheduler.
 * Automatically disables under prefers-reduced-motion, Calm mode, or when a modal/dialog is open.
 */
export function useSmoothScroll(): void {
  const { calmMode, commandPaletteOpen, terminalOpen } = usePreferences();
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const mediaQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const isReduced = Boolean(mediaQuery?.matches);

    if (isReduced || calmMode) {
      activeLenisInstance = null;
      return;
    }

    const lenis = new Lenis({
      lerp: 0.16,
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 1.5,
      autoRaf: false,
    });

    lenisRef.current = lenis;
    activeLenisInstance = lenis;

    const frameHandle = subscribeFrame('lenis-smooth-scroll', (_dt, now) => {
      lenis.raf(now);
      return true;
    });

    // Pause Lenis while any modal dialog is mounted in document.body
    let lastModalState = false;
    const syncModalLock = () => {
      const hasModal = Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));
      if (hasModal === lastModalState) return;
      lastModalState = hasModal;
      if (hasModal) {
        lenis.stop();
      } else {
        lenis.start();
      }
    };

    const nodeContainsModal = (node: Node): boolean => {
      if (node.nodeType !== 1) return false;
      const el = node as Element;
      return (
        (el.getAttribute('role') === 'dialog' && el.getAttribute('aria-modal') === 'true') ||
        Boolean(el.querySelector?.('[role="dialog"][aria-modal="true"]'))
      );
    };

    const mutationObserver =
      typeof MutationObserver !== 'undefined' && document.body
        ? new MutationObserver((mutations) => {
            for (let i = 0; i < mutations.length; i++) {
              const m = mutations[i];
              if (m.type === 'attributes') {
                syncModalLock();
                return;
              }
              for (let j = 0; j < m.addedNodes.length; j++) {
                if (nodeContainsModal(m.addedNodes[j])) {
                  syncModalLock();
                  return;
                }
              }
              for (let j = 0; j < m.removedNodes.length; j++) {
                if (nodeContainsModal(m.removedNodes[j])) {
                  syncModalLock();
                  return;
                }
              }
            }
          })
        : null;

    if (mutationObserver && document.body) {
      mutationObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-modal'],
      });
    }

    // Intercept same-page anchor link clicks cleanly through Lenis
    const handleAnchorClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement | null)?.closest('a[href^="#"]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const hash = anchor.getAttribute('href');
      if (!hash || hash === '#') return;
      const targetId = hash.slice(1);
      const targetEl = document.getElementById(targetId);
      if (!targetEl) return;

      e.preventDefault();
      window.dispatchEvent(new CustomEvent('rvp:navigate-section', { detail: { id: targetId } }));
      lenis.scrollTo(targetEl, { offset: -72 });
      if (window.history?.pushState) {
        window.history.pushState(null, '', hash);
      }
    };

    document.addEventListener('click', handleAnchorClick);

    const onReducedMotionChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        frameHandle.unsubscribe();
        lenis.destroy();
        if (activeLenisInstance === lenis) activeLenisInstance = null;
      }
    };
    mediaQuery?.addEventListener('change', onReducedMotionChange);

    syncModalLock();

    return () => {
      document.removeEventListener('click', handleAnchorClick);
      mediaQuery?.removeEventListener('change', onReducedMotionChange);
      mutationObserver?.disconnect();
      frameHandle.unsubscribe();
      lenis.destroy();
      lenisRef.current = null;
      if (activeLenisInstance === lenis) {
        activeLenisInstance = null;
      }
    };
  }, [calmMode]);

  // Synchronize open overlay state directly with Lenis stop/start
  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    if (commandPaletteOpen || terminalOpen) {
      lenis.stop();
    } else {
      const hasOtherModal = Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));
      if (!hasOtherModal) {
        lenis.start();
      }
    }
  }, [commandPaletteOpen, terminalOpen]);
}
