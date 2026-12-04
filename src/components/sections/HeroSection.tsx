import React, { useState, useEffect, useRef, useCallback } from 'react';
import { profileData } from '../../data';
import { AsciiDitherCanvas } from '../visuals/AsciiDitherCanvas';
import { HeroFocalCanvas } from '../visuals/HeroFocalCanvas';
import { HeroTelemetryTicker } from '../common/HeroTelemetryTicker';
import { MaskedReveal } from '../common/MaskedReveal';
import { MagneticButton } from '../common/MagneticButton';
import { NewtonAppleFBD } from '../common/NewtonAppleFBD';
import { usePreferences } from '../../context';
import { subscribeFrame, type FrameHandle } from '../../utils/rafScheduler';
import { FileDown, ArrowDown } from 'lucide-react';

interface LetterSpringState {
  y: number;
  vy: number;
  s: number;
  vs: number;
  cx: number;
  cy: number;
  row: 1 | 2;
}

export const HeroSection: React.FC = () => {
  const { visualEffectsEnabled, calmMode, playClick, playLetterClick, theme } = usePreferences();

  // Mathematical reflection: "Rajveersin(h)" incorporating the hyperbolic sine function sinh(x)
  const FIRST_NAME_LETTERS = ['R', 'A', 'J', 'V', 'E', 'E', 'R', 'S', 'I', 'N', '(', 'h', ')'];
  const SECOND_NAME_VISHAL = 'VISHAL';
  const SECOND_NAME_PARDESHI = 'PARDESHI';

  // Pre-highlight (h) reflecting the hyperbolic sine reflection
  const [orangeLetters, setOrangeLetters] = useState<Set<string>>(
    () => new Set(['first-10', 'first-11', 'first-12'])
  );
  const [showNewtonApple, setShowNewtonApple] = useState<boolean>(false);

  // Easter egg: tracking rapid clicks on the letter 'A' in rAjveersin(h)
  const aClicksRef = useRef<number>(0);
  const aLastClickRef = useRef<number>(0);

  // Spring proximity wave across hero headline glyphs
  const row1Ref = useRef<HTMLSpanElement | null>(null);
  const row2Ref = useRef<HTMLSpanElement | null>(null);
  const letterNodesRef = useRef<Record<string, HTMLSpanElement | null>>({});
  const springsRef = useRef<Record<string, LetterSpringState>>({});
  const activeRowRef = useRef<1 | 2 | null>(null);
  const pointerPosRef = useRef<{ x: number; y: number }>({ x: -9999, y: -9999 });
  const frameHandleRef = useRef<FrameHandle | null>(null);

  useEffect(() => {
    const handleDrop = () => setShowNewtonApple(true);
    window.addEventListener('rvp:drop-apple', handleDrop);
    return () => window.removeEventListener('rvp:drop-apple', handleDrop);
  }, []);

  const toggleLetterOrange = useCallback((id: string, index: number, char: string) => {
    // Check for Easter egg trigger on letter 'A' (index 1 of first name)
    if (id === 'first-1' && char === 'A') {
      const now = Date.now();
      if (now - aLastClickRef.current < 2500) {
        aClicksRef.current += 1;
      } else {
        aClicksRef.current = 1;
      }
      aLastClickRef.current = now;

      if (aClicksRef.current >= 3) {
        aClicksRef.current = 0;
        setShowNewtonApple(true);
      }
    }

    setOrangeLetters((prev) => {
      const next = new Set(prev);
      const willBeOrange = !next.has(id);
      if (willBeOrange) {
        next.add(id);
      } else {
        next.delete(id);
      }
      playLetterClick?.(index, willBeOrange);
      return next;
    });
  }, [playLetterClick]);

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const listener = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);

  const motionDisabled = calmMode || prefersReducedMotion;

  const measureRowCenters = useCallback((row: 1 | 2) => {
    const container = row === 1 ? row1Ref.current : row2Ref.current;
    if (!container) return;
    const nodes = container.querySelectorAll<HTMLSpanElement>('.hero-letter');
    nodes.forEach((el) => {
      const id = el.dataset.letterId;
      if (!id) return;
      letterNodesRef.current[id] = el;
      const rect = el.getBoundingClientRect();
      const existing = springsRef.current[id];
      if (existing) {
        existing.cx = rect.left + rect.width / 2;
        existing.cy = rect.top + rect.height / 2;
        existing.row = row;
      } else {
        springsRef.current[id] = {
          y: 0,
          vy: 0,
          s: 1,
          vs: 0,
          cx: rect.left + rect.width / 2,
          cy: rect.top + rect.height / 2,
          row,
        };
      }
    });
  }, []);

  const setRowSpringActive = useCallback((row: 1 | 2 | null) => {
    if (row1Ref.current) {
      if (row === 1) row1Ref.current.setAttribute('data-spring-active', 'true');
      else row1Ref.current.removeAttribute('data-spring-active');
    }
    if (row2Ref.current) {
      if (row === 2) row2Ref.current.setAttribute('data-spring-active', 'true');
      else row2Ref.current.removeAttribute('data-spring-active');
    }
  }, []);

  useEffect(() => {
    if (motionDisabled) {
      activeRowRef.current = null;
      setRowSpringActive(null);
      for (const [id, st] of Object.entries(springsRef.current)) {
        st.y = 0;
        st.vy = 0;
        st.s = 1;
        st.vs = 0;
        const el = letterNodesRef.current[id];
        if (el) {
          el.style.transform = '';
          el.style.zIndex = '';
        }
      }
      return;
    }

    const stiffness = 420;
    const damping = 28;

    const handle = subscribeFrame(
      'hero-letters',
      (dtMs) => {
        const dt = Math.min(0.032, Math.max(0.004, dtMs / 1000));
        const activeRow = activeRowRef.current;
        const px = pointerPosRef.current.x;
        const py = pointerPosRef.current.y;
        let anyMoving = false;

        for (const [id, st] of Object.entries(springsRef.current)) {
          const el = letterNodesRef.current[id];
          if (!el) continue;

          let targetY = 0;
          let targetS = 1;

          if (activeRow === st.row && px > -9000) {
            const dx = px - st.cx;
            const dy = (py - st.cy) * 0.35;
            const d2 = dx * dx + dy * dy;
            const sigma = st.row === 1 ? 46 : 36;
            const influence = Math.exp(-d2 / (2 * sigma * sigma));
            if (influence > 0.015) {
              targetY = influence * (st.row === 1 ? 15 : 10);
              targetS = 1 + influence * (st.row === 1 ? 0.28 : 0.22);
            }
          }

          const ay = (targetY - st.y) * stiffness - st.vy * damping;
          const as = (targetS - st.s) * stiffness - st.vs * damping;
          st.vy += ay * dt;
          st.vs += as * dt;
          st.y += st.vy * dt;
          st.s += st.vs * dt;

          const settled =
            Math.abs(targetY - st.y) < 0.08 &&
            Math.abs(st.vy) < 0.4 &&
            Math.abs(targetS - st.s) < 0.002 &&
            Math.abs(st.vs) < 0.01;

          if (settled) {
            st.y = targetY;
            st.vy = 0;
            st.s = targetS;
            st.vs = 0;
          } else {
            anyMoving = true;
          }

          if (activeRow === null && !anyMoving && st.y === 0 && Math.abs(st.s - 1) < 0.001) {
            el.style.transform = '';
            el.style.zIndex = '';
          } else {
            el.style.transform = `translate3d(0, ${(-st.y).toFixed(2)}px, 0) scale(${st.s.toFixed(4)})`;
            el.style.zIndex = st.y > 7 ? '30' : st.y > 2 ? '20' : st.y > 0.4 ? '10' : '';
          }
        }

        if (!anyMoving && activeRow === null) {
          setRowSpringActive(null);
        }

        return anyMoving;
      },
      { active: false }
    );

    frameHandleRef.current = handle;

    const onResize = () => {
      if (activeRowRef.current !== null) {
        measureRowCenters(activeRowRef.current);
      }
    };
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      window.removeEventListener('resize', onResize);
      handle.unsubscribe();
      frameHandleRef.current = null;
    };
  }, [motionDisabled, measureRowCenters, setRowSpringActive]);

  const handleWordPointerEnter = useCallback(
    (row: 1 | 2) => (e: React.PointerEvent<HTMLSpanElement>) => {
      if (motionDisabled || e.pointerType === 'touch') return;
      activeRowRef.current = row;
      pointerPosRef.current = { x: e.clientX, y: e.clientY };
      setRowSpringActive(row);
      measureRowCenters(row);
      frameHandleRef.current?.wake();
    },
    [motionDisabled, measureRowCenters, setRowSpringActive]
  );

  const handleWordPointerMove = useCallback(
    (row: 1 | 2) => (e: React.PointerEvent<HTMLSpanElement>) => {
      if (motionDisabled || e.pointerType === 'touch') return;
      if (activeRowRef.current !== row) {
        activeRowRef.current = row;
        setRowSpringActive(row);
        measureRowCenters(row);
      }
      pointerPosRef.current = { x: e.clientX, y: e.clientY };
      frameHandleRef.current?.wake();
    },
    [motionDisabled, measureRowCenters, setRowSpringActive]
  );

  const handleWordPointerLeave = useCallback(() => {
    activeRowRef.current = null;
    pointerPosRef.current = { x: -9999, y: -9999 };
    frameHandleRef.current?.wake();
  }, []);

  return (
    <section
      id="hero"
      className="relative min-h-screen flex flex-col justify-between pt-24 sm:pt-28 pb-12 px-4 sm:px-6 lg:px-12 overflow-hidden bg-paper-bg-base"
    >
      {/* ASCII Dither Canvas Backdrop with Fluid Trails */}
      <div className="scroll-parallax-hero absolute inset-0 z-0 pointer-events-auto">
        <AsciiDitherCanvas
          mode="hidden-structures"
          density="normal"
          opacity={visualEffectsEnabled ? 0.88 : 0.28}
          interactive={visualEffectsEnabled}
        />
      </div>

      {/* Foreground Content */}
      <div className="relative z-10 max-w-6xl mx-auto w-full flex-1 flex flex-col justify-between py-6 pointer-events-none">
        {/* TOP-LEFT MONOSPACE STRIP & EDITORIAL TELEMETRY TICKER */}
        <div
          className={`pt-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
            prefersReducedMotion ? '' : 'animate-fade-in'
          }`}
          style={prefersReducedMotion ? undefined : { animationDelay: '0ms' }}
        >
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-ink-muted">
            <span className="font-bold tracking-wider uppercase text-ink-primary">RVP</span>
            <span>•</span>
            <span>{profileData.professionalIdentity}</span>
            <span>•</span>
            <span>Pune, India</span>
            <span>•</span>
            <span>Age {profileData.age}</span>
          </div>

          {/* Real-time editorial telemetry ticker */}
          <div className="pointer-events-auto">
            <HeroTelemetryTicker />
          </div>
        </div>

        {/* CENTER TYPOGRAPHIC ANCHOR + HERO FOCAL VISUAL */}
        <div
          className={`my-auto py-8 sm:py-12 relative ${
            prefersReducedMotion ? '' : 'animate-fade-in'
          }`}
          style={prefersReducedMotion ? undefined : { animationDelay: '150ms' }}
        >
          {/* Ambient Drifting Proof Fragment & SSA Stream */}
          <div
            aria-hidden="true"
            className="absolute -top-4 sm:-top-8 right-2 sm:right-6 pointer-events-none select-none text-[10px] sm:text-xs font-mono text-ink-dim/15 dark:text-ink-dim/20 space-y-1 hidden sm:block animate-pulse text-right"
            style={{ animationDuration: '7s' }}
          >
            <div>∀ n : ℕ, fib(n) ≥ φⁿ⁻²</div>
            <div>∂² = 0 ⊢ H*(K, ∂)</div>
            <div>L(λ*) = max_λ &#123; min_x L(x, λ) &#125;</div>
            <div>SSA[L₁: φ(v₀, v₁)] ⇓ codegen</div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-8 space-y-4">
              <div className="space-y-1 pointer-events-auto select-none">
                <h1
                  aria-label="Rajveersinh Vishal Pardeshi"
                  className="font-display tracking-tight text-ink-primary"
                >
                  <span className="sr-only">Rajveersinh Vishal Pardeshi</span>
                  <div aria-hidden="true">
                    <MaskedReveal delayMs={100} className="overflow-visible" innerClassName="pt-4 pb-1">
                      <span
                        ref={row1Ref}
                        onPointerEnter={handleWordPointerEnter(1)}
                        onPointerMove={handleWordPointerMove(1)}
                        onPointerLeave={handleWordPointerLeave}
                        className="hero-word font-display block text-[clamp(2.15rem,7.2vw,4.95rem)] lg:text-[clamp(2.75rem,5.2vw,5.2rem)] whitespace-nowrap font-extrabold leading-[0.88] tracking-[-0.015em]"
                      >
                    {FIRST_NAME_LETTERS.map((char, i) => {
                      const id = `first-${i}`;
                      const isOrange = orangeLetters.has(id);
                      const isHyperbolic = char === '(' || char === 'h' || char === ')';
                      const isHighlighted = isOrange || isHyperbolic;
                      const isA = id === 'first-1' && char === 'A';
                      return (
                        <span
                          key={id}
                          data-letter-id={id}
                          onClick={() => toggleLetterOrange(id, i, char)}
                          className={`hero-letter inline-block cursor-pointer select-none transition-[transform,color] duration-300 ease-[cubic-bezier(0.22,1.56,0.36,1)] origin-bottom hover:-translate-y-2.5 hover:scale-125 hover:z-30 relative active:scale-95 ${
                            isHighlighted
                              ? `text-orange-500 dark:text-[#ff6600] font-extrabold ${isHyperbolic ? 'font-display italic' : ''}`
                              : 'text-ink-primary hover:text-ink-primary'
                          }`}
                          style={{
                            textShadow: isHighlighted
                              ? theme === 'paper'
                                ? '0 0 14px rgba(234, 88, 12, 0.45)'
                                : '0 0 22px rgba(255, 102, 0, 0.85), 0 0 40px rgba(255, 102, 0, 0.45)'
                              : undefined,
                          }}
                          title={
                            isA
                              ? 'Click to illuminate "A" orange (Easter egg: click 3x for Newton\'s apple)'
                              : isHyperbolic
                              ? 'Hyperbolic sine reflection: sinh(x) = (eˣ - e⁻ˣ)/2'
                              : `Click to illuminate "${char}" orange`
                          }
                        >
                          {char}
                        </span>
                      );
                    })}
                  </span>
                </MaskedReveal>

                <MaskedReveal delayMs={200} className="overflow-visible" innerClassName="pt-2 pb-1">
                  <span
                    ref={row2Ref}
                    onPointerEnter={handleWordPointerEnter(2)}
                    onPointerMove={handleWordPointerMove(2)}
                    onPointerLeave={handleWordPointerLeave}
                    className="hero-word font-display block text-[clamp(1.35rem,3.8vw,2.85rem)] font-bold text-ink-secondary sm:translate-x-8 md:translate-x-12 mt-2 sm:mt-3 tracking-[0.12em]"
                  >
                    {[
                      { word: SECOND_NAME_VISHAL, prefix: 'second-v', offset: 13 },
                      { word: SECOND_NAME_PARDESHI, prefix: 'second-p', offset: 19 },
                    ].map(({ word, prefix, offset }, wordIdx) => (
                      <React.Fragment key={prefix}>
                        {wordIdx > 0 && (
                          <span className="inline-block w-[0.28em] sm:w-[0.35em] select-none">&nbsp;</span>
                        )}
                        {word.split('').map((char, i) => {
                          const id = `${prefix}-${i}`;
                          const isOrange = orangeLetters.has(id);
                          return (
                            <span
                              key={id}
                              data-letter-id={id}
                              onClick={() => toggleLetterOrange(id, offset + i, char)}
                              className={`hero-letter hero-letter--sub inline-block cursor-pointer select-none transition-[transform,color] duration-300 ease-[cubic-bezier(0.22,1.56,0.36,1)] origin-bottom hover:-translate-y-2 hover:scale-125 hover:z-30 relative active:scale-95 ${
                                isOrange
                                  ? 'text-orange-500 dark:text-[#ff6600] font-extrabold'
                                  : 'text-ink-secondary hover:text-ink-primary'
                              }`}
                              style={{
                                textShadow: isOrange
                                  ? theme === 'paper'
                                    ? '0 0 10px rgba(234, 88, 12, 0.4)'
                                    : '0 0 16px rgba(255, 102, 0, 0.75)'
                                  : undefined,
                              }}
                              title={`Click to illuminate "${char}" orange`}
                            >
                              {char}
                            </span>
                          );
                        })}
                      </React.Fragment>
                    ))}
                  </span>
                </MaskedReveal>
              </div>
            </h1>
          </div>

          {/* Restrained Italic Tagline */}
          <div className="pt-2">
            <MaskedReveal delayMs={300}>
              <p className="font-serif italic text-lg sm:text-2xl text-academic-amber font-normal">
                "{profileData.tagline}"
              </p>
            </MaskedReveal>
          </div>

              {/* Lower Human Voice Introduction (max-width 480px) */}
              <div className="pt-4 max-w-[500px]">
                <MaskedReveal delayMs={400}>
                  <p className="font-serif text-sm sm:text-base text-ink-secondary leading-relaxed">
                    I study mathematical structures from first principles, algorithm engineering, mechanized proof verification, and combinatorial systems. Currently developing treatises on persistent homology on temporal hypergraphs, Lagrangian dual relaxation for constrained routing, and verified SSA supercompilation. Driven by <em>"{profileData.targetImpression}"</em>
                  </p>
                </MaskedReveal>
              </div>
            </div>

            {/* Right-side (Desktop) / Below (Mobile) Bayer-Dithered Hero Focal Visual */}
            <div className="lg:col-span-4 flex justify-center lg:justify-end pointer-events-auto">
              <HeroFocalCanvas />
            </div>
          </div>
        </div>

        {/* BOTTOM NAVIGATION & CV DOWNLOAD */}
        <div
          className={`pt-6 border-t border-paper-border-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pointer-events-auto ${
            prefersReducedMotion ? '' : 'animate-fade-in'
          }`}
          style={prefersReducedMotion ? undefined : { animationDelay: '300ms' }}
        >
          {/* Research links — plain text with arrow morph */}
          <div className="flex flex-wrap items-center gap-6 text-xs sm:text-sm font-mono text-ink-primary">
            <MagneticButton>
              <a
                href="#research-interests"
                onClick={() => playClick(800)}
                className="hover:text-academic-amber transition-colors flex items-center space-x-1.5 group cursor-pointer"
              >
                <span>View Research</span>
                <span className="inline-block transition-transform duration-200 group-hover:translate-x-1 text-ink-muted group-hover:text-academic-amber font-serif">⟶</span>
              </a>
            </MagneticButton>
            <MagneticButton>
              <a
                href="#projects"
                onClick={() => playClick(820)}
                className="hover:text-academic-amber transition-colors flex items-center space-x-1.5 group cursor-pointer"
              >
                <span>Projects</span>
                <span className="inline-block transition-transform duration-200 group-hover:translate-x-1 text-ink-muted group-hover:text-academic-amber font-serif">⟶</span>
              </a>
            </MagneticButton>
            <MagneticButton>
              <a
                href="#preprints"
                onClick={() => playClick(840)}
                className="hover:text-academic-amber transition-colors flex items-center space-x-1.5 group cursor-pointer"
              >
                <span>Preprints</span>
                <span className="inline-block transition-transform duration-200 group-hover:translate-x-1 text-ink-muted group-hover:text-academic-amber font-serif">⟶</span>
              </a>
            </MagneticButton>
          </div>

          {/* Bottom-right CV download — ghost/outline only, small */}
          <div className="flex items-center space-x-4">
            <MagneticButton>
              <a
                href="./Rajveersinh_Vishal_Pardeshi_CV.pdf"
                download="Rajveersinh_Vishal_Pardeshi_CV.pdf"
                onClick={(e) => {
                  playClick(900);
                  e.preventDefault();
                  void import('../../utils/generatePdfCv')
                    .then((m) => m.downloadPdfCv())
                    .catch(() => {});
                }}
                className="px-3 py-1.5 rounded-xs border border-paper-border-strong hover:border-academic-amber text-ink-secondary hover:text-ink-primary font-mono text-xs transition-colors flex items-center space-x-1.5 cursor-pointer shadow-xs"
                title="Download locally compiled Curriculum Vitae vector PDF"
              >
                <FileDown className="w-3.5 h-3.5 text-ink-muted" />
                <span>Download CV (PDF)</span>
              </a>
            </MagneticButton>

            {/* Subtle scroll link to § 1 */}
            <a
              href="#about"
              onClick={() => playClick(700)}
              aria-label="Scroll down to About section"
              className="p-1.5 rounded-xs text-ink-muted hover:text-ink-primary transition-colors hidden md:inline-flex cursor-pointer"
            >
              <ArrowDown className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>

      {/* Newton's Apple Free Body Diagram Easter Egg */}
      {showNewtonApple && (
        <NewtonAppleFBD onDismiss={() => setShowNewtonApple(false)} />
      )}
    </section>
  );
};
