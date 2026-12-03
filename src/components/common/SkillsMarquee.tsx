import React, { useMemo } from 'react';
import { skillsData } from '../../data';
import { usePreferences } from '../../context';

/**
 * Slow, pausable-on-hover infinite marquee of technologies drawn from src/data/skills.ts
 * with smooth edge-fade masks. Renders as a static wrapped grid in Calm mode or reduced motion.
 */
export const SkillsMarquee: React.FC = () => {
  const { calmMode } = usePreferences();

  const items = useMemo(() => {
    const out: { name: string; category: string }[] = [];
    const seen = new Set<string>();
    skillsData.forEach((cat) => {
      cat.skills.forEach((skill) => {
        if (!seen.has(skill.name)) {
          seen.add(skill.name);
          out.push({ name: skill.name, category: cat.categoryName });
        }
      });
    });
    return out;
  }, []);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const isStatic = calmMode || prefersReducedMotion;

  return (
    <div
      aria-label="Technical repertoire marquee"
      className="py-6 border-t border-paper-border-subtle bg-paper-bg-base overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-3 flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.18em] text-ink-muted">
        <span>Methodological Index • {items.length} Formal &amp; Systems Toolchains</span>
        <span className="hidden sm:inline text-ink-dim">
          {isStatic ? 'Static Index' : 'Hover to pause'}
        </span>
      </div>

      {isStatic ? (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap gap-2">
          {items.map((item) => (
            <span
              key={item.name}
              className="px-2.5 py-1 rounded-xs border border-paper-border-subtle bg-paper-bg-subtle text-[11px] font-mono text-ink-secondary"
            >
              {item.name}
            </span>
          ))}
        </div>
      ) : (
        <div
          className="relative w-full overflow-hidden group"
          style={{
            maskImage: 'linear-gradient(to right, transparent, black 8%, black 92%, transparent)',
            WebkitMaskImage:
              'linear-gradient(to right, transparent, black 8%, black 92%, transparent)',
          }}
        >
          <div className="flex w-max animate-marquee group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused]">
            {[0, 1].map((dupIdx) => (
              <div
                key={dupIdx}
                aria-hidden={dupIdx === 1}
                className="flex items-center gap-3 pr-3 shrink-0"
              >
                {items.map((item) => (
                  <span
                    key={`${dupIdx}-${item.name}`}
                    className="px-3 py-1.5 rounded-xs border border-paper-border-subtle bg-paper-bg-subtle text-xs font-mono text-ink-secondary whitespace-nowrap hover:border-academic-amber hover:text-ink-primary transition-colors"
                  >
                    <span className="text-academic-amber mr-1.5">·</span>
                    {item.name}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
