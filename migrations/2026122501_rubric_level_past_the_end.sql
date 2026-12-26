-- 2026122501_rubric_level_past_the_end.sql: a rubric score can say it is on a level above Extending (2026-12-25).
-- Applied to gradebook-prod on 2026-12-25 as 20261226012855 rubric_level_past_the_end, on Colin's yes. It deletes
-- nothing, writes no row, and changes no grade: 8,754 rubric scores before it and after.
--
-- == What broke, and why this file ==
-- A teacher can add a level above Extending, or below Emerging, to a rubric that already has scores. A score is stored
-- as the level it counts as, so the new level took Extending's place and every Extending score showed under it. Colin,
-- 2026-12-25: the scores stay on Extending, and both levels count the same
-- (docs/decisions/2026-12-25-a-level-above-extending.md).
--
-- The app now keeps the level above as 4 with +1 and the one below as 1 with -1. The grade math has always read those
-- as plain 4 and plain 1 (normalizeScoreMod, shared/constants.ts), but the table refuses to hold them.
--
-- == What it changes ==
-- One check on public.rubric_score. It keeps "modifier is -1, 0 or 1" and drops "not 1 with -1, and not 4 with 1".
-- tag_score keeps both parts: a competency has only the four levels.
--
-- What it does to existing rows: nothing. Every row the old check allowed, the new one allows.
--
-- == What open apps do with it ==
-- The old app never sends the two new pairs, so it works on. The new app does, and is refused without this, so this
-- goes on BEFORE the release that carries the new app.
--
-- == How to apply ==
-- As its own migration named rubric_level_past_the_end.
-- Undo: local-test/rubric-level-past-the-end-undo.sql, which stops if a score already uses one of the two pairs.
--
-- One transaction: all or nothing. Safe to run twice.

begin;

set local lock_timeout = '5s';

alter table public.rubric_score drop constraint if exists rubric_score_modifier_check;
alter table public.rubric_score add constraint rubric_score_modifier_check check (modifier in (-1, 0, 1));

commit;
