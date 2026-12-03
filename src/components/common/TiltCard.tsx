import React, { useRef, useState, useEffect } from 'react';
import { subscribeFrame, type FrameHandle } from '../../utils/rafScheduler';
import { usePreferences } from '../../context';

interface TiltCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  spotlightColor?: string;
  disabled?: boolean;
}

export const TiltCard: React.FC<TiltCardProps> = ({
  children,
  className = '',
  maxTilt = 6.5,
  spotlightColor = 'rgba(245, 158, 11, 0.12)',
  disabled = false,
  ...props
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const spotlightRef = useRef<HTMLDivElement | null>(null);
  const frameHandleRef = useRef<FrameHandle | null>(null);

  const springRef = useRef({
    rx: 0,
    ry: 0,
    tz: 0,
    vrx: 0,
    vry: 0,
    vtz: 0,
    targetRx: 0,
    targetRy: 0,
    targetTz: 0,
  });

  const { calmMode } = usePreferences();

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  });

  const [isCoarsePointer, setIsCoarsePointer] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return Boolean(window.matchMedia('(pointer: coarse)').matches);
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarseMedia = window.matchMedia('(pointer: coarse)');
    const onMotion = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    const onCoarse = (e: MediaQueryListEvent) => setIsCoarsePointer(e.matches);
    motionMedia.addEventListener('change', onMotion);
    coarseMedia.addEventListener('change', onCoarse);
    return () => {
      motionMedia.removeEventListener('change', onMotion);
      coarseMedia.removeEventListener('change', onCoarse);
    };
  }, []);

  const isDisabled = disabled || prefersReducedMotion || calmMode || isCoarsePointer;

  // Critically-damped spring interpolation via shared rAF loop
  useEffect(() => {
    if (isDisabled) {
      if (cardRef.current) {
        cardRef.current.style.transform = '';
      }
      return;
    }

    const stiffness = 240;
    const damping = 30; // ~critical damping (2 * sqrt(240) = 30.98)

    const handle = subscribeFrame(
      'tilt-card',
      (dtMs) => {
        const dt = Math.min(0.032, Math.max(0.004, dtMs / 1000));
        const s = springRef.current;

        const ax = (s.targetRx - s.rx) * stiffness - s.vrx * damping;
        const ay = (s.targetRy - s.ry) * stiffness - s.vry * damping;
        const az = (s.targetTz - s.tz) * stiffness - s.vtz * damping;

        s.vrx += ax * dt;
        s.vry += ay * dt;
        s.vtz += az * dt;

        s.rx += s.vrx * dt;
        s.ry += s.vry * dt;
        s.tz += s.vtz * dt;

        const settled =
          Math.abs(s.targetRx - s.rx) < 0.01 &&
          Math.abs(s.targetRy - s.ry) < 0.01 &&
          Math.abs(s.targetTz - s.tz) < 0.01 &&
          Math.abs(s.vrx) < 0.02 &&
          Math.abs(s.vry) < 0.02;

        if (settled) {
          s.rx = s.targetRx;
          s.ry = s.targetRy;
          s.tz = s.targetTz;
          s.vrx = 0;
          s.vry = 0;
          s.vtz = 0;
        }

        if (cardRef.current) {
          if (settled && s.targetRx === 0 && s.targetRy === 0 && s.targetTz === 0) {
            cardRef.current.style.transform = '';
          } else {
            cardRef.current.style.transform = `perspective(1000px) rotateX(${s.rx.toFixed(2)}deg) rotateY(${s.ry.toFixed(2)}deg) translateZ(${s.tz.toFixed(2)}px)`;
          }
        }

        return !settled;
      },
      { active: false, element: cardRef.current }
    );

    frameHandleRef.current = handle;
    return () => {
      frameHandleRef.current = null;
      handle.unsubscribe();
    };
  }, [isDisabled]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isDisabled || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const centerX = rect.width / 2 || 1;
    const centerY = rect.height / 2 || 1;
    springRef.current.targetRx = ((y - centerY) / centerY) * -maxTilt;
    springRef.current.targetRy = ((x - centerX) / centerX) * maxTilt;
    springRef.current.targetTz = 4;

    frameHandleRef.current?.wake();

    if (spotlightRef.current) {
      spotlightRef.current.style.background = `radial-gradient(450px circle at ${x}px ${y}px, ${spotlightColor}, transparent 80%)`;
      spotlightRef.current.style.opacity = '1';
    }
  };

  const handleMouseEnter = () => {
    if (isDisabled) return;
    if (spotlightRef.current) {
      spotlightRef.current.style.opacity = '1';
    }
  };

  const handleMouseLeave = () => {
    if (isDisabled) return;
    springRef.current.targetRx = 0;
    springRef.current.targetRy = 0;
    springRef.current.targetTz = 0;
    frameHandleRef.current?.wake();

    if (spotlightRef.current) {
      spotlightRef.current.style.opacity = '0';
    }
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={
        isDisabled
          ? undefined
          : {
              transformStyle: 'preserve-3d',
              willChange: 'transform',
            }
      }
      className={`relative ${className}`}
      {...props}
    >
      {!isDisabled && (
        <div
          ref={spotlightRef}
          className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] overflow-hidden transition-opacity duration-300 opacity-0"
          aria-hidden="true"
        />
      )}
      {children}
    </div>
  );
};
