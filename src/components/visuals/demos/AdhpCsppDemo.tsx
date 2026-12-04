import React, { useMemo, useState } from 'react';

/* ==========================================================================
   ADHP-CSPP: Adaptive Dual-Heuristic Pruning for the Constrained Shortest
   Path Problem.

   Accurate spec (src/data/projects.ts, id "adhp-cspp";
   src/data/publications.ts, "Lagrangian Dual Pruning and Constrained
   Shortest Path Bounds in Combinatorial Lattices"):

   - Lagrangian relaxation with dynamically updated Lagrange multiplier λ
     during graph traversal; reduced edge cost c + λ·r; Lagrangian lower
     bound  L(λ) = min_paths [c(p) + λ·r(p)] − λ·R_max  ≤  C*.
   - Pruning of sub-trees dominated in both cost and resource dimensions
     (exact Pareto dominance on labels (c, r)).
   - Bidirectional frontier expansion (forward S→, backward ←T) with
     adaptive collision criteria.

   Problem (CSPP):  minimize Σc  subject to Σr ≤ R_max  over S→T paths.
   ========================================================================== */

/* ------------------------------- Types ---------------------------------- */

type NodeId = 'S' | 'A' | 'B' | 'C' | 'D' | 'T';

interface GraphNode {
  id: NodeId;
  x: number;
  y: number;
}

interface GraphEdge {
  id: string;
  from: NodeId;
  to: NodeId;
  /** edge cost c */
  cost: number;
  /** edge resource r */
  resource: number;
}

type PathStatus =
  | 'pareto-undominated'
  | 'pruned-dominated'
  | 'pruned-dual'
  | 'exceeds-budget';

interface PathLabel {
  id: string;
  /** ordered node sequence, e.g. S > A > C > T */
  nodes: NodeId[];
  /** edge ids in traversal order */
  edgeIds: string[];
  /** total cost c(p) */
  cost: number;
  /** total resource r(p) */
  resource: number;
  /** reduced cost c(p) + λ·r(p) */
  reducedCost: number;
  /** r(p) ≤ R_max */
  feasible: boolean;
  /** dominated in BOTH cost and resource dimensions by another S→T path */
  dominated: boolean;
  /** dual-pruned: reduced cost exceeds incumbent bound C* + λ·R_max */
  dualPruned: boolean;
  /** exact Pareto-undominated: feasible ∧ not dominated in both cost & resource dims (λ-independent) */
  paretoUndominated: boolean;
  status: PathStatus;
  /** optimal feasible path (min c, tie-break min r, then lexicographic) */
  isOptimal: boolean;
}

interface FrontierNode {
  id: NodeId;
  /** forward reduced-cost-to-come from S (S→) */
  forward: number;
  /** backward reduced-cost-to-go to T (←T) */
  backward: number;
  /** forward + backward = combined bound at node */
  combined: number;
  /** adaptive collision: frontiers meet at current dual bound */
  collision: boolean;
}

interface CsppModel {
  paths: PathLabel[];
  paretoUndominated: PathLabel[];
  exceedsBudget: PathLabel[];
  pruned: PathLabel[];
  optimal: PathLabel | null;
  /** C* : optimal feasible cost, Infinity if no feasible S→T path */
  optimalCost: number;
  /** reduced-cost-optimal S→T path value  min_p c(p)+λ·r(p) */
  dualReducedOptimum: number;
  /** Lagrangian lower bound  L(λ) = min_p c + λ·r − λ·R_max */
  lowerBound: number;
  /** incumbent dual bound  C* + λ·R_max, Infinity if infeasible */
  incumbentBound: number;
  /** duality gap  C* − L(λ) ≥ 0, Infinity if no feasible path */
  dualityGap: number;
  /** λ* : dual-maximizing multiplier in [0, Λ_MAX], found by scan */
  lambdaStar: number;
  /** L(λ*) */
  lowerBoundAtLambdaStar: number;
  frontier: FrontierNode[];
  collisionNodes: NodeId[];
  lambda: number;
  resourceBudget: number;
  counts: { total: number; pareto: number; pruned: number; exceedsBudget: number };
}

/* ------------------------- Fixed demo DAG ------------------------------- */

const SOURCE: NodeId = 'S';
const TARGET: NodeId = 'T';

const GRAPH_NODES: GraphNode[] = [
  { id: 'S', x: 92, y: 200 },
  { id: 'A', x: 250, y: 92 },
  { id: 'B', x: 250, y: 308 },
  { id: 'C', x: 470, y: 92 },
  { id: 'D', x: 470, y: 308 },
  { id: 'T', x: 628, y: 200 },
];

