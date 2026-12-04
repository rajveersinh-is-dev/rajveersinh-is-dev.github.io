import React, { useCallback, useMemo, useState } from 'react';
import {
  Activity,
  Binary,
  Boxes,
  Braces,
  Check,
  CircleCheck,
  CircleX,
  Cpu,
  FileBraces,
  FileSpreadsheet,
  FlaskConical,
  Hash,
  Info,
  Layers,
  Play,
  RotateCcw,
  Sigma,
  SlidersHorizontal,
  SquareFunction,
  Table,
  Terminal,
  Timer,
  TriangleExclamationPoint,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/* ============================================================================
 * OmniToolkitDemo
 *
 * Interactive offline workbench mirroring "Omni Toolkit"
 * (src/data/projects.ts → id: "omni-toolkit"):
 *
 *   A standalone Rust + Python utility toolkit for file format conversion,
 *   data stream parsing, equation parsing, test-data generation, and local
 *   algorithmic benchmarking with zero external dependencies. Modular layout
 *   separating core engines from CLI drivers; offline-first.
 *
 * This browser build re-implements the *core engines* in pure TypeScript and
 * presents them through three tabs. The logic in this file is a
 * "browser JS simulation of CLI driver" — it runs entirely locally, no
 * network, no eval / new Function, no external dependencies.
 * ==========================================================================*/

/* ----------------------------------------------------------------------------
 * Shared helpers
 * --------------------------------------------------------------------------*/

const textEncoder = new TextEncoder();

/** UTF-8 byte length of a string. */
function byteLength(value: string): number {
  return textEncoder.encode(value).length;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

/* ============================================================================
 * TAB 1 — FORMAT CONVERT (core engine: format conversion)
 * ==========================================================================*/

type ConvertFormat = 'csv' | 'tsv' | 'kv';

type JsonScalar = string | number | boolean | null;
type JsonValue = JsonScalar | JsonValue[] | { [key: string]: JsonValue };
type JsonRecord = { [key: string]: JsonValue };

interface ConvertSuccess {
  ok: true;
  format: ConvertFormat;
  recordCount: number;
  columnCount: number;
  columns: string[];
  output: string;
}

interface ConvertFailure {
  ok: false;
  error: string;
}

type ConvertResult = ConvertSuccess | ConvertFailure;

const DEFAULT_RECORDS_JSON =
  '[{"id":1,"metric":"entropy","value":0.61},{"id":2,"metric":"betti_1","value":3}]';

function isPlainObjectRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Serialize a single cell to a string for delimited / key-value output. */
function cellToString(value: JsonValue | undefined): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  // Nested arrays / objects are preserved as compact JSON.
  return JSON.stringify(value);
}

/** RFC-4180-style quoting for CSV / TSV cells. */
function escapeDelimited(value: string, separator: string): string {
  if (
    value.includes(separator) ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r')
  ) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function escapeKvValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

/** Collect union of keys across records, preserving first-seen order. */
function collectColumns(records: JsonRecord[]): string[] {
  const seen = new Set<string>();
  const columns: string[] = [];
  for (const record of records) {
    for (const key of Object.keys(record)) {
      if (!seen.has(key)) {
        seen.add(key);
        columns.push(key);
      }
    }
  }
  return columns;
}

function toDelimited(records: JsonRecord[], columns: string[], separator: string): string {
  if (columns.length === 0) return '';
  const lines: string[] = [];
  lines.push(columns.map((c) => escapeDelimited(c, separator)).join(separator));
  for (const record of records) {
    lines.push(columns.map((c) => escapeDelimited(cellToString(record[c]), separator)).join(separator));
  }
  return lines.join('\n');
}

function toKeyValue(records: JsonRecord[]): string {
  const blocks: string[] = [];
  records.forEach((record, index) => {
    const lines: string[] = [`[${index}]`];
    for (const key of Object.keys(record)) {
      lines.push(`${key}=${escapeKvValue(cellToString(record[key]))}`);
    }
    blocks.push(lines.join('\n'));
  });
  return blocks.join('\n\n');
}

/** Pure conversion: JSON array-of-records → CSV / TSV / Key-Value. */
function convertJsonRecords(input: string, format: ConvertFormat): ConvertResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch (err) {
    return { ok: false, error: `Invalid JSON: ${errorMessage(err)}` };
  }

  if (!Array.isArray(parsed)) {
    return { ok: false, error: 'Top level must be a JSON array of records, e.g. [{"id":1,...},{...}].' };
  }

  const records: JsonRecord[] = [];
  for (let i = 0; i < parsed.length; i++) {
    const item: unknown = parsed[i];
    if (!isPlainObjectRecord(item)) {
      return { ok: false, error: `Record at index ${i} is not a JSON object.` };
    }
    records.push(item);
  }

  const columns = collectColumns(records);
  const output =
    format === 'kv'
      ? toKeyValue(records)
      : toDelimited(records, columns, format === 'csv' ? ',' : '\t');

  return {
    ok: true,
    format,
    recordCount: records.length,
    columnCount: columns.length,
    columns,
    output,
  };
}

const CONVERT_FORMATS: { value: ConvertFormat; label: string; hint: string; icon: LucideIcon }[] = [
  { value: 'csv', label: 'CSV', hint: 'comma-separated', icon: FileSpreadsheet },
  { value: 'tsv', label: 'TSV', hint: 'tab-separated', icon: Table },
  { value: 'kv', label: 'Key-Value', hint: 'sectioned key=value', icon: Braces },
];

/* ============================================================================
 * TAB 2 — EQUATION PARSER (core engine: equation parsing)
 *
 * Safe, pure-TypeScript recursive-descent mathematical expression evaluator.
 * NO eval / new Function. No I/O. Bounded input, token count and nesting.
 *
 * Grammar (standard precedence, ^ right-associative, unary binds looser than ^):
 *   expr    := term (('+' | '-') term)*
 *   term    := unary (('*' | '/') unary)*
 *   unary   := ('+' | '-') unary | power
 *   power   := primary ('^' unary)?
 *   primary := number | 'pi' | 'e' | func '(' expr ')' | '(' expr ')'
 *   func    := 'sqrt' | 'sin' | 'cos' | 'abs'
 * ==========================================================================*/

const MAX_EXPRESSION_LENGTH = 2000;
const MAX_TOKENS = 512;
const MAX_PARSE_DEPTH = 128;

class ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParseError';
  }
}

class EvalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EvalError';
  }
}

type BinaryOp = '+' | '-' | '*' | '/' | '^';
type FuncName = 'sqrt' | 'sin' | 'cos' | 'abs';
type ConstName = 'pi' | 'e';

type AstNode =
  | { kind: 'num'; value: number }
  | { kind: 'const'; name: ConstName }
  | { kind: 'unary'; op: '-'; arg: AstNode }
  | { kind: 'binary'; op: BinaryOp; left: AstNode; right: AstNode }
  | { kind: 'func'; name: FuncName; arg: AstNode };

type TokenType = 'num' | 'ident' | 'op' | 'lparen' | 'rparen';

interface Token {
  type: TokenType;
  value: string;
  pos: number;
  num?: number;
}

function isIdentStart(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
}

function isIdentPart(ch: string): boolean {
  return isIdentStart(ch) || isDigit(ch);
}

const KNOWN_FUNCTIONS: readonly FuncName[] = ['sqrt', 'sin', 'cos', 'abs'];
const KNOWN_CONSTANTS: readonly ConstName[] = ['pi', 'e'];

/** Lexer: produces a flat token stream. Throws ParseError on unknown input. */
function tokenize(input: string): Token[] {
  if (input.length > MAX_EXPRESSION_LENGTH) {
    throw new ParseError(`Expression too long (max ${MAX_EXPRESSION_LENGTH} characters).`);
  }

  const tokens: Token[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i];

    // Whitespace
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i++;
      continue;
    }

    // Operators
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'op', value: ch, pos: i });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', value: ch, pos: i });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ch, pos: i });
      i++;
      continue;
    }

    // Numbers: 12 | 12.5 | .5 | 1e3 | 1.5e-2
    if (isDigit(ch) || (ch === '.' && isDigit(input[i + 1] ?? ''))) {
      const start = i;
      if (input[i] === '.') i++;
      while (i < len && isDigit(input[i])) i++;
      if (i < len && input[i] === '.') {
        i++;
        while (i < len && isDigit(input[i])) i++;
      }
      // Optional scientific exponent — but only consume it if it is well-formed.
      if (i < len && (input[i] === 'e' || input[i] === 'E')) {
        let j = i + 1;
        if (j < len && (input[j] === '+' || input[j] === '-')) j++;
        if (j < len && isDigit(input[j] ?? '')) {
          i = j;
          while (i < len && isDigit(input[i])) i++;
        }
      }
      const raw = input.slice(start, i);
      const num = Number(raw);
      if (!Number.isFinite(num)) {
        throw new ParseError(`Number literal "${raw}" is out of range.`);
      }
      tokens.push({ type: 'num', value: raw, pos: start, num });
      continue;
    }

    // Identifiers: pi | e | sqrt | sin | cos | abs
    if (isIdentStart(ch)) {
      const start = i;
      while (i < len && isIdentPart(input[i])) i++;
      tokens.push({ type: 'ident', value: input.slice(start, i), pos: start });
      continue;
    }

    throw new ParseError(`Unexpected character "${ch}" at position ${i}.`);
  }

  if (tokens.length > MAX_TOKENS) {
    throw new ParseError(`Too many tokens (max ${MAX_TOKENS}).`);
  }

  return tokens;
}

interface Cursor {
  tokens: Token[];
  idx: number;
  depth: number;
}

function peek(cur: Cursor): Token | undefined {
  return cur.tokens[cur.idx];
}

function enterDepth(cur: Cursor): void {
  cur.depth++;
  if (cur.depth > MAX_PARSE_DEPTH) {
    throw new ParseError(`Expression nested too deeply (max ${MAX_PARSE_DEPTH}).`);
  }
}

function exitDepth(cur: Cursor): void {
  cur.depth--;
}

function expectRParen(cur: Cursor, context: string): void {
  const t = peek(cur);
  if (!t || t.type !== 'rparen') {
    throw new ParseError(`Missing closing parenthesis for ${context}.`);
  }
  cur.idx++;
}

function isFuncName(name: string): name is FuncName {
  return (KNOWN_FUNCTIONS as readonly string[]).includes(name);
}

