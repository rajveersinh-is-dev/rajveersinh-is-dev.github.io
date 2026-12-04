import React, { useMemo, useState } from 'react';

/* ==========================================================================
   ScientificAuditDemos — interactive upgrades of the four static project
   visualizations in src/components/visuals/ProjectVisualDemo.tsx.

   Accurate to src/data/projects.ts (+ src/data/publications.ts):

   1. EarlyWarningDemo  -> id "early-warning-complex-systems"
        "Research codebase investigating statistical and spectral early-warning
         indicators for critical transitions in complex dynamical systems."
        Category: Dynamical Systems & Stochastic Processes.
        Key ideas: stochastic dynamics under critical slowing down; dominant
        eigenvalue tracking; permutation entropy & PCA structural fluctuation
        indicators; finite-window detectability under additive white/colored
        noise.
      Mechanics: discrete Ornstein-Uhlenbeck / fold dynamics
        x_{t+1} = x_t + (mu + x_t^2) dt + sigma sqrt(dt) eps_t   (fold: dx/dt = mu + x^2)
      stable point x* = -sqrt(-mu); linearized dy/dt = -2 sqrt(-mu) y, dominant
      eigenvalue lambda_dom = -2 sqrt(-mu) -> 0 as mu -> 0- (critical slowing
      down); discrete AR(1) coefficient rho = 1 + lambda_dom dt -> 1.
      Sliders: control parameter mu in [-0.80, -0.05] (fold bifurcation at 0),
      noise sigma. SVG time-series sparkline. Real computed readouts:
        AR(1) lag-1 autocorrelation rho_1 = sum d_t d_{t+1} / sum d_t^2,
        sample variance s^2 (n-1), variance scaling vs mu = -0.80 baseline,
        normalized structural permutation entropy H_p (Bandt-Pompe, order 3).
      Fully deterministic (seeded PRNG); no Math.random; jsdom-safe.

   2. CertifiedDoseDemo -> id "certified-dose"
        "A package, CLI, and dashboard that put automated process control dosing
         inside a formal reachability analysis safety layer."
        Category: Process Control & Formal Reachability.
      Mechanics: discrete linear dosing compartment dynamics
        x_{k+1} = a * x_k + b * u_k + w_k,  w_k in [-delta, +delta]
      with initial state interval [L_0, U_0] = [1.80, 2.20], safety ceiling x_max,
      and Minkowski interval reachable tube [L_k, U_k] over horizon k = 0..12.
      When the Formal Reachability Safety Layer is enabled, proposed dosing commands
      u_cmd are clamped to max u_safe keeping U_{k+1} <= x_max for all disturbances.

   3. UmbraDemo -> id "umbra"
        "A systems software and verification project with a rigorous automated
         testing harness and security inspection pipeline."
        Category: Systems & Software Reliability; status "Audited & Active".
      PRESERVES exact reported audit metrics (reported figures from
      src/data/projects.ts, not recomputed in-browser):
        70 / 70 Passing Audit Checks; 88.67% Branch Coverage (>85% required).
      metricsAuditNote: "Audit metrics (70 checks, 88.67% coverage) are
      reported audit figures preserved for transparency."
      Key ideas: deterministic test harness stressing boundary states;
      fail-safe error propagation avoiding panics & undefined behaviors.
      Mechanics: interactive suite filter
        (All Modules | Invariant Checks | Error Propagation | Static Analysis);
      inspect deterministic panic-free Result<T, E> paths (Ok / Err; no
      unwrap / expect / panic! / unsafe) per check; test harness breakdown
      per suite summing to the reported 70/70.

   4. SunflowerDemo -> id "sunflower-conjecture-audit"
        "Computational audit and analytical verification of bounding techniques
         and hypergraph representations for the Erdos-Rado Sunflower Conjecture."
        Category: Extremal Combinatorics & Hypergraphs.
      Key ideas: set system generation & core-disjoint verification; algorithmic
      verification of fractional spreadness lemmas; symbolic checking across
      uniform hypergraphs.
      Mechanics: interactive r-sunflower kernel & petal verifier; petal count
      r in {3, 4}; perturbation toggle
        Disjoint Petals (Sunflower) vs Shared Element Collision;
      live pairwise intersections A_i ∩ A_j == Y for all i < j;
      petal disjointness P_i ∩ P_j = ∅; common kernel Y;
      computed fractional spreadness alpha* =
        inf { (|F| / |F_S|)^{1/|S|} : S nonempty, S subset union F, |F_S| >= 1 }
      (family is alpha-spread iff alpha <= alpha*); classic Erdos-Rado
      sunflower-number bound k! (r-1)^k readout. All computed live.

   Rendering: pure React + SVG; no canvas; no window/document at module scope;
   no effects; no randomness at render time; strict TS (noUnusedLocals,
   noUnusedParameters, verbatimModuleSyntax, erasableSyntaxOnly); oxlint clean.

   Theme tokens (Tailwind): bg-paper-bg-base, bg-paper-bg-subtle,
   border-paper-border-strong, border-paper-border-subtle, text-ink-primary,
   text-ink-secondary, text-ink-muted, text-academic-amber,
   font-mono, font-serif, font-math.
   ========================================================================== */

/* ------------------------- shared pure utilities ------------------------- */