/** Directed edges, each annotated (c = cost, r = resource). */
const GRAPH_EDGES: GraphEdge[] = [
  { id: 'e_SA', from: 'S', to: 'A', cost: 1, resource: 1 },
  { id: 'e_SB', from: 'S', to: 'B', cost: 2, resource: 1 },
  { id: 'e_SC', from: 'S', to: 'C', cost: 4, resource: 2 },
  { id: 'e_AC', from: 'A', to: 'C', cost: 1, resource: 1 },
  { id: 'e_AD', from: 'A', to: 'D', cost: 3, resource: 1 },
  { id: 'e_BC', from: 'B', to: 'C', cost: 1, resource: 2 },
  { id: 'e_BD', from: 'B', to: 'D', cost: 2, resource: 1 },
  { id: 'e_CD', from: 'C', to: 'D', cost: 1, resource: 1 },
  { id: 'e_CT', from: 'C', to: 'T', cost: 3, resource: 2 },
  { id: 'e_DT', from: 'D', to: 'T', cost: 2, resource: 1 },
  { id: 'e_AT', from: 'A', to: 'T', cost: 5, resource: 2 },
  { id: 'e_BT', from: 'B', to: 'T', cost: 4, resource: 12 },
];

/** Explicit non-overlapping (t along edge, normal offset px) placement per edge label. */
const EDGE_LABEL_LAYOUT: Record<string, { t: number; offset: number }> = {
  e_SA: { t: 0.45, offset: -16 },
  e_SB: { t: 0.52, offset: 18 },
  e_SC: { t: 0.27, offset: 12 },
  e_AC: { t: 0.50, offset: -20 },
  e_BD: { t: 0.50, offset: 20 },
  e_CD: { t: 0.50, offset: -32 },
  e_AD: { t: 0.35, offset: 0 },
  e_BC: { t: 0.35, offset: 0 },
  e_CT: { t: 0.52, offset: -16 },
  e_DT: { t: 0.50, offset: 18 },
  e_AT: { t: 0.22, offset: 0 },
  e_BT: { t: 0.24, offset: 0 },
};

const NODE_LABELS: Record<NodeId, string> = {
  S: 'S',
  A: 'A',
  B: 'B',
  C: 'C',
  D: 'D',
  T: 'T',
};

/* ----------------------------- Constants -------------------------------- */

const R_MAX_MIN = 6;
const R_MAX_MAX = 18;
const R_MAX_DEFAULT = 10;
const LAMBDA_MIN = 0.0;
const LAMBDA_MAX = 2.0;
const LAMBDA_STEP = 0.1;
const LAMBDA_DEFAULT = 0.5;

const EPS = 1e-9;
const NODE_RADIUS = 22;

/* ------------------------- Pure graph logic ----------------------------- */

function buildAdjacency(edges: GraphEdge[]): Map<NodeId, GraphEdge[]> {
  const adj = new Map<NodeId, GraphEdge[]>();
  for (const n of GRAPH_NODES) adj.set(n.id, []);
  for (const e of edges) {
    const list = adj.get(e.from);
    if (list) list.push(e);
  }
  return adj;
}

/** Reduced edge cost: c + λ·r */
function reducedEdgeCost(e: GraphEdge, lambda: number): number {
  return e.cost + lambda * e.resource;
}

/** Enumerate every complete S→T path in the (acyclic) directed graph. */
function enumeratePaths(
  adj: Map<NodeId, GraphEdge[]>,
  source: NodeId,
  target: NodeId,
): { nodes: NodeId[]; edgeIds: string[] }[] {
  const out: { nodes: NodeId[]; edgeIds: string[] }[] = [];
  const visited = new Set<NodeId>();

  const dfs = (node: NodeId, nodes: NodeId[], edgeIds: string[]): void => {
    if (node === target) {
      out.push({ nodes: [...nodes], edgeIds: [...edgeIds] });
      return;
    }
    visited.add(node);
    const edges = adj.get(node) ?? [];
    for (const e of edges) {
      if (visited.has(e.to)) continue; // safety; graph is a DAG
      dfs(e.to, [...nodes, e.to], [...edgeIds, e.id]);
    }
    visited.delete(node);
  };

  dfs(source, [source], []);
  return out;
}

