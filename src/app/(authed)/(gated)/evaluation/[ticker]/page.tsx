import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasAccess, isAdmin } from "@/lib/access";
import { getPublishedFramework } from "@/lib/framework";
import { getTickerInfo } from "@/lib/ticker";
import { EvaluationForm } from "@/components/evaluation-form";
import { ValuationSection } from "@/components/valuation-form";
import { legacyDebtTotal, normalizeValuationInputs } from "@/lib/valuation";
import type { EvaluationInputs } from "@/lib/scoring";

// Phase 3.1 item 1 — one page per ticker. Scoring sections render on top,
// the valuation section renders below, on the same page/route. There is no
// separate valuation route/step anymore (the old route now just redirects
// here — see the sibling valuation/page.tsx).
//
// Phase 3.1 item 2 — valuation is always reachable: this page creates (or
// loads) the evaluation row regardless of scoring status, and the valuation
// section below never checks score completeness or verdict. A brand-new
// draft with zero answers, or a completed FAIL, can both be valued.
export default async function EvaluationPage({
  params,
}: {
  params: Promise<{ ticker: string }>;
}) {
  const { ticker: rawTicker } = await params;
  const ticker = decodeURIComponent(rawTicker).trim().toUpperCase();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // The (gated) layout already guarantees a user here; keep this page safe
  // to reason about on its own.
  if (!user) {
    return <ErrorState message="You need to be logged in to see this." />;
  }

  // Re-check the access gate here, not just in the (gated) layout. Layouts
  // and pages render concurrently, so the layout's redirect() does NOT stop
  // this page's body from running — without this check a student who has
  // never entered the code (or is locked out) still triggers the Finnhub
  // lookup and the evaluations insert below, burning API quota and leaving
  // phantom rows they'd see the moment they do unlock.
  if (
    !(await isAdmin(supabase, user.id)) &&
    !(await hasAccess(supabase, user.id))
  ) {
    redirect("/access-code");
  }

  const framework = await getPublishedFramework(supabase);
  if (!framework) {
    return (
      <ErrorState message="No scoring framework has been published yet. Check with the admin." />
    );
  }

  // Phase 5 hardening (owner item 6, Finnhub fallback) — this USED to bail
  // out to a dead-end <ErrorState> the moment getTickerInfo failed, which
  // meant a brand-new evaluation could never even be CREATED while Finnhub
  // was down (dead key, outage, or a genuinely obscure ticker). It now
  // degrades instead: company name falls back to the ticker itself (there's
  // nowhere else for the student to type one), price stays null until a
  // live fetch succeeds (this page's own next visit, or the dashboard/
  // portfolio's bulk refresh) or the student enters it manually — see
  // ManualPriceEntry in src/components/evaluation-form.tsx, rendered
  // whenever sharePrice is null. Ticker/name/price are still the ONLY
  // auto-fetched data (pedagogy rule, CLAUDE.md) — this only changes what
  // happens when that one fetch fails, not what else gets fetched.
  const tickerLookup = await getTickerInfo(ticker);

  const { data: existing } = await supabase
    .from("evaluations")
    .select("*")
    .eq("user_id", user.id)
    .eq("ticker", ticker)
    .maybeSingle();

  let evaluation = existing;

  if (evaluation) {
    if (tickerLookup.ok) {
      // Refresh price/name on every visit; inputs and scores are untouched.
      const { data: updated } = await supabase
        .from("evaluations")
        .update({
          company_name: tickerLookup.data.companyName,
          share_price: tickerLookup.data.price,
        })
        .eq("id", evaluation.id)
        .select()
        .single();
      if (updated) evaluation = updated;
    }
    // else: lookup failed — leave whatever's already stored (possibly a
    // prior manual price entry) untouched rather than clobbering it.
  } else {
    const { data: inserted, error } = await supabase
      .from("evaluations")
      .insert({
        user_id: user.id,
        ticker,
        company_name: tickerLookup.ok ? tickerLookup.data.companyName : ticker,
        share_price: tickerLookup.ok ? tickerLookup.data.price : null,
        framework_version: framework.version,
        status: "draft",
        inputs: {},
      })
      .select()
      .single();

    if (error || !inserted) {
      return <ErrorState message="Couldn't start a new evaluation. Try again." ticker={ticker} />;
    }
    evaluation = inserted;
  }

  if (!evaluation) {
    return <ErrorState message="Couldn't load this evaluation." ticker={ticker} />;
  }

  const sharePrice = evaluation.share_price != null ? Number(evaluation.share_price) : null;

  return (
    <div className="space-y-10">
      <EvaluationForm
        evaluation={{
          id: evaluation.id,
          ticker: evaluation.ticker,
          companyName: evaluation.company_name ?? evaluation.ticker,
          sharePrice,
          inputs: (evaluation.inputs ?? {}) as EvaluationInputs,
          createdAt: evaluation.created_at,
          status: (evaluation.status as "draft" | "complete") ?? "draft",
        }}
        framework={framework.definition}
      />

      <div id="valuation">
        <ValuationSection
          evaluation={{
            id: evaluation.id,
            ticker: evaluation.ticker,
            companyName: evaluation.company_name ?? evaluation.ticker,
            sharePrice,
            inputs: normalizeValuationInputs(evaluation.valuation_inputs),
          }}
          valuationConfig={framework.definition.valuation_config}
          legacyDebtTotal={legacyDebtTotal(evaluation.valuation_inputs)}
        />
      </div>
    </div>
  );
}

function ErrorState({ message, ticker }: { message: string; ticker?: string }) {
  return (
    <div className="mx-auto max-w-md rounded-xl border border-subtle bg-surface p-8 text-center shadow-sm">
      <h1 className="font-serif text-lg text-foreground">
        {ticker ? `Couldn't load ${ticker}` : "Couldn't load evaluation"}
      </h1>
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
