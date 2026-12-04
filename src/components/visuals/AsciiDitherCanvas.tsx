import React, { useEffect, useRef, useState } from 'react';
import { subscribeFrame, subscribeScroll, type FrameHandle } from '../../utils/rafScheduler';
import { usePreferences } from '../../context';

export type VisualMode = 'ascii-field' | 'dither-distortion' | 'hidden-structures' | 'hybrid';

interface AsciiDitherCanvasProps {
  mode?: VisualMode;
  density?: 'compact' | 'normal' | 'sparse';
  opacity?: number;
  className?: string;
  interactive?: boolean;
}

// Fixed Bayer 4x4 matrix for ordered dithering
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
];

// Mathematical glyph palette ordered by perceived visual density
const MATH_GLYPHS = [' ', '·', ':', '+', '×', '∂', '∫', '∑', '∇', '∆', '#', '█'];

interface TrailPoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  intensity: number;
}

export const AsciiDitherCanvas: React.FC<AsciiDitherCanvasProps> = ({
  mode = 'hybrid',
  density = 'normal',
  opacity = 0.85,
  className = '',
  interactive = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wakeRenderRef = useRef<(() => void) | null>(null);
  const { calmMode } = usePreferences();

  // Interaction tracking with fluid trail buffer
  const mouseRef = useRef({
    x: -1000,
    y: -1000,
    targetX: -1000,
    targetY: -1000,
    radius: 150,
    isInteracting: false,
    vx: 0,
    vy: 0,
    lastX: 0,
    lastY: 0,
    trail: [] as TrailPoint[],
  });

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const listener = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);

  const staticMotion = prefersReducedMotion || calmMode;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let frameHandle: FrameHandle | null = null;
    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    const cellSpacing = density === 'compact' ? 14 : density === 'sparse' ? 24 : 18;

    // Precompute quantized color strings to avoid per-frame GC allocations
    const basePointColor = `rgba(186, 178, 164, ${(0.24 * opacity).toFixed(3)})`;
    const baseHaloColor = `rgba(217, 119, 6, ${(0.18 * opacity).toFixed(3)})`;
    const ditherMutedColor = `rgba(148, 140, 128, ${(0.16 * opacity).toFixed(3)})`;
    const slateBuckets = Array.from({ length: 8 }, (_, b) => {
      const alpha = (0.14 + (b / 7) * 0.18) * opacity;
      return `rgba(168, 162, 152, ${alpha.toFixed(3)})`;
    });
    const amberBuckets = Array.from({ length: 8 }, (_, b) => {
      const alpha = 0.35 + (b / 7) * 0.6;
      return `rgba(245, 158, 11, ${alpha.toFixed(3)})`;
    });

    // Simulation grid particles for spring displacement
    interface GridNode {
      baseX: number;
      baseY: number;
      curX: number;
      curY: number;
      vx: number;
      vy: number;
      glyphIndex: number;
      revealLevel: number;
    }
    let gridNodes: GridNode[] = [];

    // Underlying mathematical structure: Clifford attractor parameters
    const clifford = {
      a: -1.4,
      b: 1.6,
      c: 1.0,
      d: 0.7,
      points: [] as { x: number; y: number }[],
    };

    // Precompute attractor points
    const generateAttractor = (w: number, h: number) => {
      clifford.points = [];
      let x = 0.1;
      let y = 0.1;
      const total = 1200;
      const scale = Math.min(w, h) * 0.22;
      for (let i = 0; i < total; i++) {
        const nx = Math.sin(clifford.a * y) + clifford.c * Math.cos(clifford.a * x);
        const ny = Math.sin(clifford.b * x) + clifford.d * Math.cos(clifford.b * y);
        x = nx;
        y = ny;
        if (i > 50) {
          clifford.points.push({
            x: w * 0.5 + x * scale,
            y: h * 0.5 + y * scale,
          });
        }
      }
    };

    let renderFrameRef: (() => boolean) | null = null;
    const cachedBounds = { left: 0, top: 0, width: 0, height: 0 };

    const updateBounds = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      cachedBounds.left = rect.left;
      cachedBounds.top = rect.top;
      cachedBounds.width = rect.width;
      cachedBounds.height = rect.height;
    };

    const handleResize = () => {
      if (!canvas || !containerRef.current) return;
      updateBounds();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = cachedBounds.width;
      height = cachedBounds.height;
      if (width <= 0 || height <= 0) return;

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);

      cols = Math.ceil(width / cellSpacing);
      rows = Math.ceil(height / cellSpacing);

      // Initialize grid nodes
      gridNodes = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const bx = c * cellSpacing + cellSpacing / 2;
          const by = r * cellSpacing + cellSpacing / 2;
          gridNodes.push({
            baseX: bx,
            baseY: by,
            curX: bx,
            curY: by,
            vx: 0,
            vy: 0,
            glyphIndex: (r + c) % MATH_GLYPHS.length,
            revealLevel: 0,
          });
        }
      }

      generateAttractor(width, height);
      renderFrameRef?.();
    };

    handleResize();
    const resizeObserver = new ResizeObserver(handleResize);
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    let time = 0;
    let ambientAccumMs = 0;

    const renderFrame = (dtMs = 16.67) => {
      if (width <= 0 || height <= 0) return !staticMotion;
      if (!staticMotion && !mouseRef.current.isInteracting && mouseRef.current.trail.length === 0 && mode === 'hidden-structures') {
        ambientAccumMs += dtMs;
        if (ambientAccumMs < 32) {
          return true;
        }
        ambientAccumMs = 0;
      } else {
        ambientAccumMs = 0;
      }
      time += 0.022;

      // Mouse position smoothing with spring velocity tracking
      const m = mouseRef.current;
      const prevX = m.x;
      const prevY = m.y;
      m.x += (m.targetX - m.x) * 0.16;
      m.y += (m.targetY - m.y) * 0.16;
      m.vx = m.x - prevX;
      m.vy = m.y - prevY;

      // Add to fluid mouse trail history
      const speed = Math.hypot(m.vx, m.vy);
      if (m.isInteracting && m.x > -500 && speed > 0.5) {
        m.trail.push({
          x: m.x,
          y: m.y,
          vx: m.vx,
          vy: m.vy,
          intensity: Math.min(1.0, speed * 0.08 + 0.3),
        });
      }

      // Smooth dissipation of fluid trail points
      for (let i = m.trail.length - 1; i >= 0; i--) {
        const pt = m.trail[i];
        pt.intensity *= 0.92;
        pt.x += pt.vx * 0.15;
        pt.y += pt.vy * 0.15;
        if (pt.intensity < 0.02) {
          m.trail.splice(i, 1);
        }
      }
      if (m.trail.length > 32) {
        m.trail.splice(0, m.trail.length - 32);
      }

      const hasPointer = interactive && (m.isInteracting || m.x > -500 || m.trail.length > 0);

      // Clear canvas
      ctx.clearRect(0, 0, width, height);

      // Render mode: A. ASCII Field & Spring Dissipation
      if (mode === 'ascii-field' || mode === 'hybrid') {
        ctx.font = `600 ${cellSpacing * 0.65}px ui-monospace, Menlo, Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const len = gridNodes.length;
        const trailLen = m.trail.length;
        const radiusSq = m.radius * m.radius;

        for (let i = 0; i < len; i++) {
          const node = gridNodes[i];

          if (hasPointer) {
            const dx = node.curX - m.x;
            const dy = node.curY - m.y;
            const distSq = dx * dx + dy * dy;

            if (distSq < radiusSq && distSq > 0.1) {
              const dist = Math.sqrt(distSq);
              const force = (1 - dist / m.radius) * 16;
              const angle = Math.atan2(dy, dx);
              node.vx += Math.cos(angle) * force * 0.35 + m.vx * 0.1;
              node.vy += Math.sin(angle) * force * 0.35 + m.vy * 0.1;
              node.revealLevel = Math.min(node.revealLevel + 0.2, 1);
            }

            if (trailLen > 0) {
              const tRadius = m.radius * 0.8;
              const tRadiusSq = tRadius * tRadius;
              for (let t = 0; t < trailLen; t += 2) {
                const tp = m.trail[t];
                const tdx = node.curX - tp.x;
                if (Math.abs(tdx) >= tRadius) continue;
                const tdy = node.curY - tp.y;
                if (Math.abs(tdy) >= tRadius) continue;
                const tDistSq = tdx * tdx + tdy * tdy;
                if (tDistSq < tRadiusSq) {
                  const tDist = Math.sqrt(tDistSq);
                  const tForce = (1 - tDist / tRadius) * tp.intensity * 8;
                  node.vx += tp.vx * tForce * 0.04;
                  node.vy += tp.vy * tForce * 0.04;
                  node.revealLevel = Math.min(node.revealLevel + tp.intensity * 0.1, 1);
                }
              }
            }
          }

          node.revealLevel *= 0.96;

          const springK = 0.055;
          const damping = 0.86;
          node.vx = (node.vx + (node.baseX - node.curX) * springK) * damping;
          node.vy = (node.vy + (node.baseY - node.curY) * springK) * damping;

          node.curX += node.vx;
          node.curY += node.vy;

          const wave = Math.sin(node.baseX * 0.015 + time) * Math.cos(node.baseY * 0.015 + time * 0.8);
          const normalized = (wave + 1) * 0.5;

          const glyphIdx = Math.floor(
            (normalized * 0.55 + node.revealLevel * 0.45) * (MATH_GLYPHS.length - 1)
          );
          const glyph = MATH_GLYPHS[Math.max(0, Math.min(glyphIdx, MATH_GLYPHS.length - 1))];

          if (glyph !== ' ') {
            if (node.revealLevel > 0.18) {
              const bucket = Math.min(7, Math.floor(node.revealLevel * 7));
              ctx.fillStyle = amberBuckets[bucket];
            } else {
              const bucket = Math.min(7, Math.floor(normalized * 7));
              ctx.fillStyle = slateBuckets[bucket];
            }
            ctx.fillText(glyph, node.curX, node.curY);
          }
        }
      }

      // Render mode: B. Dithered Distortion & fluid procedural ripples
      if (mode === 'dither-distortion' || mode === 'hybrid') {
        const step = cellSpacing * 1.5;
        const dCols = Math.ceil(width / step);
        const dRows = Math.ceil(height / step);

        ctx.fillStyle = ditherMutedColor;
        for (let r = 0; r < dRows; r++) {
          for (let c = 0; c < dCols; c++) {
            const x = c * step;
            const y = r * step;

            let ripple = 0;
            let nearMouse = false;
            if (hasPointer) {
              const dist = Math.hypot(x - m.x, y - m.y);
              nearMouse = dist < m.radius;
              if (dist < m.radius * 2) {
                ripple = Math.sin(dist * 0.05 - time * 3) * Math.exp(-dist * 0.008);
              }
            }

            const val = (Math.sin(x * 0.02 + time) + Math.cos(y * 0.02 + time) + ripple * 2 + 2) / 4;
            const threshold = BAYER_4X4[r & 3][c & 3] / 16;

            if (val > threshold && val < threshold + 0.35) {
              if (nearMouse) {
                ctx.fillStyle = 'rgba(255, 119, 0, 0.45)';
                ctx.fillRect(x, y, 2, 2);
                ctx.fillStyle = ditherMutedColor;
              } else {
                ctx.fillRect(x, y, 2, 2);
              }
            }
          }
        }
      }

      // Render mode: C. Hidden Mathematical Structures (Ordered Bayer backdrop + Clifford Attractor)
      if (mode === 'hidden-structures' || mode === 'hybrid') {
        // Subtle ambient ordered Bayer 4x4 halftone texture across the field so background dithering stays consistently visible
        const bgStep = Math.max(12, cellSpacing * 0.75);
        const bgCols = Math.ceil(width / bgStep);
        const bgRows = Math.ceil(height / bgStep);
        ctx.fillStyle = ditherMutedColor;
        for (let r = 0; r < bgRows; r++) {
          for (let c = 0; c < bgCols; c++) {
            const x = c * bgStep;
            const y = r * bgStep;
            const val = (Math.sin(x * 0.014 + time * 0.45) + Math.cos(y * 0.016 - time * 0.35) + 2) / 4;
            const threshold = BAYER_4X4[r & 3][c & 3] / 16;
            if (val > threshold + 0.12 && val < threshold + 0.42) {
              ctx.fillRect(x, y, 2, 2);
            }
          }
        }

        const pts = clifford.points;
        const pLen = pts.length;
        const hitRadius = m.radius * 1.4;

        // Batch all ambient attractor points with clear baseline legibility
        ctx.fillStyle = basePointColor;
        for (let i = 0; i < pLen; i += 2) {
          const pt = pts[i];
          if (!hasPointer || Math.abs(pt.x - m.x) > hitRadius || Math.abs(pt.y - m.y) > hitRadius) {
            ctx.fillRect(pt.x, pt.y, 1.5, 1.5);
          }
        }
        ctx.fillStyle = baseHaloColor;
        for (let i = 1; i < pLen; i += 6) {
          const pt = pts[i];
          if (!hasPointer || Math.abs(pt.x - m.x) > hitRadius || Math.abs(pt.y - m.y) > hitRadius) {
            ctx.fillRect(pt.x, pt.y, 2, 2);
          }
        }

        if (hasPointer) {
          for (let i = 0; i < pLen; i += 2) {
            const pt = pts[i];
            if (Math.abs(pt.x - m.x) > hitRadius || Math.abs(pt.y - m.y) > hitRadius) continue;
            const distToMouse = Math.hypot(pt.x - m.x, pt.y - m.y);

            if (distToMouse < hitRadius) {
              const proximity = 1 - distToMouse / hitRadius;
              ctx.fillStyle = `rgba(245, 158, 11, ${(proximity * 0.88).toFixed(2)})`;
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, 1.2 + proximity * 1.6, 0, Math.PI * 2);
              ctx.fill();

              if (i > 0 && Math.hypot(pt.x - pts[i - 1].x, pt.y - pts[i - 1].y) < 48) {
                ctx.strokeStyle = `rgba(255, 119, 0, ${(proximity * 0.42).toFixed(2)})`;
                ctx.lineWidth = 0.75;
                ctx.beginPath();
                ctx.moveTo(pt.x, pt.y);
                ctx.lineTo(pts[i - 1].x, pts[i - 1].y);
                ctx.stroke();
              }
            } else {
              ctx.fillStyle = basePointColor;
              ctx.fillRect(pt.x, pt.y, 1.5, 1.5);
            }
          }
        }
      }

      // Keep subtle Bayer field alive while visible in viewport (auto-paused off-screen by rafScheduler)
      return !staticMotion;
    };

    renderFrameRef = renderFrame;

    // Window-level pointer tracking using cached bounds so hovering foreground hero text/cards never clears the backdrop
    const handleWindowPointerMove = (e: PointerEvent) => {
      if (!interactive || e.pointerType === 'touch') return;
      const x = e.clientX - cachedBounds.left;
      const y = e.clientY - cachedBounds.top;
      if (x >= 0 && x <= cachedBounds.width && y >= 0 && y <= cachedBounds.height) {
        mouseRef.current.targetX = x;
        mouseRef.current.targetY = y;
        mouseRef.current.isInteracting = true;
        wakeRenderRef.current?.();
      } else if (mouseRef.current.isInteracting) {
        mouseRef.current.targetX = -1000;
        mouseRef.current.targetY = -1000;
        mouseRef.current.isInteracting = false;
      }
    };

    let unsubscribeScroll: (() => void) | null = null;
    if (interactive && !staticMotion) {
      window.addEventListener('pointermove', handleWindowPointerMove, { passive: true });
      unsubscribeScroll = subscribeScroll(updateBounds);
    }

    if (staticMotion) {
      renderFrame();
      wakeRenderRef.current = null;
    } else {
      // Paint initial frame immediately and subscribe to shared visibility-gated rAF scheduler
      renderFrame();
      frameHandle = subscribeFrame(`ascii-dither-${mode}`, (dtMs) => renderFrame(dtMs), {
        element: containerRef.current,
        active: true,
      });
      wakeRenderRef.current = () => frameHandle?.wake();
    }

    return () => {
      renderFrameRef = null;
      wakeRenderRef.current = null;
      if (interactive && !staticMotion) {
        window.removeEventListener('pointermove', handleWindowPointerMove);
        unsubscribeScroll?.();
      }
      frameHandle?.unsubscribe();
      resizeObserver.disconnect();
    };
  }, [mode, density, opacity, interactive, staticMotion]);

  // Pointer event handlers with smooth tracking
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    mouseRef.current.targetX = x;
    mouseRef.current.targetY = y;
    mouseRef.current.x = x;
    mouseRef.current.y = y;
    mouseRef.current.isInteracting = true;
    wakeRenderRef.current?.();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    mouseRef.current.targetX = e.clientX - rect.left;
    mouseRef.current.targetY = e.clientY - rect.top;
    mouseRef.current.isInteracting = true;
    wakeRenderRef.current?.();
  };

  const handlePointerLeave = () => {
    mouseRef.current.targetX = -1000;
    mouseRef.current.targetY = -1000;
    mouseRef.current.isInteracting = false;
    wakeRenderRef.current?.();
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={interactive ? handlePointerDown : undefined}
      onPointerMove={interactive ? handlePointerMove : undefined}
      onPointerLeave={interactive ? handlePointerLeave : undefined}
      style={{ contain: 'layout paint style' }}
      className={`relative w-full h-full overflow-hidden select-none pointer-events-auto ${className}`}
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        className="interactive-canvas absolute inset-0 w-full h-full block"
      />
    </div>
  );
};