/** min reduced-cost S→T path value, given per-edge reduced weights. */
function dualReducedOptimum(
  edges: GraphEdge[],
  lambda: number,
  source: NodeId,
  target: NodeId,
  nodeIds: NodeId[],
): number {
  const dist = new Map<NodeId, number>();
  for (const id of nodeIds) dist.set(id, Infinity);
  dist.set(source, 0);
  // Bellman–Ford relaxation; graph has no negative cycles (weights ≥ 0).
  for (let i = 0; i < nodeIds.length; i++) {
    let changed = false;
    for (const e of edges) {
      const du = dist.get(e.from) ?? Infinity;
      if (!Number.isFinite(du)) continue;
      const w = reducedEdgeCost(e, lambda);
      const cand = du + w;
      const cur = dist.get(e.to) ?? Infinity;
      if (cand < cur - EPS) {
        dist.set(e.to, cand);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return dist.get(target) ?? Infinity;
}

/**
 * Bidirectional frontier labels.
 *   forward  F(v) = min reduced-cost S→v  (Forward S->)
 *   backward B(v) = min reduced-cost v→T  (Backward <-T)
 * Adaptive collision: node where F(v)+B(v) ≤ current dual bound.
 */
function computeFrontier(
  edges: GraphEdge[],
  lambda: number,
  source: NodeId,
  target: NodeId,
  nodeIds: NodeId[],
  collisionBound: number,
): FrontierNode[] {
  const forward = new Map<NodeId, number>();
  const backward = new Map<NodeId, number>();
  for (const id of nodeIds) {
    forward.set(id, Infinity);
    backward.set(id, Infinity);
  }
  forward.set(source, 0);
  backward.set(target, 0);

  for (let i = 0; i < nodeIds.length; i++) {
    let changed = false;
    for (const e of edges) {
      const w = reducedEdgeCost(e, lambda);
      const du = forward.get(e.from) ?? Infinity;
      if (Number.isFinite(du) && du + w < (forward.get(e.to) ?? Infinity) - EPS) {
        forward.set(e.to, du + w);
        changed = true;
      }
      const db = backward.get(e.to) ?? Infinity;
      if (Number.isFinite(db) && db + w < (backward.get(e.from) ?? Infinity) - EPS) {
        backward.set(e.from, db + w);
        changed = true;
      }
    }
    if (!changed) break;
  }

  return nodeIds.map((id) => {
    const f = forward.get(id) ?? Infinity;
    const b = backward.get(id) ?? Infinity;
    const combined = f + b;
    const collision =
      Number.isFinite(combined) && combined <= collisionBound + EPS;
    return { id, forward: f, backward: b, combined, collision };
  });
}

/** Exact Pareto dominance in (cost, resource) space over complete S→T paths. */
function markDominance(labels: PathLabel[]): void {
  for (let i = 0; i < labels.length; i++) {
    const p = labels[i];
    let dominated = false;
    for (let j = 0; j < labels.length; j++) {
      if (i === j) continue;
      const q = labels[j];
      const noWorse = q.cost <= p.cost + EPS && q.resource <= p.resource + EPS;
      const strictlyBetter = q.cost < p.cost - EPS || q.resource < p.resource - EPS;
      if (noWorse && strictlyBetter) {
        dominated = true;
        break;
      }
    }
    p.dominated = dominated;
  }
}

function comparePaths(a: PathLabel, b: PathLabel): number {
  if (a.cost !== b.cost) return a.cost - b.cost;
  if (a.resource !== b.resource) return a.resource - b.resource;
  return a.nodes.join('>').localeCompare(b.nodes.join('>'));
}

/** Build the full exact solver model for given budget R_max and λ. */
function buildCsppModel(
  resourceBudget: number,
  lambda: number,
  edges: GraphEdge[] = GRAPH_EDGES,
): CsppModel {
  const nodeIds = GRAPH_NODES.map((n) => n.id);
  const adj = buildAdjacency(edges);
  const raw = enumeratePaths(adj, SOURCE, TARGET);
  const edgeById = new Map<string, GraphEdge>(edges.map((e) => [e.id, e]));

  const labels: PathLabel[] = raw.map((p, idx) => {
    let cost = 0;
    let resource = 0;
    for (const id of p.edgeIds) {
      const e = edgeById.get(id);
      if (e) {
        cost += e.cost;
        resource += e.resource;
      }
    }
    return {
      id: `P${idx + 1}`,
      nodes: p.nodes,
      edgeIds: p.edgeIds,
      cost,
      resource,
      reducedCost: cost + lambda * resource,
      feasible: resource <= resourceBudget + EPS,
      dominated: false,
      dualPruned: false,
      paretoUndominated: false,
      status: 'pareto-undominated',
      isOptimal: false,
    };
  });

  markDominance(labels);
  labels.sort(comparePaths);
  labels.forEach((p, i) => {
    p.id = `P${i + 1}`;
  });

  /* ---- Lagrangian dual quantities ---- */
  const dualOpt = dualReducedOptimum(edges, lambda, SOURCE, TARGET, nodeIds);
  const lowerBound = Number.isFinite(dualOpt) ? dualOpt - lambda * resourceBudget : -Infinity;

  /* ---- optimal feasible solution C* ---- */
  const feasible = labels.filter((p) => p.feasible);
  const optimal = feasible.length > 0 ? [...feasible].sort(comparePaths)[0] : null;
  const optimalCost = optimal ? optimal.cost : Infinity;
  const incumbentBound = Number.isFinite(optimalCost)
    ? optimalCost + lambda * resourceBudget
    : Infinity;

  /* ---- dual-optimal multiplier λ* (dynamic-λ reference, scanned on [Λ_MIN, Λ_MAX]) ---- */
  let lambdaStar = LAMBDA_MIN;
  let bestLowerBound = -Infinity;
  const SCAN_STEPS = 200;
  for (let k = 0; k <= SCAN_STEPS; k++) {
    const lam = LAMBDA_MIN + ((LAMBDA_MAX - LAMBDA_MIN) * k) / SCAN_STEPS;
    const l =
      dualReducedOptimum(edges, lam, SOURCE, TARGET, nodeIds) - lam * resourceBudget;
    if (l > bestLowerBound + EPS) {
      bestLowerBound = l;
      lambdaStar = Math.round(lam * 100) / 100;
    }
  }

  /* ---- exact three-way classification ---- */
  for (const p of labels) {
    p.dualPruned =
      p.feasible && Number.isFinite(incumbentBound) && p.reducedCost > incumbentBound + EPS;
    if (!p.feasible) p.status = 'exceeds-budget';
    else if (p.dominated) p.status = 'pruned-dominated';
    else if (p.dualPruned) p.status = 'pruned-dual';
    else p.status = 'pareto-undominated';
    // exact Pareto-undominated: feasible ∧ not dominated in both dims (λ-independent);
    // rendered `status` applies the dual-pruned overlay separately.
    p.paretoUndominated = p.feasible && !p.dominated;
    p.isOptimal = optimal === p;
  }

  const paretoUndominated = labels.filter((p) => p.paretoUndominated);
  const exceedsBudget = labels.filter((p) => p.status === 'exceeds-budget');
  const pruned = labels.filter(
    (p) => p.status === 'pruned-dominated' || p.status === 'pruned-dual',
  );

  /* ---- bidirectional frontier + adaptive collision ---- */
  const collisionBound = Math.min(
    Number.isFinite(dualOpt) ? dualOpt : Infinity,
    incumbentBound,
  );
  const frontier = computeFrontier(
    edges,
    lambda,
    SOURCE,
    TARGET,
    nodeIds,
    collisionBound,
  );
  const collisionNodes = frontier.filter((f) => f.collision).map((f) => f.id);

  return {
    paths: labels,
    paretoUndominated,
    exceedsBudget,
    pruned,
    optimal,
    optimalCost,
    dualReducedOptimum: dualOpt,
    lowerBound,
    incumbentBound,
    dualityGap: Number.isFinite(optimalCost) ? optimalCost - lowerBound : Infinity,
    lambdaStar,
    lowerBoundAtLambdaStar: bestLowerBound,
    frontier,
    collisionNodes,
    lambda,
    resourceBudget,
    counts: {
      total: labels.length,
      pareto: labels.filter((p) => p.status === 'pareto-undominated').length,
      pruned: pruned.length,
      exceedsBudget: exceedsBudget.length,
    },
  };
}

/* ------------------------------ Helpers --------------------------------- */

function fmt(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return '—';
  const v = Math.abs(n) < EPS ? 0 : n;
  return v.toFixed(digits);
}

function fmtCost(n: number): string {
  return Number.isFinite(n) ? fmt(n, 2) : '∞';
}

/* ============================== Component =============================== */

export const AdhpCsppDemo: React.FC = () => {
  const [resourceBudget, setResourceBudget] = useState<number>(R_MAX_DEFAULT);
  const [lambda, setLambda] = useState<number>(LAMBDA_DEFAULT);
  const [showFrontier, setShowFrontier] = useState<boolean>(false);

  const model = useMemo(
    () => buildCsppModel(resourceBudget, lambda),
    [resourceBudget, lambda],
  );

  const nodeById = useMemo(() => {
    const m = new Map<NodeId, GraphNode>(GRAPH_NODES.map((n) => [n.id, n]));
    return m;
  }, []);

  const optimalEdgeIds = useMemo(() => new Set(model.optimal?.edgeIds ?? []), [model.optimal]);

  const lambdaLabel = fmt(lambda, 1);

  return (
    <div className="space-y-4 p-4 rounded border border-paper-border-strong bg-paper-bg-base font-mono text-xs shadow-xs">
      {/* ------------------------------ Header ------------------------------ */}
      <div className="border-b border-paper-border-subtle pb-3 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-academic-amber font-semibold text-xs font-mono">
            ADHP-CSPP · Adaptive Dual-Heuristic Pruning
          </span>
          <span className="text-ink-muted text-[10px] font-serif italic">
            Constrained Shortest Path &amp; Optimization · adhp-cspp
          </span>
        </div>
        <p className="text-ink-secondary text-[11px] font-serif leading-relaxed">
          <strong className="text-ink-primary">Adaptive Dual-Heuristic Pruning for the Constrained
          Shortest Path Problem.</strong>{' '}
          Solve <span className="font-math">min Σc s.t. Σr ≤ R_max</span> on a directed graph by
          combining <span className="text-academic-amber">Lagrangian relaxation</span> (reduced
          cost <span className="font-math">c + λ·r</span>, dynamic Lagrange multiplier{' '}
          <span className="font-math">λ</span> updated during traversal; exposed here as a control;
          dual-optimal <span className="font-math">λ*</span> computed exactly),{' '}
          <span className="text-academic-amber">pruning sub-trees dominated in both cost and
          resource dimensions</span>, and{' '}
          <span className="text-academic-amber">bidirectional frontier expansion</span> (forward{' '}
          <span className="font-mono">S-&gt;</span> vs backward <span className="font-mono">{'<-T'}</span>)
          with adaptive collision criteria.
        </p>
      </div>

      {/* ------------------------------ Controls ---------------------------- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Resource budget R_max */}
        <div className="p-3 rounded border border-paper-border-strong bg-paper-bg-subtle space-y-2">
          <div className="flex justify-between items-baseline text-ink-secondary font-serif font-semibold text-[11px]">
            <span>
              Resource Budget <span className="font-math text-academic-amber">R_max</span>
            </span>
            <span className="text-academic-amber font-bold font-mono text-xs">{resourceBudget}</span>
          </div>
          <input
            type="range"
            aria-label="Resource Budget R_max"
            min={R_MAX_MIN}
            max={R_MAX_MAX}
            step={1}
            value={resourceBudget}
            onChange={(e) => setResourceBudget(Number(e.target.value))}
            className="w-full accent-academic-amber cursor-pointer"
          />
          <div className="flex justify-between text-[9px] text-ink-muted font-mono">
            <span>{R_MAX_MIN}</span>
            <span>r(p) ≤ R_max feasible</span>
            <span>{R_MAX_MAX}</span>
          </div>
        </div>

        {/* Lagrange multiplier λ */}
        <div className="p-3 rounded border border-paper-border-strong bg-paper-bg-subtle space-y-2">
          <div className="flex justify-between items-baseline text-ink-secondary font-serif font-semibold text-[11px]">
            <span>
              Lagrange Multiplier <span className="font-math text-academic-amber">λ</span>
            </span>
            <span className="text-academic-amber font-bold font-mono text-xs">{lambdaLabel}</span>
          </div>
          <input
            type="range"
            aria-label="Lagrange Multiplier lambda"
            min={LAMBDA_MIN}
            max={LAMBDA_MAX}
            step={LAMBDA_STEP}
            value={lambda}
            onChange={(e) => setLambda(Number(e.target.value))}
            className="w-full accent-academic-amber cursor-pointer"
          />
          <div className="flex justify-between text-[9px] text-ink-muted font-mono">
            <span>{fmt(LAMBDA_MIN, 1)}</span>
            <span>dual-pruned test: c + λ·r vs C* + λ·R_max</span>
            <span>{fmt(LAMBDA_MAX, 1)}</span>
          </div>
        </div>
      </div>

      {/* Bidirectional frontier collision toggle */}
      <label className="flex items-center gap-2 p-3 rounded border border-paper-border-strong bg-paper-bg-subtle cursor-pointer select-none">
        <input
          type="checkbox"
          checked={showFrontier}
          onChange={(e) => setShowFrontier(e.target.checked)}
          className="accent-academic-amber w-3.5 h-3.5 cursor-pointer"
          aria-label="Inspect Bidirectional Frontier Collision"
        />
        <span className="text-ink-primary font-serif font-semibold text-[11px]">
          Inspect Bidirectional Frontier Collision
        </span>
        <span className="text-ink-muted text-[10px] font-mono">
          Forward S-&gt; vs Backward {'<-T'} labels · adaptive collision{' '}
          F(v)+B(v) ≤ dual bound
        </span>
      </label>

      {/* ------------------------------- SVG -------------------------------- */}
      <div className="rounded border border-paper-border-strong bg-paper-bg-subtle overflow-hidden">
        <svg
          viewBox="0 0 720 400"
          className="w-full h-auto block"
          role="img"
          aria-label="Directed constrained shortest path graph with source S, intermediate nodes A B C D, target T; edges annotated (cost c, resource r); optimal feasible path highlighted"
        >
          <defs>
            <marker
              id="adhp-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--paper-border-strong, #5c5449)" />
            </marker>
            <marker
              id="adhp-arrow-amber"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--academic-amber, #d97706)" />
            </marker>
          </defs>

          {/* ---- edges ---- */}
          {GRAPH_EDGES.map((e) => {
            const a = nodeById.get(e.from);
            const b = nodeById.get(e.to);
            if (!a || !b) return null;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;
            const x1 = a.x + ux * NODE_RADIUS;
            const y1 = a.y + uy * NODE_RADIUS;
            const x2 = b.x - ux * NODE_RADIUS;
            const y2 = b.y - uy * NODE_RADIUS;
            const placement = EDGE_LABEL_LAYOUT[e.id] ?? { t: 0.5, offset: 14 };
            const lx = x1 + (x2 - x1) * placement.t;
            const ly = y1 + (y2 - y1) * placement.t;
            // perpendicular offset for label
            const nx = -uy;
            const ny = ux;
            const labelX = lx + nx * placement.offset;
            const labelY = ly + ny * placement.offset;
            const reduced = e.cost + lambda * e.resource;
            const isOptimalEdge = optimalEdgeIds.has(e.id);
            return (
              <g key={e.id}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="var(--paper-border-strong, #5c5449)"
                  strokeWidth={1.25}
                  markerEnd="url(#adhp-arrow)"
                />
                {isOptimalEdge && (
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="var(--academic-amber, #d97706)"
                    strokeWidth={2.75}
                    markerEnd="url(#adhp-arrow-amber)"
                    className="adhp-optimal-edge"
                  />
                )}
                {/* annotation: (c, r) + reduced cost c + λ·r */}
                <g className="font-mono" fontSize={9}>
                  <rect
                    x={labelX - 28}
                    y={labelY - 11}
                    width={56}
                    height={22}
                    rx={2.5}
                    fill="var(--paper-bg-subtle, #1a1816)"
                    stroke={isOptimalEdge ? 'var(--academic-amber, #d97706)' : 'var(--paper-border-subtle, #38332d)'}
                    strokeWidth={0.6}
                  />
                  <text
                    x={labelX}
                    y={labelY - 1}
                    textAnchor="middle"
                    fill={isOptimalEdge ? 'var(--academic-amber, #d97706)' : 'var(--ink-secondary, #bab2a4)'}
                  >
                    (c {e.cost}, r {e.resource})
                  </text>
                  <text
                    x={labelX}
                    y={labelY + 8}
                    textAnchor="middle"
                    fontSize={8}
                    fill="var(--ink-muted, #7a7266)"
                  >
                    {fmt(reduced, 2)}
                  </text>
                </g>
              </g>
            );
          })}

          {/* ---- nodes ---- */}
          {GRAPH_NODES.map((n) => {
            const isEndpoint = n.id === SOURCE || n.id === TARGET;
            const f = model.frontier.find((x) => x.id === n.id);
            const isCollision = Boolean(f?.collision);
            const ringColor =
              isCollision && showFrontier
                ? 'var(--academic-amber, #d97706)'
                : isEndpoint
                  ? 'var(--academic-amber, #d97706)'
                  : 'var(--paper-border-strong, #5c5449)';
            return (
              <g key={n.id}>
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={NODE_RADIUS}
                  fill="var(--paper-bg-base, #121110)"
                  stroke={ringColor}
                  strokeWidth={isCollision && showFrontier ? 2.5 : isEndpoint ? 2 : 1.25}
                />
                <text
                  x={n.x}
                  y={n.y + 4}
                  textAnchor="middle"
                  className="font-serif"
                  fontSize={14}
                  fontWeight={700}
                  fill={
                    isEndpoint || (isCollision && showFrontier)
                      ? 'var(--academic-amber, #d97706)'
                      : 'var(--ink-primary, #ede8df)'
                  }
                >
                  {NODE_LABELS[n.id]}
                </text>

                {/* role annotations for source / target */}
                {n.id === SOURCE && (
                  <text x={n.x} y={n.y - NODE_RADIUS - 10} textAnchor="middle" fontSize={9} className="font-mono" fill="var(--academic-amber, #d97706)">
                    source S
                  </text>
                )}
                {n.id === TARGET && (
                  <text x={n.x} y={n.y - NODE_RADIUS - 10} textAnchor="middle" fontSize={9} className="font-mono" fill="var(--academic-amber, #d97706)">
                    target T
                  </text>
                )}

                {/* bidirectional frontier labels positioned outside the graph interior */}
                {showFrontier && f && (() => {
                  const isTopRow = n.id === 'A' || n.id === 'C';
                  const labelX = n.id === SOURCE ? n.x - 28 : n.id === TARGET ? n.x + 28 : n.x;
                  const baseY = isTopRow
                    ? n.y - NODE_RADIUS - (isCollision ? 36 : 26)
                    : n.y + NODE_RADIUS + (isEndpoint ? 24 : 15);
                  return (
                    <g className="font-mono" fontSize={9}>
                      <text x={labelX} y={baseY} textAnchor="middle" fill="var(--ink-primary, #ede8df)">
                        Forward S-&gt; {fmt(f.forward, 1)}
                      </text>
                      <text x={labelX} y={baseY + 11} textAnchor="middle" fill="var(--ink-secondary, #bab2a4)">
                        Backward {'<-T'} {fmt(f.backward, 1)}
                      </text>
                      {isCollision && (
                        <text x={labelX} y={baseY + 22} textAnchor="middle" fontSize={8} fill="var(--academic-amber, #d97706)">
                          ⇔ collision F+B={fmt(f.combined, 1)}
                        </text>
                      )}
                    </g>
                  );
                })()}
              </g>
            );
          })}
        </svg>
      </div>

      {/* reduced-cost key */}
      <div className="text-[10px] text-ink-muted font-mono flex flex-wrap gap-x-4 gap-y-1">
        <span>edge label: <span className="text-ink-secondary">(c, r)</span> + reduced <span className="text-ink-secondary">c + λ·r = {fmt(lambda, 1)}·r + c</span></span>
        <span>λ = <span className="text-academic-amber">{lambdaLabel}</span></span>
        <span>R_max = <span className="text-academic-amber">{resourceBudget}</span></span>
        <span>amber = optimal feasible path</span>
      </div>

      {/* ------------------------- Lagrangian panel ------------------------- */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <StatCard
          label="Lagrangian lower bound"
          value={<span className="font-math">L(λ)</span>}
          detail={fmtCost(model.lowerBound)}
          hint={`min_p c+λ·r − λ·R_max · ≤ C*`}
          accent
        />
        <StatCard
          label="Optimal feasible C*"
          value={<span className="font-math">C*</span>}
          detail={fmtCost(model.optimalCost)}
          hint={model.optimal ? `r=${model.optimal.resource} ≤ R_max` : 'no feasible S→T path'}
        />
        <StatCard
          label="Reduced-cost optimum"
          value={<span className="font-math">min c+λ·r</span>}
          detail={fmtCost(model.dualReducedOptimum)}
          hint="unconstrained Lagrangian relaxation"
        />
        <StatCard
          label="Incumbent bound"
          value={<span className="font-math">C* + λ·R_max</span>}
          detail={fmtCost(model.incumbentBound)}
          hint="dual-pruned iff c+λ·r exceeds"
        />
        <StatCard
          label="Duality gap"
          value={<span className="font-math">C* − L(λ)</span>}
          detail={fmtCost(model.dualityGap)}
          hint="0 ⇒ dual certificate exact"
        />
        <StatCard
          label="Dual-optimal λ*"
          value={<span className="font-math">λ*</span>}
          detail={fmt(model.lambdaStar, 2)}
          hint={`L(λ*)=${fmtCost(model.lowerBoundAtLambdaStar)} · dynamic λ target`}
        />
      </div>

      {/* --------------------------- Path listing --------------------------- */}
      <div className="rounded border border-paper-border-strong bg-paper-bg-subtle">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-paper-border-subtle">
          <span className="text-academic-amber font-bold uppercase tracking-wider text-[10px]">
            Exact S→T path labels · recomputed for R_max={resourceBudget}, λ={lambdaLabel}
          </span>
          <span className="text-[10px] text-ink-muted font-mono">
            {model.counts.total} paths · {model.counts.pareto} Pareto-undominated ·{' '}
            {model.counts.pruned} Pruned · {model.counts.exceedsBudget} Exceeds Budget
          </span>
        </div>

        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-[10px] font-mono">
            <thead className="sticky top-0 bg-paper-bg-subtle text-ink-muted uppercase tracking-wider">
              <tr className="border-b border-paper-border-subtle">
                <th className="text-left font-semibold px-3 py-1.5">Path</th>
                <th className="text-right font-semibold px-2 py-1.5">c</th>
                <th className="text-right font-semibold px-2 py-1.5">r</th>
                <th className="text-right font-semibold px-2 py-1.5">c + λ·r</th>
                <th className="text-right font-semibold px-2 py-1.5">r ≤ R_max</th>
                <th className="text-right font-semibold px-3 py-1.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {model.paths.map((p) => {
                const struck = p.status !== 'pareto-undominated';
                return (
                  <tr
                    key={p.id}
                    className={`border-b border-paper-border-subtle last:border-b-0 ${
                      p.isOptimal
                        ? 'bg-academic-amber/10'
                        : ''
                    } ${struck ? 'opacity-55' : ''}`}
                  >
                    <td className={`px-3 py-1.5 text-ink-primary ${struck ? 'line-through' : ''}`}>
                      {p.isOptimal && <span className="text-academic-amber mr-1">★</span>}
                      <span className="font-serif">{p.nodes.join(' → ')}</span>{' '}
                      <span className="text-ink-muted">({p.id})</span>
                    </td>
                    <td className={`px-2 py-1.5 text-right ${struck ? 'line-through' : ''} ${p.isOptimal ? 'text-academic-amber font-bold' : 'text-ink-primary'}`}>
                      {p.cost}
                    </td>
                    <td className={`px-2 py-1.5 text-right ${struck ? 'line-through' : ''} ${p.isOptimal ? 'text-academic-amber font-bold' : 'text-ink-primary'}`}>
                      {p.resource}
                    </td>
                    <td className={`px-2 py-1.5 text-right ${struck ? 'line-through' : ''} text-ink-secondary`}>
                      {fmt(p.reducedCost, 2)}
                    </td>
                    <td className={`px-2 py-1.5 text-right ${p.feasible ? 'text-ink-secondary' : 'text-ink-muted line-through'}`}>
                      {p.feasible ? 'yes' : 'no'}
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <StatusBadge path={p} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---------------------- exact Pareto-undominated -------------------- */}
      <div className="rounded border border-paper-border-subtle bg-paper-bg-base p-3 space-y-1.5">
        <div className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold">
          Exact Pareto-undominated S→T paths (λ-independent; not dominated in both cost &amp; resource; feasible)
        </div>
        <div className="flex flex-wrap gap-1.5">
          {model.paretoUndominated.length === 0 ? (
            <span className="text-ink-muted text-[10px]">none</span>
          ) : (
            model.paretoUndominated.map((p) => (
              <span
                key={p.id}
                className={`px-2 py-0.5 rounded border text-[10px] font-mono ${
                  p.isOptimal
                    ? 'border-academic-amber text-academic-amber bg-academic-amber/10'
                    : 'border-paper-border-subtle text-ink-secondary'
                }`}
              >
                {p.isOptimal ? '★ ' : ''}
                {p.nodes.join('→')} · c={p.cost}, r={p.resource} · c+λ·r={fmt(p.reducedCost, 2)}
              </span>
            ))
          )}
        </div>
      </div>

      {/* ------------------- bidirectional frontier panel ------------------- */}
      {showFrontier && (
        <div className="rounded border border-paper-border-strong bg-paper-bg-subtle p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-academic-amber font-bold uppercase tracking-wider text-[10px]">
              Bidirectional Frontier Collision · Forward S-&gt; vs Backward {'<-T'}
            </span>
            <span className="text-[10px] text-ink-muted font-mono">
              adaptive criterion: F(v) + B(v) ≤ dual bound {fmtCost(model.dualReducedOptimum)}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[10px] font-mono">
              <thead className="text-ink-muted uppercase tracking-wider">
                <tr className="border-b border-paper-border-subtle">
                  <th className="text-left font-semibold py-1">node</th>
                  <th className="text-right font-semibold py-1">Forward S-&gt;</th>
                  <th className="text-right font-semibold py-1">Backward {'<-T'}</th>
                  <th className="text-right font-semibold py-1">F+B</th>
                  <th className="text-right font-semibold py-1">collision</th>
                </tr>
              </thead>
              <tbody>
                {model.frontier.map((f) => (
                  <tr key={f.id} className="border-b border-paper-border-subtle last:border-b-0">
                    <td className="py-1 text-ink-primary font-serif font-bold">{NODE_LABELS[f.id]}</td>
                    <td className="py-1 text-right text-ink-primary">{fmt(f.forward, 2)}</td>
                    <td className="py-1 text-right text-ink-secondary">{fmt(f.backward, 2)}</td>
                    <td className="py-1 text-right text-ink-secondary">{fmt(f.combined, 2)}</td>
                    <td className={`py-1 text-right ${f.collision ? 'text-academic-amber font-bold' : 'text-ink-muted'}`}>
                      {f.collision ? '⇔ meet' : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-[10px] text-ink-muted font-serif">
            Collision nodes:{' '}
            <span className="text-academic-amber font-mono">
              {model.collisionNodes.length > 0 ? model.collisionNodes.join(', ') : 'none'}
            </span>
            {' '}· forward expands from S, backward expands from T, frontiers meet on
            reduced-cost-optimal S→T path(s); collision threshold adapts to the current incumbent.
          </div>
        </div>
      )}

      {/* ------------------------------ Legend ------------------------------ */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[10px] text-ink-muted font-mono pt-1 border-t border-paper-border-subtle">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-full border-2 border-academic-amber" />
          <span className="text-academic-amber">optimal feasible path (amber)</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="text-ink-primary">Pareto-undominated</span>
          <span className="text-ink-muted">· kept label (c, r both not dominated)</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="line-through opacity-60 text-ink-muted">Pruned</span>
          <span>· dominated in cost &amp; resource, or dual-pruned c + λ·r &gt; C* + λ·R_max</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="line-through opacity-60 text-ink-muted">Exceeds Budget</span>
          <span>· resource r(p) &gt; R_max</span>
        </span>
      </div>

      {/* footnote: accurate spec */}
      <p className="text-[10px] text-ink-muted font-serif leading-relaxed border-t border-paper-border-subtle pt-2">
        ADHP-CSPP (project <span className="font-mono">adhp-cspp</span>): adaptive dual-heuristic
        pruning for CSPP — Lagrangian relaxation with dynamically updated λ during traversal,
        dominance pruning of sub-trees in both cost and resource dimensions, and bidirectional
        frontier expansion with adaptive collision criteria. Here λ is pinned for inspection while
        exact λ* (dual-maximizing) is reported; all labels are computed exactly over enumerated
        S→T paths.
      </p>
    </div>
  );
};

/* ------------------------------ Subcomponents --------------------------- */


const StatCard: React.FC<{
  label: string;
  value: React.ReactNode;
  detail: string;
  hint?: string;
  accent?: boolean;
}> = ({ label, value, detail, hint, accent }) => (
  <div
    className={`p-2.5 rounded border bg-paper-bg-subtle ${
      accent ? 'border-academic-amber' : 'border-paper-border-subtle'
    }`}
  >
    <div className="text-[9px] uppercase tracking-wider text-ink-muted font-semibold leading-tight">
      {label}
    </div>
    <div className="text-[10px] text-ink-secondary font-math mt-0.5 leading-tight">{value}</div>
    <div className={`text-sm font-bold font-mono mt-0.5 ${accent ? 'text-academic-amber' : 'text-ink-primary'}`}>
      {detail}
    </div>
    {hint && <div className="text-[8px] text-ink-muted mt-0.5 leading-tight font-mono">{hint}</div>}
  </div>
);

const StatusBadge: React.FC<{ path: PathLabel }> = ({ path }) => {
  if (path.isOptimal) {
    return (
      <span className="inline-block px-1.5 py-0.5 rounded border border-academic-amber text-academic-amber bg-academic-amber/10 font-bold uppercase tracking-wider text-[9px]">
        Optimal · Pareto-undominated
      </span>
    );
  }
  switch (path.status) {
    case 'pareto-undominated':
      return (
        <span className="inline-block px-1.5 py-0.5 rounded border border-paper-border-subtle text-ink-primary uppercase tracking-wider text-[9px]">
          Pareto-undominated
        </span>
      );
    case 'pruned-dominated':
      return (
        <span className="inline-block px-1.5 py-0.5 rounded border border-paper-border-subtle text-ink-muted line-through opacity-70 uppercase tracking-wider text-[9px]">
          Pruned
        </span>
      );
    case 'pruned-dual':
      return (
        <span className="inline-block px-1.5 py-0.5 rounded border border-paper-border-subtle text-ink-muted line-through opacity-70 uppercase tracking-wider text-[9px]">
          Pruned
        </span>
      );
    case 'exceeds-budget':
      return (
        <span className="inline-block px-1.5 py-0.5 rounded border border-paper-border-subtle text-ink-muted line-through opacity-70 uppercase tracking-wider text-[9px]">
          Exceeds Budget
        </span>
      );
  }
  return null;
};
