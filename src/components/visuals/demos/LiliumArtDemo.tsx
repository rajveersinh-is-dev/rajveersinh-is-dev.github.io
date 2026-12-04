import React, { useEffect, useMemo, useRef, useState } from 'react';
import { subscribeFrame, type FrameHandle } from '../../../utils/rafScheduler';
import { usePreferences } from '../../../context';

/**
 * Lilium Mathematical Art — interactive discrete-differential-geometry visualizer.
 *
 * Lilium Mathematical Art is algorithmic generation of complex geometric forms,
 * high-order parametric curves, and topological manifolds (minimal surfaces,
 * Mobius variations) rendered with discrete differential geometry curvature
 * coloring and custom Bayer/ASCII stipple dithering.
 *
 * Surfaces:
 *  - Mobius Manifold:        non-orientable Mobius strip with k half-twists.
 *  - Enneper Minimal Surface: order-k Enneper minimal surface (Weierstrass–Enneper,
 *                             f = 1, g = z^k), zero mean curvature everywhere.
 *  - Harmonic Rose:          spherical harmonic rose surface, k-fold petal symmetry.
 *
 * Discrete curvature: per-vertex Gaussian curvature K via angle defect
 * (K_i = 2π − Σθ, π − Σθ on boundary) on a triangulated mesh; Gauss–Bonnet
 * total ΣK and Euler characteristic χ = V − E + F reported alongside
 * analytically-known genus and symmetry order, all recomputed from k.
 *
 * Motion: shared subscribeFrame scheduler with { element: canvas };
 * crisp static frame painted immediately; continuous animation skipped when
 * calmMode or prefers-reduced-motion is active; canvas.getContext('2d') == null
 * handled cleanly (jsdom).
 */

type SurfaceId = 'mobius' | 'enneper' | 'rose';
type RenderStyle = 'curvature' | 'bayer-dither';

const SURFACES: ReadonlyArray<{ id: SurfaceId; label: string }> = [
  { id: 'mobius', label: 'Mobius Manifold' },
  { id: 'enneper', label: 'Enneper Minimal Surface' },
  { id: 'rose', label: 'Harmonic Rose' },
];

const RENDER_STYLES: ReadonlyArray<{ id: RenderStyle; label: string }> = [
  { id: 'curvature', label: 'Curvature Shading' },
  { id: 'bayer-dither', label: 'Bayer 4x4 Dither' },
];

const ORDER_MIN = 1;
const ORDER_MAX = 6;

// Classic ordered-dithering threshold matrix (Bayer 4x4).
const BAYER_4X4: ReadonlyArray<ReadonlyArray<number>> = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

// ---------------------------------------------------------------------------
// Vector math
// ---------------------------------------------------------------------------

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const vSub = (a: Vec3, b: Vec3): Vec3 => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const vScale = (a: Vec3, s: number): Vec3 => v3(a.x * s, a.y * s, a.z * s);
const vDot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const vCross = (a: Vec3, b: Vec3): Vec3 =>
  v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const vLen = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
const vNorm = (a: Vec3): Vec3 => {
  const l = vLen(a);
  return l > 1e-9 ? vScale(a, 1 / l) : v3(0, 0, 1);
};
const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);

// ---------------------------------------------------------------------------
// Complex arithmetic (for the order-k Enneper Weierstrass–Enneper parametrization)
// ---------------------------------------------------------------------------

interface Complex {
  re: number;
  im: number;
}

const cMul = (a: Complex, b: Complex): Complex => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
});

function cPowInt(z: Complex, n: number): Complex {
  let result: Complex = { re: 1, im: 0 };
  for (let i = 0; i < n; i++) result = cMul(result, z);
  return result;
}

// ---------------------------------------------------------------------------
// Exact parametric surfaces
// ---------------------------------------------------------------------------

/** Mobius strip with k half-twists. u ∈ [0, 2π], v ∈ [−w, w]. */
function evalMobius(u: number, v: number, k: number, R = 1.2): Vec3 {
  const half = (k * u) / 2;
  const r = R + v * Math.cos(half);
  return v3(r * Math.cos(u), r * Math.sin(u), v * Math.sin(half));
}

