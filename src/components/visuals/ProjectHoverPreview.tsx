import React, { useEffect, useRef } from 'react';
import type { ProjectEntry } from '../../types/content';
import { ProjectVisualDemo } from './ProjectVisualDemo';
import { subscribeFrame } from '../../utils/rafScheduler';
import { usePreferences } from '../../context';

const CANVAS_DEMO_IDS = new Set([
  'numlang',
  'omni-toolkit',
  'terrain-erosion-engine',
  'umbra',
  'docutrust',
  'adhp-cspp',
  'dual-pruned-decoding',
  'early-warning-complex-systems',
  'certified-dose',
  'sunflower-conjecture-audit',
  'lilium-mathematical-art',
]);

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const DitherFillPreview: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { calmMode } = usePreferences();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 320;
    const h = 96;
    canvas.width = w;
    canvas.height = h;
    let t = 0;

    const draw = () => {
      t += 0.04;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(217, 119, 6, 0.45)';
      const step = 4;
      for (let y = 0; y < h; y += step) {
        const row = (y / step) & 3;
        for (let x = 0; x < w; x += step) {
          const col = (x / step) & 3;
          const v = (Math.sin(x * 0.03 + t) + Math.cos(y * 0.05 - t * 0.8) + 2) / 4;
          if (v > BAYER_4X4[row][col] / 16) {
            ctx.fillRect(x, y, 2, 2);
          }
        }
      }
      return !calmMode;
    };

    draw();
    if (calmMode) return;
    const handle = subscribeFrame('project-hover-dither', draw, { element: canvas });
    return () => handle.unsubscribe();
  }, [calmMode]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="w-full h-24 block rounded-xs opacity-80"
    />
  );
};

interface ProjectCardPreviewProps {
  project: ProjectEntry;
  active: boolean;
}

/**
 * Lightweight desktop hover live preview for project cards.
 * Renders the project's live ProjectVisualDemo canvas where available,
 * or a subtle animated Bayer dither fill otherwise.
 */
export const ProjectCardPreview: React.FC<ProjectCardPreviewProps> = ({ project, active }) => {
  const { calmMode } = usePreferences();
  if (!active || calmMode) return null;

  const isCoarse =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const isReduced =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  if (isCoarse || isReduced) return null;

  const hasDedicatedDemo = CANVAS_DEMO_IDS.has(project.id);

  return (
    <div
      aria-hidden="true"
      className="hidden md:block mt-2 rounded border border-academic-amber/35 bg-paper-bg-base/95 p-2 overflow-hidden animate-modal-reveal pointer-events-none"
    >
      <div className="flex items-center justify-between text-[9px] font-mono text-academic-amber uppercase tracking-wider mb-1">
        <span>Live Preview • {project.category}</span>
        <span>Interactive</span>
      </div>
      {hasDedicatedDemo ? (
        <div className="h-28 overflow-hidden relative rounded-xs border border-paper-border-subtle">
          <div className="origin-top-left scale-[0.52] w-[192%] pointer-events-none">
            <ProjectVisualDemo project={project} />
          </div>
        </div>
      ) : (
        <DitherFillPreview />
      )}
    </div>
  );
};
