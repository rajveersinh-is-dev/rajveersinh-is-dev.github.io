import React, { useEffect, useRef, useState } from 'react';
import { subscribeFrame } from '../../utils/rafScheduler';
import { usePreferences } from '../../context';

/**
 * Soft theme-tinted radial glow following the cursor via spring smoothing.
 * Disabled on coarse pointers, prefers-reduced-motion, and Calm mode.
 */
export const CursorGlow: React.FC = () => {
  const { theme, calmMode } = usePreferences();
  const glowRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    x: -400,
    y: -400,
    vx: 0,
    vy: 0,
    tx: -400,
    ty: -400,
    visible: false,
  });

  const [enabled, setEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    const isCoarse = window.matchMedia('(pointer: coarse)').matches;
    const isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return !isCoarse && !isReduced;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const coarseMedia = window.matchMedia('(pointer: coarse)');
    const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      setEnabled(!coarseMedia.matches && !motionMedia.matches && !calmMode);
    };
    update();
    coarseMedia.addEventListener('change', update);
    motionMedia.addEventListener('change', update);

    if (coarseMedia.matches || motionMedia.matches || calmMode) {
      return () => {
        coarseMedia.removeEventListener('change', update);
        motionMedia.removeEventListener('change', update);
      };
    }

    const stiffness = 180;
    const damping = 26;

    const handle = subscribeFrame(
      'cursor-glow',
      (dtMs) => {
        const dt = Math.min(0.032, Math.max(0.004, dtMs / 1000));
        const s = stateRef.current;

        const ax = (s.tx - s.x) * stiffness - s.vx * damping;
        const ay = (s.ty - s.y) * stiffness - s.vy * damping;
        s.vx += ax * dt;
        s.vy += ay * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;

        const settled =
          Math.abs(s.tx - s.x) < 0.2 &&
          Math.abs(s.ty - s.y) < 0.2 &&
          Math.abs(s.vx) < 0.5 &&
          Math.abs(s.vy) < 0.5;

        if (settled) {
          s.x = s.tx;
          s.y = s.ty;
          s.vx = 0;
          s.vy = 0;
        }

        if (glowRef.current) {
          glowRef.current.style.transform = `translate3d(${(s.x - 180).toFixed(1)}px, ${(s.y - 180).toFixed(1)}px, 0)`;
          glowRef.current.style.opacity = s.visible ? '1' : '0';
        }

        return !settled;
      },
      { active: false }
    );

    const onMouseMove = (e: MouseEvent) => {
      stateRef.current.tx = e.clientX;
      stateRef.current.ty = e.clientY;
      if (!stateRef.current.visible) {
        stateRef.current.x = e.clientX;
        stateRef.current.y = e.clientY;
        stateRef.current.visible = true;
      }
      handle.wake();
    };

    const onMouseLeave = () => {
      stateRef.current.visible = false;
      if (glowRef.current) {
        glowRef.current.style.opacity = '0';
      }
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    document.addEventListener('mouseleave', onMouseLeave);

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onMouseLeave);
      coarseMedia.removeEventListener('change', update);
      motionMedia.removeEventListener('change', update);
      handle.unsubscribe();
    };
  }, [calmMode]);

  if (!enabled || calmMode) return null;

  const gradient =
    theme === 'amber-crt'
      ? 'radial-gradient(circle, rgba(255, 176, 0, 0.11) 0%, rgba(255, 176, 0, 0) 70%)'
      : theme === 'paper'
      ? 'radial-gradient(circle, rgba(146, 64, 14, 0.045) 0%, rgba(146, 64, 14, 0) 70%)'
      : 'radial-gradient(circle, rgba(217, 119, 6, 0.085) 0%, rgba(217, 119, 6, 0) 70%)';

  return (
    <div
      ref={glowRef}
      aria-hidden="true"
      data-testid="cursor-glow"
      className="fixed top-0 left-0 w-[360px] h-[360px] rounded-full pointer-events-none z-10 opacity-0 transition-opacity duration-300 will-change-transform"
      style={{ background: gradient }}
    />
  );
};
