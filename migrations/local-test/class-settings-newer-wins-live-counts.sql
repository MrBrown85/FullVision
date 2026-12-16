-- Read-only counts, before the apply for migrations/2026121608_class_settings_newer_wins.sql (2026-12-16). Not yet run on gradebook-prod.
-- ONE select; it reads counts only, never a row's words.
--   classes              course rows: each takes the new column's default ('{}'). No rewrite.
--   dated in the future  course rows whose updated_at is later than the server's clock. Expected 0: such a class would
--                        refuse every older-looking setting change until its date passes.
select 'classes' as what, count(*) as n from public.course
union all
select 'dated in the future', count(*) from public.course where updated_at > now();
