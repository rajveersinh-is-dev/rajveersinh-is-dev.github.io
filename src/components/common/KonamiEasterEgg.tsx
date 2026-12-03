import React, { useEffect, useRef, useState } from 'react';
import { subscribeFrame } from '../../utils/rafScheduler';
import { showToast } from '../../utils/toast';
import { usePreferences } from '../../context';

const KONAMI_SEQUENCE = [
  'arrowup',
  'arrowup',
  'arrowdown',
  'arrowdown',
  'arrowleft',
  'arrowright',
  'arrowleft',
  'arrowright',
  'b',
  'a',
];

const SYMBOLS = ['∀', '∂', '∑', '∇', '∫', 'λ', 'φ', 'π', '∞', '⊢', '⊕', 'ℝ'];

/**
 * Konami-code easter egg (↑↑↓↓←→←→BA).
 * Triggers a one-time 4-second inverted canvas + mathematical symbol rain effect, then a toast.
 */
export const KonamiEasterEgg: React.FC = () => {
  const { calmMode, playClick } = usePreferences();
  const [active, setActive] = useState(false);
  const progressRef = useRef(0);
  const triggeredRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (triggeredRef.current) return;
      const key = e.key.toLowerCase();
      if (key === KONAMI_SEQUENCE[progressRef.current]) {
        progressRef.current += 1;
        if (progressRef.current === KONAMI_SEQUENCE.length) {
          progressRef.current = 0;
          triggeredRef.current = true;
          playClick(1120);

          const isReduced =
            calmMode ||
            Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

          if (isReduced) {
            showToast('Konami invariant unlocked: +10 rigor to all proofs.');
            return;
          }

          setActive(true);
          document.documentElement.classList.add('konami-inverted');
        }
      } else {
        progressRef.current = key === KONAMI_SEQUENCE[0] ? 1 : 0;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [calmMode, playClick]);

  useEffect(() => {
    if (!active) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const w = window.innerWidth || 1200;
    const h = window.innerHeight || 800;

    if (canvas) {
      canvas.width = w;
      canvas.height = h;
    }

    const colWidth = 28;
    const cols = Math.max(12, Math.floor(w / colWidth));
    const drops = Array.from({ length: cols }, () => Math.random() * -h);
    const speeds = Array.from({ length: cols }, () => 180 + Math.random() * 240);

    const handle = subscribeFrame('konami-symbol-rain', (dtMs) => {
      if (!ctx || !canvas) return false;
      const dt = Math.min(0.05, dtMs / 1000);
      ctx.fillStyle = 'rgba(18, 17, 16, 0.18)';
      ctx.fillRect(0, 0, w, h);

      ctx.font = 'bold 16px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillStyle = '#f59e0b';

      for (let i = 0; i < cols; i++) {
        drops[i] += speeds[i] * dt;
        if (drops[i] > h + 20) {
          drops[i] = -20;
        }
        const sym = SYMBOLS[(i + Math.floor(drops[i] / 24)) % SYMBOLS.length];
        ctx.fillText(sym, i * colWidth + 6, drops[i]);
      }
      return true;
    });

    const timeout = window.setTimeout(() => {
      handle.unsubscribe();
      document.documentElement.classList.remove('konami-inverted');
      setActive(false);
      showToast('Konami invariant unlocked: +10 rigor to all proofs.');
    }, 4000);

    return () => {
      window.clearTimeout(timeout);
      handle.unsubscribe();
      document.documentElement.classList.remove('konami-inverted');
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="konami-rain-canvas"
      className="fixed inset-0 z-[65] pointer-events-none"
    />
  );
};
