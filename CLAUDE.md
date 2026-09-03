# CLAUDE.md — Equity Compass (FRIEDD SNAKE Evaluator)

Project brief for Claude sessions working in this repo. No secrets here — variable
names only. Real values live in `.env.local` (gitignored) or the owner's Supabase /
Finnhub dashboards.

## What this app is

A stock-evaluation web tool for ~150 Invest With Bjorn / BPC students. Core loop:
student signs up, unlocks the month with an access code, picks a ticker, and scores
it against the **FRIEDD SNAKE** framework (F.R.I.E.D.D financial health, Others,
SNAKE Risks, Moats — see `docs/framework-spec.md`). Phase 3 adds a valuation
module on top of a completed evaluation (see `docs/phase3-valuation-spec.md`);
it's built and live, pending owner feedback (see Phase status).

The scoring framework itself is not hardcoded in components — it's versioned data in
the `framework_versions` table, and the evaluation form renders from that JSON
definition. This lets the framework be edited without a code deploy (see Phase 5).

Deployed at https://equitycompass.vercel.app (added 2026-09-03 in Vercel — the
canonical URL students/members get) and https://friedd-snake.vercel.app (still
active, same deployment), auto-deployed from `main` on GitHub via Vercel. No
manual deploy step.

## Working conventions

- **Claude acts as ORCHESTRATOR ONLY.** Plan, write a brief, and delegate the actual
  build to a subagent. Then delegate review to an independent QA subagent before
  calling anything done. Never build directly in the main thread.
- **Scope changes with the owner before editing.** Lay out the exact change list and
  wait for an explicit go-ahead. One step/phase at a time — never a big batch of
  workstreams at once.
- **Checkpoint with the owner after each phase.** Don't roll straight into the next
  phase without the owner reviewing and approving the current one live.

## Phase status