function isConstName(name: string): name is ConstName {
  return (KNOWN_CONSTANTS as readonly string[]).includes(name);
}

/** expr := term (('+' | '-') term)* */
function parseExpr(cur: Cursor): AstNode {
  let left = parseTerm(cur);
  for (;;) {
    const t = peek(cur);
    if (t && t.type === 'op' && (t.value === '+' || t.value === '-')) {
      cur.idx++;
      const right = parseTerm(cur);
      left = { kind: 'binary', op: t.value, left, right };
    } else {
      break;
    }
  }
  return left;
}

/** term := unary (('*' | '/') unary)* */
function parseTerm(cur: Cursor): AstNode {
  let left = parseUnary(cur);
  for (;;) {
    const t = peek(cur);
    if (t && t.type === 'op' && (t.value === '*' || t.value === '/')) {
      cur.idx++;
      const right = parseUnary(cur);
      left = { kind: 'binary', op: t.value, left, right };
    } else {
      break;
    }
  }
  return left;
}

/** unary := ('+' | '-') unary | power  (unary minus binds looser than ^) */
function parseUnary(cur: Cursor): AstNode {
  const t = peek(cur);
  if (t && t.type === 'op' && (t.value === '+' || t.value === '-')) {
    cur.idx++;
    enterDepth(cur);
    try {
      const arg = parseUnary(cur);
      if (t.value === '-') return { kind: 'unary', op: '-', arg };
      return arg; // unary plus is a no-op
    } finally {
      exitDepth(cur);
    }
  }
  return parsePower(cur);
}

/** power := primary ('^' unary)?  (right-associative) */
function parsePower(cur: Cursor): AstNode {
  const base = parsePrimary(cur);
  const t = peek(cur);
  if (t && t.type === 'op' && t.value === '^') {
    cur.idx++;
    enterDepth(cur);
    try {
      const exponent = parseUnary(cur);
      return { kind: 'binary', op: '^', left: base, right: exponent };
    } finally {
      exitDepth(cur);
    }
  }
  return base;
}

/** primary := number | constant | func '(' expr ')' | '(' expr ')' */
function parsePrimary(cur: Cursor): AstNode {
  const t = peek(cur);
  if (!t) throw new ParseError('Unexpected end of expression.');

  if (t.type === 'num') {
    cur.idx++;
    return { kind: 'num', value: t.num ?? 0 };
  }

  if (t.type === 'ident') {
    const name = t.value;
    if (isConstName(name)) {
      cur.idx++;
      return { kind: 'const', name };
    }
    if (isFuncName(name)) {
      cur.idx++;
      const open = peek(cur);
      if (!open || open.type !== 'lparen') {
        throw new ParseError(`Function "${name}" requires parentheses, e.g. ${name}(x).`);
      }
      cur.idx++;
      enterDepth(cur);
      try {
        const arg = parseExpr(cur);
        expectRParen(cur, `"${name}(...)"`);
        return { kind: 'func', name, arg };
      } finally {
        exitDepth(cur);
      }
    }
    throw new ParseError(`Unknown identifier "${name}".`);
  }

  if (t.type === 'lparen') {
    cur.idx++;
    enterDepth(cur);
    try {
      const inner = parseExpr(cur);
      expectRParen(cur, '"("');
      return inner;
    } finally {
      exitDepth(cur);
    }
  }

  throw new ParseError(`Unexpected token "${t.value}" at position ${t.pos}.`);
}

/* --------------------------- Simplification -------------------------------*/

function isNum(node: AstNode, value?: number): node is { kind: 'num'; value: number } {
  return node.kind === 'num' && (value === undefined || node.value === value);
}

function tryFoldBinary(op: BinaryOp, left: AstNode, right: AstNode): AstNode | null {
  if (left.kind !== 'num' || right.kind !== 'num') return null;
  const a = left.value;
  const b = right.value;
  let result: number;
  switch (op) {
    case '+': result = a + b; break;
    case '-': result = a - b; break;
    case '*': result = a * b; break;
    case '/':
      if (b === 0) return null; // preserve division-by-zero error semantics
      result = a / b;
      break;
    case '^':
      result = Math.pow(a, b);
      break;
  }
  if (!Number.isFinite(result)) return null;
  return { kind: 'num', value: result };
}

function tryFoldFunc(name: FuncName, arg: AstNode): AstNode | null {
  if (arg.kind !== 'num') return null;
  const a = arg.value;
  let result: number;
  switch (name) {
    case 'sqrt':
      if (a < 0) return null; // preserve domain-error semantics
      result = Math.sqrt(a);
      break;
    case 'sin': result = Math.sin(a); break;
    case 'cos': result = Math.cos(a); break;
    case 'abs': result = Math.abs(a); break;
  }
  if (!Number.isFinite(result)) return null;
  return { kind: 'num', value: result };
}

/**
 * Structural simplification producing a reduced AST:
 *  - constant folding of numeric subtrees (only when result is finite),
 *  - elimination of unary minus on literals and double negation,
 *  - identity rules that never hide a runtime error:
 *    x+0→x, 0+x→x, x-0→x, x*1→x, 1*x→x, x/1→x,
 *    never x*0, x^0, 1^x (those could hide a domain error in x).
 */
