"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  MAX_POSITIONS,
  allocationPctRangeWarning,
  capitalForAllocation,
  emptyPosition,
  formatCapital,
  isOverAllocated,
  totalAllocationPct,
  type PortfolioData,
  type PortfolioPosition,
} from "@/lib/portfolio";
import { savePortfolio } from "@/lib/actions/portfolio";
import { ScoreChip, ValuationChip } from "@/components/evaluations-table";

const AUTOSAVE_DELAY_MS = 800;

/** What the server has already computed for a linked ticker (see the page's use of countUndervaluedModels/computeDcf/computeEntryModels) — never recomputed here, this component only displays it. */
export type EvaluationSnapshot = {
  finalScore: number | null;
  status: string;
  valuationBadge: { undervalued: number; total: number } | null;
};

export function PortfolioForm({
  initialPortfolio,
  priceByTicker,
  evaluationByTicker,
}: {
  initialPortfolio: PortfolioData;
  priceByTicker: Record<string, number>;
  evaluationByTicker: Record<string, EvaluationSnapshot>;
}) {
  const router = useRouter();
  const [portfolio, setPortfolio] = useState<PortfolioData>(initialPortfolio);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [isPending, startTransition] = useTransition();

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFirstRender = useRef(true);
  // Set whenever a ticker (position or benchmark) is edited — a new/changed
  // ticker needs a fresh server round-trip to get its price + (if linked)
  // evaluation snapshot, since Finnhub is only ever called server-side (see
  // page.tsx). router.refresh() re-runs the server component after the
  // autosave lands, WITHOUT resetting this component's own `portfolio`
  // state (that stays the single source of truth for in-progress edits) —
  // only the `priceByTicker`/`evaluationByTicker` props change.
  const tickersChangedRef = useRef(false);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    setSaveState("saving");
    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(() => {
      // QA fix (post-27a4ca6, ticker-refresh race): the flag is
      // snapshot-and-cleared HERE, when this debounce fires and this save
      // is about to own it — not in the completion callback below. The old
      // code cleared the shared ref on completion, so a slower save that
      // fired FIRST but finished AFTER a second (ticker-changing) edit's
      // own save had already started could consume the flag the second
      // edit set, refresh early (before the second edit had even saved),
      // and leave the second edit's own completion seeing an
      // already-cleared flag — dropping its refresh entirely. Clearing at
      // fire time means every save's completion acts only on the ticker-
      // changed state that existed AT ITS OWN FIRE, so a later edit that
      // sets the flag again after this fire is never stolen by an earlier
      // save finishing later.
      const tickersChangedForThisSave = tickersChangedRef.current;
      tickersChangedRef.current = false;

      startTransition(async () => {
        const result = await savePortfolio(portfolio);
        setSaveState(result.ok ? "saved" : "error");
        if (result.ok && tickersChangedForThisSave) {
          router.refresh();
        }
      });
    }, AUTOSAVE_DELAY_MS);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [portfolio, router]);

  function setTotalCapital(value: number | undefined) {
    setPortfolio((prev) => ({ ...prev, total_capital: value }));
  }

  function setBenchmarkTicker(value: string) {
    tickersChangedRef.current = true;
    setPortfolio((prev) => ({ ...prev, benchmark_ticker: value.toUpperCase() }));
  }

  function updatePosition(index: number, patch: Partial<PortfolioPosition>) {
    if (patch.ticker !== undefined) tickersChangedRef.current = true;
    setPortfolio((prev) => {
      const positions = [...prev.positions];
      positions[index] = { ...positions[index], ...patch };
      return { ...prev, positions };
    });
  }

  function addPosition() {
    setPortfolio((prev) => {
      if (prev.positions.length >= MAX_POSITIONS) return prev;
      return { ...prev, positions: [...prev.positions, emptyPosition()] };
    });
  }

  function removePosition(index: number) {
    tickersChangedRef.current = true;
    setPortfolio((prev) => ({ ...prev, positions: prev.positions.filter((_, i) => i !== index) }));
  }

  const allocationTotal = totalAllocationPct(portfolio.positions);
  const overAllocated = isOverAllocated(portfolio.positions);

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl text-foreground">Portfolio Plan</h1>
          <p className="mt-1 text-sm text-secondary">Set your capital, size each position, and track your conviction.</p>
        </div>
        <SaveIndicator saveState={saveState} isPending={isPending} />
      </div>

      <div className="mt-6 rounded-xl border border-subtle bg-surface p-5 shadow-sm sm:p-6">
        <label className="flex max-w-xs flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-secondary">Total capital (USD)</span>
          <DollarInput value={portfolio.total_capital} onChange={setTotalCapital} />
        </label>
      </div>

      <div className="mt-6 overflow-x-auto rounded-xl border border-subtle bg-surface shadow-sm">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="border-b border-subtle bg-surface-muted text-xs uppercase tracking-wide text-secondary">
            <tr>
              <th className="px-3 py-3">No.</th>
              <th className="px-3 py-3">Ticker</th>
              <th className="px-3 py-3">Current price</th>
              <th className="px-3 py-3">FRIEDD SNAKE</th>
              <th className="px-3 py-3">Valuation</th>
              <th className="px-3 py-3">Allocation %</th>
              <th className="px-3 py-3">Capital</th>
              <th className="px-3 py-3">Strategy</th>
              <th className="px-3 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-subtle">
            <BenchmarkRow
              ticker={portfolio.benchmark_ticker}
              price={portfolio.benchmark_ticker ? (priceByTicker[portfolio.benchmark_ticker] ?? null) : null}
              onChange={setBenchmarkTicker}
            />
            {portfolio.positions.map((position, index) => (
              <PositionRow
                key={index}
                index={index}
                position={position}
                price={position.ticker ? (priceByTicker[position.ticker] ?? null) : null}
                evaluation={position.ticker ? (evaluationByTicker[position.ticker] ?? null) : null}
                totalCapital={portfolio.total_capital}
                onUpdate={updatePosition}
                onRemove={() => removePosition(index)}
              />
            ))}
            {portfolio.positions.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-8 text-center text-sm text-secondary">
                  No positions yet — add your first one below.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot className="border-t border-subtle bg-surface-muted">
            <tr>
              <td colSpan={5} className="px-3 py-3 text-right text-xs font-medium uppercase tracking-wide text-secondary">
                Total allocation
              </td>
              <td
                className={`px-3 py-3 text-sm font-semibold ${
                  overAllocated ? "text-red-600 dark:text-red-400" : "text-foreground"
                }`}
              >
                {(allocationTotal * 100).toFixed(1)}%
              </td>
              <td colSpan={3} className="px-3 py-3">
                {overAllocated && (
                  <span className="text-xs font-medium text-red-600 dark:text-red-400">
                    Over 100% — you&apos;re allocating more than your total capital.
                  </span>
                )}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={addPosition}
          disabled={portfolio.positions.length >= MAX_POSITIONS}
          className="rounded-md border border-brand px-4 py-2 text-sm font-medium text-brand transition hover:bg-brand hover:text-accent disabled:cursor-not-allowed disabled:opacity-50 dark:border-accent dark:text-accent dark:hover:bg-accent dark:hover:text-brand"
        >
          + Add position
        </button>
        <span className="text-xs text-tertiary">
          {portfolio.positions.length}/{MAX_POSITIONS} positions
        </span>
      </div>
    </div>
  );
}