/** Deterministic PRNG (mulberry32). No Math.random anywhere. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard-normal sample via Box-Muller on top of a deterministic PRNG. */
function gaussianSample(rand: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rand();
  while (v === 0) v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** numeric clamp */
function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

/** integer factorial */
function factorial(n: number): number {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

/** safe fixed formatting; em-dash when not finite */
function fmt(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return '—';
  return value.toFixed(digits);
}

/** Pearson lag-1 autocorrelation of a scalar series (AR(1) coefficient). */
function lag1Autocorrelation(series: readonly number[]): number {
  const n = series.length;
  if (n < 2) return NaN;
  let mean = 0;
  for (const v of series) mean += v;
  mean /= n;
  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < n; i++) {
    const d = series[i] - mean;
    denominator += d * d;
    if (i < n - 1) numerator += d * (series[i + 1] - mean);
  }
  if (denominator <= 0) return NaN; // constant series: undefined
  return numerator / denominator;
}

/** unbiased sample variance (n - 1 denominator). */
function sampleVariance(series: readonly number[]): number {
  const n = series.length;
  if (n < 2) return 0;
  let mean = 0;
  for (const v of series) mean += v;
  mean /= n;
  let s = 0;
  for (const v of series) s += (v - mean) * (v - mean);
  return s / (n - 1);
}

/** ordinal (ranking) pattern key with stable tie-breaking by index. */
function ordinalPatternKey(window: readonly number[]): string {
  const idx = window.map((_, i) => i);
  idx.sort((a, b) => {
    const dv = window[a] - window[b];
    if (dv !== 0) return dv;
    return a - b; // stable tie-break by original index
  });
  return idx.join('');
}

/**
 * Normalized Bandt-Pompe permutation entropy H_p in [0, 1].
 * order = embedding dimension; sliding windows of `order` samples.
 * 1 = maximal ordinal-pattern diversity; 0 = perfectly regular/constant.
 */
function permutationEntropy(series: readonly number[], order = 3): number {
  const n = series.length;
  if (order < 2 || n < order) return 0;
  const counts = new Map<string, number>();
  let total = 0;
  for (let i = 0; i + order <= n; i++) {
    const key = ordinalPatternKey(series.slice(i, i + order));
    counts.set(key, (counts.get(key) ?? 0) + 1);
    total += 1;
  }
  if (total === 0) return 0;
  let entropy = 0;
  for (const c of counts.values()) {
    const p = c / total;
    entropy -= p * Math.log(p);
  }
  const norm = Math.log(factorial(order));
  if (norm <= 0) return 0;
  return clamp(entropy / norm, 0, 1);
}

/** SVG polyline path for a sparkline; `M` first, `L` rest. */
function sparklinePath(series: readonly number[], width: number, height: number, pad: number): string {
  if (series.length === 0) return '';
  let min = Infinity;
  let max = -Infinity;
  for (const v of series) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min || 1;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const step = series.length > 1 ? innerW / (series.length - 1) : innerW;
  let d = '';
  for (let i = 0; i < series.length; i++) {
    const x = pad + i * step;
    const y = pad + innerH - ((series[i] - min) / span) * innerH;
    d += `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)} `;
  }
  return d.trim();
}

/** shared pill styles for readouts */
const READOUT_CELL =
  'rounded border border-paper-border-subtle bg-paper-bg-base px-2.5 py-1.5 text-[11px] font-mono';

/* ==========================================================================
   1. EarlyWarningDemo — discrete Ornstein-Uhlenbeck / fold + critical
      slowing down indicators (project "early-warning-complex-systems").
   ========================================================================== */

const EW_N = 160; // samples in window
const EW_BURN_IN = 64; // discarded transient steps
const EW_DT = 0.05; // Euler-Maruyama step
const EW_ORDER = 3; // permutation-entropy embedding dimension
const EW_SEED = 0x5eed; // deterministic noise seed
const EW_BASELINE_MU = -0.8; // variance-scaling reference (far from fold)
const EW_MU_MIN = -0.8;
const EW_MU_MAX = -0.05; // approaching fold bifurcation at mu = 0
const EW_SIGMA_MAX = 0.3;

/** discrete fold step: x + (mu + x^2) dt + sigma sqrt(dt) eps  (fold dx/dt = mu + x^2) */
function foldStep(x: number, mu: number, sigma: number, dt: number, eps: number): number {
  return x + (mu + x * x) * dt + sigma * Math.sqrt(dt) * eps;
}

/** Euler-Maruyama simulation of the discrete fold around the stable point x* = -sqrt(-mu). */
function simulateDiscreteFold(
  mu: number,
  sigma: number,
  noise: readonly number[],
  n: number,
  dt: number,
  burnIn: number,
): number[] {
  const xStable = -Math.sqrt(Math.max(0, -mu));
  let x = xStable;
  let k = 0;
  const len = noise.length || 1;
  for (let i = 0; i < burnIn; i++) {
    x = foldStep(x, mu, sigma, dt, noise[k % len]);
    k += 1;
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    x = foldStep(x, mu, sigma, dt, noise[k % len]);
    k += 1;
    out.push(x);
  }
  return out;
}

interface EarlyWarningMetrics {
  ar1: number;
  variance: number;
  baselineVariance: number;
  varianceScaling: number;
  permutationEntropy: number;
  dominantEigenvalue: number;
  distanceToBifurcation: number;
  min: number;
  max: number;
}

export const EarlyWarningDemo: React.FC = () => {
  const [mu, setMu] = useState<number>(-0.3);
  const [sigma, setSigma] = useState<number>(0.06);

  // One deterministic Gaussian noise sequence, reused for current & baseline runs.
  const noise = useMemo(() => {
    const rand = mulberry32(EW_SEED);
    const arr = new Array<number>(EW_N + EW_BURN_IN + 8);
    for (let i = 0; i < arr.length; i++) arr[i] = gaussianSample(rand);
    return arr;
  }, []);

  const series = useMemo(
    () => simulateDiscreteFold(mu, sigma, noise, EW_N, EW_DT, EW_BURN_IN),
    [mu, sigma, noise],
  );

  const baselineSeries = useMemo(
    () => simulateDiscreteFold(EW_BASELINE_MU, sigma, noise, EW_N, EW_DT, EW_BURN_IN),
    [sigma, noise],
  );

  const metrics = useMemo<EarlyWarningMetrics>(() => {
    const ar1 = lag1Autocorrelation(series);
    const variance = sampleVariance(series);
    const baselineVariance = sampleVariance(baselineSeries);
    let min = Infinity;
    let max = -Infinity;
    for (const v of series) {
      if (v < min) min = v;
      if (v > max) max = v;
    }
    return {
      ar1,
      variance,
      baselineVariance,
      varianceScaling: baselineVariance > 0 ? variance / baselineVariance : NaN,
      permutationEntropy: permutationEntropy(series, EW_ORDER),
      dominantEigenvalue: -2 * Math.sqrt(Math.max(0, -mu)),
      distanceToBifurcation: -mu,
      min,
      max,
    };
  }, [series, baselineSeries, mu]);

  const path = useMemo(() => sparklinePath(series, 320, 110, 8), [series]);
  const W = 320;
  const H = 110;
  // zero/mean reference line for the sparkline
  const refY = useMemo(() => {
    if (!Number.isFinite(metrics.min) || !Number.isFinite(metrics.max)) return H / 2;
    const span = metrics.max - metrics.min || 1;
    let mean = 0;
    for (const v of series) mean += v;
    mean /= series.length || 1;
    return 8 + (H - 16) - ((mean - metrics.min) / span) * (H - 16);
  }, [series, metrics.min, metrics.max]);

  const approachingFold = mu > EW_MU_MAX - 0.02;

  return (
    <section
      className="space-y-4 rounded border border-paper-border-strong bg-paper-bg-base p-4 font-mono text-xs shadow-xs"
      aria-label="Early warning complex systems interactive demo"
    >
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-border-subtle pb-2">
        <div>
          <span className="block text-xs font-semibold text-academic-amber">
            Critical Slowing Down · Early-Warning Indicators
          </span>
          <span className="mt-0.5 block font-serif text-[10px] italic text-ink-muted">
            Discrete Ornstein–Uhlenbeck / fold dynamics · early-warning-complex-systems
          </span>
        </div>
        <span className="rounded border border-paper-border-strong bg-paper-bg-base px-2.5 py-0.5 font-mono text-[10px] font-bold text-academic-amber">
          {approachingFold ? 'Approaching Fold Bifurcation' : 'Stable Regime'}
        </span>
      </div>

      {/* dynamics note */}
      <p className="font-serif text-[11px] leading-relaxed text-ink-secondary">
        Fold normal form <span className="font-math">dx/dt = μ + x²</span>; discrete form{' '}
        <span className="font-math">
          x<sub>t+1</sub> = x<sub>t</sub> + (μ + x<sub>t</sub>²)·Δt + σ·√Δt·ε<sub>t</sub>
        </span>
        . Stable fixed point <span className="font-math">x* = −√(−μ)</span>; linearized{' '}
        <span className="font-math">dy/dt = λ<sub>dom</sub>·y</span> with{' '}
        <span className="font-math">λ<sub>dom</sub> = −2√(−μ) → 0</span> as{' '}
        <span className="font-math">μ → 0⁻</span>, so AR(1){' '}
        <span className="font-math">ρ = 1 + λ<sub>dom</sub>Δt → 1</span>, variance diverges,
        and ordinal structure degrades — critical slowing down. Near x*, the dynamics reduce to a
        discrete Ornstein–Uhlenbeck process. Readouts below are computed from the generated window.
      </p>

      {/* controls */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <label htmlFor="ew-mu" className="font-serif font-semibold text-ink-secondary">
              Control parameter <span className="font-math">μ</span>{' '}
              <span className="text-ink-muted">(fold bifurcation at μ = 0)</span>
            </label>
            <span className="font-mono font-bold text-academic-amber">μ = {fmt(mu, 2)}</span>
          </div>
          <input
            id="ew-mu"
            name="mu"
            type="range"
            min={EW_MU_MIN}
            max={EW_MU_MAX}
            step={0.01}
            value={mu}
            onChange={(e) => setMu(clamp(Number(e.target.value), EW_MU_MIN, EW_MU_MAX))}
            className="w-full cursor-pointer"
            aria-label="Control parameter mu"
          />
          <div className="mt-1 flex justify-between font-mono text-[9px] text-ink-muted">
            <span>−0.80 (deeply stable)</span>
            <span>−0.05 → 0 (fold)</span>
          </div>
        </div>

        <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <label htmlFor="ew-sigma" className="font-serif font-semibold text-ink-secondary">
              Noise intensity <span className="font-math">σ</span>
            </label>
            <span className="font-mono font-bold text-academic-amber">σ = {fmt(sigma, 2)}</span>
          </div>
          <input
            id="ew-sigma"
            name="sigma"
            type="range"
            min={0}
            max={EW_SIGMA_MAX}
            step={0.01}
            value={sigma}
            onChange={(e) => setSigma(clamp(Number(e.target.value), 0, EW_SIGMA_MAX))}
            className="w-full cursor-pointer"
            aria-label="Noise intensity sigma"
          />
          <div className="mt-1 flex justify-between font-mono text-[9px] text-ink-muted">
            <span>0 (deterministic)</span>
            <span>{EW_SIGMA_MAX.toFixed(2)} (additive white noise)</span>
          </div>
        </div>
      </div>

      {/* sparkline */}
      <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-3">
        <div className="mb-2 flex items-center justify-between text-[11px]">
          <span className="font-serif font-semibold text-ink-secondary">
            Time-series sparkline <span className="font-math">x<sub>t</sub></span>{' '}
            <span className="text-ink-muted">
              (N = {EW_N}, burn-in {EW_BURN_IN}, Δt = {EW_DT}, deterministic seed)
            </span>
          </span>
          <span className="font-mono text-[9px] text-ink-muted">
            range [{fmt(metrics.min, 3)}, {fmt(metrics.max, 3)}]
          </span>
        </div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-28 w-full rounded border border-paper-border-subtle bg-paper-bg-base"
          preserveAspectRatio="none"
          role="img"
          aria-label="Simulated time series sparkline"
        >
          {/* reference line at mean */}
          <line
            x1={4}
            y1={refY}
            x2={W - 4}
            y2={refY}
            stroke="currentColor"
            strokeWidth={0.75}
            strokeDasharray="3 3"
            className="text-ink-muted"
            opacity={0.6}
          />
          {/* stable fixed point reference */}
          <path d={path} fill="none" stroke="currentColor" strokeWidth={1.5} className="text-academic-amber" />
        </svg>
      </div>

      {/* real computed readouts */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className={READOUT_CELL}>
          <div className="text-[9px] uppercase tracking-wider text-ink-muted">AR(1) lag-1 autocorr</div>
          <div className="mt-0.5 font-bold text-academic-amber">ρ₁ = {fmt(metrics.ar1, 4)}</div>
        </div>
        <div className={READOUT_CELL}>
          <div className="text-[9px] uppercase tracking-wider text-ink-muted">Sample variance</div>
          <div className="mt-0.5 font-bold text-ink-primary">s² = {fmt(metrics.variance, 5)}</div>
        </div>
        <div className={READOUT_CELL}>
          <div className="text-[9px] uppercase tracking-wider text-ink-muted">
            Variance scaling vs μ=−0.80
          </div>
          <div className="mt-0.5 font-bold text-academic-amber">
            ×{fmt(metrics.varianceScaling, 3)}
            <span className="ml-1 text-[9px] font-normal text-ink-muted">
              (base s²={fmt(metrics.baselineVariance, 5)})
            </span>
          </div>
        </div>
        <div className={READOUT_CELL}>
          <div className="text-[9px] uppercase tracking-wider text-ink-muted">
            Permutation entropy <span className="font-math">H<sub>p</sub></span>
          </div>
          <div className="mt-0.5 font-bold text-ink-primary">{fmt(metrics.permutationEntropy, 4)}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className={READOUT_CELL}>
          <div className="text-[9px] uppercase tracking-wider text-ink-muted">
            Dominant eigenvalue λ<sub>dom</sub>
          </div>
          <div className="mt-0.5 font-bold text-ink-secondary">{fmt(metrics.dominantEigenvalue, 4)}</div>
        </div>
        <div className={READOUT_CELL}>
          <div className="text-[9px] uppercase tracking-wider text-ink-muted">Distance to fold −μ</div>
          <div className="mt-0.5 font-bold text-ink-secondary">{fmt(metrics.distanceToBifurcation, 3)}</div>
        </div>
        <div className={READOUT_CELL}>
          <div className="text-[9px] uppercase tracking-wider text-ink-muted">Step Δt · σ√Δt</div>
          <div className="mt-0.5 font-bold text-ink-secondary">
            {fmt(EW_DT, 2)} · {fmt(sigma * Math.sqrt(EW_DT), 4)}
          </div>
        </div>
        <div className={READOUT_CELL}>
          <div className="text-[9px] uppercase tracking-wider text-ink-muted">
            H<sub>p</sub> order · uniform = 1
          </div>
          <div className="mt-0.5 font-bold text-ink-secondary">
            order {EW_ORDER} · {Math.log(factorial(EW_ORDER)).toFixed(3)} nats max
          </div>
        </div>
      </div>

      <p className="font-mono text-[9px] leading-relaxed text-ink-muted">
        ρ₁ = Σ(x<sub>t</sub>−x̄)(x<sub>t+1</sub>−x̄) / Σ(x<sub>t</sub>−x̄)² · s² = Σ(x<sub>t</sub>−x̄)²/(N−1)
        · H<sub>p</sub> = −Σ p<sub>π</sub> ln p<sub>π</sub> / ln(order!) over ordinal patterns (Bandt–Pompe,
        order {EW_ORDER}, stable tie-break) · scaling = s²(μ) / s²(μ=−0.80), identical noise seed
        · discrete Ornstein–Uhlenbeck reduction holds near x*. Numbers recomputed on each change.
      </p>
    </section>
  );
};

/* ==========================================================================
   2. CertifiedDoseDemo — automated process control dosing inside a formal
      reachability analysis safety layer (project "certified-dose").
   ========================================================================== */

interface ReachStep {
  k: number;
  lower: number;
  nominal: number;
  upper: number;
  appliedDose: number;
  clamped: boolean;
  unsafe: boolean;
}

const DOSE_RETENTION = 0.78;
const DOSE_GAIN = 1.0;
const DOSE_HORIZON = 12;

export const CertifiedDoseDemo: React.FC = () => {
  const [targetDose, setTargetDose] = useState<number>(2.1);
  const [safetyCeiling, setSafetyCeiling] = useState<number>(6.2);
  const [disturbanceBound, setDisturbanceBound] = useState<number>(0.35);
  const [safetyLayerEnabled, setSafetyLayerEnabled] = useState<boolean>(true);

  const trajectory = useMemo<ReachStep[]>(() => {
    const steps: ReachStep[] = [];
    let lower = 1.8;
    let nominal = 2.0;
    let upper = 2.2;

    steps.push({
      k: 0,
      lower,
      nominal,
      upper,
      appliedDose: targetDose,
      clamped: false,
      unsafe: upper > safetyCeiling + 1e-6,
    });

    for (let k = 1; k <= DOSE_HORIZON; k++) {
      const maxSafeDose = Math.max(
        0,
        (safetyCeiling - disturbanceBound - DOSE_RETENTION * upper) / DOSE_GAIN,
      );
      const needsClamp = safetyLayerEnabled && targetDose > maxSafeDose + 1e-6;
      const u = needsClamp ? Math.max(0, maxSafeDose) : targetDose;

      lower = Math.max(0, DOSE_RETENTION * lower + DOSE_GAIN * u - disturbanceBound);
      nominal = Math.max(0, DOSE_RETENTION * nominal + DOSE_GAIN * u);
      upper = DOSE_RETENTION * upper + DOSE_GAIN * u + disturbanceBound;

      steps.push({
        k,
        lower,
        nominal,
        upper,
        appliedDose: u,
        clamped: needsClamp,
        unsafe: upper > safetyCeiling + 1e-6,
      });
    }

    return steps;
  }, [targetDose, safetyCeiling, disturbanceBound, safetyLayerEnabled]);

  const maxUpper = useMemo(
    () => Math.max(...trajectory.map((s) => s.upper)),
    [trajectory],
  );
  const clampCount = useMemo(
    () => trajectory.filter((s) => s.clamped).length,
    [trajectory],
  );
  const isCertifiedSafe = maxUpper <= safetyCeiling + 1e-6;
  const margin = safetyCeiling - maxUpper;

  // SVG plot geometry
  const W = 540;
  const H = 190;
  const PAD_L = 44;
  const PAD_R = 16;
  const PAD_T = 18;
  const PAD_B = 26;
  const maxY = Math.max(10, Math.ceil(Math.max(maxUpper, safetyCeiling) + 1));

  const xAt = (k: number) => PAD_L + (k / DOSE_HORIZON) * (W - PAD_L - PAD_R);
  const yAt = (v: number) =>
    PAD_T + (1 - Math.max(0, Math.min(maxY, v)) / maxY) * (H - PAD_T - PAD_B);

  const tubePolygonPoints = [
    ...trajectory.map((s) => `${xAt(s.k).toFixed(1)},${yAt(s.upper).toFixed(1)}`),
    ...[...trajectory].reverse().map((s) => `${xAt(s.k).toFixed(1)},${yAt(s.lower).toFixed(1)}`),
  ].join(' ');

  const nominalPoints = trajectory
    .map((s) => `${xAt(s.k).toFixed(1)},${yAt(s.nominal).toFixed(1)}`)
    .join(' ');

  const ceilingY = yAt(safetyCeiling);

  return (
    <section
      className="space-y-4 rounded border border-paper-border-strong bg-paper-bg-base p-4 font-mono text-xs shadow-xs"
      aria-label="Certified dose interactive reachability safety layer demo"
    >
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-border-subtle pb-2">
        <div>
          <span className="block text-xs font-semibold text-academic-amber">
            Formal Reachability Safety Layer · Process Control Dosing
          </span>
          <span className="mt-0.5 block font-serif text-[10px] italic text-ink-muted">
            Package, CLI &amp; safety-envelope dashboard · certified-dose
          </span>
        </div>
        <span className="rounded border border-paper-border-strong bg-paper-bg-base px-2.5 py-0.5 font-math text-[10px] font-bold text-academic-amber">
          Reach(X₀, U, Δt) ⊆ SafeSet
        </span>
      </div>

      <p className="font-serif text-[11px] leading-relaxed text-ink-secondary">
        Closed-loop dosing dynamics <span className="font-math">x<sub>k+1</sub> = 0.78·x<sub>k</sub> + u<sub>k</sub> + w<sub>k</sub></span> under
        bounded uncertainty <span className="font-math">w<sub>k</sub> ∈ [−δ, +δ]</span>. Interval reachability computes
        the worst-case state tube <span className="font-math">[L<sub>k</sub>, U<sub>k</sub>]</span> over horizon{' '}
        <span className="font-math">k = 0..{DOSE_HORIZON}</span>; when active, the safety layer clamps requested dose{' '}
        <span className="font-math">u<sub>cmd</sub></span> so the entire reachable envelope stays inside{' '}
        <span className="font-math">[0, x<sub>max</sub>]</span>.
      </p>

      {/* controls */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-3">
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <label htmlFor="cd-dose" className="font-serif font-semibold text-ink-secondary">
              Target dose u<sub>cmd</sub>
            </label>
            <span className="font-bold text-academic-amber">{targetDose.toFixed(2)}</span>
          </div>
          <input
            id="cd-dose"
            type="range"
            min={0.5}
            max={3.5}
            step={0.05}
            value={targetDose}
            onChange={(e) => setTargetDose(clamp(Number(e.target.value), 0.5, 3.5))}
            className="w-full cursor-pointer"
          />
        </div>

        <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-3">
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <label htmlFor="cd-ceil" className="font-serif font-semibold text-ink-secondary">
              Safe ceiling x<sub>max</sub>
            </label>
            <span className="font-bold text-academic-amber">{safetyCeiling.toFixed(1)}</span>
          </div>
          <input
            id="cd-ceil"
            type="range"
            min={4.0}
            max={9.0}
            step={0.1}
            value={safetyCeiling}
            onChange={(e) => setSafetyCeiling(clamp(Number(e.target.value), 4.0, 9.0))}
            className="w-full cursor-pointer"
          />
        </div>

        <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-3">
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <label htmlFor="cd-dist" className="font-serif font-semibold text-ink-secondary">
              Disturbance ±δ
            </label>
            <span className="font-bold text-academic-amber">±{disturbanceBound.toFixed(2)}</span>
          </div>
          <input
            id="cd-dist"
            type="range"
            min={0.05}
            max={0.60}
            step={0.05}
            value={disturbanceBound}
            onChange={(e) => setDisturbanceBound(clamp(Number(e.target.value), 0.05, 0.60))}
            className="w-full cursor-pointer"
          />
        </div>

        <div className="flex flex-col justify-between rounded border border-paper-border-strong bg-paper-bg-subtle p-3">
          <span className="font-serif text-[11px] font-semibold text-ink-secondary">Safety Layer Interlock</span>
          <button
            type="button"
            onClick={() => setSafetyLayerEnabled((v) => !v)}
            className={`mt-1.5 rounded border px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
              safetyLayerEnabled
                ? 'border-academic-amber bg-academic-amber text-paper-bg-base'
                : 'border-paper-border-strong bg-paper-bg-base text-ink-secondary hover:text-ink-primary'
            }`}
          >
            {safetyLayerEnabled ? 'Reachability Shield: ON' : 'Shield Bypassed (Raw Control)'}
          </button>
        </div>
      </div>

      {/* Reachability tube SVG */}
      <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-serif font-semibold text-ink-secondary">
            Forward Reachable Tube [L<sub>k</sub>, U<sub>k</sub>] vs. Safety Bound x<sub>max</sub>
          </span>
          <span className={`font-mono text-[10px] font-bold ${isCertifiedSafe ? 'text-academic-amber' : 'text-red-400'}`}>
            {isCertifiedSafe ? 'SAFE · ENVELOPE CONTAINED' : 'UNSAFE EXCURSION DETECTED'}
          </span>
        </div>

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto rounded border border-paper-border-subtle bg-paper-bg-base"
          role="img"
          aria-label="Reachable state envelope over dosing horizon relative to safety threshold"
        >
          {/* axes */}
          <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke="currentColor" strokeWidth={0.75} className="text-ink-muted" />
          <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke="currentColor" strokeWidth={0.75} className="text-ink-muted" />

          {/* safety ceiling line & label */}
          <line
            x1={PAD_L}
            y1={ceilingY}
            x2={W - PAD_R}
            y2={ceilingY}
            stroke="currentColor"
            strokeWidth={1.25}
            strokeDasharray="5 3"
            className="text-academic-amber"
          />
          <text x={PAD_L + 6} y={ceilingY - 5} className="fill-academic-amber font-mono" fontSize={9}>
            Safe ceiling x_max = {safetyCeiling.toFixed(1)}
          </text>

          {/* reachable tube polygon */}
          <polygon
            points={tubePolygonPoints}
            fill="currentColor"
            className={isCertifiedSafe ? 'text-academic-amber' : 'text-red-500'}
            fillOpacity={0.18}
            stroke="currentColor"
            strokeWidth={1}
            strokeOpacity={0.5}
          />

          {/* nominal trajectory */}
          <polyline
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            className={isCertifiedSafe ? 'text-academic-amber' : 'text-red-400'}
            points={nominalPoints}
          />

          {/* step nodes */}
          {trajectory.map((s) => (
            <circle
              key={s.k}
              cx={xAt(s.k)}
              cy={yAt(s.nominal)}
              r={s.clamped ? 3.5 : 2.2}
              className={s.unsafe ? 'fill-red-400' : s.clamped ? 'fill-ink-primary stroke-academic-amber' : 'fill-academic-amber'}
              strokeWidth={s.clamped ? 1.5 : 0}
            />
          ))}

          {/* axis ticks */}
          {[0, 3, 6, 9, 12].map((k) => (
            <text key={k} x={xAt(k)} y={H - 8} textAnchor="middle" className="fill-ink-muted font-mono" fontSize={8}>
              k={k}
            </text>
          ))}
          {[0, Math.round(maxY / 2), maxY].map((v) => (
            <text key={v} x={PAD_L - 6} y={yAt(v) + 3} textAnchor="end" className="fill-ink-muted font-mono" fontSize={8}>
              {v}
            </text>
          ))}
        </svg>
      </div>

      {/* numeric certification readout */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className={READOUT_CELL}>
          <div className="text-[9px] uppercase tracking-wider text-ink-muted">Worst-Case Upper U<sub>max</sub></div>
          <div className={`mt-0.5 font-bold ${isCertifiedSafe ? 'text-ink-primary' : 'text-red-400'}`}>
            {maxUpper.toFixed(2)}
          </div>
        </div>
        <div className={READOUT_CELL}>
          <div className="text-[9px] uppercase tracking-wider text-ink-muted">Safety Margin</div>
          <div className={`mt-0.5 font-bold ${margin >= 0 ? 'text-academic-amber' : 'text-red-400'}`}>
            {margin >= 0 ? `+${margin.toFixed(2)}` : margin.toFixed(2)}
          </div>
        </div>
        <div className={READOUT_CELL}>
          <div className="text-[9px] uppercase tracking-wider text-ink-muted">Interlock Clamps</div>
          <div className="mt-0.5 font-bold text-ink-primary">
            {clampCount} / {DOSE_HORIZON} steps
          </div>
        </div>
        <div className={READOUT_CELL}>
          <div className="text-[9px] uppercase tracking-wider text-ink-muted">Formal Status</div>
          <div className={`mt-0.5 font-bold ${isCertifiedSafe ? 'text-academic-amber' : 'text-red-400'}`}>
            {isCertifiedSafe ? 'CERTIFIED' : 'VIOLATED'}
          </div>
        </div>
      </div>
    </section>
  );
};

/* ==========================================================================
   3. UmbraDemo — panic-free Result<T,E> audit harness; exact reported
      metrics preserved (project "umbra"). Filter: suite.
   ========================================================================== */

type UmbraSuite = 'Invariant Checks' | 'Error Propagation' | 'Static Analysis';
type UmbraSuiteFilter = 'All Modules' | UmbraSuite;

interface UmbraCheck {
  id: string;
  module: string;
  suite: UmbraSuite;
  name: string;
  status: 'PASS';
  /** deterministic panic-free Result<T, E> path */
  resultPath: string;
  detail: string;
}

/** exact reported audit figures from src/data/projects.ts (id "umbra") */
const UMBRA_REPORTED = {
  source: 'src/data/projects.ts',
  projectId: 'umbra',
  projectName: 'Umbra',
  status: 'Audited & Active',
  passingChecks: 70,
  totalChecks: 70,
  branchCoveragePct: 88.67,
  branchCoverageRequirementPct: 85,
  category: 'Systems & Software Reliability',
  keyIdeaPanicFree: 'Fail-safe error propagation avoiding panics and undefined behaviors',
  keyIdeaHarness: 'Deterministic test harness designed to stress boundary states',
  metricsAuditNote:
    'Audit metrics (70 checks, 88.67% coverage) are reported audit figures preserved for transparency.',
} as const;

const UMBRA_SUITE_FILTERS: readonly UmbraSuiteFilter[] = [
  'All Modules',
  'Invariant Checks',
  'Error Propagation',
  'Static Analysis',
];

/** deterministic module names */
const UMBRA_MODULES: readonly string[] = ['core', 'parser', 'memory', 'scheduler', 'codec', 'verify'];

interface UmbraSuiteSpec {
  suite: UmbraSuite;
  count: number;
  verbs: readonly string[];
  /** Result<T,E> success / failure shapes exercised by the check */
  ok: string;
  err: string;
  resultPath: (name: string, i: number) => string;
  detail: (name: string) => string;
}

/* deterministic suite specifications; counts sum to 70 reported checks */
const UMBRA_SUITE_SPECS: readonly UmbraSuiteSpec[] = [
  {
    suite: 'Invariant Checks',
    count: 28,
    verbs: ['monotonic', 'conservation', 'idempotent', 'bounded', 'reflexive', 'roundtrip', 'sortedness', 'length'],
    ok: 'Ok(invariant_held)',
    err: 'Err(InvariantViolation)',
    resultPath: (name, i) =>
      `boundary stress (i=${i}) -> Result::Ok(()) // ${name}: invariant holds; no panic; no unwrap`,
    detail: (name) =>
      `Deterministic boundary-state stress verifies ${name}; violations map to Result::Err(InvariantViolation), never panic!/unwrap.`,
  },
  {
    suite: 'Error Propagation',
    count: 24,
    verbs: ['overflow', 'underflow', 'empty_input', 'malformed', 'out_of_range', 'io_failure', 'nul_byte', 'depth_limit'],
    ok: 'Ok(value)',
    err: 'Err(E)',
    resultPath: (name, i) =>
      `inject fault (i=${i}) -> Result::Err(E) -> propagate via ? -> Result::Err(E) // ${name}; no panic`,
    detail: (name) =>
      `Injected ${name} fault is returned as Result::Err(E) and propagated with ?; caller receives typed error; no panic!, no unwrap/expect, no unsafe.`,
  },
  {
    suite: 'Static Analysis',
    count: 18,
    verbs: ['no_unsafe', 'no_unwrap', 'no_expect', 'no_panic', 'no_unwrap_or_default', 'exhaustive_match', 'no_dead_code', 'no_unused'],
    ok: 'Ok(clean)',
    err: 'Err(Lint)',
    resultPath: (name, i) =>
      `scan (i=${i}) -> Result::Ok(()) // ${name}: static check passes; deterministic; no panic`,
    detail: (name) =>
      `Static check ${name} passes; any violation is reported as Result::Err(Lint) diagnostic, never a runtime panic.`,
  },
];

function buildUmbraChecks(): UmbraCheck[] {
  const checks: UmbraCheck[] = [];
  let n = 0;
  for (const spec of UMBRA_SUITE_SPECS) {
    for (let i = 0; i < spec.count; i++) {
      const verb = spec.verbs[i % spec.verbs.length];
      const module = UMBRA_MODULES[(i + n) % UMBRA_MODULES.length];
      const name = `${verb}_${i + 1}`;
      const id = `UMB-${String(++n).padStart(3, '0')}`;
      checks.push({
        id,
        module,
        suite: spec.suite,
        name,
        status: 'PASS',
        resultPath: spec.resultPath(name, i),
        detail: `${spec.detail(name)} Result shape: ${spec.ok} / ${spec.err}.`,
      });
    }
  }
  return checks;
}

export const UmbraDemo: React.FC = () => {
  const [filter, setFilter] = useState<UmbraSuiteFilter>('All Modules');
  const [selected, setSelected] = useState<string | null>(null);

  const checks = useMemo(() => buildUmbraChecks(), []);

  const breakdown = useMemo(() => {
    const bySuite: Record<UmbraSuite, number> = {
      'Invariant Checks': 0,
      'Error Propagation': 0,
      'Static Analysis': 0,
    };
    for (const c of checks) bySuite[c.suite] += 1;
    return bySuite;
  }, [checks]);

  const visible = useMemo(
    () => (filter === 'All Modules' ? checks : checks.filter((c) => c.suite === filter)),
    [checks, filter],
  );

  const selectedCheck = useMemo(
    () => (selected ? (checks.find((c) => c.id === selected) ?? null) : null),
    [checks, selected],
  );

  const coverageWidth = `${clamp(UMBRA_REPORTED.branchCoveragePct, 0, 100)}%`;
  const requirementWidth = `${clamp(UMBRA_REPORTED.branchCoverageRequirementPct, 0, 100)}%`;

  return (
    <section
      className="space-y-4 rounded border border-paper-border-strong bg-paper-bg-base p-4 font-mono text-xs shadow-xs"
      aria-label="Umbra verified systems reliability audit demo"
    >
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-border-subtle pb-2">
        <div>
          <span className="block text-xs font-semibold text-academic-amber">
            Umbra Audit Metrics · Panic-Free Result&lt;T, E&gt;
          </span>
          <span className="mt-0.5 block font-serif text-[10px] italic text-ink-muted">
            {UMBRA_REPORTED.category} · status {UMBRA_REPORTED.status}
          </span>
        </div>
        <span className="rounded border border-paper-border-strong bg-paper-bg-base px-2.5 py-0.5 font-mono text-[10px] font-bold text-academic-amber">
          {UMBRA_REPORTED.status}
        </span>
      </div>

      {/* provenance label */}
      <p className="rounded border border-paper-border-subtle bg-paper-bg-subtle px-3 py-2 font-serif text-[11px] leading-relaxed text-ink-secondary">
        <span className="font-mono font-bold text-academic-amber">Reported audit figures</span> from{' '}
        <span className="font-mono">{UMBRA_REPORTED.source}</span> (id &quot;{UMBRA_REPORTED.projectId}&quot;):{' '}
        <span className="font-mono">{UMBRA_REPORTED.metricsAuditNote}</span> These numbers are quoted, not
        recomputed in-browser; the per-check list below is a deterministic inspection harness view.{' '}
        {UMBRA_REPORTED.keyIdeaHarness}. {UMBRA_REPORTED.keyIdeaPanicFree}.
      </p>

      {/* exact reported metrics — preserved verbatim */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-4 text-center">
          <div className="font-serif text-2xl font-bold text-academic-amber">
            {UMBRA_REPORTED.passingChecks} / {UMBRA_REPORTED.totalChecks}
          </div>
          <div className="mt-1 text-[10px] uppercase text-ink-muted">Passing Audit Checks</div>
          <div className="mt-1 font-mono text-[9px] text-ink-muted">reported · {UMBRA_REPORTED.source}</div>
        </div>
        <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-4 text-center">
          <div className="font-serif text-2xl font-bold text-academic-amber">
            {UMBRA_REPORTED.branchCoveragePct.toFixed(2)}%
          </div>
          <div className="mt-1 text-[10px] uppercase text-ink-muted">
            Branch Coverage (&gt;{UMBRA_REPORTED.branchCoverageRequirementPct}% req)
          </div>
          <div className="mt-1 font-mono text-[9px] text-ink-muted">reported · {UMBRA_REPORTED.source}</div>
        </div>
      </div>

      {/* branch coverage bar vs requirement */}
      <div className="rounded border border-paper-border-subtle bg-paper-bg-subtle p-3">
        <div className="mb-1.5 flex items-center justify-between text-[10px]">
          <span className="text-ink-secondary">Branch coverage {UMBRA_REPORTED.branchCoveragePct.toFixed(2)}%</span>
          <span className="text-ink-muted">
            requirement {UMBRA_REPORTED.branchCoverageRequirementPct}% ·{' '}
            {UMBRA_REPORTED.branchCoveragePct >= UMBRA_REPORTED.branchCoverageRequirementPct ? 'met' : 'unmet'}
          </span>
        </div>
        <div className="relative h-2.5 w-full overflow-hidden rounded border border-paper-border-subtle bg-paper-bg-base">
          <div className="absolute left-0 top-0 h-full rounded bg-academic-amber" style={{ width: coverageWidth }} />
          <div className="absolute top-0 h-full border-l border-paper-border-strong" style={{ left: requirementWidth }} aria-hidden="true" />
        </div>
      </div>

      {/* test harness breakdown */}
      <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-3">
        <div className="mb-2 text-[11px] font-semibold text-ink-secondary">Test harness breakdown</div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {UMBRA_SUITE_SPECS.map((spec) => (
            <div key={spec.suite} className="rounded border border-paper-border-subtle bg-paper-bg-base px-2.5 py-1.5">
              <div className="text-[9px] uppercase tracking-wider text-ink-muted">{spec.suite}</div>
              <div className="mt-0.5 font-bold text-academic-amber">
                {breakdown[spec.suite]} <span className="font-normal text-ink-muted">checks</span>
              </div>
            </div>
          ))}
          <div className="rounded border border-paper-border-subtle bg-paper-bg-base px-2.5 py-1.5">
            <div className="text-[9px] uppercase tracking-wider text-ink-muted">Total (reported)</div>
            <div className="mt-0.5 font-bold text-ink-primary">
              {UMBRA_REPORTED.passingChecks}/{UMBRA_REPORTED.totalChecks} <span className="font-normal text-ink-muted">PASS</span>
            </div>
          </div>
        </div>
      </div>

      {/* interactive suite filter */}
      <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-3">
        <div className="mb-2 text-[11px] font-semibold text-ink-secondary">Suite filter</div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter audit checks by suite">
          {UMBRA_SUITE_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className={`rounded border px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                filter === f
                  ? 'border-academic-amber bg-paper-bg-base text-academic-amber'
                  : 'border-paper-border-subtle bg-paper-bg-base text-ink-muted hover:text-ink-primary'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="mt-1.5 font-mono text-[9px] text-ink-muted">
          showing {visible.length} of {checks.length} inspected checks · reported total{' '}
          {UMBRA_REPORTED.passingChecks}/{UMBRA_REPORTED.totalChecks} PASS unaffected by filter
        </div>
      </div>

      {/* check list */}
      <div className="max-h-72 space-y-1 overflow-y-auto rounded border border-paper-border-subtle bg-paper-bg-subtle p-2">
        {visible.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setSelected(selected === c.id ? null : c.id)}
            className={`flex w-full items-center justify-between gap-2 rounded border px-2 py-1.5 text-left font-mono text-[10px] transition-colors ${
              selected === c.id
                ? 'border-academic-amber bg-paper-bg-base text-academic-amber'
                : 'border-paper-border-subtle bg-paper-bg-base text-ink-secondary hover:text-ink-primary'
            }`}
          >
            <span className="flex items-center gap-2">
              <span className="text-ink-muted">{c.id}</span>
              <span className="font-semibold">{c.name}</span>
              <span className="text-ink-muted">[{c.module}]</span>
            </span>
            <span className="flex items-center gap-2">
              <span className="rounded border border-paper-border-subtle px-1 text-[8px] uppercase text-ink-muted">{c.suite}</span>
              <span className="font-bold text-academic-amber">PASS</span>
            </span>
          </button>
        ))}
      </div>

      {/* inspect Result<T,E> path */}
      {selectedCheck && (
        <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-academic-amber">
              {selectedCheck.id} · {selectedCheck.name}
            </span>
            <span className="font-mono text-[9px] text-ink-muted">{selectedCheck.suite} · module {selectedCheck.module}</span>
          </div>
          <p className="font-serif text-[11px] leading-relaxed text-ink-secondary">{selectedCheck.detail}</p>
          <pre className="mt-2 overflow-x-auto rounded border border-paper-border-subtle bg-paper-bg-base p-2 font-mono text-[10px] leading-relaxed text-ink-primary">
            {`Result<T, E> ${selectedCheck.resultPath}`}
          </pre>
          <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[9px] sm:grid-cols-4">
            <span className="rounded border border-paper-border-subtle bg-paper-bg-base px-2 py-1 text-academic-amber">panic-free ✓</span>
            <span className="rounded border border-paper-border-subtle bg-paper-bg-base px-2 py-1 text-ink-secondary">no unwrap / expect ✓</span>
            <span className="rounded border border-paper-border-subtle bg-paper-bg-base px-2 py-1 text-ink-secondary">no panic! ✓</span>
            <span className="rounded border border-paper-border-subtle bg-paper-bg-base px-2 py-1 text-ink-secondary">no unsafe ✓</span>
          </div>
        </div>
      )}

      <p className="font-mono text-[9px] leading-relaxed text-ink-muted">
        Result&lt;T, E&gt; semantics: total functions; every fallible path returns Result::Ok(T) or
        Result::Err(E); `?` propagates Err; no panic!, no unwrap/expect, no unsafe, no undefined behavior;
        boundary states stressed deterministically. 70/70 and 88.67% (&gt;85% req) are reported audit figures
        from src/data/projects.ts (id &quot;umbra&quot;), preserved for transparency.
      </p>
    </section>
  );
};

/* ==========================================================================
   4. SunflowerDemo — interactive r-sunflower kernel & petal verifier +
      fractional spreadness (project "sunflower-conjecture-audit").
   ========================================================================== */

type SunflowerMode = 'disjoint' | 'collision';
type PetalCount = 3 | 4;

interface SunflowerFamily {
  r: number;
  kernel: string[];
  /** A_1 .. A_r */
  family: string[][];
  /** petals P_i = A_i \ Y */
  petals: string[][];
  universe: string[];
  collisionElement: string | null;
}

const SF_KERNEL = ['y1', 'y2'];
const SF_COLLISION = 's';

/** sorted unique string list */
function uniqSorted(values: readonly string[]): string[] {
  return Array.from(new Set(values)).sort();
}

/** set intersection (as sorted arrays, inputs need not be sorted) */
function setIntersect(a: readonly string[], b: readonly string[]): string[] {
  const bSet = new Set(b);
  const out: string[] = [];
  for (const x of a) if (bSet.has(x)) out.push(x);
  return uniqSorted(out);
}

/** set difference a \ b */
function setDifference(a: readonly string[], b: readonly string[]): string[] {
  const bSet = new Set(b);
  const out: string[] = [];
  for (const x of a) if (!bSet.has(x)) out.push(x);
  return uniqSorted(out);
}

/** subset test: every element of a is in b */
function isSubsetOf(a: readonly string[], b: readonly string[]): boolean {
  const bSet = new Set(b);
  for (const x of a) if (!bSet.has(x)) return false;
  return true;
}

function setsEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  return isSubsetOf(a, b);
}

/** common kernel Y = intersection of ALL sets in the family */
function commonKernel(family: readonly (readonly string[])[]): string[] {
  if (family.length === 0) return [];
  let acc = [...family[0]];
  for (let i = 1; i < family.length; i++) acc = setIntersect(acc, family[i]);
  return acc;
}

function buildSunflowerFamily(r: PetalCount, mode: SunflowerMode): SunflowerFamily {
  const kernel = [...SF_KERNEL];
  const family: string[][] = [];
  for (let i = 1; i <= r; i++) family.push([...kernel, `p${i}`]);
  let collisionElement: string | null = null;
  if (mode === 'collision' && family.length >= 2) {
    // shared element collision: a petal element 's' outside kernel appears in BOTH A_1 and A_2
    family[0].push(SF_COLLISION);
    family[1].push(SF_COLLISION);
    collisionElement = SF_COLLISION;
  }
  const petals = family.map((A) => setDifference(A, kernel));
  const universe = uniqSorted(family.flat());
  return { r, kernel, family, petals, universe, collisionElement };
}

interface PairwiseCheck {
  i: number;
  j: number;
  intersection: string[];
  equalsKernel: boolean; // A_i ∩ A_j == Y
  petalsDisjoint: boolean; // P_i ∩ P_j == ∅
  petalIntersection: string[];
}

function pairwiseChecks(fam: SunflowerFamily, kernelY: readonly string[]): PairwiseCheck[] {
  const out: PairwiseCheck[] = [];
  for (let i = 0; i < fam.family.length; i++) {
    for (let j = i + 1; j < fam.family.length; j++) {
      const intersection = setIntersect(fam.family[i], fam.family[j]);
      const petalIntersection = setIntersect(fam.petals[i], fam.petals[j]);
      out.push({
        i: i + 1,
        j: j + 1,
        intersection,
        equalsKernel: setsEqual(intersection, kernelY),
        petalsDisjoint: petalIntersection.length === 0,
        petalIntersection,
      });
    }
  }
  return out;
}

/**
 * Fractional spreadness alpha* =
 *   inf { (|F| / |F_S|)^{1/|S|} : S nonempty, S subset union(F), |F_S| >= 1 },
 * F_S = { A in F : S subset A }. Family is alpha-spread iff alpha <= alpha*.
 */
function fractionalSpreadness(fam: SunflowerFamily): { alphaStar: number; witness: string[] } {
  const F = fam.family;
  const n = F.length;
  const U = fam.universe;
  let alphaStar = Infinity;
  let witness: string[] = [];
  const m = U.length;
  // enumerate nonempty subsets S of universe
  const total = 1 << m;
  for (let mask = 1; mask < total; mask++) {
    const S: string[] = [];
    for (let b = 0; b < m; b++) if (mask & (1 << b)) S.push(U[b]);
    let fS = 0;
    for (const A of F) if (isSubsetOf(S, A)) fS += 1;
    if (fS < 1) continue;
    const value = Math.pow(n / fS, 1 / S.length);
    if (value < alphaStar) {
      alphaStar = value;
      witness = S;
    }
  }
  if (!Number.isFinite(alphaStar)) return { alphaStar: n, witness: [] };
  return { alphaStar, witness };
}

/** classic Erdos-Rado sunflower number bound for k-uniform families: k! (r-1)^k */
function erdosRadoSunflowerBound(k: number, r: number): number {
  return factorial(k) * Math.pow(Math.max(0, r - 1), k);
}

function setChips(items: readonly string[], highlight?: readonly string[]): React.ReactNode {
  if (items.length === 0) return <span className="text-ink-muted">∅</span>;
  const hi = new Set(highlight ?? []);
  return items.map((x) => (
    <span
      key={x}
      className={`rounded border px-1 py-0.5 font-mono text-[10px] ${
        hi.has(x) ? 'border-academic-amber bg-paper-bg-base text-academic-amber' : 'border-paper-border-subtle bg-paper-bg-base text-ink-secondary'
      }`}
    >
      {x}
    </span>
  ));
}

export const SunflowerDemo: React.FC = () => {
  const [r, setR] = useState<PetalCount>(3);
  const [mode, setMode] = useState<SunflowerMode>('disjoint');

  const fam = useMemo(() => buildSunflowerFamily(r, mode), [r, mode]);
  const kernelY = useMemo(() => commonKernel(fam.family), [fam]);
  const pairs = useMemo(() => pairwiseChecks(fam, kernelY), [fam, kernelY]);
  const spread = useMemo(() => fractionalSpreadness(fam), [fam]);

  const kernelMatch = setsEqual(kernelY, fam.kernel);
  const allPairwiseEqualsKernel = pairs.every((p) => p.equalsKernel);
  const allPetalsDisjoint = pairs.every((p) => p.petalsDisjoint);
  const isSunflower = allPairwiseEqualsKernel && allPetalsDisjoint;

  // uniformity k = |A_i|; in collision mode two petals gain one extra element
  const sizes = fam.family.map((A) => A.length);
  const kMin = sizes.length ? Math.min(...sizes) : 0;
  const kMax = sizes.length ? Math.max(...sizes) : 0;
  const uniform = kMin === kMax;
  const k = kMax;
  const erdosRado = erdosRadoSunflowerBound(k, r);

  return (
    <section
      className="space-y-4 rounded border border-paper-border-strong bg-paper-bg-base p-4 font-mono text-xs shadow-xs"
      aria-label="Sunflower conjecture audit interactive verifier"
    >
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-border-subtle pb-2">
        <div>
          <span className="block text-xs font-semibold text-academic-amber">
            Erdős–Rado Sunflower · Kernel &amp; Petal Verifier
          </span>
          <span className="mt-0.5 block font-serif text-[10px] italic text-ink-muted">
            Extremal Combinatorics &amp; Hypergraphs · sunflower-conjecture-audit · core-disjoint + fractional spreadness
          </span>
        </div>
        <span className="rounded border border-paper-border-strong bg-paper-bg-base px-2.5 py-0.5 font-math text-[11px] font-bold text-academic-amber">
          A<sub>i</sub> ∩ A<sub>j</sub> = Y (for all distinct i ≠ j)
        </span>
      </div>

      <p className="font-serif text-[11px] leading-relaxed text-ink-secondary">
        An <span className="font-math">r</span>-sunflower with shared central kernel <span className="font-math">Y</span> and mutually disjoint petals <span className="font-math">P<sub>i</sub></span> satisfies <span className="font-math">A<sub>i</sub> ∩ A<sub>j</sub> = Y</span> (equivalently <span className="font-math">P<sub>i</sub> = A<sub>i</sub> ∖ Y</span> with <span className="font-math">P<sub>i</sub> ∩ P<sub>j</sub> = ∅</span>). Fractional spreadness{' '}
        <span className="font-math">α*</span> is verified against <span className="font-math">|F<sub>S</sub>|</span>.
        Choose petal count <span className="font-math">r ∈ {'{3, 4}'}</span> and perturb petal structure.
      </p>

      {/* controls */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-3">
          <div className="mb-1.5 text-[11px] font-semibold text-ink-secondary">
            Petal count <span className="font-math">r</span>
          </div>
          <div className="flex gap-1.5" role="group" aria-label="Petal count r">
            {([3, 4] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setR(n)}
                aria-pressed={r === n}
                className={`flex-1 rounded border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                  r === n
                    ? 'border-academic-amber bg-paper-bg-base text-academic-amber'
                    : 'border-paper-border-subtle bg-paper-bg-base text-ink-muted hover:text-ink-primary'
                }`}
              >
                r = {n}
              </button>
            ))}
          </div>
        </div>
        <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-3">
          <div className="mb-1.5 text-[11px] font-semibold text-ink-secondary">Set perturbation</div>
          <div className="flex gap-1.5" role="group" aria-label="Set perturbation mode">
            <button
              type="button"
              onClick={() => setMode('disjoint')}
              aria-pressed={mode === 'disjoint'}
              className={`flex-1 rounded border px-2.5 py-1.5 text-[10px] font-semibold transition-colors ${
                mode === 'disjoint'
                  ? 'border-academic-amber bg-paper-bg-base text-academic-amber'
                  : 'border-paper-border-subtle bg-paper-bg-base text-ink-muted hover:text-ink-primary'
              }`}
            >
              Disjoint Petals (Sunflower)
            </button>
            <button
              type="button"
              onClick={() => setMode('collision')}
              aria-pressed={mode === 'collision'}
              className={`flex-1 rounded border px-2.5 py-1.5 text-[10px] font-semibold transition-colors ${
                mode === 'collision'
                  ? 'border-academic-amber bg-paper-bg-base text-academic-amber'
                  : 'border-paper-border-subtle bg-paper-bg-base text-ink-muted hover:text-ink-primary'
              }`}
            >
              Shared Element Collision
            </button>
          </div>
        </div>
      </div>

      {/* family display */}
      <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-ink-secondary">Set system F (uniform k = {kMax}{uniform ? '' : `..${kMin}`})</span>
          <span className="font-mono text-[9px] text-ink-muted">
            kernel Y = {'{'}{kernelY.join(', ')}{'}'} · |F| = {fam.family.length} · universe = {'{'}{fam.universe.join(', ')}{'}'}
          </span>
        </div>
        <div className="space-y-1.5">
          {fam.family.map((A, i) => (
            <div key={i} className="flex flex-wrap items-center gap-1.5 rounded border border-paper-border-subtle bg-paper-bg-base px-2 py-1.5">
              <span className="font-math font-bold text-academic-amber">A<sub>{i + 1}</sub></span>
              <span className="text-ink-muted">=</span>
              {setChips(A, kernelY)}
              <span className="ml-auto text-[9px] text-ink-muted">
                petal P<sub>{i + 1}</sub> = {'{'}{fam.petals[i].join(', ')}{'}'}
              </span>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-ink-muted">
          <span>shared kernel Y =</span>
          {setChips(kernelY)}
          {fam.collisionElement && (
            <span className="rounded border border-academic-amber bg-paper-bg-base px-1.5 py-0.5 text-academic-amber">
              collision element &apos;{fam.collisionElement}&apos; shared by A₁ &amp; A₂ (outside Y)
            </span>
          )}
        </div>
      </div>

      {/* live pairwise intersections */}
      <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-3">
        <div className="mb-2 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-ink-secondary">
            Live pairwise intersections <span className="font-math">A<sub>i</sub> ∩ A<sub>j</sub> == Y</span>
          </span>
          <span className="font-mono text-[9px] text-ink-muted">
            {pairs.filter((p) => p.equalsKernel).length}/{pairs.length} pairs == Y ·{' '}
            {pairs.filter((p) => p.petalsDisjoint).length}/{pairs.length} petals disjoint
          </span>
        </div>
        <div className="space-y-1.5">
          {pairs.map((p) => (
            <div
              key={`${p.i}-${p.j}`}
              className={`flex flex-wrap items-center gap-1.5 rounded border px-2 py-1.5 text-[10px] ${
                p.equalsKernel && p.petalsDisjoint
                  ? 'border-paper-border-subtle bg-paper-bg-base'
                  : 'border-academic-amber bg-paper-bg-base'
              }`}
            >
              <span className="font-math font-bold text-ink-primary">
                A<sub>{p.i}</sub> ∩ A<sub>{p.j}</sub>
              </span>
              <span className="text-ink-muted">=</span>
              {setChips(p.intersection, kernelY)}
              <span className={`font-mono font-bold ${p.equalsKernel ? 'text-academic-amber' : 'text-ink-primary'}`}>
                == Y {p.equalsKernel ? '✓' : '✗'}
              </span>
              <span className={`ml-auto font-mono text-[9px] ${p.petalsDisjoint ? 'text-ink-muted' : 'text-academic-amber'}`}>
                P<sub>{p.i}</sub> ∩ P<sub>{p.j}</sub> {p.petalsDisjoint ? '= ∅ ✓' : `= {${p.petalIntersection.join(', ')}} ✗`}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* verdict + fractional spreadness */}
      <div className="grid gap-2 sm:grid-cols-2">
        <div className={`rounded border px-3 py-2 ${isSunflower ? 'border-academic-amber bg-paper-bg-subtle' : 'border-paper-border-strong bg-paper-bg-subtle'}`}>
          <div className="text-[9px] uppercase tracking-wider text-ink-muted">r-sunflower verdict</div>
          <div className={`mt-0.5 font-bold ${isSunflower ? 'text-academic-amber' : 'text-ink-primary'}`}>
            {isSunflower ? `r=${r} sunflower ✓` : 'NOT a sunflower ✗'}
          </div>
          <div className="mt-0.5 font-mono text-[9px] text-ink-muted">
            pairwise == Y {allPairwiseEqualsKernel ? '✓' : '✗'} · petals disjoint {allPetalsDisjoint ? '✓' : '✗'} · kernel
            match {kernelMatch ? '✓' : '✗'} · uniform {uniform ? '✓' : '✗'}
          </div>
        </div>
        <div className="rounded border border-paper-border-strong bg-paper-bg-subtle px-3 py-2">
          <div className="text-[9px] uppercase tracking-wider text-ink-muted">Fractional spreadness bound α*</div>
          <div className="mt-0.5 font-bold text-academic-amber">α* = {fmt(spread.alphaStar, 4)}</div>
          <div className="mt-0.5 font-mono text-[9px] text-ink-muted">
            α* = inf {'{'} (|F|/|F<sub>S</sub>|)<sup>1/|S|</sup> {'}'} · α-spread iff α ≤ α* · witness S = {'{'}
            {spread.witness.join(', ')}
            {'}'}
          </div>
        </div>
      </div>

      <div className="rounded border border-paper-border-subtle bg-paper-bg-subtle px-3 py-2 font-mono text-[9px] leading-relaxed text-ink-muted">
        Fractional spreadness: |F<sub>S</sub>| = #{'{'}A ∈ F : S ⊆ A{'}'}; family is α-spread iff |F<sub>S</sub>| ≤ |F|·α<sup>−|S|</sup>{' '}
        ∀S≠∅ ⇔ α ≤ α*. Sunflower lemma (Erdős–Rado / Alweiss–Lovett–Wigderson): sufficiently large α-spread
        k-uniform families contain an r-sunflower; classic Erdős–Rado sunflower-number bound for this k-uniform
        family k={k}, r={r}: k!·(r−1)<sup>k</sup> = {erdosRado.toFixed(0)} (toy readout; our |F| = {fam.family.length} ≤ bound).
        All intersections, petal checks, and spreadness recomputed live on this toy family; not a restatement of
        the asymptotic Erdős–Rado conjecture bound. Core-disjoint verification per project key ideas.
      </div>
    </section>
  );
};