- **Phase 1 — Auth + monthly access-code gate: DONE, live, owner-approved.**
- **Phase 2 — FRIEDD SNAKE scoring + dashboard: DONE, live, owner-approved.**
- **Phase 3 — Valuation: BUILT, VERIFIED, LIVE as of 2026-08-11.** Spec:
  `docs/phase3-valuation-spec.md`. Migrations `0006_valuation_columns.sql` and
  `0007_valuation_config.sql` applied to remote. Acceptance tests exact — GOOGL
  intrinsic value/share $258.34, margin of safety -27.08% — reproduced by
  `scripts/verify-valuation.mjs` (`npm run verify-valuation`), the Phase 3 golden
  test alongside `scripts/verify-scoring.mjs`. Locked decisions from the owner:
  - **No overall verdict.** Show per-model signals only, not a single blended
    pass/fail or buy/sell call.
  - **PEG is informational only** — displayed, never gates or scores anything.
    **Amended 2026-08-11 (Phase 3.2b):** PEG now shows a soft
    Undervalued/Fair Value/Overvalued signal too, as the LAST row of the
    valuation summary table (reusing `computePegVerdict`'s existing
    thresholds unchanged: < 1 leans undervalued, > 1 leans overvalued, ==
    1 fair value, null when nothing's entered). Still never gates or
    combines with anything — it's excluded from `countUndervaluedModels`
    (the dashboard badge) exactly as before; only the summary table grew a
    row.
  - **Dashboard valuation column** = a sortable margin-of-safety percentage (replaces
    the old `—` placeholder).

  **QA sweep: COMPLETE.** Adversarial QA sweep of Phase 3 (edge inputs, Gordon
  Growth guard, mobile, RLS). Fixes landed in commit `843a2b8` ("Phase 3 QA
  fixes: NaN/Infinity guards, empty-vs-negative FCF copy, source links").
  Verdict: production-safe.

  **Phase 3 flagged items (owner decisions pending):**
  1. OCF-per-share isn't published on stockanalysis.com — students will get
     stuck entering it. Recommended fix: help text teaching the derivation
     (share price ÷ current P/OCF).
  2. Dashboard `valuation_summary.margin_of_safety` goes stale when
     `share_price` refreshes — needs a recompute hook.
  3. Valuation is reachable from a zero-answer draft; the spec said it should
     only be visible once a score exists.
  4. Spec §2.1 soft range warnings (BVPS ≤ 0, negative PE, years 1-20,
     growth-decay hint) are unimplemented.
  5. The MarketWatch 10Y Treasury link is unverifiable by agents (bot-walled)
     — owner must eyeball it once.
  6. **LATENT, for Phase 5:** pages render the newest *published* framework
     version, but server actions use the evaluation's *pinned*
     `framework_version` — these will silently diverge once framework v2 is
     published. Must be resolved in Phase 5.

  **Owner checkpoint: superseded by Phase 3.1 below** — the owner's "ok, some
  changes" turned into the 15-item Phase 3.1 rework brief, which addresses
  flagged items 1-4 directly (2: gate relaxed; 3: gone, evaluation always has
  a score record now that scoring+valuation are one page; 4: soft warnings
  added). Items 5 (MarketWatch link) and 6 (framework-version divergence,
  deferred to Phase 5) are still open.
- **Phase 3.1 — valuation + evaluation-page rework: BUILT, QA'd (fix-first
  round applied), pending owner review and migration application.**
  Owner-approved 15-item brief covering:
  merged evaluation+valuation into one page per ticker (old
  `/evaluation/[ticker]/valuation` route now redirects there); valuation
  gate fully relaxed (reachable on a zero-answer draft or a FAIL, no
  scoring-status check anywhere); non-blocking negative-FCF teaching note
  (DCF inputs are never disabled/greyed, only the DCF output area swaps to
  the note); model-fit tooltips on every valuation-summary row; debt input
  split into 4 fields (short/long-term debt, short/long-term lease,
  auto-summed) with migrate-on-read for old single-total rows; Projected FCF
  table now collapsible (collapsed by default); Valuation Summary rebuilt as
  one fixed-order table (DCF, P/B, Dividend, P/E, P/OCF) with no headline DCF
  treatment and Margin of Safety removed from every display surface (still
  computed internally to band the DCF's own signal); dashboard Valuation
  column replaced with a live-recomputed "UV x/y" badge (dashboard reads are
  documented as sharing the published framework's `valuation_config` across
  every row — the framework-version-divergence issue below is unaffected
  since only framework v1 has ever existed); P/B, P/E and P/OCF became "5Y
  average multiple" models (5 yearly inputs -> average, vs. a derived current
  multiple) instead of the old avg-ratio-vs-share-price shape; P/OCF's
  `ocf_per_share` input replaced with total OCF ($M), OCF/share now derived
  from diluted shares (reused from the DCF section, resolving Phase 3 flagged
  item 1); CAGR helper input order flipped (latest/TTM FCF first) plus a
  "count the gaps" guideline and a years-out-of-range soft warning; SNAKE
  section split into two separately-rendered tables (Risks, Economic Moats)
  under a renamed "Qualitative Analysis" heading, FRIEDD+Others renamed
  "Quantitative Analysis" — original acronyms kept as small muted sub-labels,
  scoring criterion keys untouched; app-wide dark mode toggle (header,
  localStorage-persisted, no-flash init script in `src/app/layout.tsx`).
  Spec: `docs/phase3-valuation-spec.md` (Phase 3.1 addendum at the top, DCF
  math/GOOGL worked example unchanged).
  - **Migration `0008_generic_section_titles.sql`: APPLIED to remote
    2026-08-11** (verified in the DB: group titles "Quantitative Analysis" /
    "Qualitative Analysis", tables Risks + Economic Moats). Guarded the same
    way as 0004/0005. **Not a deploy-ordering hazard** —
    `src/lib/display-groups.ts` tolerates both the pre-3.1 and current
    `display.groups` shapes at runtime, so the migration can be applied
    before or after this code ships without breaking the evaluation page
    either way.
  - **`evaluations.valuation_summary` is now fully deprecated.** No code
    reads or writes it anymore — every valuation signal (the page, the
    dashboard badge) recomputes live from `valuation_inputs` +
    `share_price`. The column itself is still in the schema; dropping it is
    a deferred cleanup, not done in this migration.
  - `npm run verify-valuation` was updated for the new entry-model
    shapes (yearly-multiple arrays, `ocf_total` instead of
    `ocf_per_share`, 4-field debt) and to drop the removed
    `computeValuationSummary` assertions — the GOOGL DCF numbers
    (discount rate, Year 1 FCF/PV, sum of PV, net debt, intrinsic
    value/share $258.34) are byte-identical to the Phase 3 golden test.
  - **Owner-reviewed 2026-08-11:** tooltip copy (5 models) and all new
    student-facing microcopy approved as drafted at the Phase 3.1 checkpoint.
  - **Adversarial QA (2026-08-11): fix-first round applied.** Golden tests,
    engine math, migration 0008 guards, RLS, and pedagogy verified clean;
    6 issues required fixes before this is deployable:
    1. **CRITICAL — deploy-ordering deadlock, fixed.** The scoring page
       crashed (`TypeError`) if the DB still held the pre-3.1 `display.groups`
       shape, which production currently does — there was no migration
       order that avoided breaking either the old or new code. Fixed by
       `src/lib/display-groups.ts`, a runtime normalizer that tolerates
       both shapes; regression-checked in the new
       `npm run verify-display-groups`.
    2. **HIGH — dashboard badge staleness, fixed.** The badge only used
       each evaluation's stored `share_price` (last refreshed on that
       ticker's own page visit), so it couldn't reflect a market move with
       no student action, contradicting the owner's explicit requirement.
       The dashboard now refreshes every distinct ticker via `getTickerInfo`
       (concurrency-capped, `ticker_cache`'s 24h TTL still bounds Finnhub
       calls) and writes the fresh price back.
    3. **MEDIUM — mobile tooltip first-tap dead, fixed.** Switched
       `InfoTooltip` (valuation summary + model cards) from
       mouseenter/click to pointer events (`pointerType === "mouse"` gates
       hover-open) plus a document-level outside-pointerdown listener to
       close it, replacing the unreliable `onBlur`.
    4. **MEDIUM — dark-mode auth pages, fixed.** Login, signup, and the
       access-code form had hardcoded `text-slate-700`/`text-brand` classes
       with no dark counterpart (near-invisible on a dark card); swapped
       for the app's semantic tokens. Admin page intentionally left as-is.
    5. **LOW — negative entry price, fixed.** A negative/zero fundamental
       (e.g. BVPS -10) rendered a nonsense negative "entry price"
       (`multipleModelResult` in `src/lib/valuation.ts`); now nulls the
       price (dash in the UI) the same way it already nulled the signal.
    6. **LOW — lingering legacy-debt note, fixed.** The "migrated from your
       old total" note now clears as soon as the student edits any of the
       4 debt/lease fields, instead of persisting until the next reload.
    Negative-FCF behavior (inputs editable, DCF output refused with a
    teaching note) and the badge's count-based sort order were both
    confirmed by the owner at the checkpoint.
  **Phase 3.1 status: LIVE, owner-approved 2026-08-11** (commits `3d82791`,
  `e3231d8`, `c0d2bb7` pushed; migration 0008 applied; owner eyeballed live).
- **Phase 3.2 — 5Y-average UX round: LIVE, owner-approved 2026-08-11.**
  Commit `d0abcd1`: optional 6th year box per multiple (average divides by
  visible boxes, strict all-visible-filled-or-null rule extended),
  paste-to-fill on the year boxes (tab/comma/whitespace rows, strips
  `$`/`%`/`x`/thousands-commas, auto-expands the 6th box on a 6-value paste),
  and a consistent bordered `ImpliedPriceBox` on every model's implied entry
  price / DCF intrinsic value. Adversarial QA: ship-ready, no fix round
  needed. Known accepted quirks: single-value messy pastes (e.g. `$1,000`
  alone) fall to native paste and are rejected by the number input;
  European-style `12,5` decimals parse as two values.
- **Phase 3.2b — PEG row + two alignment fixes: BUILT (owner-approved
  mini-round, 2026-08-11).**
  1. **PEG row appended to the valuation summary table** (LAST row, after
     P/OCF) — reuses `computePegVerdict` unchanged (see the amended
     locked-decision note above), value = the raw ratio to 2dp, dash when
     nothing's entered. `EntryModelsResult` gained a `pegRatio` field so
     `buildValuationSummaryRows` has something to format; no other engine
     change (`countUndervaluedModels` — the dashboard badge — still
     excludes PEG).
  2. **Debt & Leases input misalignment, fixed.** A CSS grid row stretches
     every cell to its tallest sibling, but `NumberField`'s old top-down
     block layout (label span, then input right below) didn't use that
     extra height — a 2-line-wrapped label (e.g. "Short-term lease ($M)")
     pushed its own input down while 1-line siblings' inputs stayed put.
     `NumberField` (`src/components/valuation-form.tsx`) is now a flex
     column with the input + helper-text anchored to the bottom via
     `mt-auto`, so every input in a row lines up regardless of label
     wrapping — fixed at the shared-component level, so it also covers any
     other grid in the valuation section with mixed label lengths, not
     just Debt & Leases.
  3. **Scoring-criteria answer-button placement, fixed** (owner addendum
     to the same round). `CriterionRow` (`src/components/evaluation-form.tsx`)
     used `flex flex-wrap justify-between`, so a criterion with few/short
     options (e.g. Dividends' 2-button set) rendered its answer buttons to
     the RIGHT of the label block, while a criterion with more/longer
     options (EPS Trend, Debt/Equity) wrapped them BELOW it — same
     component, two different layouts depending on option length and
     viewport width. Now `flex-col`: answer buttons always render on their
     own full-width row below the label/description/source-link block, for
     every criterion at every width.
- **Phase 3.3 — visual backlog (logged 2026-08-11, NOT started unless noted;
  owner wants these eventually, not urgent):**
  1. At narrow window widths the valuation summary disappears entirely —
     it should remain reachable at every viewport width. Still open.
  2. ~~When the summary IS shown at narrow width, the 5-6 yearly-multiple
     boxes get so tight the numbers are unreadable~~ — **RESOLVED** by the
     Phase 3.2b item 4 fix below (`YearlyInputs` now uses a fixed
     `grid-cols-3` layout, wrapping 5-6 boxes onto two rows instead of
     squeezing them into one). The fix was actually driven by a worse,
     related bug at FULL desktop width, not this narrow-width report, but
     it covers this case too — same component, same root cause (too many
     equal-width columns for the available card width).
  3. Source-link text under the yearly-multiple boxes (e.g. "Financials >
     Ratios (5 fiscal years)") wraps awkwardly into the "+ add year"
     control sharing that row — logged 2026-08-11, not fixed.
  4. Entry-price model cards in the same grid row stretch to equal height
     (CSS grid default), leaving dead space in the shorter card (e.g. P/E
     next to a taller sibling) — logged 2026-08-11, not fixed.
  5. ~~`NumberField`'s bottom-anchored input (the Phase 3.2b debt-grid
     alignment fix) misaligns inputs in rows with MIXED helper content
     instead — e.g. the CAGR helper row ("Number of years" has no source
     link, so its input sits one helper-line lower than the FCF fields)
     and the Cash Flow & Growth row.~~ — **RESOLVED 2026-08-11.**
     `NumberField`'s helper slot (source link / warning / error) now
     always renders with a reserved `min-h-4` (one text-xs line) even when
     empty, so every field's "input + helper" block is the same height in
     the default state regardless of whether that field actually has
     helper content — combined with the existing `mt-auto` bottom anchor,
     this makes input position depend on neither label-wrap differences
     NOR helper-presence differences. A multi-line warning/error can still
     grow past the reserved minimum and transiently break alignment for
     that one field — accepted, not the default state. Verified across
     every multi-column NumberField row in the valuation form (CAGR
     helper, Cash Flow & Growth, Balance Sheet, Debt & Leases, CAPM,
     Company Financials) — see the Phase 3.3-fix build session's report
     for the per-row reasoning. **Mobile residual closed same day (QA
     finding):** a long helper link (e.g. "10Y Treasury (MarketWatch) ↗")
     could still wrap to 2 lines in a narrow column (CAPM at 375px,
     grid-cols-2, ~130px columns), exceeding the reserved line and lifting
     that field's input — fixed by truncating helper links
     (`inline-block max-w-full truncate` on the `<a>`) so they're always
     one line; error/warning text still wraps freely.
  - ~~**Not a bug, do not "fix":** the owner confirmed (2026-08-11) that the
    "FRIEDD SNAKE EVALUATOR" branding in the nav bar, browser tab title,
    and dashboard subtitle is intentional. A future session should not
    rename/remove it without being explicitly asked.~~ — **REVERSED
    2026-09-03.** The owner is leaving the company that owns the FRIEDD
    SNAKE framework name, so nothing company-tied may remain
    student-facing. See the Phase 5 de-branding entry below for the full
    sweep — this note is struck, not deleted, so the history of the
    reversal stays visible.
- **Phase 3.2b item 4/5 — year-box clipping + entry-price label
  consistency: BUILT (owner-approved, 2026-08-11, same mini-round as the
  PEG summary row).**
  4. **Year-box clipping, fixed.** `YearlyInputs`
     (`src/components/valuation-form.tsx`) used `grid-cols-5`/`grid-cols-6`
     — one column per box — inside a two-column, HALF-WIDTH card
     (`EntryModelsGroup`'s `sm:grid-cols-2`). At full desktop width
     (~1330px) that half-width card is still only ~600px, but a
     viewport-width media query can't see that, so 5-6 equal columns
     squeezed every box down to 1-2 visible characters (P/E showed
     "2, 2, 1(, 1., 1:, 2"; P/OCF showed "23, 22, 18., 17.1, 12."). Now a
     fixed `grid-cols-3` (never more, regardless of viewport) wraps 5 or 6
     boxes onto two rows instead of shrinking them — every box keeps
     roughly a third of the card's width at any size.
  5. **Entry-price label consistency, fixed.** The Dividend Yield card's
     `ImpliedPriceBox` passed `label="Entry price"` while P/B, P/E, and
     P/OCF used the component's default, "Implied entry price" — now
     Dividend uses the same default too. DCF's "Intrinsic value / share"
     is intentionally different (per its own math) and is unchanged.
- **Phase 4 — Portfolio Plan: BUILT, pending migration application and owner
  review.** New `/portfolio` page (`src/app/(authed)/(gated)/portfolio/page.tsx`),
  linked in the nav next to Dashboard (`src/components/nav.tsx` — a second
  header row, so both links stay reachable at 375px without crowding the
  logo/theme-toggle/logout cluster). One portfolio per student:
  - **Total capital** (USD) input at the top, plain — no formula, matches
    the sheet's B1.
  - **Up to 20 positions** (add/remove, `MAX_POSITIONS` in
    `src/lib/portfolio.ts`), columns mirroring the sheet §4: ticker, current
    price, FRIEDD SNAKE score, valuation, allocation %, capital based on
    allocation, strategy (freeform text, no validation — matches the source
    sheet).
  - **Auto-link**: a position ticker the student already has an evaluation
    for shows that evaluation's score and the SAME live "UV x/y" valuation
    badge the dashboard shows, via a "View evaluation ↗" link under the
    ticker input to `/evaluation/[ticker]`. Reuses `countUndervaluedModels`,
    `computeDcf`, `computeEntryModels`, `resolveValuationConfig`
    unchanged — no forked valuation logic. A ticker with no evaluation still
    gets a live price (score/valuation show a dash).
  - **Live price**: same `getTickerInfo` + `ticker_cache` refresh pattern as
    the dashboard, extracted into a shared `mapWithConcurrency` helper
    (`src/lib/concurrency.ts`, now imported by both the dashboard and the
    portfolio page instead of living only in the dashboard file). Linked
    evaluations get their `share_price`/`company_name` written back on every
    portfolio page load, scoped to just this portfolio's tickers — same
    "refresh on every visit" pattern the evaluation page and dashboard
    already use. A ticker typed/changed client-side triggers `router.refresh()`
    after that edit autosaves, so its price/evaluation snapshot appears
    without a manual reload — there is no separate client-triggered lookup
    action; every Finnhub call still happens server-side only.
  - **Capital based on allocation** = total capital × allocation % — the one
    formula the spec calls out as worth adding, since it doesn't exist
    anywhere in the source sheet. Never persisted; recomputed on every
    render (`capitalForAllocation` in `src/lib/portfolio.ts`).
  - **Benchmark row**: cyan-highlighted, own ticker + live price only —
    dashes for score/valuation/allocation/capital, excluded from the
    allocation total, matches the sheet's row 3.
  - **Running allocation total** with a soft (non-blocking) red warning past
    100% — the sheet has no hard cap either.
  - **Persistence**: migration `0009_portfolio.sql` (below), autosaved via
    `savePortfolio` (`src/lib/actions/portfolio.ts`) on the same 800ms
    debounce as the valuation form, gated by the same
    `requireEvaluationAccess` every other mutating action uses.
  - **Storage choice — one `portfolios` row per user, `positions` as a jsonb
    array** (not a child table). Justification: every position is always
    read/written as part of the whole portfolio in one autosave (no
    independent per-position query or foreign key from elsewhere, unlike
    `evaluations` which genuinely needs one row per ticker because
    `/evaluation/[ticker]` links to a specific row) — this mirrors the
    app's existing convention for `evaluations.inputs` /
    `evaluations.valuation_inputs`, both jsonb blobs normalized on read via a
    dedicated `normalize*` function (here, `normalizePortfolio`, capping at
    20 positions and coercing a malformed shape instead of crashing).
  - **Migration `0009_portfolio.sql`: NOT YET APPLIED** — written, not run
    (this build round had placeholder-only `.env.local`, no live DB access).
    `portfolios` table, `unique (user_id)`, owner-scoped RLS on all four
    verbs (select/insert/update/delete, `auth.uid() = user_id`) matching the
    `evaluations` pattern from `0003_phase2_core.sql`, explicit grants for
    `authenticated`/`service_role`, trailing `notify pgrst, 'reload
    schema';`. Must be applied (`npm run db-migrate`) before `/portfolio` is
    used against the real database — until then the page will 42501 on any
    read/write.
  - **New verify script**: `npm run verify-portfolio`
    (`scripts/verify-portfolio.mjs`) — golden-tests the one new pure
    computation (`capitalForAllocation`), the allocation-total/over-100%
    check, and `normalizePortfolio`'s 20-row cap + malformed-input handling.
    Not yet added to the "must still pass" list at the top of this section —
    add it there once the owner has reviewed Phase 4 live.
  - **Ambiguity resolved**: the spec doesn't say whether a newly-typed
    ticker's price/evaluation link should feel instant. Built as "instant
    after that field's own autosave lands" (an 800ms debounce, then one
    `router.refresh()`) rather than a separate on-keystroke lookup action —
    keeps every Finnhub call server-side-only and reuses the exact
    load-time refresh pattern the dashboard and evaluation page already
    have, instead of adding a third way to fetch a ticker.
  - **QA fix-first round (post-`27a4ca6`), applied:**
    1. **Ticker-refresh race, fixed.** The "a ticker changed, refresh after
       this save" flag (`tickersChangedRef` in `portfolio-form.tsx`) used to
       be consumed in the save's completion callback. Two overlapping
       autosaves (edit ticker A -> save(A) in flight -> edit ticker B before
       save(A) resolves) could let save(A)'s completion consume the flag B's
       edit had set, refresh early with B still unsaved, and leave save(B)'s
       own completion seeing an already-cleared flag — silently dropping
       B's refresh, so its price/evaluation link stayed "—" until another
       edit or a manual reload. Fixed by snapshotting-and-clearing the flag
       when the debounce timer FIRES, not when the save completes — every
       fired save now owns exactly the ticker-changed state that existed at
       its own fire time, so a later edit that re-sets the flag can never be
       stolen by an earlier save finishing after it.
    2. **Allocation % clamp, fixed.** Allocation was unclamped server-side —
       a crafted/typo'd `1e300` survived `normalizePortfolio` unchanged and
       multiplied out to a ~300-digit capital string; a negative value
       rendered a nonsense "$-5,000" with no warning. `normalizePortfolio`
       now clamps to `[MIN_ALLOCATION_PCT, MAX_ALLOCATION_PCT]` = `[0, 10]`
       (0% to 1000% — generous but finite). Negative floors to 0 rather than
       `null`, so the field stays a valid, visible number instead of
       silently blanking back to "not yet entered". A new
       `allocationPctRangeWarning` (same soft, non-blocking pattern as
       `bvpsRangeWarning`/`epsRangeWarning`) covers the client-side gap: the
       component's own `portfolio` state is never overwritten by a
       `router.refresh()` (only price/evaluation props refresh), so an
       out-of-range value can sit on screen unclamped for the rest of the
       session — the warning is what tells the student that, until a full
       reload re-normalizes it. `npm run verify-portfolio` covers both
       bounds (exactly at min/max, just past each, and the `1e300`/large-
       negative extremes) plus the warning function.
  - **Backlog (flagged by QA, not fixed — logged 2026-08-27):**
    1. No negative-caching of pattern-valid-but-nonexistent tickers: 20 junk
       rows can cost up to 40 uncached Finnhub calls on a single page load
       (each of `getTickerInfo`'s two endpoints, once per bad ticker,
       every visit, since a lookup that comes back not-found is never
       written to `ticker_cache`). Worth a short negative-cache TTL if this
       becomes a real quota problem.
    2. Whole-blob last-writer-wins autosave across two tabs/devices editing
       the same portfolio at once — pre-existing app-wide pattern (same as
       `evaluations.inputs` / `valuation_inputs`), not a Phase-4-specific
       gap, not fixed here.
    3. Nav links (`src/components/nav.tsx`) have no active-page state —
       cosmetic, candidate for Phase 6 polish alongside the rest of the
       evergreen-launch pass.
- **Phase 5 — De-branding + zero-maintenance hardening ("gift mode"):
  BUILT, pending migration 0010 application and owner review.** Owner
  decision (2026-08-27, de-branding added/reversed-in 2026-09-03): this app
  is being handed over as a zero-upkeep gift, and the owner is leaving the
  company that owns the FRIEDD SNAKE framework name — nothing company-tied
  may remain student-facing anymore.

  **De-branding sweep (2026-09-03):**
  - Every student-facing "FRIEDD SNAKE" / "FRIEDD" / "SNAKE" occurrence is
    gone: nav tagline (`src/components/nav.tsx`, "FRIEDD SNAKE Evaluator" →
    "STOCK EVALUATOR"), the auth pages' tagline + description
    (`src/app/(auth)/layout.tsx`, same "STOCK EVALUATOR" label; "Score
    every stock you're considering against the FRIEDD SNAKE framework." →
    "...against a structured framework."), the browser tab title/metadata
    (`src/app/layout.tsx`, "Equity Compass | FRIEDD SNAKE Evaluator" →
    "Equity Compass | Stock Evaluator"), the dashboard subtitle and
    empty-state copy (`src/app/(authed)/(gated)/dashboard/page.tsx`, "Your
    FRIEDD SNAKE evaluations." → "Your stock evaluations.", and the
    empty-state sentence reworded), and the Portfolio table's score column
    header (`src/components/portfolio-form.tsx`, "FRIEDD SNAKE" → "Score").
    The app's own name, **Equity Compass, is unaffected** — only the
    company-tied framework name is gone.
  - The muted acronym sub-labels under the section headings ("F.R.I.E.D.D"
    under Quantitative Analysis, "SNAKE" under Qualitative Analysis, set by
    0008) are removed at the CODE level, not just conditionally hidden —
    `src/components/evaluation-form.tsx`'s group header no longer reads
    `group.subtitle` at all, so de-branding takes effect the moment this
    code deploys, independent of migration timing (same "both orders safe"
    posture as the 0008 round). Migration `0010_debrand_group_subtitles.sql`
    nulls the underlying `display.groups[].subtitle` values in the DB too,
    guarded the same way as 0004/0005/0007/0008 (confirms both groups' keys
    AND their exact current subtitle strings before nulling — a no-op on
    anything unexpected). **NOT YET APPLIED** (no live DB access this
    round) — apply with `npm run db-migrate` before/after this code
    deploys, either order is safe.
  - Group/table titles ("Quantitative Analysis", "Qualitative Analysis",
    "Risks", "Economic Moats") and every scoring criterion key are
    UNCHANGED — only the two subtitle values are gone. Section-level
    `subtitle` text (e.g. "Financial health", "Each risk present costs -1")
    is untouched too — that's descriptive framework text, not a
    company-tied acronym, and was never rendered as company branding.
  - Internal names are deliberately left alone per the owner's own scoping:
    the GitHub repo (`friedd-snake`), code identifiers
    (`src/lib/scoring.ts`'s "FRIEDD SNAKE scoring engine" comment, etc.),
    and `docs/framework-spec.md`'s references all still say FRIEDD SNAKE —
    none of that is student-facing, and renaming files/functions/repos for
    a branding change with zero user-facing value would be pure churn.

  **Zero-maintenance hardening:**
  - **Evergreen access code.** `hasCurrentMonthAccess` (checked
    `user_access.month === currentMonthSGT()`, so a grant silently expired
    every calendar month) is now `hasAccess` in `src/lib/access.ts` — any
    past redemption, any month, counts forever. Every prior redemption is
    retroactively evergreen the moment this ships; no backfill needed.
    `verifyAccessCode` (`src/lib/actions/access-code.ts`) now checks the
    LATEST `access_codes` row (`order by month desc limit 1`) instead of
    filtering to the current month, so a code set once with
    `scripts/set-access-code.mjs` stays valid indefinitely — running that
    script again later (with a newer month) is how you'd deliberately
    change the code, since the new row sorts newest and supersedes the old
    one. **No schema migration needed** — `access_codes`/`user_access` keep
    their existing `month`-keyed shape; `month` is now purely a historical
    "when was this set/redeemed" stamp, not an expiry gate, on both tables.
    `scripts/set-access-code.mjs` needed NO code changes (still upserts
    `{month, code_hash}` exactly as before) — only its header comment was
    updated to explain the new evergreen behavior. Student-facing "monthly"
    framing removed from `src/app/(authed)/access-code/page.tsx` ("Enter
    this month's access code" → "Enter your access code"; the rotation
    sentence dropped), `src/components/access-code-form.tsx` ("Unlock this
    month" → "Unlock access"), and every error string in
    `verifyAccessCode`/`require-evaluation-access.ts`'s `ACCESS_EXPIRED_ERROR`
    (constant name kept, copy changed). `README.md` step 6 and
    `supabase/set-access-code.sql`'s comment updated for accuracy.
  - **Daily keep-alive cron.** `vercel.json` (new file) declares one cron
    hitting `/api/keepalive` at `0 16 * * *` (16:00 UTC = midnight
    Asia/Singapore). The route (`src/app/api/keepalive/route.ts`) does one
    trivial service-role read (`framework_versions`, `select version limit
    1` — deliberately not `access_codes`, which holds bcrypt hashes) inside
    a try/catch that always still returns `{ok:true}`, so a transient DB
    hiccup never surfaces as a failure anyone needs to act on. Exempted
    from the login gate in `src/lib/supabase/proxy.ts`'s `PUBLIC_PATHS`
    (Vercel Cron never carries a session cookie — without this it would
    307-redirect to `/login` instead of ever reaching the route). Vercel's
    Hobby plan only supports daily-or-less-frequent cron invocations
    anyway, so once a day is both the goal and the ceiling.
  - **Finnhub fallback.** The evaluation page
    (`src/app/(authed)/(gated)/evaluation/[ticker]/page.tsx`) used to
    dead-end on a `getTickerInfo` failure — `return <ErrorState
    message={tickerLookup.error} .../>` before the evaluation row was even
    created. That was the actual gap (dashboard/portfolio already degraded
    gracefully — both already fell back to the last-known stored price and
    rendered a dash, no fix needed there). Now: company name falls back to
    the ticker itself on a failed lookup (nowhere else for the student to
    type one), price stays `null` until a live fetch succeeds or the
    student enters it manually. New `ManualPriceEntry`
    (`src/components/evaluation-form.tsx`, in `EvaluationHeader`) renders
    ONLY when `sharePrice` is null, backed by a new `updateSharePrice`
    server action (`src/lib/actions/evaluation.ts`, same
    `requireEvaluationAccess` gate as every other mutating action). Saving
    triggers `router.refresh()`, which re-fetches the evaluation row for
    both `EvaluationForm` and `ValuationSection` on the same page (the
    latter stays read-only by design — one editable price control per
    page, not two competing inputs for the same value; see the comment on
    `ValuationHeader` in `src/components/valuation-form.tsx`). Doesn't
    violate the pedagogy rule (price/name auto-fetch only) — this is the
    degrade-to-manual path for when that ONE fetch fails, not a second
    auto-fetched field.
  - **Future-owner note.** `docs/OWNER-NOTES.md` (new) — plain English:
    what the app is, the four free-tier accounts it runs on (names only),
    what runs itself (auto-deploy, daily keep-alive, 24h price cache,
    evergreen code, Finnhub fallback), the one command for changing the
    access code, what to check if students report it down (Supabase
    paused → Restore button; Finnhub dead → prices go manual
    automatically; bad deploy → roll back in Vercel's Deployments tab), and
    that costs are $0. Linked from the top of `README.md`.
  - **Ambiguity resolved:** whether "no fetched price available" (owner
    item 6's exact phrasing) should be read as "gate the whole page" or
    "just the display." Read as the former, since that's the actual
    dead-end that existed — a page that never even creates the evaluation
    row is a harder failure than a page that creates it with a blank price.
  - **New verify script:** none needed — every Part B change here is
    behavior/copy/routing, not a new pure computation; Part A's group-
    subtitle removal is a straight deletion, nothing to golden-test.
    `npm run verify-portfolio`, `verify-scoring`, `verify-valuation`,
    `verify-display-groups` all still pass unchanged.
- **Phase 6 — Final polish + evergreen launch.** Not started. Depends on
  Phase 5 (migration 0010 application + owner review of the de-brand sweep
  and hardening). Set the evergreen access code (killing the dev seed
  `WELCOME2026`, which is still the live code — this remains the critical
  launch blocker) with `scripts/set-access-code.mjs`, post the link + code
  to students once, and confirm there is nothing left requiring recurring
  owner action.

## Technical facts worth knowing before touching anything

- **Scoring correctness is pinned to the spec's worked example.** Scoring logic
  lives in `src/lib/scoring.ts` (shared by client-side live preview and server-side
  autosave). It must keep reproducing the GOOGL example in
  `docs/framework-spec.md` exactly: raw score 16, final 8.0/10, PASS.
  `scripts/verify-scoring.mjs` (`npm run verify-scoring`) is the golden test — run it
  after any change to scoring math.
- **Migrations:** `supabase/migrations/*.sql`, applied via
  `node scripts/db-migrate.mjs` (direct Postgres connection, session pooler; tracked
  in a `_migrations` table so it's safe to re-run). `--status` shows
  applied/pending without changing anything.
- **Supabase project ref:** `opivuugndhoeebfozglh`.
- **Direct DB connection** (used by `db-migrate.mjs` and any ad-hoc scripts): session
  pooler host `aws-0-ap-northeast-2.pooler.supabase.com:5432`, user
  `postgres.opivuugndhoeebfozglh`. That's a Seoul pooler even though the Supabase
  project itself is Singapore-region — this is correct, not a misconfiguration, don't
  "fix" it.
- **CRITICAL — new tables get NO API-role grants by default.** Every migration that
  creates or alters a table needs explicit `grant` statements for the API roles plus
  a trailing `notify pgrst, 'reload schema';`, or the table will be invisible to
  PostgREST/the app even though it exists in Postgres.
- **Framework JSON edits must use the guarded-update pattern.** See
  `supabase/migrations/0004_fix_income_statement_links.sql` and
  `0005_display_groups.sql` — use `jsonb_set` on `framework_versions.definition`
  with a `where` clause that checks the positional path really is the field you
  think it is (e.g. `definition #>> '{sections,0,criteria,3,key}' = 'eps_trend'`)
  before writing. This makes a reordered/changed definition JSON a no-op instead of
  silent corruption. Never hand-edit the JSON blob without this guard.
- **Finnhub** (`src/lib/ticker.ts`): free tier, ticker price/name auto-fill, used
  server-side only (key never reaches the browser), 24h cache in `ticker_cache`.
  Phase 3's pedagogy rule: no other fundamentals get auto-fetched — students source
  and key in every valuation input themselves; the app only does derived math.
- **Route protection is layered**, don't rely on one layer alone: `src/proxy.ts`
  (Next.js 16's rename of `middleware.ts`) does a coarse logged-in check on every
  request (with `/api/keepalive` explicitly exempted for Vercel Cron, see Phase 5);
  `src/app/(authed)/(gated)/layout.tsx` does the real access check (`hasAccess`,
  evergreen since Phase 5 — no longer month-scoped) and the admin bypass.
- **Password reset (2026-09-03 mini-round):** `/forgot-password` and
  `/reset-password` (both under `(auth)`, unauthenticated-reachable) —
  `resetPasswordForEmail`/`updateUser` run via the BROWSER client
  (`src/lib/supabase/client.ts`), not a server action, since the recovery
  session is established client-side by that same client
  (`detectSessionInUrl`, flow-agnostic: works whether this project is
  configured for PKCE `?code=` or classic `#access_token=` hash — see the
  comment in `src/app/(auth)/reset-password/page.tsx`). `src/lib/supabase/proxy.ts`
  gained a `NO_REDIRECT_PATHS` category (distinct from `PUBLIC_PATHS`) for
  `/reset-password`: it must never bounce a visitor either direction,
  since `getClaims()` still sees "logged out" at the moment the recovery
  redirect's INITIAL page request hits this proxy (the session is only
  established a moment later, client-side). **Supabase Auth → URL
  Configuration → Redirect URLs must allowlist
  `https://equitycompass.vercel.app/reset-password` AND
  `https://friedd-snake.vercel.app/reset-password`** (both domains serve
  the same deployment) — `resetPasswordForEmail`'s `redirectTo` is built
  from `window.location.origin` so it's correct for whichever domain the
  student is on, but Supabase silently rejects any `redirectTo` not on
  that allowlist. This is a dashboard setting, not something a code change
  can apply — not done as part of this round.

## Environment

`.env.local` (gitignored, never committed) is required. Variable names only —
real values come from the owner or the Supabase / Finnhub dashboards:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` — bypasses all database security rules, server-only,
  never ships to the browser.
- `FINNHUB_API_KEY` — server-only.
- `SUPABASE_DB_PASSWORD` — needed only for `scripts/db-migrate.mjs` and
  `scripts/set-access-code.mjs` (direct Postgres connection).

`.env.local.example` in the repo root lists the same names as a template.

## Where things live

- `docs/framework-spec.md` — full scoring spec, extracted from the owner's
  source spreadsheet (internal doc — still uses the pre-de-brand framework
  name; not shown to students, see Phase 5). Canonical reference for what
  every criterion means.
- `docs/phase3-valuation-spec.md` — buildable spec for the Phase 3 valuation module.
- `docs/SETUP.md` — new-machine setup instructions for the owner (non-developer).
- `docs/OWNER-NOTES.md` — plain-English "is it still working / what do I do"
  doc for the owner, written for zero-maintenance "gift mode" (Phase 5).
  Linked from the top of `README.md`.
- `README.md` — human-facing setup + operations doc (Supabase setup, running
  migrations, setting the access code, running locally).
- `vercel.json` — the daily keep-alive cron (Phase 5), hits
  `src/app/api/keepalive/route.ts`.
- `scripts/` — `db-migrate.mjs`, `set-access-code.mjs`, `verify-scoring.mjs`,
  `verify-valuation.mjs`, `verify-display-groups.mjs`, `verify-portfolio.mjs`.