/**
 * Order-k Enneper minimal surface, Weierstrass–Enneper data f = 1, g = z^k.
 * With z = u + iv, real minimal immersion (zero mean curvature):
 *   X = Re( z − z^{2k+1} / (2k+1) )
 *   Y = Re( −i z − i z^{2k+1} / (2k+1) ) = v + Im( z^{2k+1} ) / (2k+1)
 *   Z = Re( 2 z^{k+1} / (k+1) )
 * Reduces to the classic Enneper surface for k = 1.
 */
function evalEnneper(u: number, v: number, k: number): Vec3 {
  const z: Complex = { re: u, im: v };
  const zTwist = cPowInt(z, 2 * k + 1);
  const zNext = cPowInt(z, k + 1);
  const twoK1 = 2 * k + 1;
  const k1 = k + 1;
  return v3(
    z.re - zTwist.re / twoK1,
    v + zTwist.im / twoK1,
    (2 * zNext.re) / k1,
  );
}

/** Spherical harmonic rose surface: k-fold petal modulation on a sphere. u ∈ [0, 2π], v ∈ [0, π]. */
function evalRose(u: number, v: number, k: number): Vec3 {
  const amp = 0.35;
  const base = 1.0;
  const rho = base + amp * Math.cos(k * u) * Math.sin(v);
  const sv = Math.sin(v);
  return v3(rho * sv * Math.cos(u), rho * sv * Math.sin(u), rho * Math.cos(v));
}

// ---------------------------------------------------------------------------
// Triangulated mesh construction
// ---------------------------------------------------------------------------

interface TriMesh {
  positions: Vec3[];
  triangles: number[]; // flat triplets of vertex indices
}

const vertexKey = (p: Vec3): string =>
  `${Math.round(p.x * 1e5)},${Math.round(p.y * 1e5)},${Math.round(p.z * 1e5)}`;

/** Parametric grid mesh with optional seam wrapping; coincident vertices merged by key. */
function buildKeyedMesh(
  nu: number,
  nv: number,
  uRange: readonly [number, number],
  vRange: readonly [number, number],
  evaluate: (u: number, v: number) => Vec3,
  closeU: boolean,
  closeV: boolean,
): TriMesh {
  const [uMin, uMax] = uRange;
  const [vMin, vMax] = vRange;
  const keyToIndex = new Map<string, number>();
  const positions: Vec3[] = [];
  const grid: number[][] = [];

  for (let i = 0; i <= nu; i++) {
    const u = uMin + ((uMax - uMin) * i) / nu;
    const row: number[] = [];
    for (let j = 0; j <= nv; j++) {
      const v = vMin + ((vMax - vMin) * j) / nv;
      const p = evaluate(u, v);
      const key = vertexKey(p);
      let idx = keyToIndex.get(key);
      if (idx === undefined) {
        idx = positions.length;
        keyToIndex.set(key, idx);
        positions.push(p);
      }
      row.push(idx);
    }
    grid.push(row);
  }

  const triangles: number[] = [];
  const wrapI = (i: number): number => (closeU ? ((i % nu) + nu) % nu : i);
  const wrapJ = (j: number): number => (closeV ? ((j % nv) + nv) % nv : j);

  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = grid[wrapI(i)][wrapJ(j)];
      const b = grid[wrapI(i + 1)][wrapJ(j)];
      const c = grid[wrapI(i + 1)][wrapJ(j + 1)];
      const d = grid[wrapI(i)][wrapJ(j + 1)];
      if (a !== b && b !== c && a !== c) triangles.push(a, b, c);
      if (a !== c && c !== d && a !== d) triangles.push(a, c, d);
    }
  }

  return { positions, triangles };
}

/** Mobius strip mesh with correct non-orientable seam stitching for k half-twists. */
function buildMobiusMesh(nu: number, nv: number, k: number, R = 1.2, w = 0.45): TriMesh {
  const positions: Vec3[] = [];
  const nU = Math.max(8, nu);
  const nV = Math.max(2, nv);
  const flipped = k % 2 === 1;

  for (let i = 0; i < nU; i++) {
    const u = (2 * Math.PI * i) / nU;
    for (let j = 0; j <= nV; j++) {
      const v = -w + (2 * w * j) / nV;
      positions.push(evalMobius(u, v, k, R));
    }
  }

  const triangles: number[] = [];
  const corner = (i: number, j: number): number => {
    if (i >= nU) {
      // seam: wrap to first column; odd k flips v across the seam
      return flipped ? nV - j : j;
    }
    return i * (nV + 1) + j;
  };

  for (let i = 0; i < nU; i++) {
    for (let j = 0; j < nV; j++) {
      const a = corner(i, j);
      const b = corner(i + 1, j);
      const c = corner(i + 1, j + 1);
      const d = corner(i, j + 1);
      if (a !== b && b !== c && a !== c) triangles.push(a, b, c);
      if (a !== c && c !== d && a !== d) triangles.push(a, c, d);
    }
  }

  return { positions, triangles };
}

