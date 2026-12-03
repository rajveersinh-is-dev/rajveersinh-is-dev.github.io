import { flushSync } from 'react-dom';

export interface ViewTransitionOrigin {
  x: number;
  y: number;
}

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
}

type DocumentWithVT = Document & {
  startViewTransition?: (callback: () => void) => ViewTransitionLike;
};

export function prefersReducedMotionNow(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

export function supportsViewTransitions(): boolean {
  return (
    typeof document !== 'undefined' &&
    typeof (document as DocumentWithVT).startViewTransition === 'function'
  );
}

/**
 * Circular radial wipe via the View Transitions API for theme switches.
 * Falls back cleanly to direct DOM update when unsupported, under reduced motion, or in Calm mode.
 */
export function runThemeViewTransition(
  updateDom: () => void,
  origin?: ViewTransitionOrigin,
  calmMode = false
): void {
  if (calmMode || prefersReducedMotionNow() || !supportsViewTransitions()) {
    updateDom();
    return;
  }

  const doc = document as DocumentWithVT;
  const x = origin?.x ?? (typeof window !== 'undefined' ? window.innerWidth / 2 : 0);
  const y = origin?.y ?? 24;
  const maxX = typeof window !== 'undefined' ? Math.max(x, window.innerWidth - x) : 1000;
  const maxY = typeof window !== 'undefined' ? Math.max(y, window.innerHeight - y) : 1000;
  const radius = Math.hypot(maxX, maxY);

  const root = document.documentElement;
  root.classList.add('vt-theme-wipe');

  try {
    const transition = doc.startViewTransition!(() => {
      flushSync(updateDom);
    });

    transition.ready
      .then(() => {
        if (typeof root.animate === 'function') {
          root.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${radius.toFixed(0)}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 480,
              easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
              pseudoElement: '::view-transition-new(root)',
            }
          );
        }
      })
      .catch(() => {});

    transition.finished
      .catch(() => {})
      .finally(() => {
        root.classList.remove('vt-theme-wipe');
      });
  } catch {
    root.classList.remove('vt-theme-wipe');
    updateDom();
  }
}

/**
 * Shared-element / modal morph transition via the View Transitions API.
 * Assigns temporary view-transition-name on source card when supported.
 */
export function runMorphViewTransition(
  updateDom: () => void,
  sourceEl?: HTMLElement | null,
  transitionName = 'archival-card-morph',
  calmMode = false
): void {
  if (calmMode || prefersReducedMotionNow() || !supportsViewTransitions()) {
    updateDom();
    return;
  }

  const doc = document as DocumentWithVT;
  const prevName = sourceEl?.style.getPropertyValue('view-transition-name') || '';

  if (sourceEl) {
    sourceEl.style.setProperty('view-transition-name', transitionName);
  }

  try {
    const transition = doc.startViewTransition!(() => {
      if (sourceEl) {
        sourceEl.style.setProperty('view-transition-name', prevName);
      }
      flushSync(updateDom);
    });

    transition.finished
      .catch(() => {})
      .finally(() => {
        if (sourceEl) {
          sourceEl.style.setProperty('view-transition-name', prevName);
        }
      });
  } catch {
    if (sourceEl) {
      sourceEl.style.setProperty('view-transition-name', prevName);
    }
    updateDom();
  }
}
