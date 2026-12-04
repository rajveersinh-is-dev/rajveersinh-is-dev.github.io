import React, { useMemo, useState } from 'react';

/**
 * DocuTrust — Interactive Merkle Tree & Inclusion Proof Verifier
 *
 * Accurate to `src/data/projects.ts` (id: "docutrust"):
 *   "A cryptographic document verification and tamper-evident authentication
 *    system using cryptographic hash trees and reproducible integrity proofs."
 *   Category: Cryptographic Integrity & Verification
 *   Technologies: TypeScript, Cryptography, Merkle Trees, Integrity Proofs
 *   Key ideas:
 *     - Cryptographic hash chaining and local Merkle proof verification
 *     - Client-side verification guaranteeing zero sensitive data leaks
 *     - Portable JSON validation manifests
 *
 * Mechanics demonstrated:
 *   - 4 document chunks (Leaf 0..3) with editable payloads and per-leaf
 *     one-click "Tamper Chunk" / "Restore" toggle.
 *   - Deterministic synchronous 256-bit mixing hash: pure TypeScript SHA-256
 *     hex digest (no async WebCrypto, no flicker in jsdom), 16-hex truncated
 *     preview, full 64-hex digest on click.
 *   - Recompute Leaf -> Internal Node (H01, H23) -> Merkle Root whenever a
 *     chunk is edited; computed root vs anchored sealed Root Hash =>
 *     VERIFIED vs TAMPER DETECTED.
 *   - Click a leaf to highlight its Merkle Inclusion Proof Path (sibling
 *     hashes + Root verification step) and toggle a Portable JSON Validation
 *     Manifest for that proof. Nothing leaves the client.
 */

// ---------------------------------------------------------------------------
// Pure TypeScript synchronous SHA-256 (deterministic 256-bit mixing hash)
// ---------------------------------------------------------------------------

const SHA256_K: readonly number[] = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

/** Encode a string as UTF-8 bytes without relying on TextEncoder (jsdom-safe). */
function utf8Encode(input: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < input.length; i++) {
    let code = input.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 1 < input.length) {
        const next = input.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
          i++;
        } else {
          code = 0xfffd;
        }
      } else {
        code = 0xfffd;
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      code = 0xfffd;
    }
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      out.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return out;
}

/** Synchronous pure-TS SHA-256; returns 64 lowercase hex chars (256-bit). */
function sha256Hex(message: string): string {
  const bytes = utf8Encode(message);
  const bitLength = bytes.length * 8;
  const padded = bytes.slice();
  padded.push(0x80);
  while (padded.length % 64 !== 56) {
    padded.push(0);
  }
  const hi = Math.floor(bitLength / 0x100000000) >>> 0;
  const lo = (bitLength % 0x100000000) >>> 0;
  padded.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
  padded.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);

  const h: number[] = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const w: number[] = new Array<number>(64);

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let t = 0; t < 16; t++) {
      const i = offset + t * 4;
      w[t] = ((padded[i]! << 24) | (padded[i + 1]! << 16) | (padded[i + 2]! << 8) | padded[i + 3]!) | 0;
    }
    for (let t = 16; t < 64; t++) {
      const w15 = w[t - 15]!;
      const w2 = w[t - 2]!;
      const s0 = rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3);
      const s1 = rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10);
      w[t] = (w[t - 16]! + s0 + w[t - 7]! + s1) | 0;
    }

    let a = h[0]!;
    let b = h[1]!;
    let c = h[2]!;
    let d = h[3]!;
    let e = h[4]!;
    let f = h[5]!;
    let g = h[6]!;
    let hh = h[7]!;

    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[t]! + w[t]!) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      hh = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    h[0] = (h[0]! + a) | 0;
    h[1] = (h[1]! + b) | 0;
    h[2] = (h[2]! + c) | 0;
    h[3] = (h[3]! + d) | 0;
    h[4] = (h[4]! + e) | 0;
    h[5] = (h[5]! + f) | 0;
    h[6] = (h[6]! + g) | 0;
    h[7] = (h[7]! + hh) | 0;
  }

  return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

