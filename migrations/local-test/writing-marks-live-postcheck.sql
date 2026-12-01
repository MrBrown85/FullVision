-- Read-only. After 2026120102_writing_marks.sql: every row ok.
select 'public._writing_runs is as written' as what,
       md5(pg_get_functiondef(to_regprocedure('public._writing_runs(jsonb)'))) = '82abd44054df9e2a0d700ed8f25e8f25' as ok
union all
select 'public._writing_plain is unchanged',
       md5(pg_get_functiondef(to_regprocedure('public._writing_plain(jsonb)'))) = 'a3879b9da077187277c9b3a882f6ebab'
union all
select 'no visitor or teacher may call it',
       not has_function_privilege('anon', to_regprocedure('public._writing_runs(jsonb)'), 'execute')
       and not has_function_privilege('authenticated', to_regprocedure('public._writing_runs(jsonb)'), 'execute')
union all
select 'highlight, superscript and subscript read as their text',
       public._writing_plain('{"v": 1, "blocks": [{"t": "p", "c": [{"x": "cm"}, {"x": "3", "sup": true}, {"x": " H"}, {"x": "2", "sub": true, "h": "p"}]}]}'::jsonb) = 'cm3 H2'
union all
select 'every draft still meets the rule',
       not exists (select 1 from public.writing_draft d where (d.plain collate "C") <> (public._writing_plain(d.body) collate "C"))
union all
select 'every sent writing still meets the rule',
       not exists (select 1 from public.submission_writing s where (s.plain collate "C") <> (public._writing_plain(s.body) collate "C"));