/** Build the raw (un-normalized) triangle mesh for a surface + order k. */
function buildSurfaceMesh(surface: SurfaceId, k: number): TriMesh {
  switch (surface) {
    case 'mobius':
      return buildMobiusMesh(96, 24, k);
    case 'enneper': {
      const range = 1.1 / Math.sqrt(k);
      return buildKeyedMesh(64, 64, [-range, range], [-range, range], (u, v) => evalEnneper(u, v, k), false, false);
    }
    case 'rose':
      return buildKeyedMesh(96, 48, [0, Math.PI * 2], [0, Math.PI], (u, v) => evalRose(u, v, k), true, false);
  }
}

/** Center mesh at origin and scale to unit radius for rendering. */
function normalizedMesh(mesh: TriMesh): TriMesh {
  if (mesh.positions.length === 0) return mesh;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const p of mesh.positions) {
    cx += p.x;
    cy += p.y;
    cz += p.z;
  }
  const n = mesh.positions.length;
  const center = v3(cx / n, cy / n, cz / n);
  let maxR = 1e-6;
  for (const p of mesh.positions) {
    const d = vLen(vSub(p, center));
    if (d > maxR) maxR = d;
  }
  const s = 1 / maxR;
  return {
    positions: mesh.positions.map((p) => vScale(vSub(p, center), s)),
    triangles: mesh.triangles,
  };
}

// ---------------------------------------------------------------------------
// Discrete differential geometry: angle-defect Gaussian curvature + topology
// ---------------------------------------------------------------------------

function triangleAngle(a: Vec3, b: Vec3, c: Vec3): number {
  const u = vSub(b, a);
  const w = vSub(c, a);
  const lu = vLen(u);
  const lw = vLen(w);
  if (lu < 1e-12 || lw < 1e-12) return 0;
  const cosA = clamp(vDot(u, w) / (lu * lw), -1, 1);
  return Math.acos(cosA);
}

interface CurvatureAnalysis {
  vertexK: number[]; // per-vertex discrete Gaussian curvature (angle defect)
  kMin: number;
  kMax: number;
  kMeanInterior: number;
  kTotal: number; // Σ K over all vertices (Gauss–Bonnet total)
  eulerCharacteristic: number; // χ = V − E + F
  vertexCount: number;
  edgeCount: number;
  triangleCount: number;
}

