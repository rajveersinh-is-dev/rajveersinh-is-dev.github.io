import React, { useEffect, useRef, useState } from 'react';
import { subscribeFrame, type FrameHandle } from '../../utils/rafScheduler';
import { usePreferences } from '../../context';

interface MagneticButtonProps {
  children: React.ReactNode;
  className?: string;
  radius?: number;
  strength?: number;
}

/**
 * Subtle magnetic cursor-pull wrapper (~80px influence radius) driven by
 * critically-damped spring interpolation on the shared rAF loop.
 * Automatically disabled on coarse pointers, prefers-reduced-motion, and Calm mode.
 */
export const MagneticButton: React.FC<MagneticButtonProps> = ({
  children,
  className = '',
  radius = 80,
  strength = 0.28,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const frameHandleRef = useRef<FrameHandle | null>(null);
  const springRef = useRef({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    targetX: 0,
    targetY: 0,
  });

  const { calmMode } = usePreferences();

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  });

  const [isCoarse, setIsCoarse] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return Boolean(window.matchMedia('(pointer: coarse)').matches);
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarseMedia = window.matchMedia('(pointer: coarse)');
    const onMotion = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    const onCoarse = (e: MediaQueryListEvent) => setIsCoarse(e.matches);
    motionMedia.addEventListener('change', onMotion);
    coarseMedia.addEventListener('change', onCoarse);
    return () => {
      motionMedia.removeEventListener('change', onMotion);
      coarseMedia.removeEventListener('change', onCoarse);
    };
  }, []);

  const disabled = calmMode || prefersReducedMotion || isCoarse;

  useEffect(() => {
    const el = wrapperRef.current;
    if (disabled || !el) {
      if (el) el.style.transform = '';
      return;
    }

    const stiffness = 260;
    const damping = 30;

    const handle = subscribeFrame(
      'magnetic-button',
      (dtMs) => {
        const dt = Math.min(0.032, Math.max(0.004, dtMs / 1000));
        const s = springRef.current;

        const ax = (s.targetX - s.x) * stiffness - s.vx * damping;
        const ay = (s.targetY - s.y) * stiffness - s.vy * damping;
        s.vx += ax * dt;
        s.vy += ay * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;

        const settled =
          Math.abs(s.targetX - s.x) < 0.08 &&
          Math.abs(s.targetY - s.y) < 0.08 &&
          Math.abs(s.vx) < 0.1 &&
          Math.abs(s.vy) < 0.1;

        if (settled) {
          s.x = s.targetX;
          s.y = s.targetY;
          s.vx = 0;
          s.vy = 0;
        }

        if (wrapperRef.current) {
          if (settled && s.targetX === 0 && s.targetY === 0) {
            wrapperRef.current.style.transform = '';
          } else {
            wrapperRef.current.style.transform = `translate3d(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px, 0)`;
          }
        }

        return !settled;
      },
      { active: false, element: el }
    );

    frameHandleRef.current = handle;

    const onWindowMouseMove = (e: MouseEvent) => {
      const node = wrapperRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const halfW = rect.width / 2;
      const halfH = rect.height / 2;
      const edgeDistX = Math.max(0, Math.abs(dx) - halfW);
      const edgeDistY = Math.max(0, Math.abs(dy) - halfH);
      const distFromEdge = Math.hypot(edgeDistX, edgeDistY);

      if (distFromEdge <= radius) {
        const falloff = 1 - distFromEdge / radius;
        springRef.current.targetX = Math.max(-10, Math.min(10, dx * strength * falloff));
        springRef.current.targetY = Math.max(-8, Math.min(8, dy * strength * falloff));
        frameHandleRef.current?.wake();
      } else if (springRef.current.targetX !== 0 || springRef.current.targetY !== 0) {
        springRef.current.targetX = 0;
        springRef.current.targetY = 0;
        frameHandleRef.current?.wake();
      }
    };

    window.addEventListener('mousemove', onWindowMouseMove, { passive: true });

    return () => {
      window.removeEventListener('mousemove', onWindowMouseMove);
      frameHandleRef.current = null;
      handle.unsubscribe();
    };
  }, [disabled, radius, strength]);

  return (
    <div
      ref={wrapperRef}
      style={disabled ? undefined : { willChange: 'transform' }}
      className={`inline-flex ${className}`}
    >
      {children}
    </div>
  );
};
