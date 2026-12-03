import React, { useEffect, useRef, useState } from 'react';
import { subscribeFrame } from '../../utils/rafScheduler';
import { usePreferences } from '../../context';

interface AnimatedCounterProps {
  target: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
  className?: string;
}

/**
 * Scroll-triggered numeric counter driven by the shared rAF scheduler.
 * Respects prefers-reduced-motion and Calm mode (displays final value immediately).
 */
export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  target,
  prefix = '',
  suffix = '',
  durationMs = 950,
  className = '',
}) => {
  const { calmMode } = usePreferences();
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const startedRef = useRef(false);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const disableAnimation =
    calmMode ||
    prefersReducedMotion ||
    typeof IntersectionObserver === 'undefined' ||
    (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || ''));

  const [value, setValue] = useState<number>(() => (disableAnimation ? target : 0));

  useEffect(() => {
    if (disableAnimation) return;

    const el = spanRef.current;
    if (!el) return;

    let frameHandle: ReturnType<typeof subscribeFrame> | null = null;
    let elapsed = 0;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !startedRef.current) {
          startedRef.current = true;
          observer.disconnect();
          frameHandle = subscribeFrame(`counter-${target}`, (dtMs) => {
            elapsed += dtMs;
            const t = Math.min(1, elapsed / durationMs);
            const eased = 1 - Math.pow(1 - t, 3);
            setValue(Math.round(eased * target));
            return t < 1;
          });
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      frameHandle?.unsubscribe();
    };
  }, [target, durationMs, disableAnimation]);

  const displayValue = disableAnimation ? target : value;

  return (
    <span ref={spanRef} className={className} aria-label={`${prefix}${target.toLocaleString()}${suffix}`}>
      {prefix}
      {displayValue.toLocaleString()}
      {suffix}
    </span>
  );
};
