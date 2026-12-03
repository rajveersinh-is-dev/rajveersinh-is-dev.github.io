import React, { Suspense, useEffect, useRef, useState } from 'react';

interface LazyViewportSectionProps {
  id: string;
  numeral: string;
  sectionLabel: string;
  title: string;
  subtitle?: string;
  minHeightClass?: string;
  rootMargin?: string;
  children: React.ReactNode;
}

export const ModuleLoadingFallback: React.FC<{
  label?: string;
  minHeightClass?: string;
}> = ({ label = 'Mounting archival module…', minHeightClass = 'min-h-[240px]' }) => (
  <div
    className={`w-full ${minHeightClass} rounded border border-paper-border-subtle bg-paper-bg-subtle/60 flex flex-col items-center justify-center gap-2 p-6 text-center`}
    role="status"
    aria-live="polite"
  >
    <div className="flex items-center space-x-2 font-mono text-xs text-academic-amber tracking-wider uppercase">
      <span className="inline-block w-2 h-2 rounded-full bg-academic-amber animate-pulse" />
      <span>{label}</span>
    </div>
    <p className="font-serif italic text-xs text-ink-muted">
      Preparing local computation engine
    </p>
  </div>
);

/**
 * Viewport-gated React.Suspense wrapper for heavy below-the-fold sections.
 * Keeps landmark <section id="..."> and display numerals synchronously present
 * for anchor jumps, navigation tracking, and document outline integrity while
 * deferring JS chunk download until the section approaches the viewport.
 */
export const LazyViewportSection: React.FC<LazyViewportSectionProps> = ({
  id,
  numeral,
  sectionLabel,
  title,
  subtitle,
  minHeightClass = 'min-h-[420px]',
  rootMargin = '600px 0px',
  children,
}) => {
  const sentinelRef = useRef<HTMLElement | null>(null);
  const [shouldLoad, setShouldLoad] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const hash = window.location.hash;
    return hash.startsWith(`#${id}`);
  });

  useEffect(() => {
    if (shouldLoad) return;

    const handleHashOrNav = (e?: Event) => {
      if (e instanceof CustomEvent && e.detail?.id === id) {
        setShouldLoad(true);
        return;
      }
      if (typeof window !== 'undefined' && window.location.hash.startsWith(`#${id}`)) {
        setShouldLoad(true);
      }
    };

    window.addEventListener('hashchange', handleHashOrNav);
    window.addEventListener('rvp:navigate-section', handleHashOrNav);

    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      return () => {
        window.removeEventListener('hashchange', handleHashOrNav);
        window.removeEventListener('rvp:navigate-section', handleHashOrNav);
      };
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin, threshold: 0.01 }
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      window.removeEventListener('hashchange', handleHashOrNav);
      window.removeEventListener('rvp:navigate-section', handleHashOrNav);
    };
  }, [id, rootMargin, shouldLoad]);

  const shellFallback = (
    <section
      ref={sentinelRef}
      id={id}
      className={`py-20 border-t border-paper-border-subtle relative bg-paper-bg-base ${minHeightClass}`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 relative">
        <div
          aria-hidden="true"
          className="text-8xl sm:text-9xl md:text-[11rem] font-serif font-black text-ink-dim/10 dark:text-ink-dim/15 select-none pointer-events-none absolute -top-10 sm:-top-14 right-4 sm:right-8 z-0 leading-none"
        >
          {numeral}
        </div>
        <div className="space-y-2 relative z-10">
          <div className="text-[11px] font-mono tracking-[0.2em] uppercase text-ink-muted">
            {sectionLabel}
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-ink-primary tracking-tight">
            {title}
          </h2>
          {subtitle && (
            <p className="font-serif italic text-ink-muted text-sm sm:text-base">{subtitle}</p>
          )}
        </div>
        <ModuleLoadingFallback label={`Loading ${sectionLabel}…`} minHeightClass="min-h-[260px]" />
      </div>
    </section>
  );

  if (!shouldLoad) {
    return shellFallback;
  }

  return <Suspense fallback={shellFallback}>{children}</Suspense>;
};

interface LazyViewportPanelProps {
  label?: string;
  minHeightClass?: string;
  rootMargin?: string;
  children: React.ReactNode;
}

/**
 * Viewport-gated React.Suspense wrapper for inline lazy panels (e.g., NumLang REPL).
 * Defers chunk loading until the container is within rootMargin of the viewport.
 */
export const LazyViewportPanel: React.FC<LazyViewportPanelProps> = ({
  label = 'Mounting archival module…',
  minHeightClass = 'min-h-[280px]',
  rootMargin = '600px 0px',
  children,
}) => {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    if (shouldLoad) return;
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin, threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [rootMargin, shouldLoad]);

  const fallback = <ModuleLoadingFallback label={label} minHeightClass={minHeightClass} />;

  if (!shouldLoad) {
    return <div ref={sentinelRef}>{fallback}</div>;
  }

  return <Suspense fallback={fallback}>{children}</Suspense>;
};
