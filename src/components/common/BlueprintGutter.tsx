import React, { useState, useEffect, useRef } from 'react';
import {
  computeNeedleProgress,
  getMeasuredSections,
} from '../../utils/vernierRail';
import { scheduleOnce, subscribeScroll } from '../../utils/rafScheduler';

interface BlueprintGutterProps {
  side: 'left' | 'right';
}

/**
 * Desktop Margin Vernier Rails:
 * Fixed gutters on left and right margins displaying vertical pixel coordinates,
 * section landmark ticks (0000 ──┤ TOP ... § 12), and a dynamic real-time
 * vernier needle tracking scroll position without clipping or overflowing.
 */
export const BlueprintGutter: React.FC<BlueprintGutterProps> = ({ side }) => {
  const [ticks, setTicks] = useState(() => getMeasuredSections());
  const [activeSectionId, setActiveSectionId] = useState('hero');
  const activeSectionIdRef = useRef('hero');
  const needleRef = useRef<HTMLDivElement | null>(null);
  const badgeTextRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    let cachedDocHeight = 0;
    let cachedWinHeight = 0;
    let maxScroll = 1;
    let cachedTicks = getMeasuredSections();

    const measureLayout = (force = false) => {
      if (typeof window === 'undefined' || typeof document === 'undefined') return;

      const docHeight = Math.max(
        document.documentElement?.scrollHeight || 0,
        document.body?.scrollHeight || 0,
        document.documentElement?.offsetHeight || 0,
        document.body?.offsetHeight || 0,
        1
      );
      const winHeight = window.innerHeight || document.documentElement?.clientHeight || 1;
      if (!force && docHeight === cachedDocHeight && winHeight === cachedWinHeight) {
        return;
      }
      cachedDocHeight = docHeight;
      cachedWinHeight = winHeight;
      maxScroll = Math.max(1, docHeight - winHeight);

      cachedTicks = getMeasuredSections();
      setTicks(cachedTicks);
    };

    const updateScrollMetrics = () => {
      if (typeof window === 'undefined') return;

      const y = Math.max(0, window.scrollY || window.pageYOffset || 0);
      const progress = computeNeedleProgress(y, maxScroll, cachedTicks);
      const pct = progress * 100;

      if (needleRef.current) {
        needleRef.current.style.top = `${pct}%`;
        needleRef.current.style.transform = `translateY(-${pct}%)`;
      }

      if (badgeTextRef.current) {
        const padded = String(Math.floor(y)).padStart(4, '0');
        badgeTextRef.current.textContent =
          side === 'left' ? `${padded}px──┤` : `├──${padded}px`;
      }

      // Determine active section landmark
      const winHeight = window.innerHeight || 800;
      const scrollPosition = y + Math.min(200, winHeight * 0.25);
      let activeId = cachedTicks[0]?.id || 'hero';
      for (const tick of cachedTicks) {
        if (tick.px <= scrollPosition) {
          activeId = tick.id;
        }
      }
      if (activeId !== activeSectionIdRef.current) {
        activeSectionIdRef.current = activeId;
        setActiveSectionId(activeId);
      }
    };

    const handleResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        measureLayout(true);
        updateScrollMetrics();
      }, 100);
    };

    const handleBodyResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        measureLayout(false);
        updateScrollMetrics();
      }, 220);
    };

    // Defer initial calculation via shared scheduler
    const cancelInit = scheduleOnce(() => {
      measureLayout(true);
      updateScrollMetrics();
    });

    const unsubscribeScroll = subscribeScroll(updateScrollMetrics);
    window.addEventListener('resize', handleResize, { passive: true });

    // Observe body mutations/resizes (dynamic content, font load, accordions)
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && document.body) {
      resizeObserver = new ResizeObserver(handleBodyResize);
      resizeObserver.observe(document.body);
    }

    return () => {
      unsubscribeScroll();
      window.removeEventListener('resize', handleResize);
      cancelInit();
      if (resizeTimer) clearTimeout(resizeTimer);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
    };
  }, [side]);

  const activeLabel = ticks.find((t) => t.id === activeSectionId)?.label || 'TOP';
  const totalSections = String(Math.max(1, ticks.length - 1)).padStart(2, '0');
  const sectionCounter = `${activeLabel === 'TOP' ? '§ 00' : activeLabel} / ${totalSections}`;

  return (
    <aside
      aria-hidden="true"
      data-testid={`blueprint-gutter-${side}`}
      style={{ contain: 'layout style' }}
      className={`hidden xl:flex fixed top-0 bottom-0 z-30 w-5 pointer-events-none select-none flex-col justify-between pt-24 pb-10 font-mono text-[9px] text-ink-dim/40 dark:text-ink-dim/50 ${
        side === 'left' ? 'left-1 items-start' : 'right-1 items-end'
      }`}
    >
      {/* Top Vernier Reticle & Active Section Counter */}
      <div className="flex flex-col gap-0.5 px-0.5 whitespace-nowrap">
        <div className="text-[8px] opacity-40">
          {side === 'left' ? 'RET·T' : 'T·RET'}
        </div>
        <div
          data-testid="blueprint-gutter-section-counter"
          className="text-[7px] text-academic-amber/80 font-bold tracking-tight"
        >
          {sectionCounter}
        </div>
      </div>

      {/* Vernier Rail Track Container */}
      <div className="relative flex-1 w-full my-2">
        {/* Section Landmark Ticks */}
        <div className="flex flex-col justify-between w-full h-full py-1">
          {ticks.map((tick) => {
            const isActive = activeSectionId === tick.id;
            return (
              <div
                key={tick.id}
                data-testid={`blueprint-gutter-tick-${tick.id}`}
                className={`flex items-center space-x-0.5 whitespace-nowrap transition-colors duration-200 ${
                  isActive
                    ? 'text-academic-amber font-bold opacity-100'
                    : 'opacity-40'
                } ${
                  side === 'left'
                    ? 'flex-row'
                    : 'flex-row-reverse space-x-reverse'
                }`}
              >
                <span className="text-[7px] tracking-tighter">
                  {String(tick.px).padStart(4, '0')}
                </span>
                <span>{side === 'left' ? '──┤' : '├──'}</span>
                <span className="text-[7px] text-ink-muted/80">{tick.label}</span>
              </div>
            );
          })}
        </div>

        {/* Dynamic Real-Time Vernier Coordinate Needle / Gauge */}
        <div
          ref={needleRef}
          data-testid="blueprint-gutter-needle"
          style={{
            top: '0%',
            transform: 'translateY(-0%)',
          }}
          className={`absolute z-20 pointer-events-none whitespace-nowrap will-change-[top,transform] ${
            side === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          <div
            data-testid="blueprint-gutter-needle-badge"
            className={`bg-paper-bg-base/95 py-0.5 px-1 rounded-xs border border-academic-amber text-[8px] font-bold tracking-tighter text-academic-amber shadow-xs flex items-center ${
              side === 'left' ? 'text-left' : 'text-right'
            }`}
          >
            <span ref={badgeTextRef}>
              {side === 'left' ? '0000px──┤' : '├──0000px'}
            </span>
          </div>
        </div>
      </div>

      {/* Base Reticle */}
      <div className="text-[8px] opacity-40 px-0.5 whitespace-nowrap">
        {side === 'left' ? 'RET·L' : 'R·RET'}
      </div>
    </aside>
  );
};
