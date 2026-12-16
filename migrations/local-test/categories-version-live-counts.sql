-- Read-only counts, before the apply for migrations/2026121607_categories_version.sql (2026-12-16). Not yet run on gradebook-prod.
-- ONE select; it reads counts only, never a row's words. Each line says what the number means.
--   classes                    course rows: each takes the two columns' defaults (0 and empty). No rewrite.
--   categories                 for scale only: the trigger fires once for each row a later save writes.
--   classes not totalling 100  classes whose category weights do not total 100. Expected 0. The file does not change
--                              them; such a class's next save is refused until its weights total 100, as today.
select 'classes' as what, count(*) as n from public.course
union all
select 'categories', count(*) from public.category
union all
select 'classes not totalling 100', count(*)
  from (select course_id from public.category group by course_id having sum(weight) <> 100) x;
