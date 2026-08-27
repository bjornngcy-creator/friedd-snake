-- Phase 4 — Portfolio Plan.
--
-- Storage choice: ONE row per user (unique constraint on user_id — the brief
-- is explicit: "one portfolio per student"), with `positions` as a jsonb
-- array of up to 20 small records (ticker, allocation_pct, strategy). This
-- mirrors the app's existing convention for "one edit session = the whole
-- blob" data — `evaluations.inputs` and `evaluations.valuation_inputs` are
-- both jsonb blobs autosaved as a whole on every change, normalized on read
-- via src/lib/scoring.ts / src/lib/valuation.ts. A positions CHILD TABLE was
-- considered and rejected: every position row is always read and written
-- together (there's no independent per-position query, RLS need, or foreign
-- key from elsewhere pointing at a single position), so a child table would
-- only add multi-row upsert/delete-diffing complexity for zero benefit here
-- — unlike `evaluations`, which genuinely needs one row per (user, ticker)
-- because /evaluation/[ticker] links to a SPECIFIC row.
--
-- Deliberately NOT stored: current price, FRIEDD SNAKE score, valuation
-- signal, or capital-based-on-allocation. All four are recomputed live on
-- every render (price via getTickerInfo/ticker_cache, score/valuation by
-- joining a position's ticker against the student's own `evaluations` row
-- for that ticker, capital = total_capital × allocation_pct) — same
-- "never persist a derived verdict" posture Phase 3.1 already established
-- for valuation_summary.

create table if not exists public.portfolios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  total_capital numeric,
  benchmark_ticker text,
  positions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id)
);

alter table public.portfolios enable row level security;

drop policy if exists "Owners can select own portfolio" on public.portfolios;
drop policy if exists "Owners can insert own portfolio" on public.portfolios;
drop policy if exists "Owners can update own portfolio" on public.portfolios;
drop policy if exists "Owners can delete own portfolio" on public.portfolios;

-- Same owner-scoped shape as public.evaluations (0003_phase2_core.sql).
-- Insert/update both need a with-check (not just the select-side using)
-- because the autosave action upserts on (user_id) conflict — an upsert
-- runs as insert-or-update depending on whether the row exists yet.
create policy "Owners can select own portfolio"
  on public.portfolios for select
  using (auth.uid() = user_id);

create policy "Owners can insert own portfolio"
  on public.portfolios for insert
  with check (auth.uid() = user_id);

create policy "Owners can update own portfolio"
  on public.portfolios for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Owners can delete own portfolio"
  on public.portfolios for delete
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- CRITICAL (per CLAUDE.md) — a brand-new table gets NO API-role grants by
-- default in this project. Without these, PostgREST returns 42501 even
-- though the RLS policies above are correct.
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.portfolios to authenticated;
grant all on public.portfolios to service_role;

notify pgrst, 'reload schema';