/** The deterministic synchronous 256-bit mixing hash used everywhere. */
function mix256(message: string): string {
  return sha256Hex(message);
}

// ---------------------------------------------------------------------------
// Merkle tree construction (domain-separated leaf / node hashing)
// ---------------------------------------------------------------------------

const LEAF_DOMAIN = 'docutrust-merkle-leaf-v1|';
const NODE_DOMAIN = 'docutrust-merkle-node-v1|';
const CHAIN_DOMAIN = 'docutrust-hash-chain-v1|';
const CHAIN_GENESIS = 'docutrust-genesis';
const ALGORITHM_ID = 'docutrust-sha256-merkle-v1';
const HASH_LABEL = 'SHA-256 (pure TypeScript, synchronous 256-bit mixing hash)';
const PREVIEW_HEX_LENGTH = 16;
const FULL_HEX_LENGTH = 64;

/** Injected marker appended by a one-click "Tamper Chunk" toggle. */
const TAMPER_MARK = ' [TAMPERED]';

const DOCUMENT_ID = 'docutrust-demo/research-note-042';
const SCHEMA_ID = 'docutrust.portable-validation-manifest/v1';

/** Pristine sealed payloads; the anchored sealed root is derived from these. */
const SEALED_PAYLOADS: readonly string[] = [
  'Title: On Deterministic Merkle Notarization',
  'Section 1. The issuer binds each document chunk to a sealed Merkle root.',
  'Section 2. Every chunk is hashed; inclusion proofs verify locally.',
  'Section 3. No sensitive data leaves the client; the manifest is portable JSON.',
];

const CHUNK_COUNT = SEALED_PAYLOADS.length; // 4

function hashLeaf(payload: string): string {
  return mix256(`${LEAF_DOMAIN}${payload}`);
}

function hashNode(leftHex: string, rightHex: string): string {
  return mix256(`${NODE_DOMAIN}${leftHex}|${rightHex}`);
}

function applyTamper(payload: string): string {
  return `${payload}${TAMPER_MARK}`;
}

// ---------------------------------------------------------------------------
// Merkle tree (4 leaves -> H01, H23 -> Merkle Root)
// ---------------------------------------------------------------------------

interface MerkleTree {
  leaves: string[]; // L0..L3
  h01: string; // H(L0, L1)
  h23: string; // H(L2, L3)
  root: string; // H(H01, H23)
}

function buildMerkleTree(chunks: readonly string[]): MerkleTree {
  const leaves = chunks.map(hashLeaf);
  const l0 = leaves[0] ?? '';
  const l1 = leaves[1] ?? '';
  const l2 = leaves[2] ?? '';
  const l3 = leaves[3] ?? '';
  const h01 = hashNode(l0, l1);
  const h23 = hashNode(l2, l3);
  const root = hashNode(h01, h23);
  return { leaves, h01, h23, root };
}

/** Cryptographic hash chaining across the ordered leaf hashes. */
function buildHashChain(leafHashes: readonly string[]): string[] {
  const chain: string[] = [];
  let prev = mix256(`${CHAIN_DOMAIN}${CHAIN_GENESIS}`);
  for (const leaf of leafHashes) {
    prev = mix256(`${CHAIN_DOMAIN}${prev}|${leaf}`);
    chain.push(prev);
  }
  return chain;
}

/** Anchored sealed root hash of the pristine document (computed once). */
const ANCHORED_ROOT = buildMerkleTree(SEALED_PAYLOADS).root;

// ---------------------------------------------------------------------------
// Merkle inclusion proofs
// ---------------------------------------------------------------------------

type SiblingPosition = 'left' | 'right';

type NodeId = 'leaf-0' | 'leaf-1' | 'leaf-2' | 'leaf-3' | 'node-H01' | 'node-H23' | 'root';

interface ProofStep {
  siblingPosition: SiblingPosition; // where the sibling sits relative to current node
  siblingHash: string;
  siblingNode: NodeId; // node id of the sibling in the tree
  parentNode: NodeId; // node id of the resulting parent
  parentHash: string; // recomputed parent hash
  combine: string; // human-readable combine order
}

