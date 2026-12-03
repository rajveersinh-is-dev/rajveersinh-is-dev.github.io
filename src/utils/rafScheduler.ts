/**
 * Shared requestAnimationFrame scheduler, passive scroll coalescer,
 * and visibility-aware frame subscription manager.
 *
 * Ensures at most one rAF loop runs across the entire application,
 * pauses automatically when document.hidden is true, and lets each
 * subscriber pause when its host element is off-screen.
 */

export type FrameCallback = (dtMs: number, nowMs: number) => boolean | void;

export interface FrameSubscribeOptions {
  element?: HTMLElement | null;
  active?: boolean;
  rootMargin?: string;
  threshold?: number | number[];
}

export interface FrameHandle {
  setActive: (active: boolean) => void;
  wake: () => void;
  observeElement: (el: HTMLElement | null, rootMargin?: string) => void;
  unsubscribe: () => void;
}

interface Subscriber {
  id: string;
  callback: FrameCallback;
  active: boolean;
  visible: boolean;
  observer: IntersectionObserver | null;
}

const subscribers = new Map<string, Subscriber>();
const oneShotCallbacks = new Set<(nowMs: number) => void>();
const scrollListeners = new Set<() => void>();

let rafId = 0;
let lastFrameMs = 0;
let scrollListenerAttached = false;
let scrollTickScheduled = false;
let cancelScrollTick: (() => void) | null = null;
let visibilityListenerAttached = false;

function isDocumentHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden === true;
}

function hasRunnableWork(): boolean {
  if (isDocumentHidden()) return false;
  if (oneShotCallbacks.size > 0) return true;
  for (const sub of subscribers.values()) {
    if (sub.active && sub.visible) return true;
  }
  return false;
}

function ensureLoopRunning(): void {
  if (rafId !== 0) return;
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;
  if (!hasRunnableWork()) return;

  lastFrameMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  rafId = window.requestAnimationFrame(tick);
}

function stopLoop(): void {
  if (rafId !== 0 && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(rafId);
  }
  rafId = 0;
}

function attachVisibilityListener(): void {
  if (visibilityListenerAttached || typeof document === 'undefined') return;
  document.addEventListener('visibilitychange', handleVisibilityChange);
  visibilityListenerAttached = true;
}

function handleVisibilityChange(): void {
  if (isDocumentHidden()) {
    stopLoop();
  } else {
    lastFrameMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    ensureLoopRunning();
  }
}

function tick(nowMs: number): void {
  rafId = 0;
  if (isDocumentHidden()) return;

  const rawDt = lastFrameMs > 0 ? nowMs - lastFrameMs : 16.67;
  const dtMs = Math.min(Math.max(rawDt, 0), 100);
  lastFrameMs = nowMs;

  if (oneShotCallbacks.size > 0) {
    const batch = Array.from(oneShotCallbacks);
    oneShotCallbacks.clear();
    for (let i = 0; i < batch.length; i++) {
      try {
        batch[i](nowMs);
      } catch {
        // Isolate subscriber exceptions so the shared loop stays healthy
      }
    }
  }

  if (subscribers.size > 0) {
    const activeSubs = Array.from(subscribers.values());
    for (let i = 0; i < activeSubs.length; i++) {
      const sub = activeSubs[i];
      if (!sub.active || !sub.visible) continue;
      try {
        const result = sub.callback(dtMs, nowMs);
        if (result === false) {
          sub.active = false;
        }
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  if (hasRunnableWork()) {
    rafId = window.requestAnimationFrame(tick);
  }
}

function attachElementObserver(
  sub: Subscriber,
  el: HTMLElement | null,
  rootMargin = '200px 0px',
  threshold: number | number[] = 0.01
): void {
  if (sub.observer) {
    sub.observer.disconnect();
    sub.observer = null;
  }

  if (!el) {
    sub.visible = true;
    return;
  }

  if (typeof IntersectionObserver === 'undefined') {
    sub.visible = true;
    return;
  }

  // Default visible until observer reports off-screen (important for jsdom stub compatibility)
  sub.visible = true;
  sub.observer = new IntersectionObserver(
    ([entry]) => {
      sub.visible = entry.isIntersecting;
      if (sub.visible && sub.active) {
        ensureLoopRunning();
      }
    },
    { rootMargin, threshold }
  );
  sub.observer.observe(el);
}

let uidCounter = 0;

export function subscribeFrame(
  id: string,
  callback: FrameCallback,
  options: FrameSubscribeOptions = {}
): FrameHandle {
  attachVisibilityListener();

  const key = `${id}:${++uidCounter}`;
  const sub: Subscriber = {
    id: key,
    callback,
    active: options.active ?? true,
    visible: true,
    observer: null,
  };

  if (options.element) {
    attachElementObserver(sub, options.element, options.rootMargin, options.threshold);
  }

  subscribers.set(key, sub);
  if (sub.active && sub.visible) {
    ensureLoopRunning();
  }

  return {
    setActive(active: boolean) {
      sub.active = active;
      if (active && sub.visible) {
        ensureLoopRunning();
      }
    },
    wake() {
      sub.active = true;
      if (sub.visible) {
        ensureLoopRunning();
      }
    },
    observeElement(el: HTMLElement | null, rootMargin?: string) {
      attachElementObserver(sub, el, rootMargin, options.threshold);
      if (sub.active && sub.visible) {
        ensureLoopRunning();
      }
    },
    unsubscribe() {
      if (sub.observer) {
        sub.observer.disconnect();
        sub.observer = null;
      }
      subscribers.delete(key);
      if (!hasRunnableWork()) {
        stopLoop();
      }
    },
  };
}

export function scheduleOnce(callback: (nowMs: number) => void): () => void {
  attachVisibilityListener();
  oneShotCallbacks.add(callback);
  ensureLoopRunning();

  return () => {
    oneShotCallbacks.delete(callback);
    if (!hasRunnableWork()) {
      stopLoop();
    }
  };
}

function handleSharedScroll(): void {
  if (scrollTickScheduled) return;
  scrollTickScheduled = true;
  cancelScrollTick = scheduleOnce(() => {
    scrollTickScheduled = false;
    cancelScrollTick = null;
    const listeners = Array.from(scrollListeners);
    for (let i = 0; i < listeners.length; i++) {
      try {
        listeners[i]();
      } catch {
        // Isolate listener exceptions
      }
    }
  });
}

export function subscribeScroll(callback: () => void): () => void {
  scrollListeners.add(callback);

  if (!scrollListenerAttached && typeof window !== 'undefined') {
    window.addEventListener('scroll', handleSharedScroll, { passive: true });
    scrollListenerAttached = true;
  }

  return () => {
    scrollListeners.delete(callback);
    if (scrollListeners.size === 0 && scrollListenerAttached && typeof window !== 'undefined') {
      window.removeEventListener('scroll', handleSharedScroll);
      scrollListenerAttached = false;
      scrollTickScheduled = false;
      if (cancelScrollTick) {
        cancelScrollTick();
        cancelScrollTick = null;
      }
    }
  };
}

export function getSchedulerStats(): {
  subscriberCount: number;
  activeCount: number;
  oneShotCount: number;
  scrollListenerCount: number;
  isRunning: boolean;
} {
  let activeCount = 0;
  for (const sub of subscribers.values()) {
    if (sub.active && sub.visible) activeCount++;
  }
  return {
    subscriberCount: subscribers.size,
    activeCount,
    oneShotCount: oneShotCallbacks.size,
    scrollListenerCount: scrollListeners.size,
    isRunning: rafId !== 0,
  };
}
