// Phase 4 — Portfolio Plan engine. Pure functions, no side effects, importable
// by the client component (live recompute on every input change) and the
// server action (normalizes/sanitizes before persisting — never trusts a
// client-sent shape, same philosophy as src/lib/scoring.ts and
// src/lib/valuation.ts).
//
// Source of truth: docs/framework-spec.md §4 "Portfolio Plan tab". That tab
// is a blank tracking template with exactly one live formula worth
// introducing: capital-based-on-allocation = total capital × allocation %.
// Everything else (score, valuation) is looked up live from the student's
// own evaluations, never stored here.

/** Sheet caps positions at rows 4-23 (numbered 1-20). */
export const MAX_POSITIONS = 20;

/** Sheet caps free-text "Strategy" at a sane length — no validation existed in the source, this is just a DB-sanity guard, not a framework rule. */
const MAX_STRATEGY_LENGTH = 500;

const TICKER_MAX_LENGTH = 10;

export type PortfolioPosition = {
  /** Uppercased/trimmed, "" when the row hasn't had a ticker typed yet. */
  ticker: string;
  /** Decimal fraction (0.05 = 5%), same convention as every other percent field in src/lib/valuation.ts. */
  allocation_pct: number | null | undefined;
  /** Freeform, e.g. "DCA weekly" — spec confirms no data validation on this column in the source sheet. */
  strategy: string;
};

export type PortfolioData = {
  /** Total investable capital (USD), the sheet's B1. */
  total_capital: number | null | undefined;
  /** The sheet's cyan "Benchmark" row (e.g. SPY) — its own ticker, never counted as a position. */
  benchmark_ticker: string;
  positions: PortfolioPosition[];
};

export function emptyPosition(): PortfolioPosition {
  return { ticker: "", allocation_pct: undefined, strategy: "" };
}

export function emptyPortfolio(): PortfolioData {
  return { total_capital: undefined, benchmark_ticker: "", positions: [] };
}

function numOrUndefined(v: unknown): number | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function isNum(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function normalizeTicker(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toUpperCase().slice(0, TICKER_MAX_LENGTH);
}

function normalizeStrategy(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.slice(0, MAX_STRATEGY_LENGTH);
}

function normalizePosition(raw: unknown): PortfolioPosition {
  if (!raw || typeof raw !== "object") return emptyPosition();
  const r = raw as Record<string, unknown>;
  return {
    ticker: normalizeTicker(r.ticker),
    allocation_pct: numOrUndefined(r.allocation_pct),
    strategy: normalizeStrategy(r.strategy),
  };
}

/**
 * Deep-merges/sanitizes a raw (client- or DB-sourced) portfolio shape onto
 * the empty shape, so a malformed or partial object never crashes a
 * `.positions[i].ticker` access. Positions are capped at MAX_POSITIONS —
 * a client bug (or a directly-edited row) can never persist more than the
 * sheet's 20-row template allows.
 */
export function normalizePortfolio(raw: unknown): PortfolioData {
  const empty = emptyPortfolio();
  if (!raw || typeof raw !== "object") return empty;
  const r = raw as Record<string, unknown>;

  const rawPositions = Array.isArray(r.positions) ? r.positions : [];
  const positions = rawPositions.slice(0, MAX_POSITIONS).map(normalizePosition);

  return {
    total_capital: numOrUndefined(r.total_capital),
    benchmark_ticker: normalizeTicker(r.benchmark_ticker),
    positions,
  };
}

/**
 * Capital based on allocation = total capital × allocation % (the one
 * formula the spec calls out as worth introducing, since the source sheet
 * never actually wrote it down). Deliberately NEVER persisted — every
 * consumer recomputes this from the two live inputs on every render.
 */
export function capitalForAllocation(
  totalCapital: number | null | undefined,
  allocationPct: number | null | undefined
): number | null {
  if (!isNum(totalCapital) || !isNum(allocationPct)) return null;
  const capital = totalCapital * allocationPct;
  return Number.isFinite(capital) ? capital : null;
}

/** Sum of every position's allocation % (decimal fraction) — the benchmark row is explicitly excluded, it never carries an allocation. */
export function totalAllocationPct(positions: PortfolioPosition[]): number {
  return positions.reduce((sum, p) => sum + (isNum(p.allocation_pct) ? p.allocation_pct : 0), 0);
}

/** Soft (non-blocking) over-allocation check — spec has no hard cap, this only drives a warning, never disables anything. */
export function isOverAllocated(positions: PortfolioPosition[]): boolean {
  return totalAllocationPct(positions) > 1;
}

/** `"$"#,##0` sheet format — whole dollars, thousands-separated. */
export function formatCapital(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `$${Math.round(value).toLocaleString("en-US")}`;
}