const NODE_H01: NodeId = 'node-H01';
const NODE_H23: NodeId = 'node-H23';
const NODE_ROOT: NodeId = 'root';

function leafNodeId(index: number): NodeId {
  return (`leaf-${index}` as NodeId);
}

/** Build the inclusion proof path for a leaf in a 4-leaf Merkle tree. */
function inclusionProof(tree: MerkleTree, index: number): ProofStep[] {
  const { leaves, h01, h23, root } = tree;
  const l0 = leaves[0] ?? '';
  const l1 = leaves[1] ?? '';
  const l2 = leaves[2] ?? '';
  const l3 = leaves[3] ?? '';

  const leafStep = (
    siblingPosition: SiblingPosition,
    siblingHash: string,
    siblingNode: NodeId,
    parentNode: NodeId,
    parentHash: string,
    combine: string,
  ): ProofStep => ({ siblingPosition, siblingHash, siblingNode, parentNode, parentHash, combine });

  switch (index) {
    case 0:
      return [
        leafStep('right', l1, leafNodeId(1), NODE_H01, h01, `H(L0, L1) = ${NODE_H01}`),
        leafStep('right', h23, NODE_H23, NODE_ROOT, root, `H(H01, H23) = root`),
      ];
    case 1:
      return [
        leafStep('left', l0, leafNodeId(0), NODE_H01, h01, `H(L0, L1) = ${NODE_H01}`),
        leafStep('right', h23, NODE_H23, NODE_ROOT, root, `H(H01, H23) = root`),
      ];
    case 2:
      return [
        leafStep('right', l3, leafNodeId(3), NODE_H23, h23, `H(L2, L3) = ${NODE_H23}`),
        leafStep('left', h01, NODE_H01, NODE_ROOT, root, `H(H01, H23) = root`),
      ];
    case 3:
      return [
        leafStep('left', l2, leafNodeId(2), NODE_H23, h23, `H(L2, L3) = ${NODE_H23}`),
        leafStep('left', h01, NODE_H01, NODE_ROOT, root, `H(H01, H23) = root`),
      ];
    default:
      return [];
  }
}

interface RootVerification {
  leafHash: string;
  recomputedRoot: string;
  anchoredRoot: string;
  matchesComputedRoot: boolean;
  matchesAnchor: boolean;
}

/** Recompute the Merkle root from a leaf hash + proof; compare to anchor. */
function verifyInclusionProof(leafHash: string, proof: readonly ProofStep[], anchoredRoot: string, computedRoot: string): RootVerification {
  let acc = leafHash;
  for (const step of proof) {
    acc = step.siblingPosition === 'left' ? hashNode(step.siblingHash, acc) : hashNode(acc, step.siblingHash);
  }
  return {
    leafHash,
    recomputedRoot: acc,
    anchoredRoot,
    matchesComputedRoot: acc === computedRoot,
    matchesAnchor: acc === anchoredRoot,
  };
}

// ---------------------------------------------------------------------------
// Portable JSON validation manifest
// ---------------------------------------------------------------------------

interface PortableValidationManifest {
  schema: string;
  algorithm: string;
  hashFunction: string;
  documentId: string;
  verification: 'client-side';
  zeroSensitiveDataLeaks: true;
  sensitivePayloadsIncluded: false;
  siblingContentsIncluded: false;
  chunkIndex: number;
  chunkCount: number;
  chunkHash: string;
  anchoredRoot: string;
  computedRoot: string;
  rootMatchesAnchor: boolean;
  proof: ProofStep[];
  rootVerification: RootVerification;
  hashChainHead: string;
}

// ---------------------------------------------------------------------------
// Small presentational pieces
// ---------------------------------------------------------------------------

interface HashValueProps {
  value: string;
  className?: string;
  label?: string;
}