function BenchmarkRow({
  ticker,
  price,
  onChange,
}: {
  ticker: string;
  price: number | null;
  onChange: (value: string) => void;
}) {
  return (
    <tr className="bg-cyan-50/70 dark:bg-cyan-950/20">
      <td className="px-3 py-3 text-xs font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">
        Bench.
      </td>
      <td className="px-3 py-3">
        <input
          value={ticker}
          onChange={(e) => onChange(e.target.value)}
          placeholder="e.g. SPY"
          maxLength={10}
          aria-label="Benchmark ticker"
          className="w-24 rounded-md border border-cyan-300 bg-surface px-2 py-1.5 text-sm uppercase tracking-wide text-foreground focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 dark:border-cyan-700"
        />
      </td>
      <td className="px-3 py-3 text-secondary">{price != null ? `$${price.toFixed(2)}` : "—"}</td>
      <td className="px-3 py-3 text-tertiary">—</td>
      <td className="px-3 py-3 text-tertiary">—</td>
      <td className="px-3 py-3 text-tertiary">—</td>
      <td className="px-3 py-3 text-tertiary">—</td>
      <td className="px-3 py-3 text-tertiary">—</td>
      <td className="px-3 py-3" />
    </tr>
  );
}

function PositionRow({
  index,
  position,
  price,
  evaluation,
  totalCapital,
  onUpdate,
  onRemove,
}: {
  index: number;
  position: PortfolioPosition;
  price: number | null;
  evaluation: EvaluationSnapshot | null;
  totalCapital: number | null | undefined;
  onUpdate: (index: number, patch: Partial<PortfolioPosition>) => void;
  onRemove: () => void;
}) {
  const capital = capitalForAllocation(totalCapital, position.allocation_pct);
  const allocationWarning = allocationPctRangeWarning(position.allocation_pct);

  return (
    <tr>
      <td className="px-3 py-3 text-secondary">{index + 1}</td>
      <td className="px-3 py-3">
        <input
          value={position.ticker}
          onChange={(e) => onUpdate(index, { ticker: e.target.value.toUpperCase() })}
          placeholder="e.g. GOOGL"
          maxLength={10}
          aria-label={`Position ${index + 1} ticker`}
          className="w-24 rounded-md border border-subtle bg-surface px-2 py-1.5 text-sm uppercase tracking-wide text-foreground focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        />
        {/* Auto-link (spec item 3) — an evaluation already exists for this
            ticker, so its own page is one click away. The ticker input above
            stays the editable source of truth; this is a helper link below
            it, same convention NumberField already uses for source links in
            the valuation form. */}
        {evaluation && (
          <Link
            href={`/evaluation/${encodeURIComponent(position.ticker)}`}
            className="mt-1 block text-xs text-brand underline decoration-dotted hover:text-brand-dark dark:text-accent dark:hover:text-accent-dark"
          >
            View evaluation ↗
          </Link>
        )}
      </td>
      <td className="px-3 py-3 text-secondary">{price != null ? `$${price.toFixed(2)}` : "—"}</td>
      <td className="px-3 py-3">
        {evaluation ? <ScoreChip status={evaluation.status} finalScore={evaluation.finalScore} /> : <span className="text-tertiary">—</span>}
      </td>
      <td className="px-3 py-3">
        <ValuationChip badge={evaluation?.valuationBadge ?? null} />
      </td>
      <td className="px-3 py-3">
        <PercentInput
          value={position.allocation_pct}
          onChange={(v) => onUpdate(index, { allocation_pct: v })}
          ariaLabel={`Position ${index + 1} allocation percent`}
        />
        {/* QA fix (post-27a4ca6): normalizePortfolio clamps whatever gets
            PERSISTED, but this component's own `portfolio` state is never
            overwritten by a server round-trip (router.refresh() only
            refreshes price/evaluation props, see the autosave effect above)
            — so an out-of-range value the student just typed can sit here,
            unclamped, until the next full page load. This warning is the
            only signal of that in the meantime. */}
        {allocationWarning && (
          <p className="mt-1 max-w-[9rem] text-xs text-amber-700 dark:text-amber-400">{allocationWarning}</p>
        )}
      </td>
      <td className="px-3 py-3 text-secondary">{formatCapital(capital)}</td>
      <td className="px-3 py-3">
        <input
          value={position.strategy}
          onChange={(e) => onUpdate(index, { strategy: e.target.value })}
          placeholder="e.g. DCA weekly"
          aria-label={`Position ${index + 1} strategy`}
          className="w-36 rounded-md border border-subtle bg-surface px-2 py-1.5 text-sm text-foreground focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        />
      </td>
      <td className="px-3 py-3 text-right">
        <button
          type="button"
          onClick={onRemove}
          className="rounded-md border border-subtle px-2 py-1 text-xs text-secondary transition hover:border-red-300 hover:text-red-600 dark:hover:border-red-700 dark:hover:text-red-400"
        >
          Remove
        </button>
      </td>
    </tr>
  );
}