function simplify(node: AstNode): AstNode {
  switch (node.kind) {
    case 'num':
    case 'const':
      return node;

    case 'unary': {
      const arg = simplify(node.arg);
      if (arg.kind === 'num') return { kind: 'num', value: -arg.value };
      if (arg.kind === 'unary') return arg.arg; // --x → x
      return { kind: 'unary', op: '-', arg };
    }

    case 'func': {
      const arg = simplify(node.arg);
      const folded = tryFoldFunc(node.name, arg);
      if (folded) return folded;
      return { kind: 'func', name: node.name, arg };
    }

    case 'binary': {
      const left = simplify(node.left);
      const right = simplify(node.right);

      const folded = tryFoldBinary(node.op, left, right);
      if (folded) return folded;

      // Identity rules that keep every side still evaluated → cannot hide errors.
      if (node.op === '+') {
        if (isNum(right, 0)) return left;
        if (isNum(left, 0)) return right;
      }
      if (node.op === '-' && isNum(right, 0)) return left;
      if (node.op === '*') {
        if (isNum(right, 1)) return left;
        if (isNum(left, 1)) return right;
      }
      if (node.op === '/' && isNum(right, 1)) return left;

      return { kind: 'binary', op: node.op, left, right };
    }
  }
}

/** Number of nodes (tokens) in an AST. */
function countNodes(node: AstNode): number {
  switch (node.kind) {
    case 'num':
    case 'const':
      return 1;
    case 'unary':
      return 1 + countNodes(node.arg);
    case 'func':
      return 1 + countNodes(node.arg);
    case 'binary':
      return 1 + countNodes(node.left) + countNodes(node.right);
  }
}

/** Render an AST back to a fully-parenthesized infix string. */
function astToString(node: AstNode): string {
  switch (node.kind) {
    case 'num':
      return String(node.value);
    case 'const':
      return node.name;
    case 'unary':
      return `(-${astToString(node.arg)})`;
    case 'func':
      return `${node.name}(${astToString(node.arg)})`;
    case 'binary':
      return `(${astToString(node.left)} ${node.op} ${astToString(node.right)})`;
  }
}

/* ------------------------------ Evaluation --------------------------------*/

/** Direct recursive evaluation. No eval / new Function. Throws EvalError. */
function evaluateAst(node: AstNode): number {
  switch (node.kind) {
    case 'num':
      return node.value;
    case 'const':
      return node.name === 'pi' ? Math.PI : Math.E;
    case 'unary': {
      const value = -evaluateAst(node.arg);
      if (!Number.isFinite(value)) throw new EvalError('Non-finite result.');
      return value;
    }
    case 'func': {
      const arg = evaluateAst(node.arg);
      let value: number;
      switch (node.name) {
        case 'sqrt':
          if (arg < 0) throw new EvalError(`sqrt of negative number (${arg}).`);
          value = Math.sqrt(arg);
          break;
        case 'sin': value = Math.sin(arg); break;
        case 'cos': value = Math.cos(arg); break;
        case 'abs': value = Math.abs(arg); break;
      }
      if (!Number.isFinite(value)) throw new EvalError('Non-finite result.');
      return value;
    }
    case 'binary': {
      const left = evaluateAst(node.left);
      const right = evaluateAst(node.right);
      let value: number;
      switch (node.op) {
        case '+': value = left + right; break;
        case '-': value = left - right; break;
        case '*': value = left * right; break;
        case '/':
          if (right === 0) throw new EvalError('Division by zero.');
          value = left / right;
          break;
        case '^':
          value = Math.pow(left, right);
          break;
      }
      if (!Number.isFinite(value)) throw new EvalError(`Non-finite result for operator "${node.op}".`);
      return value;
    }
  }
}

/* ---------------------------- Public analysis -----------------------------*/

interface EquationOk {
  ok: true;
  result: number;
  simplified: string;
  originalTokenCount: number;
  simplifiedTokenCount: number;
}

interface EquationErr {
  ok: false;
  error: string;
}

type EquationAnalysis = EquationOk | EquationErr;