/** 16-hex truncated preview; click to reveal full 64-hex digest (sync). */
const HashValue: React.FC<HashValueProps> = ({ value, className, label }) => {
  const [expanded, setExpanded] = useState(false);
  const preview = value.slice(0, PREVIEW_HEX_LENGTH);
  const isFull = value.length === FULL_HEX_LENGTH;
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        setExpanded((v) => !v);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
      }}
      aria-pressed={expanded}
      aria-label={expanded ? `Hide full digest, show ${PREVIEW_HEX_LENGTH}-hex preview ${preview}` : `Show full ${FULL_HEX_LENGTH}-hex digest ${value}`}
      title={value}
      className={[
        'inline-flex items-center gap-1 rounded border border-paper-border-subtle bg-paper-bg-subtle px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary',
        'hover:border-paper-border-strong hover:text-ink-primary focus:outline-none focus-visible:ring-1 focus-visible:ring-academic-amber',
        'transition-colors',
        className ?? '',
      ].join(' ')}
    >
      {label ? <span className="text-ink-muted">{label}</span> : null}
      <span className="break-all">{expanded ? value : `${preview}…`}</span>
      <span className="text-ink-muted">{expanded ? `${isFull ? FULL_HEX_LENGTH : value.length}` : `${preview.length}`}</span>
    </button>
  );
};

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export const DocuTrustDemo: React.FC = () => {
  const [payloads, setPayloads] = useState<string[]>(() => SEALED_PAYLOADS.slice());
  const [tampered, setTampered] = useState<boolean[]>(() => SEALED_PAYLOADS.map(() => false));
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [manifestOpen, setManifestOpen] = useState<boolean>(false);

  // Effective chunk content: user-edited payload + optional injected tamper mark.
  const effectiveChunks = useMemo<string[]>(
    () => payloads.map((payload, i) => (tampered[i] ? applyTamper(payload) : payload)),
    [payloads, tampered],
  );

  // Recompute Leaf -> H01/H23 -> Merkle Root synchronously whenever edited.
  const tree = useMemo<MerkleTree>(() => buildMerkleTree(effectiveChunks), [effectiveChunks]);
  const chain = useMemo<string[]>(() => buildHashChain(tree.leaves), [tree]);

  const rootMatchesAnchor = tree.root === ANCHORED_ROOT;
  const status: 'VERIFIED' | 'TAMPER DETECTED' = rootMatchesAnchor ? 'VERIFIED' : 'TAMPER DETECTED';

  const proof = useMemo<ProofStep[]>(() => (selectedIndex === null ? [] : inclusionProof(tree, selectedIndex)), [tree, selectedIndex]);

  const rootVerification = useMemo<RootVerification | null>(() => {
    if (selectedIndex === null) {
      return null;
    }
    const leafHash = tree.leaves[selectedIndex] ?? '';
    return verifyInclusionProof(leafHash, proof, ANCHORED_ROOT, tree.root);
  }, [selectedIndex, proof, tree]);

  // Nodes on the inclusion-proof path + siblings, for tree highlighting.
  const highlightedNodes = useMemo<Set<NodeId>>(() => {
    const set = new Set<NodeId>();
    if (selectedIndex === null) {
      return set;
    }
    set.add(leafNodeId(selectedIndex));
    for (const step of proof) {
      set.add(step.siblingNode);
      set.add(step.parentNode);
    }
    return set;
  }, [selectedIndex, proof]);

  const siblingNodes = useMemo<Set<NodeId>>(() => {
    const set = new Set<NodeId>();
    for (const step of proof) {
      set.add(step.siblingNode);
    }
    return set;
  }, [proof]);

  const manifest = useMemo<PortableValidationManifest | null>(() => {
    if (selectedIndex === null || rootVerification === null) {
      return null;
    }
    const leafHash = tree.leaves[selectedIndex] ?? '';
    return {
      schema: SCHEMA_ID,
      algorithm: ALGORITHM_ID,
      hashFunction: HASH_LABEL,
      documentId: DOCUMENT_ID,
      verification: 'client-side',
      zeroSensitiveDataLeaks: true,
      sensitivePayloadsIncluded: false,
      siblingContentsIncluded: false,
      chunkIndex: selectedIndex,
      chunkCount: CHUNK_COUNT,
      chunkHash: leafHash,
      anchoredRoot: ANCHORED_ROOT,
      computedRoot: tree.root,
      rootMatchesAnchor,
      proof,
      rootVerification,
      hashChainHead: chain[chain.length - 1] ?? '',
    };
  }, [selectedIndex, rootVerification, tree, proof, chain, rootMatchesAnchor]);

  const selectLeaf = (index: number): void => {
    setSelectedIndex(index);
    setManifestOpen(false);
  };

  const toggleTamper = (index: number): void => {
    setTampered((prev) => {
      const next = prev.slice();
      next[index] = !next[index];
      return next;
    });
  };

  const updatePayload = (index: number, value: string): void => {
    setPayloads((prev) => {
      const next = prev.slice();
      next[index] = value;
      return next;
    });
  };

  const nodeBase = 'rounded-lg border px-3 py-2 text-center font-mono text-xs transition-colors';
  const highlightClass = (id: NodeId, base: string): string => {
    if (selectedIndex !== null && highlightedNodes.has(id)) {
      const sibling = siblingNodes.has(id) ? 'ring-1 ring-academic-amber' : '';
      return `${base} border-academic-amber text-ink-primary ${sibling}`.trim();
    }
    return `${base} border-paper-border-subtle text-ink-secondary`;
  };

  const isNodeHighlighted = (id: NodeId): boolean => selectedIndex !== null && highlightedNodes.has(id);

  return (
    <section
      className="w-full rounded-xl border border-paper-border-strong bg-paper-bg-base p-4 font-serif text-ink-primary sm:p-6"
      aria-label="DocuTrust interactive Merkle tree and inclusion proof verifier"
    >
      {/* Header */}
      <header className="mb-4 border-b border-paper-border-subtle pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-ink-muted">Cryptographic Integrity &amp; Verification</p>
            <h2 className="font-serif text-xl font-semibold text-ink-primary">DocuTrust</h2>
          </div>
          <span className="rounded-full border border-paper-border-subtle bg-paper-bg-subtle px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-academic-amber">
            TypeScript · Cryptography · Merkle Trees · Integrity Proofs
          </span>
        </div>
        <p className="mt-2 text-sm text-ink-secondary">
          Tamper-evident document authentication. Every chunk is hashed, a Merkle tree binds the chunks, and any edit recomputes the root.
          Verification runs <span className="text-ink-primary">client-side</span>; only hashes travel — <span className="text-ink-primary">zero sensitive data leaks</span>.
          Cryptographic <span className="text-ink-primary">hash chaining</span> + local Merkle proofs produce <span className="text-ink-primary">portable JSON validation manifests</span>.
        </p>
        <p className="mt-1 font-mono text-[11px] text-ink-muted">
          {HASH_LABEL} · domain-separated leaf/node hashing · {ALGORITHM_ID} · no async, no server
        </p>
      </header>

      {/* Global verification status */}
      <div
        role="status"
        aria-live="polite"
        className={[
          'mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-paper-bg-subtle px-3 py-2.5',
          rootMatchesAnchor ? 'border-academic-amber' : 'border-academic-seal',
        ].join(' ')}
      >
        <div className="flex items-center gap-2">
          <span
            className={[
              'rounded-md border px-2.5 py-1 font-mono text-xs font-semibold tracking-wide',
              rootMatchesAnchor ? 'border-academic-amber text-academic-amber' : 'border-academic-seal text-academic-seal',
            ].join(' ')}
          >
            {status}
          </span>
          <span className="font-mono text-[11px] text-ink-muted">
            computed root {rootMatchesAnchor ? '=' : '≠'} anchored sealed root
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
          <span className="font-mono">document {DOCUMENT_ID}</span>
          <span className="font-mono">{CHUNK_COUNT} chunks</span>
        </div>
      </div>

      {/* Sealed anchored root vs computed root */}
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-paper-border-subtle bg-paper-bg-subtle p-3">
          <p className="mb-1 text-[11px] uppercase tracking-wide text-ink-muted">Anchored sealed Root Hash</p>
          <p className="mb-2 text-[11px] text-ink-secondary">Root of the pristine document; trusted reference anchor.</p>
          <HashValue value={ANCHORED_ROOT} label="sealed" />
        </div>
        <div className="rounded-lg border border-paper-border-subtle bg-paper-bg-subtle p-3">
          <p className="mb-1 text-[11px] uppercase tracking-wide text-ink-muted">Recomputed Merkle Root</p>
          <p className="mb-2 text-[11px] text-ink-secondary">Live root recomputed from current chunks; compared to anchor.</p>
          <HashValue value={tree.root} label="computed" />
        </div>
      </div>

      {/* Merkle tree */}
      <div className="mb-4 rounded-lg border border-paper-border-subtle bg-paper-bg-subtle p-3">
        <p className="mb-3 text-[11px] uppercase tracking-wide text-ink-muted">
          Merkle Tree · Leaf → Internal Node (H01, H23) → Merkle Root · click a leaf for its inclusion proof
        </p>
        <div className="flex flex-col items-center gap-2">
          {/* Root */}
          <div className={highlightClass(NODE_ROOT, `${nodeBase} min-w-[12rem] bg-paper-bg-base`)} data-node-id={NODE_ROOT} data-highlighted={isNodeHighlighted(NODE_ROOT)}>
            <div className="mb-1 text-[10px] uppercase tracking-wide text-ink-muted">Merkle Root</div>
            <div className="mb-1 text-[10px] text-academic-amber">H(H01, H23)</div>
            <HashValue value={tree.root} />
          </div>

          <div className="flex gap-4 text-ink-muted" aria-hidden="true">│</div>

          {/* Internal nodes */}
          <div className="flex w-full max-w-xl justify-between gap-4">
            <div className={highlightClass(NODE_H01, `${nodeBase} flex-1 bg-paper-bg-base`)} data-node-id={NODE_H01} data-highlighted={isNodeHighlighted(NODE_H01)}>
              <div className="mb-1 text-[10px] uppercase tracking-wide text-ink-muted">H01</div>
              <div className="mb-1 text-[10px] text-ink-muted">H(L0, L1)</div>
              <HashValue value={tree.h01} />
            </div>
            <div className={highlightClass(NODE_H23, `${nodeBase} flex-1 bg-paper-bg-base`)} data-node-id={NODE_H23} data-highlighted={isNodeHighlighted(NODE_H23)}>
              <div className="mb-1 text-[10px] uppercase tracking-wide text-ink-muted">H23</div>
              <div className="mb-1 text-[10px] text-ink-muted">H(L2, L3)</div>
              <HashValue value={tree.h23} />
            </div>
          </div>

          <div className="flex w-full max-w-xl justify-between gap-4 text-ink-muted" aria-hidden="true">
            <span className="flex-1 text-center">│</span>
            <span className="flex-1 text-center">│</span>
          </div>

          {/* Leaves (clickable) */}
          <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
            {tree.leaves.map((leafHash, i) => {
              const id = leafNodeId(i);
              const isSelected = selectedIndex === i;
              return (
                <div
                  key={id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={`Leaf ${i} inclusion proof`}
                  onClick={() => selectLeaf(i)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      selectLeaf(i);
                    }
                  }}
                  data-node-id={id}
                  data-highlighted={isNodeHighlighted(id)}
                  className={[
                    'cursor-pointer rounded-lg border p-2 text-left transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-academic-amber',
                    isSelected || isNodeHighlighted(id)
                      ? 'border-academic-amber bg-paper-bg-base'
                      : 'border-paper-border-subtle bg-paper-bg-base hover:border-paper-border-strong',
                    siblingNodes.has(id) && !isSelected ? 'ring-1 ring-academic-amber' : '',
                  ].join(' ')}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-wide text-ink-muted">Leaf {i}</span>
                    {tampered[i] ? <span className="font-mono text-[9px] uppercase text-academic-seal">tampered</span> : null}
                  </div>
                  <HashValue value={leafHash} />
                  <div className="mt-1 font-mono text-[10px] text-ink-muted">L{i}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Cryptographic hash chaining */}
      <div className="mb-4 rounded-lg border border-paper-border-subtle bg-paper-bg-subtle p-3">
        <p className="mb-2 text-[11px] uppercase tracking-wide text-ink-muted">
          Cryptographic Hash Chaining · C₀ → C₁ → C₂ → C₃ (each link folds the previous digest + leaf)
        </p>
        <ol className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap">
          {chain.map((link, i) => (
            <li key={`chain-${i}`} className="flex items-center gap-1.5">
              <span className="rounded border border-paper-border-subtle px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">C{i}</span>
              <HashValue value={link} />
              {i < chain.length - 1 ? <span className="font-mono text-ink-muted" aria-hidden="true">→</span> : null}
            </li>
          ))}
        </ol>
        {chain.length > 0 ? (
          <p className="mt-2 text-[11px] text-ink-secondary">
            Chain head <span className="font-mono text-ink-primary">C{chain.length - 1}</span> bound into the portable manifest.
          </p>
        ) : null}
      </div>

      {/* Chunk editors: 4 document chunks, editable + tamper/restore */}
      <div className="mb-4">
        <p className="mb-2 text-[11px] uppercase tracking-wide text-ink-muted">Document Chunks · editable payloads · tamper-evident</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {SEALED_PAYLOADS.map((_sealed, i) => {
            const payload = payloads[i] ?? '';
            const effective = effectiveChunks[i] ?? '';
            const isTampered = tampered[i] ?? false;
            const isSelected = selectedIndex === i;
            return (
              <div
                key={`chunk-${i}`}
                className={[
                  'rounded-lg border bg-paper-bg-subtle p-3',
                  isTampered ? 'border-academic-seal' : isSelected ? 'border-academic-amber' : 'border-paper-border-subtle',
                ].join(' ')}
              >
                <div className="mb-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => selectLeaf(i)}
                    aria-pressed={isSelected}
                    className="font-mono text-[11px] uppercase tracking-wide text-ink-muted hover:text-ink-primary"
                  >
                    Leaf {i} · chunk {i}
                  </button>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleTamper(i);
                    }}
                    aria-pressed={isTampered}
                    className={[
                      'rounded-md border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide transition-colors',
                      isTampered
                        ? 'border-academic-seal text-academic-seal hover:bg-paper-bg-base'
                        : 'border-academic-amber text-academic-amber hover:bg-paper-bg-base',
                    ].join(' ')}
                  >
                    {isTampered ? 'Restore' : 'Tamper Chunk'}
                  </button>
                </div>

                <label className="mb-1 block text-[10px] uppercase tracking-wide text-ink-muted" htmlFor={`chunk-input-${i}`}>
                  Payload (editable)
                </label>
                <input
                  id={`chunk-input-${i}`}
                  type="text"
                  value={payload}
                  onChange={(event) => updatePayload(i, event.target.value)}
                  onClick={(event) => event.stopPropagation()}
                  onKeyDown={(event) => event.stopPropagation()}
                  spellCheck={false}
                  autoComplete="off"
                  className="w-full rounded-md border border-paper-border-subtle bg-paper-bg-base px-2 py-1.5 font-mono text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none focus-visible:ring-1 focus-visible:ring-academic-amber"
                  aria-label={`Editable payload for leaf ${i}`}
                />

                {isTampered ? (
                  <p className="mt-1.5 font-mono text-[10px] text-academic-seal" aria-label={`Leaf ${i} tampered effective content`}>
                    effective: <span className="break-all">{effective}</span>
                  </p>
                ) : null}

                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-wide text-ink-muted">Leaf hash</span>
                  <HashValue value={tree.leaves[i] ?? ''} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Inclusion proof + portable JSON manifest */}
      {selectedIndex !== null && rootVerification !== null ? (
        <section className="rounded-lg border border-paper-border-strong bg-paper-bg-subtle p-3" aria-label="Merkle inclusion proof">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-base font-semibold text-ink-primary">
              Merkle Inclusion Proof · <span className="font-mono">Leaf {selectedIndex}</span>
            </h3>
            <span
              className={[
                'rounded-md border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide',
                rootVerification.matchesAnchor ? 'border-academic-amber text-academic-amber' : 'border-academic-seal text-academic-seal',
              ].join(' ')}
            >
              {rootVerification.matchesAnchor ? 'proof VERIFIED' : 'proof TAMPER DETECTED'}
            </span>
          </div>

          <p className="mb-3 text-[11px] text-ink-secondary">
            Sibling hashes from <span className="font-mono">Leaf {selectedIndex}</span> up to the root. Only hashes travel — sibling chunk contents and payloads are never revealed.
          </p>

          {/* Leaf starting point */}
          <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="font-mono text-ink-muted">start</span>
            <span className="font-mono text-ink-primary">Leaf {selectedIndex}</span>
            <HashValue value={rootVerification.leafHash} label={`L${selectedIndex}`} />
          </div>

          {/* Proof path: sibling hashes */}
          <ol className="mb-3 flex flex-col gap-2">
            {proof.map((step, idx) => (
              <li key={`step-${idx}`} className="rounded-md border border-paper-border-subtle bg-paper-bg-base p-2">
                <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded border border-paper-border-subtle px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">step {idx + 1}</span>
                  <span className="font-mono text-academic-amber">sibling {step.siblingPosition}</span>
                  <span className="font-mono text-ink-muted">{step.siblingNode}</span>
                  <span className="font-mono text-ink-muted">→ {step.combine}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] uppercase tracking-wide text-ink-muted">sibling hash</span>
                  <HashValue value={step.siblingHash} />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="text-[10px] uppercase tracking-wide text-ink-muted">recomputed {step.parentNode}</span>
                  <HashValue value={step.parentHash} />
                </div>
              </li>
            ))}
          </ol>

          {/* Root verification step */}
          <div className="rounded-md border border-paper-border-strong bg-paper-bg-base p-2.5">
            <p className="mb-1.5 text-[10px] uppercase tracking-wide text-ink-muted">Root Verification</p>
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-mono text-ink-muted">recomputed root</span>
                <HashValue value={rootVerification.recomputedRoot} label="recomputed" />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-mono text-ink-muted">anchored sealed root</span>
                <HashValue value={rootVerification.anchoredRoot} label="anchored" />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-mono text-ink-muted">live computed root</span>
                <HashValue value={tree.root} label="computed" />
              </div>
            </div>
            <p className={['mt-2 font-mono text-[11px]', rootVerification.matchesAnchor ? 'text-academic-amber' : 'text-academic-seal'].join(' ')}>
              recomputed root {rootVerification.matchesAnchor ? '===' : '!=='} anchored sealed root ·{' '}
              {rootVerification.matchesAnchor ? 'VERIFIED' : 'TAMPER DETECTED'} ·{' '}
              {rootVerification.matchesComputedRoot ? 'matches live root' : 'live root differs'}
            </p>
          </div>

          {/* Portable JSON validation manifest toggle */}
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setManifestOpen((v) => !v)}
              aria-expanded={manifestOpen}
              className="rounded-md border border-academic-amber px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide text-academic-amber hover:bg-paper-bg-base"
            >
              {manifestOpen ? 'Hide' : 'View'} Portable JSON Validation Manifest
            </button>

            {manifestOpen && manifest ? (
              <div className="mt-2">
                <p className="mb-1 text-[10px] uppercase tracking-wide text-ink-muted">
                  schema {manifest.schema} · client-side · no sensitive data leaks · siblings = hashes only
                </p>
                <pre className="max-h-96 overflow-auto rounded-md border border-paper-border-subtle bg-paper-bg-base p-3 font-mono text-[10px] leading-relaxed text-ink-secondary">
                  {JSON.stringify(manifest, null, 2)}
                </pre>
              </div>
            ) : null}
          </div>
        </section>
      ) : (
        <p className="rounded-lg border border-paper-border-subtle bg-paper-bg-subtle p-3 text-[11px] text-ink-muted">
          Click a leaf (Leaf 0–3) above to highlight its Merkle inclusion proof path — sibling hashes + root verification step — and toggle its portable JSON validation manifest.
        </p>
      )}
    </section>
  );
};
