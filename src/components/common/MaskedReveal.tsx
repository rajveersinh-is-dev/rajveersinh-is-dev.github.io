import React, { useRef, useState, useEffect } from 'react';
import { usePreferences } from '../../context';

interface MaskedRevealProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  delayMs?: number;
  stagger?: number;
  staggerStepMs?: number;
  wordByWord?: boolean;
  as?: React.ElementType;
}

export const MaskedReveal: React.FC<MaskedRevealProps> = ({
  children,
  className = '',
  innerClassName = '',
  delayMs = 0,
  stagger = 0,
  staggerStepMs = 60,
  wordByWord = false,
  as: Component = 'div',
}) => {
  const containerRef = useRef<HTMLElement | null>(null);
  const { calmMode } = usePreferences();

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  });

  const [revealed, setRevealed] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    if (!('IntersectionObserver' in window)) return true;
    return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const listener = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);

  const disableMotion = prefersReducedMotion || calmMode;
  const isRevealed = disableMotion || revealed;

  useEffect(() => {
    if (disableMotion) return;

    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [disableMotion]);

  const effectiveDelay = delayMs + Math.max(0, stagger) * staggerStepMs;
  const InnerTag = Component === 'span' ? 'span' : 'div';
  const inlineClass = Component === 'span' ? 'inline-block' : '';

  if (disableMotion) {
    return (
      <Component ref={containerRef} className={className}>
        <InnerTag className={`${inlineClass} ${innerClassName}`}>{children}</InnerTag>
      </Component>
    );
  }

  if (wordByWord && typeof children === 'string') {
    const words = children.trim().split(/\s+/);
    return (
      <Component
        ref={containerRef}
        className={`${inlineClass} ${isRevealed ? 'overflow-visible' : 'overflow-hidden'} ${className}`}
      >
        <span className="sr-only">{children}</span>
        <InnerTag aria-hidden="true" className={`${inlineClass} ${innerClassName}`}>
          {words.map((word, idx) => (
            <React.Fragment key={`w-${idx}`}>
              {idx > 0 ? ' ' : null}
              <span
                className={`inline-block transition-[transform,opacity] duration-600 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isRevealed ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
                }`}
                style={{ transitionDelay: `${effectiveDelay + idx * 40}ms` }}
              >
                {word}
              </span>
            </React.Fragment>
          ))}
        </InnerTag>
      </Component>
    );
  }

  return (
    <Component
      ref={containerRef}
      className={`${inlineClass} ${isRevealed ? 'overflow-visible' : 'overflow-hidden'} ${className}`}
    >
      <InnerTag
        className={`${inlineClass} transform transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isRevealed ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0'
        } ${innerClassName}`}
        style={{ transitionDelay: `${effectiveDelay}ms` }}
      >
        {children}
      </InnerTag>
    </Component>
  );
};
