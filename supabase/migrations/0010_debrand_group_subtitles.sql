-- Phase 5 de-branding — null the two display-group subtitles that carried
-- the company-tied framework acronyms ("F.R.I.E.D.D" under "Quantitative
-- Analysis", "SNAKE" under "Qualitative Analysis"), set by 0008. Owner
-- reversed the earlier "branding is intentional" call on 2026-09-03: he's
-- leaving the company that owns the FRIEDD SNAKE name, so nothing
-- company-tied may remain student-facing. The app's own name (Equity
-- Compass) and the neutral scoring structure (group/table titles like
-- "Quantitative Analysis", "Risks", "Economic Moats", and every scoring
-- criterion key) are unaffected — this only touches the two `subtitle`
-- fields.
--
-- Guard: same "confirm the exact expected shape, else no-op" posture as
-- 0004/0005/0007/0008. Checks both groups' keys AND their current subtitle
-- values (the exact strings 0008 wrote) before nulling — if either has
-- already been hand-edited, reordered, or already nulled, this is a no-op
-- rather than risking a wrong-field write.
--
-- Not a deploy-ordering hazard: src/components/evaluation-form.tsx no
-- longer reads `group.subtitle` AT ALL (see the comment there) — it's been
-- deleted from the render path, not just conditionally hidden — so a
-- student never sees the acronym again the moment the CODE deploys,
-- regardless of whether this migration has applied yet. This migration is
-- purely a data-hygiene cleanup: nulling the field in the DB so it's also
-- gone for any future consumer of `display.groups` directly (e.g. a
-- future admin framework editor), not something the current UI depends on
-- for correctness.

update public.framework_versions
set definition = jsonb_set(
  jsonb_set(definition, '{display,groups,0,subtitle}', 'null'::jsonb, false),
  '{display,groups,1,subtitle}',
  'null'::jsonb,
  false
)
where version = 1
  and definition #>> '{display,groups,0,key}' = 'friedd_group'
  and definition #>> '{display,groups,0,subtitle}' = 'F.R.I.E.D.D'
  and definition #>> '{display,groups,1,key}' = 'snake_group'
  and definition #>> '{display,groups,1,subtitle}' = 'SNAKE';

notify pgrst, 'reload schema';
