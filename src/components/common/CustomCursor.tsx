import React, { useEffect, useState, useRef } from 'react';
import { subscribeFrame } from '../../utils/rafScheduler';
import { usePreferences } from '../../context';

export const CustomCursor: React.FC = () => {
  const { calmMode } = usePreferences();

  const [enabled, setEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    const isCoarse = window.matchMedia('(pointer: coarse)').matches;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return !isCoarse && !prefersReducedMotion;
  });

  const [isOverCanvas, setIsOverCanvas] = useState(false);
  const [isHoveringInteractive, setIsHoveringInteractive] = useState(false);

  const cursorRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);
  const coordsLabelRef = useRef<HTMLDivElement | null>(null);

  const isOverCanvasRef = useRef(false);
  const isHoveringRef = useRef(false);
  const magneticOffset = useRef({ x: 0, y: 0 });

  const pos = useRef({
    x: -100,
    y: -100,
    vx: 0,
    vy: 0,
    targetX: -100,
    targetY: -100,
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;

    const coarseMedia = window.matchMedia('(pointer: coarse)');
    const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');

    const updateEnabled = () => {
      const active = !coarseMedia.matches && !motionMedia.matches && !calmMode;
      setEnabled(active);
    };

    updateEnabled();
    coarseMedia.addEventListener('change', updateEnabled);
    motionMedia.addEventListener('change', updateEnabled);

    if (coarseMedia.matches || motionMedia.matches || calmMode) {
      return () => {
        coarseMedia.removeEventListener('change', updateEnabled);
        motionMedia.removeEventListener('change', updateEnabled);
      };
    }

    let lastTarget: HTMLElement | null = null;
    let cachedRect: DOMRect | null = null;

    // Critically-damped spring cursor follow via shared rAF scheduler
    const stiffness = 380;
    const damping = 38; // 2 * sqrt(380) ≈ 38.98

    const frameHandle = subscribeFrame(
      'custom-cursor',
      (dtMs) => {
        if (isOverCanvasRef.current) {
          if (cursorRef.current) {
            cursorRef.current.style.transform = `translate3d(${pos.current.targetX}px, ${pos.current.targetY}px, 0)`;
          }
          return false;
        }

        const dt = Math.min(0.032, Math.max(0.004, dtMs / 1000));
        const p = pos.current;
        const targetX = p.targetX + magneticOffset.current.x;
        const targetY = p.targetY + magneticOffset.current.y;

        const ax = (targetX - p.x) * stiffness - p.vx * damping;
        const ay = (targetY - p.y) * stiffness - p.vy * damping;
        p.vx += ax * dt;
        p.vy += ay * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        const settled =
          Math.abs(targetX - p.x) < 0.15 &&
          Math.abs(targetY - p.y) < 0.15 &&
          Math.abs(p.vx) < 0.5 &&
          Math.abs(p.vy) < 0.5;

        if (settled) {
          p.x = targetX;
          p.y = targetY;
          p.vx = 0;
          p.vy = 0;
        }

        if (cursorRef.current) {
          cursorRef.current.style.transform = `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0)`;
        }

        if (dotRef.current) {
          dotRef.current.style.transform = `translate3d(${p.targetX}px, ${p.targetY}px, 0)`;
        }

        return !settled;
      },
      { active: false }
    );

    const onMouseMove = (e: MouseEvent) => {
      pos.current.targetX = e.clientX;
      pos.current.targetY = e.clientY;

      const target = e.target as HTMLElement | null;
      if (!target) {
        frameHandle.wake();
        return;
      }

      const targetChanged = target !== lastTarget;
      lastTarget = target;

      if (targetChanged) {
        const canvasEl = target.closest('canvas, [data-reticle-cursor="true"]') as HTMLElement | null;
        const overCanvas = Boolean(canvasEl);

        if (overCanvas !== isOverCanvasRef.current) {
          isOverCanvasRef.current = overCanvas;
          setIsOverCanvas(overCanvas);
        }

        if (canvasEl) {
          cachedRect = canvasEl.getBoundingClientRect();
          isHoveringRef.current = false;
          setIsHoveringInteractive(false);
          magneticOffset.current = { x: 0, y: 0 };
        } else {
          const interactiveEl = target.closest(
            'button, a, [role="button"], input, select, textarea'
          ) as HTMLElement | null;
          const hovering = Boolean(interactiveEl);
          if (hovering !== isHoveringRef.current) {
            isHoveringRef.current = hovering;
            setIsHoveringInteractive(hovering);
          }
          cachedRect = interactiveEl ? interactiveEl.getBoundingClientRect() : null;
        }
      }

      if (isOverCanvasRef.current && cachedRect && coordsLabelRef.current) {
        const cx = Math.round(e.clientX - cachedRect.left);
        const cy = Math.round(e.clientY - cachedRect.top);
        coordsLabelRef.current.textContent = `[${cx}, ${cy}]`;
      } else if (isHoveringRef.current && cachedRect) {
        const centerX = cachedRect.left + cachedRect.width / 2;
        const centerY = cachedRect.top + cachedRect.height / 2;
        magneticOffset.current = {
          x: (centerX - e.clientX) * 0.25,
          y: (centerY - e.clientY) * 0.25,
        };
      } else {
        magneticOffset.current = { x: 0, y: 0 };
      }

      frameHandle.wake();
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      coarseMedia.removeEventListener('change', updateEnabled);
      motionMedia.removeEventListener('change', updateEnabled);
      frameHandle.unsubscribe();
    };
  }, [calmMode]);

  if (!enabled || calmMode) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden select-none" aria-hidden="true">
      {isOverCanvas ? (
        <div
          ref={cursorRef}
          className="absolute -top-4 -left-4 flex items-center justify-center transition-opacity duration-150 will-change-transform"
        >
          <div className="relative w-8 h-8 flex items-center justify-center">
            <div className="absolute w-8 h-[1px] bg-academic-amber/70" />
            <div className="absolute h-8 w-[1px] bg-academic-amber/70" />
            <div className="w-3 h-3 rounded-full border border-academic-amber bg-academic-amber/10 shadow-xs" />
          </div>

          <div
            ref={coordsLabelRef}
            className="absolute left-8 top-1 bg-paper-bg-base/95 border border-paper-border-strong px-1.5 py-0.5 rounded-xs font-mono text-[9px] text-academic-amber whitespace-nowrap shadow-xs"
          >
            [0, 0]
          </div>
        </div>
      ) : (
        <>
          <div
            ref={cursorRef}
            className={`absolute -top-3.5 -left-3.5 rounded-full border pointer-events-none will-change-transform transition-[width,height,border-color,background-color,transform] duration-150 flex items-center justify-center ${
              isHoveringInteractive
                ? 'w-10 h-10 -top-5 -left-5 border-academic-amber/80 bg-academic-amber/10 scale-110 shadow-xs'
                : 'w-7 h-7 border-ink-primary/35 bg-transparent'
            }`}
          />

          <div
            ref={dotRef}
            className={`absolute -top-1 -left-1 w-2 h-2 rounded-full pointer-events-none will-change-transform transition-colors duration-100 ${
              isHoveringInteractive ? 'bg-academic-amber scale-75' : 'bg-ink-primary/75'
            }`}
          />
        </>
      )}
    </div>
  );
};
