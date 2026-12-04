import React, { useMemo } from 'react';
import { usePreferences } from '../../context';

let cachedGrainDataUri: string | null = null;

function getGrainBitmapUri(): string | null {
  if (cachedGrainDataUri) return cachedGrainDataUri;
  if (typeof document === 'undefined') return null;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '')) return null;

  try {
    const size = 96;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const img = ctx.createImageData(size, size);
    const data = img.data;
    // Deterministic lightweight PRNG (xorshift32) for static monochromatic film grain
    let seed = 0x9e3779b9;
    for (let i = 0; i < data.length; i += 4) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      const v = seed & 0xff;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 230;
    }
    ctx.putImageData(img, 0, 0);
    cachedGrainDataUri = canvas.toDataURL('image/png');
    return cachedGrainDataUri;
  } catch {
    return null;
  }
}

/**
 * Tiny pre-rendered noise bitmap tile (~3% opacity, GPU-friendly static PNG).
 * Avoids SVG feTurbulence filter overhead during fast scrolling; zero external requests.
 * Disabled in Paper theme, Calm mode, and prefers-reduced-motion.
 */
export const FilmGrainOverlay: React.FC = () => {
  const { theme, calmMode } = usePreferences();

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const grainUrl = useMemo(() => {
    if (calmMode || prefersReducedMotion || theme === 'paper') return null;
    return getGrainBitmapUri();
  }, [calmMode, prefersReducedMotion, theme]);

  if (calmMode || prefersReducedMotion || theme === 'paper') {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      data-testid="film-grain-overlay"
      className="fixed inset-0 z-30 pointer-events-none select-none"
      style={{
        opacity: 0.03,
        contain: 'strict',
        transform: 'translateZ(0)',
        backgroundImage: grainUrl ? `url("${grainUrl}")` : undefined,
        backgroundRepeat: 'repeat',
        backgroundSize: '96px 96px',
      }}
    />
  );
};
