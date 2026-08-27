import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasCurrentMonthAccess, isAdmin } from "@/lib/access";
import { getPublishedFramework } from "@/lib/framework";
import { getTickerInfo, type TickerLookupResult } from "@/lib/ticker";
import { mapWithConcurrency } from "@/lib/concurrency";
import {
  computeDcf,
  computeEntryModels,
  countUndervaluedModels,
  normalizeValuationInputs,
  resolveValuationConfig,
} from "@/lib/valuation";
import { normalizePortfolio } from "@/lib/portfolio";
import { PortfolioForm, type EvaluationSnapshot } from "@/components/portfolio-form";

const TICKER_REFRESH_CONCURRENCY = 5;

// Phase 4 — one portfolio per student. Mirrors the evaluation page's
// belt-and-suspenders access re-check (the (gated) layout already enforces
// this, but layouts and pages render concurrently in Next, so the layout's
// redirect() does not stop this page's body — an expired/locked-out student
// hitting this route directly must not trigger Finnhub lookups or DB writes).
export default async function PortfolioPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return <ErrorState message="You need to be logged in to see this." />;
  }

  if (!(await isAdmin(supabase, user.id)) && !(await hasCurrentMonthAccess(supabase, user.id))) {
    redirect("/access-code");
  }

  const [{ data: portfolioRow }, framework] = await Promise.all([
    supabase.from("portfolios").select("*").eq("user_id", user.id).maybeSingle(),
    getPublishedFramework(supabase),
  ]);

  // No insert-on-visit here (unlike /evaluation/[ticker]) — nothing else in
  // the app links to a portfolio row by id, so there's nothing to create
  // ahead of the student's first edit. `normalizePortfolio(null)` gives a
  // sane empty shape for a brand-new student; the first autosave (see
  // src/lib/actions/portfolio.ts) upserts the real row.
  const portfolio = normalizePortfolio(portfolioRow);

  const positionTickers = Array.from(
    new Set(portfolio.positions.map((p) => p.ticker).filter((t): t is string => t.length > 0))
  );
  const benchmarkTicker = portfolio.benchmark_ticker || null;
  const allTickers = Array.from(
    new Set(benchmarkTicker ? [...positionTickers, benchmarkTicker] : positionTickers)
  );

  // Pedagogy rule (CLAUDE.md): ticker price/name is the ONLY thing
  // auto-fetched here, via the same getTickerInfo + ticker_cache path the
  // dashboard and evaluation page already use — never forked.
  const tickerLookups = await mapWithConcurrency(
    allTickers,
    TICKER_REFRESH_CONCURRENCY,
    async (ticker): Promise<[string, TickerLookupResult]> => [ticker, await getTickerInfo(ticker)]
  );
  const freshByTicker = new Map(
    tickerLookups
      .filter(([, result]) => result.ok)
      .map(([ticker, result]) => [ticker, (result as { ok: true; data: { companyName: string; price: number } }).data])
  );

  const priceByTicker: Record<string, number> = {};
  for (const [ticker, info] of freshByTicker) priceByTicker[ticker] = info.price;

  // Auto-link (spec item 3): a position ticker the student already has an
  // evaluation for shows that evaluation's score + the SAME live "UV x/y"
  // valuation badge the dashboard shows — reusing countUndervaluedModels,
  // never a forked copy of that logic. The benchmark ticker is deliberately
  // excluded even if it happens to match an evaluation (spec item 4: the
  // benchmark row never shows score/valuation, only price).
  const evaluationSnapshots: Record<string, EvaluationSnapshot> = {};

  if (positionTickers.length > 0) {
    const { data: evaluations } = await supabase
      .from("evaluations")
      .select("id, ticker, company_name, final_score, status, share_price, valuation_inputs")
      .eq("user_id", user.id)
      .in("ticker", positionTickers);

    const valuationConfig = resolveValuationConfig(framework?.definition.valuation_config);

    const priceUpdates: { id: string; company_name: string; share_price: number }[] = [];

    for (const row of evaluations ?? []) {
      const fresh = freshByTicker.get(row.ticker);
      const sharePrice = fresh != null ? fresh.price : row.share_price != null ? Number(row.share_price) : null;
      const inputs = normalizeValuationInputs(row.valuation_inputs);
      const dcf = computeDcf(inputs.dcf, sharePrice, valuationConfig);
      const entryModels = computeEntryModels(
        inputs.entry_models,
        inputs.company_financials,
        sharePrice,
        inputs.dcf.diluted_shares,
        valuationConfig
      );
      const counts = countUndervaluedModels(dcf, entryModels);

      evaluationSnapshots[row.ticker] = {
        finalScore: row.final_score != null ? Number(row.final_score) : null,
        status: row.status as "draft" | "complete",
        valuationBadge: counts.total > 0 ? counts : null,
      };

      // Write the fresh price back so the evaluation page (and dashboard)
      // agree with what the portfolio just showed — same "refresh on every
      // visit" pattern those two already use, scoped here to only the
      // tickers actually on this portfolio.
      if (fresh != null) {
        const priceChanged = row.share_price == null || Number(row.share_price) !== fresh.price;
        const nameChanged = row.company_name !== fresh.companyName;
        if (priceChanged || nameChanged) {
          priceUpdates.push({ id: row.id, company_name: fresh.companyName, share_price: fresh.price });
        }
      }
    }

    if (priceUpdates.length > 0) {
      await mapWithConcurrency(priceUpdates, TICKER_REFRESH_CONCURRENCY, async (update) => {
        await supabase
          .from("evaluations")
          .update({ company_name: update.company_name, share_price: update.share_price })
          .eq("id", update.id);
      });
    }
  }

  return (
    <PortfolioForm
      initialPortfolio={portfolio}
      priceByTicker={priceByTicker}
      evaluationByTicker={evaluationSnapshots}
    />
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-md rounded-xl border border-subtle bg-surface p-8 text-center shadow-sm">
      <h1 className="font-serif text-lg text-foreground">Couldn&apos;t load your portfolio</h1>
      <p className="mt-2 text-sm text-secondary">{message}</p>
      <a
        href="/dashboard"
        className="mt-6 inline-block rounded-md bg-brand px-4 py-2 text-sm font-medium text-accent transition hover:bg-brand-dark"
      >
        Back to dashboard
      </a>
    </div>
  );
}