function DollarInput({
  value,
  onChange,
}: {
  value: number | null | undefined;
  onChange: (value: number | undefined) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-secondary">$</span>
      <input
        type="number"
        step="any"
        inputMode="decimal"
        value={value ?? ""}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === "") {
            onChange(undefined);
            return;
          }
          const n = Number(raw);
          if (Number.isFinite(n)) onChange(n);
        }}
        placeholder="0"
        className="w-full rounded-md border border-subtle bg-surface px-3 py-2 text-sm text-foreground shadow-sm focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
      />
    </div>
  );
}

/** Stored as a decimal fraction (0.05 = 5%), same convention as every percent field in the valuation form — displayed/edited as a whole percent, converted at the boundary. */
function PercentInput({
  value,
  onChange,
  ariaLabel,
}: {
  value: number | null | undefined;
  onChange: (value: number | undefined) => void;
  ariaLabel: string;
}) {
  const displayValue = value == null ? "" : Number((value * 100).toFixed(10));
  return (
    <div className="flex items-center gap-1">
      <input
        type="number"
        step="any"
        inputMode="decimal"
        value={displayValue}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === "") {
            onChange(undefined);
            return;
          }
          const n = Number(raw);
          if (Number.isFinite(n)) onChange(n / 100);
        }}
        aria-label={ariaLabel}
        className="w-16 rounded-md border border-subtle bg-surface px-2 py-1.5 text-sm text-foreground focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
      />
      <span className="text-xs text-tertiary">%</span>
    </div>
  );
}

function SaveIndicator({
  saveState,
  isPending,
}: {
  saveState: "idle" | "saving" | "saved" | "error";
  isPending: boolean;
}) {
  if (saveState === "idle") return null;
  if (saveState === "saving" || isPending) {
    return <span className="text-xs text-tertiary">Saving…</span>;
  }
  if (saveState === "error") {
    return <span className="text-xs text-red-500 dark:text-red-400">Couldn&apos;t save</span>;
  }
  return <span className="text-xs text-emerald-600 dark:text-emerald-400">Saved ✓</span>;
}
