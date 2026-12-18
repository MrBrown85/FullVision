-- Read-only, on gradebook-prod before ../2026121801_mark_newer_wins.sql. Expected: no rows. A row names a function
-- that is not the definition the file was tested against.
select v.fn, v.md5 as expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') as found
  from (values
    ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2'),
    ('fv_private.mark_lock_first(uuid,uuid,uuid)', 'e6ec74c7b22f6c638f024c8fbc0cb939'),
    ('fv_private.class_lock_first(uuid[])', 'ac10eb85706365f9223de9e38ca212ec'),
    ('public.fv_owns_score_cell(uuid,uuid)', 'af9e8c17c46771a9d5b8e1fd52c9e8d2'),
    ('public.upsert_score(uuid,uuid,numeric,smallint,numeric)', 'c5d60f5578e24438ff3f1b96ebdc7421'),
    ('public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text)', '77934e0ac739b95a4fb7beba156aa0a8'),
    ('public.upsert_rubric_score(uuid,uuid,uuid,integer,smallint,text,text,text)', '5d4d5352bf7ce3900d0a9d73ab741e07'),
    ('public.clear_score(uuid,uuid)', '240259c561c43e6f40d4f114f3d1b707'),
    ('public.set_score_status(uuid,uuid,text)', '622c9b837b7488eec7dc432d3b6bbd38'),
    ('public.save_score_comment(uuid,uuid,text)', '26a6f288a2594c54c7e94f4a8b5b5c21'),
    ('public.set_rubric_check(uuid,uuid,uuid,boolean)', '01e587ee4a729550f753f0cc4406ba49'),
    ('public.clear_row_scores(uuid,uuid)', '3d6b515718937edebaa81b2a4c368e52'),
    ('public.clear_column_scores(uuid)', '69002c81b7888cf2eab3dce2dc70b78c')
  ) as v(fn, md5)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') <> v.md5
union all
select 'public.mark_change', 'absent', 'present' where to_regclass('public.mark_change') is not null
union all
select 'public.fv_newer_wins_marker', 'present, no row marks', 'missing or has marks'
 where to_regclass('public.fv_newer_wins_marker') is null
    or exists (select 1 from public.fv_newer_wins_marker where name = 'marks');
