"use server";

import { normalizePortfolio } from "@/lib/portfolio";
import { requireEvaluationAccess } from "@/lib/require-evaluation-access";

export type SavePortfolioResult = { ok: true } | { ok: false; error: string };

/**
 * Autosave endpoint for the portfolio form — same shape/philosophy as
 * saveValuationInputs in src/lib/actions/valuation.ts: never trusts the
 * client-sent object, re-normalizes it server-side before persisting, and
 * never computes/stores anything derived (price, score, valuation signal,
 * capital-based-on-allocation all stay live-only, see src/lib/portfolio.ts).
 *
 * Upserts on the `portfolios.user_id` unique constraint rather than a plain
 * update — the page never inserts a placeholder row on first visit (unlike
 * /evaluation/[ticker], nothing else in the app links to a portfolio's id,
 * so there's no reason to create the row before the student's first edit).
 * requireEvaluationAccess is the same monthly-access gate every other
 * mutating evaluation/valuation action already uses.
 */
export async function savePortfolio(rawPortfolio: unknown): Promise<SavePortfolioResult> {
  const access = await requireEvaluationAccess();
  if (!access.ok) return { ok: false, error: access.error };
  const { supabase, userId } = access;

  const clean = normalizePortfolio(rawPortfolio);

  const { error } = await supabase.from("portfolios").upsert(
    {
      user_id: userId,
      total_capital: clean.total_capital ?? null,
      benchmark_ticker: clean.benchmark_ticker || null,
      positions: clean.positions,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true };
}
