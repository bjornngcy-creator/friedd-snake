-- Manual alternative to `node scripts/set-access-code.mjs`.
-- Paste into the Supabase SQL Editor to set the access code.
--
-- Phase 5 "gift mode" (2026-09-03): the code is evergreen now — whichever
-- row in access_codes has the LATEST `month` is the one that's checked
-- (see src/lib/actions/access-code.ts), regardless of which calendar month
-- it actually is. `month` below is just a label for this row; set it to
-- today's month (or leave it — it only needs to sort as the newest row).
-- Replace 'YOUR-NEW-CODE' and the month before running.

insert into public.access_codes (month, code_hash)
values (
  '2026-09', -- label only now, not an expiry — see comment above
  crypt('YOUR-NEW-CODE', gen_salt('bf'))
)
on conflict (month) do update
  set code_hash = excluded.code_hash;
