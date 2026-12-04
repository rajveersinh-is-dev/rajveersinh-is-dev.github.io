import React, { useEffect, useRef, useState } from 'react';
import heroAssetUrl from '../../assets/hero.png';
import { subscribeFrame, type FrameHandle } from '../../utils/rafScheduler';
import { usePreferences } from '../../context';

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/**
 * Interactive Bayer-dithered hero centerpiece rendered from src/assets/hero.png.
 * Reacts to pointer position with localized amber illumination and gentle spring parallax,
 * pauses automatically when off-screen, and renders statically under Calm mode / reduced motion.
 */
export const HeroFocalCanvas: React.FC<{ className?: string }> = ({ className = '' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameHandleRef = useRef<FrameHandle | null>(null);
  const { theme, calmMode, visualEffectsEnabled } = usePreferences();

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const listener = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);

  const pointerRef = useRef({
    x: -1000,
    y: -1000,
    tx: -1000,
    ty: -1000,
    hovering: false,
    tiltX: 0,
    tiltY: 0,
  });

  const staticMotion = calmMode || prefersReducedMotion || !visualEffectsEnabled;

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 260;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Sample pixel luminance/alpha from hero.png on load
    const sampleStep = 4;
    const cols = Math.floor(size / sampleStep);
    const rows = Math.floor(size / sampleStep);
    let samples: { x: number; y: number; lum: number; alpha: number }[] = [];

    const buildFallbackSamples = () => {
      const out: { x: number; y: number; lum: number; alpha: number }[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const nx = (c / cols) * 2 - 1;
          const ny = (r / rows) * 2 - 1;
          const d = Math.abs(nx) + Math.abs(ny * 1.3);
          if (d < 0.85) {
            out.push({
              x: c * sampleStep,
              y: r * sampleStep,
              lum: 1 - d,
              alpha: 0.9,
            });
          }
        }
      }
      samples = out;
    };

    buildFallbackSamples();

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      try {
        const offscreen = document.createElement('canvas');
        offscreen.width = size;
        offscreen.height = size;
        const octx = offscreen.getContext('2d');
        if (!octx) return;
        const pad = 16;
        octx.drawImage(img, pad, pad, size - pad * 2, size - pad * 2);
        const data = octx.getImageData(0, 0, size, size).data;
        const nextSamples: { x: number; y: number; lum: number; alpha: number }[] = [];

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const px = c * sampleStep;
            const py = r * sampleStep;
            const idx = (py * size + px) * 4;
            const a = data[idx + 3] / 255;
            if (a < 0.08) continue;
            const lum = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
            nextSamples.push({ x: px, y: py, lum, alpha: a });
          }
        }
        if (nextSamples.length > 0) {
          samples = nextSamples;
          drawFrame();
        }
      } catch {
        // Keep geometric fallback if image sampling fails
      }
    };
    img.src = heroAssetUrl;

    let phase = 0;
    const baseColor =
      theme === 'paper'
        ? 'rgba(28, 25, 23, 0.72)'
        : theme === 'amber-crt'
        ? 'rgba(255, 176, 0, 0.78)'
        : 'rgba(237, 232, 223, 0.75)';
    const accentColor =
      theme === 'paper'
        ? 'rgba(136, 19, 55, 0.92)'
        : theme === 'amber-crt'
        ? 'rgba(255, 210, 77, 0.95)'
        : 'rgba(245, 158, 11, 0.95)';

    const drawFrame = () => {
      const p = pointerRef.current;
      let settled = true;

      if (!staticMotion) {
        if (p.hovering) {
          phase += 0.03;
          p.x += (p.tx - p.x) * 0.18;
          p.y += (p.ty - p.y) * 0.18;
          const targetTiltX = ((p.x - size / 2) / (size / 2)) * 6;
          const targetTiltY = ((p.y - size / 2) / (size / 2)) * 6;
          p.tiltX += (targetTiltX - p.tiltX) * 0.14;
          p.tiltY += (targetTiltY - p.tiltY) * 0.14;
          settled = false;
        } else {
          p.tiltX *= 0.85;
          p.tiltY *= 0.85;
          if (Math.abs(p.tiltX) > 0.05 || Math.abs(p.tiltY) > 0.05) {
            settled = false;
          } else {
            p.tiltX = 0;
            p.tiltY = 0;
          }
        }
      }

      ctx.clearRect(0, 0, size, size);

      ctx.fillStyle = baseColor;
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const col = (s.x / sampleStep) | 0;
        const row = (s.y / sampleStep) | 0;
        const threshold = BAYER_4X4[row & 3][col & 3] / 16;

        const wave = !staticMotion && p.hovering ? Math.sin(s.x * 0.03 + s.y * 0.03 + phase) * 0.08 : 0;
        const density = s.alpha * (0.48 + (1 - s.lum) * 0.52) + wave;

        if (density > threshold) {
          const dist = p.hovering ? Math.hypot(s.x - p.x, s.y - p.y) : 999;
          const near = dist < 76;
          const px = s.x + p.tiltX * (s.lum - 0.5);
          const py = s.y + p.tiltY * (s.lum - 0.5);

          if (near) {
            ctx.fillStyle = accentColor;
            ctx.fillRect(px, py, 2.6, 2.6);
            ctx.fillStyle = baseColor;
          } else {
            ctx.fillRect(px, py, 2, 2);
          }
        }
      }

      return !staticMotion && !settled;
    };

    drawFrame();
    if (staticMotion) {
      return () => {
        cancelled = true;
      };
    }

    const handle = subscribeFrame('hero-focal-canvas', drawFrame, {
      element: container,
      active: false,
    });
    frameHandleRef.current = handle;

    return () => {
      cancelled = true;
      frameHandleRef.current = null;
      handle.unsubscribe();
    };
  }, [theme, staticMotion]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (staticMotion || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    pointerRef.current.tx = e.clientX - rect.left;
    pointerRef.current.ty = e.clientY - rect.top;
    pointerRef.current.hovering = true;
    frameHandleRef.current?.wake();
  };

  const handlePointerLeave = () => {
    pointerRef.current.hovering = false;
    pointerRef.current.tx = -1000;
    pointerRef.current.ty = -1000;
    frameHandleRef.current?.wake();
  };

  const statusLabel = calmMode
    ? 'CALM MODE'
    : prefersReducedMotion
    ? 'REDUCED MOTION'
    : !visualEffectsEnabled
    ? 'PAUSED'
    : 'INTERACTIVE';

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative inline-flex flex-col items-center justify-center rounded border border-paper-border-strong bg-paper-bg-subtle/75 p-3 shadow-sm select-none ${className}`}
    >
      <div className="w-full flex items-center justify-between text-[9px] font-mono text-ink-muted pb-1.5 border-b border-paper-border-subtle mb-2">
        <span className="text-academic-amber font-semibold">FIG. 00 • DUAL-PLANE SCHEMATIC</span>
        <span>BAYER 4×4</span>
      </div>
      <canvas
        ref={canvasRef}
        aria-label="Interactive Bayer-dithered dual-plane schematic visualization"
        className="block rounded-xs"
      />
      <div className="w-full flex items-center justify-between text-[9px] font-mono text-ink-dim pt-1.5 border-t border-paper-border-subtle mt-2">
        <span>ORDERED DITHER</span>
        <span>{statusLabel}</span>
      </div>
    </div>
  );
};