/** Tokenize → recursive-descent parse → simplify → evaluate. Pure & safe. */
function analyzeExpression(input: string): EquationAnalysis {
  try {
    if (input.trim().length === 0) return { ok: false, error: 'Expression is empty.' };
    const tokens = tokenize(input);
    const originalTokenCount = tokens.length;
    const cur: Cursor = { tokens, idx: 0, depth: 0 };
    const ast = parseExpr(cur);
    if (cur.idx < tokens.length) {
      const t = tokens[cur.idx];
      return { ok: false, error: `Unexpected token "${t.value}" at position ${t.pos}.` };
    }
    const simplified = simplify(ast);
    const result = evaluateAst(simplified);
    return {
      ok: true,
      result,
      simplified: astToString(simplified),
      originalTokenCount,
      simplifiedTokenCount: countNodes(simplified),
    };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  if (value === 0) return '0';
  const rounded = Number(value.toPrecision(12));
  return String(rounded);
}

const EQUATION_PRESETS: { id: string; label: string; expression: string }[] = [
  { id: 'p1', label: '(1+2)·3 − 4/2', expression: '(1+2)*3-4/2' },
  { id: 'p2', label: '√2', expression: 'sqrt(2)' },
  { id: 'p3', label: '√16 + √9', expression: 'sqrt(16)+sqrt(9)' },
  { id: 'p4', label: 'sin(π/2)', expression: 'sin(pi/2)' },
  { id: 'p5', label: 'sin(π/6) + cos(0)', expression: 'sin(pi/6)+cos(0)' },
  { id: 'p6', label: 'e²', expression: 'e^2' },
  { id: 'p7', label: '2¹⁰', expression: '2^10' },
  { id: 'p8', label: '2³² (right-assoc)', expression: '2^3^2' },
  { id: 'p9', label: '|−3| + 1', expression: 'abs(-3)+1' },
  { id: 'p10', label: '2π', expression: '2*pi' },
  { id: 'p11', label: '−2² vs (−2)²', expression: '(-2)^2-2^2' },
  { id: 'p12', label: '1/3', expression: '1/3' },
];

/* ============================================================================
 * TAB 3 — STREAM & BENCH (core engines: data stream parsing + test-data
 * generation + local algorithmic benchmarking)
 *
 * Real local deterministic LCG data-generation + checksum + median with
 * actual measured sub-millisecond timing via performance.now().
 * Browser JS simulation of CLI driver. No external dependencies.
 * ==========================================================================*/

const LCG_MULTIPLIER = 1664525; // Numerical Recipes LCG
const LCG_INCREMENT = 1013904223;
const LCG_MODULUS = 4294967296; // 2^32
const LCG_DEFAULT_SEED = 0x9e3779b9;
const SAMPLE_MIN = 100;
const SAMPLE_MAX = 5000;
const SAMPLE_DEFAULT = 1000;

// FNV-1a 32-bit
const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

interface StreamBenchResult {
  n: number;
  seed: number;
  checksumHex: string;
  median: number;
  min: number;
  max: number;
  mean: number;
  elapsedMs: number;
  throughputPerMs: number;
  firstSamples: number[];
}

/** Deterministic synthetic stream + checksum + median, timed end-to-end. */
function runStreamBench(n: number, seed: number): StreamBenchResult {
  const count = Math.max(1, Math.floor(n));

  const t0 = performance.now();

  // --- core engine: deterministic LCG test-data generation -----------------
  let state = seed >>> 0;
  const samples: number[] = new Array<number>(count);
  let checksum = FNV_OFFSET_BASIS >>> 0;
  let sum = 0;

  for (let i = 0; i < count; i++) {
    // LCG step, 32-bit wraparound (Math.imul keeps it exact in JS).
    state = (Math.imul(state, LCG_MULTIPLIER) + LCG_INCREMENT) >>> 0;
    const sample = state / LCG_MODULUS; // [0,1)
    samples[i] = sample;
    sum += sample;

    // FNV-1a over the raw 32-bit output, little-endian byte order.
    checksum ^= state & 0xff;
    checksum = Math.imul(checksum, FNV_PRIME);
    checksum ^= (state >>> 8) & 0xff;
    checksum = Math.imul(checksum, FNV_PRIME);
    checksum ^= (state >>> 16) & 0xff;
    checksum = Math.imul(checksum, FNV_PRIME);
    checksum ^= (state >>> 24) & 0xff;
    checksum = Math.imul(checksum, FNV_PRIME);
  }
  checksum = checksum >>> 0;

  // --- core engine: median (sorted copy; leaves source order intact) -------
  const sorted = samples.slice().sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const median =
    sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;

  const t1 = performance.now();
  const elapsedMs = t1 - t0; // sub-millisecond precision

  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const mean = sum / count;

  return {
    n: count,
    seed,
    checksumHex: checksum.toString(16).padStart(8, '0'),
    median,
    min,
    max,
    mean,
    elapsedMs,
    throughputPerMs: elapsedMs > 0 ? count / elapsedMs : 0,
    firstSamples: samples.slice(0, 8),
  };
}

/* ============================================================================
 * Tab shell
 * ==========================================================================*/

type TabId = 'format-convert' | 'equation-parser' | 'stream-bench';

const TABS: { id: TabId; label: string; hint: string; icon: LucideIcon }[] = [
  { id: 'format-convert', label: 'Format Convert', hint: 'JSON → CSV / TSV / KV', icon: FileSpreadsheet },
  { id: 'equation-parser', label: 'Equation Parser', hint: 'safe recursive-descent', icon: SquareFunction },
  { id: 'stream-bench', label: 'Stream & Bench', hint: 'LCG + checksum + median', icon: Activity },
];

/* ------------------------------- Panels -----------------------------------*/

const inputClass =
  'w-full rounded-lg border border-paper-border-subtle bg-paper-bg-base px-3 py-2 font-mono text-sm text-ink-primary ' +
  'placeholder:text-ink-muted focus:border-academic-amber focus:outline-none focus:ring-1 focus:ring-academic-amber';

const chipButtonBase =
  'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ' +
  'focus:outline-none focus:ring-1 focus:ring-academic-amber';

/* --- Tab 1 panel ----------------------------------------------------------*/

const FormatConvertPanel: React.FC = () => {
  const [jsonInput, setJsonInput] = useState<string>(DEFAULT_RECORDS_JSON);
  const [format, setFormat] = useState<ConvertFormat>('csv');

  const conversion = useMemo(() => convertJsonRecords(jsonInput, format), [jsonInput, format]);
  const inputBytes = useMemo(() => byteLength(jsonInput), [jsonInput]);
  const outputBytes = conversion.ok ? byteLength(conversion.output) : 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Input */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="omni-json-input" className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-secondary">
              <FileBraces size={13} className="text-academic-amber" aria-hidden="true" />
              JSON array of records
            </label>
            <button
              type="button"
              onClick={() => setJsonInput(DEFAULT_RECORDS_JSON)}
              className={`${chipButtonBase} border-paper-border-subtle text-ink-secondary hover:border-academic-amber hover:text-ink-primary`}
              title="Restore the example payload"
            >
              <RotateCcw size={12} aria-hidden="true" /> Reset
            </button>
          </div>
          <textarea
            id="omni-json-input"
            value={jsonInput}
            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setJsonInput(e.target.value)}
            spellCheck={false}
            rows={8}
            className={`${inputClass} min-h-[10rem] resize-y leading-relaxed`}
            aria-label="Editable JSON array of records"
          />
          <p className="font-mono text-[11px] text-ink-muted">
            e.g. [{'{"id":1,"metric":"entropy","value":0.61},{"id":2,"metric":"betti_1","value":3}'}]
          </p>
        </div>

        {/* Output */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-secondary">
              <Layers size={13} className="text-academic-amber" aria-hidden="true" />
              Converted output
            </span>
            <div className="inline-flex rounded-lg border border-paper-border-subtle bg-paper-bg-subtle p-0.5" role="group" aria-label="Output format">
              {CONVERT_FORMATS.map((f) => {
                const Icon = f.icon;
                const active = format === f.value;
                return (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setFormat(f.value)}
                    aria-pressed={active}
                    title={f.hint}
                    className={`${chipButtonBase} border-transparent ${
                      active
                        ? 'bg-paper-bg-base text-academic-amber'
                        : 'text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    <Icon size={12} aria-hidden="true" /> {f.label}
                  </button>
                );
              })}
            </div>
          </div>
          <pre
            className="min-h-[10rem] max-h-72 overflow-auto rounded-lg border border-paper-border-subtle bg-paper-bg-base px-3 py-2 font-mono text-xs leading-relaxed text-ink-primary whitespace-pre-wrap break-words"
            aria-label="Converted preview"
          >
            {conversion.ok ? (conversion.output || '(empty output)') : '—'}
          </pre>
        </div>
      </div>

      {/* Parse status + byte counts */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-paper-border-subtle bg-paper-bg-subtle px-3 py-2 text-xs">
        {conversion.ok ? (
          <span className="inline-flex items-center gap-1.5 text-ink-secondary">
            <CircleCheck size={14} className="text-academic-amber" aria-hidden="true" />
            <span className="text-ink-primary">Valid JSON</span>
            <span className="text-ink-muted">
              · {conversion.recordCount} record{conversion.recordCount === 1 ? '' : 's'}
              · {conversion.columnCount} column{conversion.columnCount === 1 ? '' : 's'}
            </span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-ink-primary">
            <CircleX size={14} className="text-academic-amber" aria-hidden="true" />
            <span className="text-ink-primary">Parse error</span>
            <span className="text-ink-muted">· {conversion.error}</span>
          </span>
        )}
        <span className="ml-auto inline-flex items-center gap-1.5 font-mono text-ink-muted">
          <Binary size={12} aria-hidden="true" />
          {inputBytes} B in · {outputBytes} B out (UTF-8)
        </span>
      </div>
    </div>
  );
};

/* --- Tab 2 panel ----------------------------------------------------------*/

const EquationParserPanel: React.FC = () => {
  const [expression, setExpression] = useState<string>('sqrt(4) + sin(pi/2) * 2^3');
  const analysis = useMemo(() => analyzeExpression(expression), [expression]);

  return (
    <div className="space-y-4">
      {/* Expression input */}
      <div className="space-y-2">
        <label htmlFor="omni-equation-input" className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-secondary">
          <Sigma size={13} className="text-academic-amber" aria-hidden="true" />
          Mathematical expression
        </label>
        <input
          id="omni-equation-input"
          type="text"
          value={expression}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setExpression(e.target.value)}
          spellCheck={false}
          autoComplete="off"
          className={inputClass}
          placeholder="e.g. sqrt(2) + sin(pi/2) * 2^3"
          aria-label="Mathematical expression"
        />
        <p className="text-[11px] text-ink-muted">
          Operators <code className="font-mono">+ − * / ^</code> · parentheses · functions{' '}
          <code className="font-mono">sqrt sin cos abs</code> · constants <code className="font-mono">pi e</code> ·
          safe recursive-descent, no <code className="font-mono">eval</code>/<code className="font-mono">new Function</code>.
        </p>
      </div>

      {/* Presets */}
      <div className="flex flex-wrap items-center gap-1.5" aria-label="Preset expressions">
        <span className="mr-1 text-[11px] font-medium uppercase tracking-wide text-ink-muted">Presets</span>
        {EQUATION_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setExpression(p.expression)}
            className={`${chipButtonBase} border-paper-border-subtle bg-paper-bg-subtle font-mono text-ink-secondary hover:border-academic-amber hover:text-ink-primary`}
            title={p.expression}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Result */}
      <div className="rounded-lg border border-paper-border-strong bg-paper-bg-subtle px-4 py-3">
        {analysis.ok ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-secondary">
                <CircleCheck size={14} className="text-academic-amber" aria-hidden="true" /> Result
              </span>
              <span className="font-mono text-xl text-ink-primary">{formatNumber(analysis.result)}</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-md border border-paper-border-subtle bg-paper-bg-base px-3 py-2">
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                  <Braces size={11} aria-hidden="true" /> Simplified AST
                </div>
                <code className="block break-words font-mono text-xs text-ink-primary">{analysis.simplified}</code>
              </div>
              <div className="rounded-md border border-paper-border-subtle bg-paper-bg-base px-3 py-2">
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                  <Hash size={11} aria-hidden="true" /> Token count
                </div>
                <p className="font-mono text-xs text-ink-primary">
                  simplified AST: <span className="text-academic-amber">{analysis.simplifiedTokenCount}</span>
                  <span className="text-ink-muted"> · original: {analysis.originalTokenCount}</span>
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2">
            <TriangleExclamationPoint size={15} className="mt-0.5 shrink-0 text-academic-amber" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-ink-primary">Cannot evaluate</p>
              <p className="font-mono text-xs text-ink-secondary">{analysis.error}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* --- Tab 3 panel ----------------------------------------------------------*/

const StreamBenchPanel: React.FC = () => {
  const [sampleCount, setSampleCount] = useState<number>(SAMPLE_DEFAULT);
  const [result, setResult] = useState<StreamBenchResult | null>(null);

  const runBenchmark = useCallback(() => {
    setResult(runStreamBench(sampleCount, LCG_DEFAULT_SEED));
  }, [sampleCount]);

  const reset = useCallback(() => {
    setSampleCount(SAMPLE_DEFAULT);
    setResult(null);
  }, []);

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="space-y-3 rounded-lg border border-paper-border-subtle bg-paper-bg-subtle px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="omni-sample-count" className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-secondary">
            <SlidersHorizontal size={13} className="text-academic-amber" aria-hidden="true" />
            Synthetic stream sample count N
          </label>
          <span className="rounded-md border border-paper-border-subtle bg-paper-bg-base px-2 py-0.5 font-mono text-sm text-academic-amber">
            N = {sampleCount}
          </span>
        </div>
        <input
          id="omni-sample-count"
          type="range"
          min={SAMPLE_MIN}
          max={SAMPLE_MAX}
          step={1}
          value={sampleCount}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSampleCount(Number(e.target.value))}
          className="w-full accent-academic-amber"
          aria-label="Synthetic stream sample count N"
          aria-valuemin={SAMPLE_MIN}
          aria-valuemax={SAMPLE_MAX}
          aria-valuenow={sampleCount}
        />
        <div className="flex items-center justify-between font-mono text-[11px] text-ink-muted">
          <span>{SAMPLE_MIN}</span>
          <span>{SAMPLE_MAX}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={runBenchmark}
            className={`${chipButtonBase} border-academic-amber bg-academic-amber text-paper-bg-base hover:opacity-90`}
          >
            <Play size={12} aria-hidden="true" /> Run local benchmark
          </button>
          <button
            type="button"
            onClick={reset}
            className={`${chipButtonBase} border-paper-border-subtle text-ink-secondary hover:border-academic-amber hover:text-ink-primary`}
          >
            <RotateCcw size={12} aria-hidden="true" /> Reset
          </button>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
            <FlaskConical size={11} aria-hidden="true" /> browser JS simulation of CLI driver
          </span>
        </div>
      </div>

      {/* Mechanics note */}
      <div className="flex items-start gap-2 rounded-lg border border-paper-border-subtle bg-paper-bg-base px-3 py-2 text-[11px] text-ink-muted">
        <Info size={13} className="mt-0.5 shrink-0 text-academic-amber" aria-hidden="true" />
        <span>
          Deterministic LCG <code className="font-mono">s ← (1664525·s + 1013904223) mod 2³²</code>, seed{' '}
          <code className="font-mono">0x{LCG_DEFAULT_SEED.toString(16).padStart(8, '0')}</code>; samples{' '}
          <code className="font-mono">[0,1)</code>. 32-bit FNV-1a checksum + median over generated stream.
          Wall time measured with <code className="font-mono">performance.now()</code> around generation + checksum + median (sub-millisecond precision).
        </span>
      </div>

      {/* Results */}
      {result ? (
        <div className="space-y-3" aria-live="polite">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={Timer} label="Elapsed" value={`${result.elapsedMs.toFixed(3)} ms`} accent hint="performance.now(), sub-ms" />
            <StatCard icon={Cpu} label="Throughput" value={`${result.throughputPerMs.toFixed(0)} /ms`} hint={`${result.n} samples`} />
            <StatCard icon={Hash} label="Checksum (FNV-1a)" value={`0x${result.checksumHex}`} hint="32-bit, deterministic" />
            <StatCard icon={Activity} label="Median" value={formatNumber(result.median)} hint="sorted copy, deterministic" />
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={Binary} label="Samples N" value={String(result.n)} />
            <StatCard icon={Sigma} label="Mean" value={formatNumber(result.mean)} />
            <StatCard icon={TriangleExclamationPoint} label="Min" value={formatNumber(result.min)} />
            <StatCard icon={Zap} label="Max" value={formatNumber(result.max)} />
          </div>

          {/* Deterministic reproducibility + sample preview */}
          <div className="rounded-lg border border-paper-border-subtle bg-paper-bg-base px-3 py-2">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-muted">
              <Terminal size={11} aria-hidden="true" /> First {result.firstSamples.length} samples (deterministic)
            </div>
            <code className="block break-words font-mono text-[11px] text-ink-secondary">
              [{result.firstSamples.map((v) => formatNumber(v)).join(', ')}]
            </code>
            <p className="mt-1 font-mono text-[11px] text-ink-muted">
              seed=0x{result.seed.toString(16).padStart(8, '0')} · same N + seed ⇒ identical checksum & median; only timing varies.
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-paper-border-subtle bg-paper-bg-subtle px-4 py-6 text-center text-xs text-ink-muted">
          <Timer size={16} className="mx-auto mb-1 text-academic-amber" aria-hidden="true" />
          Press <span className="font-medium text-ink-secondary">Run local benchmark</span> to generate N synthetic samples and measure real local timing.
        </div>
      )}
    </div>
  );
};

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
  accent?: boolean;
}

const StatCard: React.FC<StatCardProps> = ({ icon: Icon, label, value, hint, accent }) => (
  <div className={`rounded-lg border px-3 py-2 ${accent ? 'border-academic-amber bg-paper-bg-subtle' : 'border-paper-border-subtle bg-paper-bg-base'}`}>
    <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-muted">
      <Icon size={11} aria-hidden="true" /> {label}
    </div>
    <p className={`font-mono text-sm ${accent ? 'text-academic-amber' : 'text-ink-primary'}`}>{value}</p>
    {hint ? <p className="mt-0.5 font-mono text-[10px] text-ink-muted">{hint}</p> : null}
  </div>
);

/* ============================================================================
 * Component
 * ==========================================================================*/

export const OmniToolkitDemo: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('format-convert');

  return (
    <section
      className="w-full rounded-xl border border-paper-border-strong bg-paper-bg-base text-ink-primary shadow-sm"
      aria-label="Omni Toolkit offline workbench"
    >
      {/* Header */}
      <header className="border-b border-paper-border-subtle bg-paper-bg-subtle px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-paper-border-strong bg-paper-bg-base text-academic-amber">
              <Boxes size={18} aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-serif text-lg font-semibold text-ink-primary">Omni Toolkit</h3>
              <p className="text-xs text-ink-secondary">
                Standalone <span className="font-medium">Rust + Python</span> utility toolkit · offline-first ·{' '}
                <span className="font-medium">zero external dependencies</span>
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                File format conversion · data stream parsing · equation parsing · test-data generation · local algorithmic benchmarking
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-md border border-paper-border-subtle bg-paper-bg-base px-2 py-1 font-mono text-[10px] text-ink-secondary">
              <Workflow size={11} className="text-academic-amber" aria-hidden="true" /> core engines ⇄ CLI drivers
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-paper-border-subtle bg-paper-bg-base px-2 py-1 font-mono text-[10px] text-ink-secondary">
              <Terminal size={11} className="text-academic-amber" aria-hidden="true" /> no network · no eval
            </span>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Omni Toolkit workbench tabs"
        className="flex flex-wrap gap-1 border-b border-paper-border-subtle bg-paper-bg-base px-2 pt-2"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`omni-tab-${tab.id}`}
              aria-selected={active}
              aria-controls={`omni-panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-t-lg border border-b-0 px-3 py-2 text-sm font-medium transition-colors focus:outline-none focus:ring-1 focus:ring-academic-amber ${
                active
                  ? 'border-paper-border-strong bg-paper-bg-subtle text-ink-primary'
                  : 'border-transparent text-ink-secondary hover:bg-paper-bg-subtle hover:text-ink-primary'
              }`}
            >
              <Icon size={15} className={active ? 'text-academic-amber' : ''} aria-hidden="true" />
              <span>{tab.label}</span>
              <span className="hidden font-mono text-[10px] text-ink-muted sm:inline">{tab.hint}</span>
              {active ? <Check size={12} className="text-academic-amber" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>

      {/* Panels */}
      <div className="p-4">
        {activeTab === 'format-convert' ? (
          <div role="tabpanel" id="omni-panel-format-convert" aria-labelledby="omni-tab-format-convert">
            <FormatConvertPanel />
          </div>
        ) : null}
        {activeTab === 'equation-parser' ? (
          <div role="tabpanel" id="omni-panel-equation-parser" aria-labelledby="omni-tab-equation-parser">
            <EquationParserPanel />
          </div>
        ) : null}
        {activeTab === 'stream-bench' ? (
          <div role="tabpanel" id="omni-panel-stream-bench" aria-labelledby="omni-tab-stream-bench">
            <StreamBenchPanel />
          </div>
        ) : null}
      </div>

      {/* Footer */}
      <footer className="border-t border-paper-border-subtle px-4 py-2 text-[10px] text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <X size={10} aria-hidden="true" /> Browser JS simulation of CLI driver — pure local computation; nothing leaves this page.
        </span>
      </footer>
    </section>
  );
};


