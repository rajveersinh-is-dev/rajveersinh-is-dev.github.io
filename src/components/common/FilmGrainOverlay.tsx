import React from 'react';
import { usePreferences } from '../../context';

const NOISE_TILE_DATA_URI =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96' viewBox='0 0 96 96'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='96' height='96' filter='url(%23n)' opacity='0.9'/%3E%3C/svg%3E";

/**
 * Tiny pre-rendered noise tile (~4% opacity, mix-blend-mode: overlay).
 * Zero external requests; disabled in Paper theme, Calm mode, and prefers-reduced-motion.
 */
export const FilmGrainOverlay: React.FC = () => {
  const { theme, calmMode } = usePreferences();

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  if (calmMode || prefersReducedMotion || theme === 'paper') {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      data-testid="film-grain-overlay"
      className="fixed inset-0 z-30 pointer-events-none select-none"
      style={{
        opacity: 0.028,
        transform: 'translateZ(0)',
        willChange: 'transform',
        backgroundImage: `url("${NOISE_TILE_DATA_URI}")`,
        backgroundRepeat: 'repeat',
        backgroundSize: '96px 96px',
      }}
    />
  );
};