/** Discrete Gaussian curvature K at every vertex + combinatorial topology. */
function analyzeCurvature(mesh: TriMesh): CurvatureAnalysis {
  const n = mesh.positions.length;
  const angleSum = new Array<number>(n).fill(0);
  const incident = new Array<number>(n).fill(0);
  const edgeMap = new Map<string, number>();

  const edgeKey = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const addEdge = (a: number, b: number): void => {
    const key = edgeKey(a, b);
    edgeMap.set(key, (edgeMap.get(key) ?? 0) + 1);
  };

  const triCount = mesh.triangles.length / 3;
  for (let t = 0; t < mesh.triangles.length; t += 3) {
    const ia = mesh.triangles[t];
    const ib = mesh.triangles[t + 1];
    const ic = mesh.triangles[t + 2];
    const a = mesh.positions[ia];
    const b = mesh.positions[ib];
    const c = mesh.positions[ic];

    angleSum[ia] += triangleAngle(a, b, c);
    angleSum[ib] += triangleAngle(b, c, a);
    angleSum[ic] += triangleAngle(c, a, b);
    incident[ia] += 1;
    incident[ib] += 1;
    incident[ic] += 1;

    addEdge(ia, ib);
    addEdge(ib, ic);
    addEdge(ic, ia);
  }

  const boundaryVertex = new Array<boolean>(n).fill(false);
  for (const [key, count] of edgeMap) {
    if (count === 1) {
      const dash = key.indexOf('-');
      const a = Number(key.slice(0, dash));
      const b = Number(key.slice(dash + 1));
      boundaryVertex[a] = true;
      boundaryVertex[b] = true;
    }
  }

  const TWO_PI = Math.PI * 2;
  const vertexK = new Array<number>(n).fill(0);
  let kMin = Number.POSITIVE_INFINITY;
  let kMax = Number.NEGATIVE_INFINITY;
  let kTotal = 0;
  let interiorSum = 0;
  let interiorCount = 0;

  for (let i = 0; i < n; i++) {
    if (incident[i] === 0) {
      vertexK[i] = 0;
      continue;
    }
    const base = boundaryVertex[i] ? Math.PI : TWO_PI;
    const k = base - angleSum[i];
    vertexK[i] = k;
    kTotal += k;
    if (!boundaryVertex[i]) {
      // K_min / K_max over interior vertices (smooth surface curvature);
      // boundary vertices carry discrete k_g contributions on open patches.
      if (k < kMin) kMin = k;
      if (k > kMax) kMax = k;
      interiorSum += k;
      interiorCount += 1;
    }
  }

  if (!Number.isFinite(kMin)) kMin = 0;
  if (!Number.isFinite(kMax)) kMax = 0;

  return {
    vertexK,
    kMin,
    kMax,
    kMeanInterior: interiorCount > 0 ? interiorSum / interiorCount : kTotal / Math.max(1, n),
    kTotal,
    eulerCharacteristic: n - edgeMap.size + triCount,
    vertexCount: n,
    edgeCount: edgeMap.size,
    triangleCount: triCount,
  };
}

// ---------------------------------------------------------------------------
// Analytically-known topology, computed from surface + order k
// ---------------------------------------------------------------------------

interface TopologyReadout {
  genus: number;
  orientable: boolean;
  symmetryOrder: number;
  boundaryComponents: number;
}

function analyticTopology(surface: SurfaceId, k: number): TopologyReadout {
  switch (surface) {
    case 'mobius': {
      const odd = k % 2 === 1;
      return {
        genus: 0, // Mobius strip with boundary; non-orientable genus tracked via `orientable`
        orientable: !odd, // odd k half-twists → non-orientable; even k → annulus
        symmetryOrder: k, // k-fold screw symmetry
        boundaryComponents: odd ? 1 : 2,
      };
    }
    case 'enneper':
      return {
        genus: 0,
        orientable: true,
        symmetryOrder: 2 * k + 2, // dihedral symmetry order of order-k Enneper
        boundaryComponents: 1,
      };
    case 'rose':
      return {
        genus: 0,
        orientable: true,
        symmetryOrder: k, // k-fold petal rotational symmetry
        boundaryComponents: 0,
      };
  }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function parseColor(input: string, fallback: Rgb): Rgb {
  const s = input.trim();
  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return { r, g, b };
    } else if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return { r, g, b };
    }
    return fallback;
  }
  const m = s.match(/rgba?\(([^)]+)\)/i);
  if (m) {
    const parts = m[1].split(',').map((p) => Number(p.trim()));
    if (parts.length >= 3 && parts.every((p) => Number.isFinite(p))) {
      return { r: clamp(parts[0], 0, 255), g: clamp(parts[1], 0, 255), b: clamp(parts[2], 0, 255) };
    }
  }
  return fallback;
}

