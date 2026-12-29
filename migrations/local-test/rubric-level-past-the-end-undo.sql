-- Undoes 2026122501_rubric_level_past_the_end.sql. It stops, changing nothing, while a score is on a level above
-- Extending or below Emerging.
begin;

set local lock_timeout = '5s';

alter table public.rubric_score drop constraint if exists rubric_score_modifier_check;
alter table public.rubric_score add constraint rubric_score_modifier_check
    check (modifier between -1 and 1 and not (value = 1 and modifier = -1) and not (value = 4 and modifier = 1));

commit;
