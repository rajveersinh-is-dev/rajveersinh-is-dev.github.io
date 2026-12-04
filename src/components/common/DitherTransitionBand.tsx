import React from 'react';

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function buildBayerMaskUri(inverted: boolean): string {
  const bands = 7;
  const pixelSize = 4;
  let rects = '';

  for (let bandIdx = 0; bandIdx < bands; bandIdx++) {
    const y = bandIdx * pixelSize;
    const threshold = inverted
      ? Math.floor(((bands - bandIdx) / bands) * 16)
      : Math.floor(((bandIdx + 1) / bands) * 16);

    for (let r = 0; r < pixelSize; r++) {
      for (let c = 0; c < BAYER_4X4[r].length; c++) {
        if (BAYER_4X4[r][c] < threshold) {
          const opacity = (0.35 + (bandIdx / bands) * 0.45).toFixed(2);
          rects += `<rect x="${c * pixelSize}" y="${y + r}" width="${pixelSize}" height="${pixelSize}" fill="#000" fill-opacity="${opacity}"/>`;
        }
      }
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="28" viewBox="0 0 16 28">${rects}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const MASK_NORMAL = buildBayerMaskUri(false);
const MASK_INVERTED = buildBayerMaskUri(true);

/**
 * 28px-tall procedural transition band between sections using a cached
 * 16x28 4x4 Bayer matrix CSS mask instead of duplicate stretched inline SVG trees.
 */
export const DitherTransitionBand: React.FC<{ className?: string; inverted?: boolean }> = ({
  className = '',
  inverted = false,
}) => {
  const maskUrl = inverted ? MASK_INVERTED : MASK_NORMAL;

  return (
    <div
      className={`scroll-dither-band w-full h-7 overflow-hidden pointer-events-none select-none relative z-10 bg-paper-border-subtle ${className}`}
      style={{
        contain: 'strict',
        maskImage: maskUrl,
        WebkitMaskImage: maskUrl,
        maskRepeat: 'repeat-x',
        WebkitMaskRepeat: 'repeat-x',
        maskSize: '16px 28px',
        WebkitMaskSize: '16px 28px',
      }}
      aria-hidden="true"
    />
  );
};