function rgbToCss(c: Rgb): string {
  return `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = clamp(t, 0, 1);
  return { r: a.r + (b.r - a.r) * k, g: a.g + (b.g - a.g) * k, b: a.b + (b.b - a.b) * k };
}

function cssVar(el: Element, name: string, fallback: string): string {
  try {
    const v = getComputedStyle(el).getPropertyValue(name).trim();
    return v.length > 0 ? v : fallback;
  } catch {
    return fallback;
  }
}

interface Palette {
  bg: Rgb;
  ink: Rgb;
  muted: Rgb;
  accent: Rgb; // warm positive curvature
  cool: Rgb; // cool negative curvature
}

function readPalette(canvas: HTMLCanvasElement): Palette {
  return {
    bg: parseColor(cssVar(canvas, '--paper-bg-base', '#121110'), { r: 18, g: 17, b: 16 }),
    ink: parseColor(cssVar(canvas, '--ink-primary', '#ede8df'), { r: 237, g: 232, b: 223 }),
    muted: parseColor(cssVar(canvas, '--ink-muted', '#7a7266'), { r: 122, g: 114, b: 102 }),
    accent: parseColor(cssVar(canvas, '--academic-amber', '#d97706'), { r: 217, g: 119, b: 6 }),
    cool: parseColor(cssVar(canvas, '--academic-cobalt', '#60a5fa'), { r: 96, g: 165, b: 250 }),
  };
}

function rotateY(p: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return v3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}

function rotateX(p: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return v3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
}

interface Projected {
  sx: number;
  sy: number;
  depth: number;
}

interface RenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  mesh: TriMesh; // normalized
  vertexK: number[];
  kScale: number;
  renderStyle: RenderStyle;
  timeMs: number;
  palette: Palette;
}

const LIGHT_DIR = vNorm(v3(-0.45, 0.8, 1.0));
const ROT_SPEED = 0.00045; // rad per ms

function curvatureColor(kn: number, shade: number, palette: Palette): string {
  // diverging map: negative K → cool, 0 → ink, positive K → warm amber; modulated by lambert shade
  const base = kn >= 0 ? mixRgb(palette.ink, palette.accent, Math.min(1, kn)) : mixRgb(palette.ink, palette.cool, Math.min(1, -kn));
  const lit = mixRgb({ r: 0, g: 0, b: 0 }, base, 0.35 + 0.65 * shade);
  return rgbToCss(lit);
}

function pointInTriangle(px: number, py: number, a: Projected, b: Projected, c: Projected): boolean {
  const d1 = (px - b.sx) * (a.sy - b.sy) - (a.sx - b.sx) * (py - b.sy);
  const d2 = (px - c.sx) * (b.sy - c.sy) - (b.sx - c.sx) * (py - c.sy);
  const d3 = (px - a.sx) * (c.sy - a.sy) - (c.sx - a.sx) * (py - a.sy);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

function renderFrame(p: RenderParams): void {
  const { ctx, width, height, mesh, vertexK, kScale, renderStyle, timeMs, palette } = p;
  if (width <= 0 || height <= 0) return;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = rgbToCss(palette.bg);
  ctx.fillRect(0, 0, width, height);

  const rotY = 0.65 + timeMs * ROT_SPEED;
  const rotXAngle = 0.5;
  const camDist = 4;
  const screenScale = 0.42 * Math.min(width, height);

  const projected: Projected[] = mesh.positions.map((pt) => {
    const r = rotateX(rotateY(pt, rotY), rotXAngle);
    const persp = screenScale / Math.max(0.4, camDist - r.z);
    return { sx: width / 2 + r.x * persp, sy: height / 2 - r.y * persp, depth: r.z };
  });

  // Build triangles, compute shading + curvature, painter-sort back-to-front.
  interface Face {
    ia: number;
    ib: number;
    ic: number;
    depth: number;
    shade: number;
    kn: number; // normalized curvature [-1, 1]
  }
  const faces: Face[] = [];
  const n = mesh.positions.length;

  for (let t = 0; t < mesh.triangles.length; t += 3) {
    const ia = mesh.triangles[t];
    const ib = mesh.triangles[t + 1];
    const ic = mesh.triangles[t + 2];
    if (ia >= n || ib >= n || ic >= n) continue;

    // shade with normal in *rotated* space
    const a = mesh.positions[ia];
    const b = mesh.positions[ib];
    const c = mesh.positions[ic];
    const faceNormal = vNorm(vCross(vSub(b, a), vSub(c, a)));
    const rotatedNormal = rotateX(rotateY(faceNormal, rotY), rotXAngle);
    const shade = clamp(0.25 + 0.75 * Math.abs(vDot(rotatedNormal, LIGHT_DIR)), 0.12, 1);

    const kAvg = ((vertexK[ia] ?? 0) + (vertexK[ib] ?? 0) + (vertexK[ic] ?? 0)) / 3;
    const kn = clamp(kAvg / kScale, -1, 1);
    const depth = (projected[ia].depth + projected[ib].depth + projected[ic].depth) / 3;
    faces.push({ ia, ib, ic, depth, shade, kn });
  }

  faces.sort((f1, f2) => f1.depth - f2.depth);

  for (const face of faces) {
    const pa = projected[face.ia];
    const pb = projected[face.ib];
    const pc = projected[face.ic];

    if (renderStyle === 'curvature') {
      ctx.beginPath();
      ctx.moveTo(pa.sx, pa.sy);
      ctx.lineTo(pb.sx, pb.sy);
      ctx.lineTo(pc.sx, pc.sy);
      ctx.closePath();
      ctx.fillStyle = curvatureColor(face.kn, face.shade, palette);
      ctx.fill();
      ctx.strokeStyle = rgbToCss(mixRgb(palette.bg, palette.ink, 0.18));
      ctx.lineWidth = 0.4;
      ctx.stroke();
    } else {
      // ---- Bayer 4x4 ordered dithering → stipple ----
      const intensity = clamp(0.12 + 0.78 * face.shade + 0.1 * (face.kn + 1) * 0.5, 0, 1);
      // faint wireframe skeleton
      ctx.strokeStyle = rgbToCss(mixRgb(palette.bg, palette.muted, 0.35));
      ctx.lineWidth = 0.35;
      ctx.beginPath();
      ctx.moveTo(pa.sx, pa.sy);
      ctx.lineTo(pb.sx, pb.sy);
      ctx.lineTo(pc.sx, pc.sy);
      ctx.closePath();
      ctx.stroke();

      const cell = 3;
      const minX = Math.floor(Math.min(pa.sx, pb.sx, pc.sx) / cell) * cell;
      const maxX = Math.ceil(Math.max(pa.sx, pb.sx, pc.sx) / cell) * cell;
      const minY = Math.floor(Math.min(pa.sy, pb.sy, pc.sy) / cell) * cell;
      const maxY = Math.ceil(Math.max(pa.sy, pb.sy, pc.sy) / cell) * cell;

      ctx.fillStyle = rgbToCss(mixRgb(palette.bg, palette.accent, 0.85));
      for (let px = minX; px < maxX; px += cell) {
        for (let py = minY; py < maxY; py += cell) {
          const cx = px + cell / 2;
          const cy = py + cell / 2;
          if (!pointInTriangle(cx, cy, pa, pb, pc)) continue;
          const ix = Math.floor(px / cell) & 3;
          const iy = Math.floor(py / cell) & 3;
          const threshold = BAYER_4X4[iy][ix] / 16;
          if (intensity > threshold) {
            ctx.fillRect(cx - 0.6, cy - 0.6, 1.3, 1.3);
          }
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Preferred-reduced-motion hook (jsdom-safe)
// ---------------------------------------------------------------------------

function matchMediaMatches(query: string): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia(query).matches;
  } catch {
    return false;
  }
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => matchMediaMatches('(prefers-reduced-motion: reduce)'));

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    let media: MediaQueryList;
    try {
      media = window.matchMedia('(prefers-reduced-motion: reduce)');
    } catch {
      return;
    }
    const listener = (e: MediaQueryListEvent): void => setReduced(e.matches);
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', listener);
      return () => media.removeEventListener('change', listener);
    }
    // legacy Safari
    media.addListener(listener);
    return () => media.removeListener(listener);
  }, []);

  return reduced;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const LiliumArtDemo: React.FC = () => {
  const { calmMode } = usePreferences();
  const prefersReducedMotion = usePrefersReducedMotion();

  const [surface, setSurface] = useState<SurfaceId>('mobius');
  const [order, setOrder] = useState<number>(1);
  const [renderStyle, setRenderStyle] = useState<RenderStyle>('curvature');
  const [playing, setPlaying] = useState<boolean>(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeRef = useRef<number>(0);

  // ---- geometry + discrete curvature (recomputed dynamically from k) ----
  const geometry = useMemo(() => {
    const raw = buildSurfaceMesh(surface, order);
    const analysis = analyzeCurvature(raw);
    const renderMesh = normalizedMesh(raw);
    const kScale = Math.max(1e-3, Math.abs(analysis.kMin), Math.abs(analysis.kMax));
    return { renderMesh, analysis, kScale };
  }, [surface, order]);

  const topology = useMemo(() => analyticTopology(surface, order), [surface, order]);

  // motion gating: calmMode + prefers-reduced-motion + Play/Pause
  const staticMotion = calmMode || prefersReducedMotion;
  const animating = playing && !staticMotion;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // ---- null-safe 2D context (jsdom / unsupported environments) ----
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let disposed = false;

    const resize = (): void => {
      const rect = canvas.getBoundingClientRect();
      const cssW = rect.width > 0 ? rect.width : canvas.clientWidth > 0 ? canvas.clientWidth : 640;
      const cssH = rect.height > 0 ? rect.height : canvas.clientHeight > 0 ? canvas.clientHeight : 400;
      width = cssW;
      height = cssH;
      dpr = typeof window !== 'undefined' && window.devicePixelRatio ? Math.min(window.devicePixelRatio, 2) : 1;
      canvas.width = Math.max(1, Math.floor(cssW * dpr));
      canvas.height = Math.max(1, Math.floor(cssH * dpr));
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
    };

    const draw = (): void => {
      if (disposed) return;
      renderFrame({
        ctx,
        width,
        height,
        mesh: geometry.renderMesh,
        vertexK: geometry.analysis.vertexK,
        kScale: geometry.kScale,
        renderStyle,
        timeMs: timeRef.current,
        palette: readPalette(canvas),
      });
    };

    resize();

    // paint a crisp static frame immediately (no waiting on rAF)
    draw();

    let frameHandle: FrameHandle | null = null;
    if (animating) {
      frameHandle = subscribeFrame(
        'lilium-art-demo',
        (dtMs: number) => {
          timeRef.current += dtMs;
          draw();
        },
        { element: canvas },
      );
    }

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        resize();
        draw();
      });
      observer.observe(canvas);
    }

    return () => {
      disposed = true;
      frameHandle?.unsubscribe();
      observer?.disconnect();
    };
  }, [geometry, renderStyle, animating]);

  const a = geometry.analysis;
  const fmt = (x: number): string => (Number.isFinite(x) ? x.toFixed(4) : '—');

  return (
    <section
      className="w-full rounded-lg border border-paper-border-subtle bg-paper-bg-base font-serif text-ink-primary"
      aria-label="Lilium Mathematical Art interactive visualizer"
    >
      {/* Header */}
      <header className="flex flex-col gap-1 border-b border-paper-border-subtle bg-paper-bg-subtle px-4 py-3 sm:flex-row sm:items-baseline sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-academic-amber">Lilium Mathematical Art</p>
          <h3 className="font-serif text-lg font-semibold text-ink-primary">Discrete Differential Geometry Visualizer</h3>
        </div>
        <p className="font-mono text-[11px] text-ink-muted">
          minimal surfaces · Mobius variations · Bayer 4x4 stipple dithering
        </p>
      </header>

      {/* Surface / Curve selector */}
      <div className="flex flex-wrap items-center gap-2 border-b border-paper-border-subtle px-4 py-3" role="group" aria-label="Surface or curve selection">
        {SURFACES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSurface(s.id)}
            aria-pressed={surface === s.id}
            className={
              surface === s.id
                ? 'rounded border border-paper-border-strong bg-paper-bg-subtle px-3 py-1.5 font-mono text-xs font-semibold text-academic-amber transition-colors'
                : 'rounded border border-paper-border-subtle bg-paper-bg-base px-3 py-1.5 font-mono text-xs text-ink-secondary transition-colors hover:border-paper-border-strong hover:text-ink-primary'
            }
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 p-4 lg:grid-cols-[1fr_280px]">
        {/* Canvas */}
        <div className="relative min-h-[320px] overflow-hidden rounded border border-paper-border-strong bg-paper-bg-base">
          <canvas
            ref={canvasRef}
            className="block h-full min-h-[320px] w-full"
            role="img"
            aria-label={`${SURFACES.find((s) => s.id === surface)?.label ?? 'Surface'} rendered with ${
              renderStyle === 'curvature' ? 'curvature shading' : 'Bayer 4x4 dithering'
            }, order k=${order}`}
          />
          <span className="pointer-events-none absolute left-2 top-2 rounded border border-paper-border-subtle bg-paper-bg-base/80 px-2 py-0.5 font-mono text-[9px] uppercase tracking-widest text-ink-muted">
            {animating ? '▶ animating' : staticMotion ? 'static (calm / reduced motion)' : '❚❚ paused'}
          </span>
        </div>

        {/* Controls + discrete curvature readout */}
        <aside className="flex flex-col gap-4">
          <div className="rounded border border-paper-border-subtle bg-paper-bg-subtle p-3">
            <div className="mb-1 flex items-center justify-between font-mono text-xs text-ink-secondary">
              <label htmlFor="lilium-order">Twist / Order (k)</label>
              <span className="font-semibold text-academic-amber">k = {order}</span>
            </div>
            <input
              id="lilium-order"
              type="range"
              min={ORDER_MIN}
              max={ORDER_MAX}
              step={1}
              value={order}
              onChange={(e) => setOrder(clamp(Number(e.target.value), ORDER_MIN, ORDER_MAX))}
              className="w-full accent-academic-amber"
              aria-label="Twist / Order (k)"
              aria-valuemin={ORDER_MIN}
              aria-valuemax={ORDER_MAX}
              aria-valuenow={order}
            />
            <div className="mt-1 flex justify-between font-mono text-[10px] text-ink-muted">
              <span>{ORDER_MIN}</span>
              <span>{ORDER_MAX}</span>
            </div>
          </div>

          <div className="rounded border border-paper-border-subtle bg-paper-bg-subtle p-3" role="group" aria-label="Render style">
            <p className="mb-2 font-mono text-xs text-ink-secondary">Render Style</p>
            <div className="flex flex-col gap-1.5">
              {RENDER_STYLES.map((style) => (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => setRenderStyle(style.id)}
                  aria-pressed={renderStyle === style.id}
                  className={
                    renderStyle === style.id
                      ? 'rounded border border-paper-border-strong bg-paper-bg-base px-2.5 py-1.5 text-left font-mono text-xs font-semibold text-academic-amber'
                      : 'rounded border border-paper-border-subtle bg-paper-bg-base px-2.5 py-1.5 text-left font-mono text-xs text-ink-secondary hover:border-paper-border-strong hover:text-ink-primary'
                  }
                >
                  {style.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPlaying((prev) => !prev)}
            aria-pressed={playing}
            className="rounded border border-paper-border-strong bg-paper-bg-base px-3 py-2 font-mono text-xs font-semibold text-ink-primary transition-colors hover:bg-paper-bg-subtle hover:text-academic-amber"
          >
            {playing ? '❚❚ Pause' : '▶ Play'}
          </button>

          {/* Discrete curvature readout */}
          <div className="rounded border border-paper-border-subtle bg-paper-bg-subtle p-3 font-mono text-[11px]" aria-label="Discrete curvature readout">
            <p className="mb-2 text-academic-amber">Discrete curvature</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-ink-secondary">
              <dt className="text-ink-muted">K (Gaussian)</dt>
              <dd className="text-right text-ink-primary">K̄ = {fmt(a.kMeanInterior)}</dd>
              <dt className="text-ink-muted">K_min</dt>
              <dd className="text-right">{fmt(a.kMin)}</dd>
              <dt className="text-ink-muted">K_max</dt>
              <dd className="text-right">{fmt(a.kMax)}</dd>
              <dt className="text-ink-muted">ΣK total</dt>
              <dd className="text-right">{fmt(a.kTotal)}</dd>
              <dt className="text-ink-muted">χ (V−E+F)</dt>
              <dd className="text-right">{a.eulerCharacteristic}</dd>
              <dt className="text-ink-muted">genus</dt>
              <dd className="text-right text-ink-primary">g = {topology.genus}</dd>
              <dt className="text-ink-muted">orientable</dt>
              <dd className="text-right">{topology.orientable ? 'yes' : 'no (non-orientable)'}</dd>
              <dt className="text-ink-muted">symmetry order</dt>
              <dd className="text-right text-academic-amber">{topology.symmetryOrder}</dd>
            </dl>
            <p className="mt-2 border-t border-paper-border-subtle pt-2 text-[10px] text-ink-muted">
              angle-defect K on {a.triangleCount} triangles · Gauss–Bonnet ΣK ≈ 2πχ
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
};

export default LiliumArtDemo;
