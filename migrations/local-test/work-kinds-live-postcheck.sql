-- Read-only. After 2026120205_work_kinds.sql, on live. Expected: every row ok. (The md5 list is built from the
-- migration's own by work_kinds.py fingerprints.)
select 'function as tested: ' || v.fn as what, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))) = v.md5, false) as ok
  from (values
            -- FINGERPRINTS-BEGIN postcheck
            ('public._work_takes(text,boolean,boolean,boolean,boolean)', '76d17c3ec07483aa8c78018e291c7c28'),
            ('student_submit._kind_off(jsonb,jsonb,boolean)', 'f2ecc11f6d229f38a88cf4d94eeaa7f6'),
            ('public._assessment_work_json(uuid)', 'c8d1650aea9f6221e4ed524b107ee9de'),
            ('public.set_assessment_student_work(uuid,jsonb,uuid)', '9d07419f815babbcfe493a98ceda5686'),
            ('public.set_assessment_recording(uuid,jsonb,uuid)', '714d1b7a1d560919a4c380b069ab0a66'),
            ('public.list_course_submissions(uuid)', 'd1c743247920e9d73b30e2a2e2834aba'),
            ('student_submit.work(text,uuid,text)', '89bd4942f234874ffa251267729d8cb3'),
            ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', '9e4845f1eda68dff37df47d567a1a6e9'),
            ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', '9b0557f8af6e5475bf5d1e3abb110b7c'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', 'af227b8472e234dae1c8fe28c7a088c4'),
            ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)', '9b942b68e4fd425c782278054ea6e78f'),
            ('student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)', '051d33d8541c065e89cefa514680ae10'),
            ('student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)', '6fcc5f0dfabc19a0122c97ceac9d14d4'),
            ('student_submit.rec_link(text,uuid,uuid,text,uuid,text)', 'c6c2caf3f82840eeb63869a3c7a5f3ad'),
            ('student_submit.send_start(text,uuid,uuid,jsonb,text,text,uuid,text)', 'e1ccea79acc7dedcbbe10da2a4548643'),
            ('student_submit.replace(text,uuid,uuid,jsonb,text,text,uuid,text)', '1dad4dba0d66dcd87820b72485ecb28c'),
            ('student_submit.writing_start(text,uuid,uuid,text,jsonb,integer,text,text,uuid,text)', '49e18446699e681a1cf843e348bd89ac'),
            ('student_submit.file_start(text,uuid,uuid,text,text,bigint,text,text,uuid,text)', 'cc05cace07fec4df9a40e39f457019dd'),
            ('student_submit.original_start(text,uuid,uuid,bigint,text)', 'ee5977f3ef3c016bdac4d470240794f7'),
            ('student_submit.writing_save(text,uuid,uuid,jsonb,integer,text)', 'be98cfa8f342ffb87d3453ca39d6bd6c'),
            ('public.list_course_submissions_since(uuid,text)', 'e049269c4cb6b33dda39919a4e614678')
            -- FINGERPRINTS-END
  ) as v(fn, md5)
union all
select 'no client role can call public._work_takes or student_submit._kind_off',
       not exists (select 1 from (values ('anon'), ('authenticated'), ('service_role')) r(role),
                                 (values ('public._work_takes(text,boolean,boolean,boolean,boolean)'), ('student_submit._kind_off(jsonb,jsonb,boolean)')) f(fn)
                    where has_function_privilege(r.role, to_regprocedure(f.fn), 'execute'))
union all
select 'a signed-in teacher can still call the two saves; a visitor cannot',
       has_function_privilege('authenticated', to_regprocedure('public.set_assessment_student_work(uuid,jsonb,uuid)'), 'execute')
       and has_function_privilege('authenticated', to_regprocedure('public.set_assessment_recording(uuid,jsonb,uuid)'), 'execute')
       and not has_function_privilege('anon', to_regprocedure('public.set_assessment_student_work(uuid,jsonb,uuid)'), 'execute')
       and not has_function_privilege('anon', to_regprocedure('public.set_assessment_recording(uuid,jsonb,uuid)'), 'execute')
union all
select 'the student routes still run for the edge functions'' key only: ' || f.fn,
       has_function_privilege('service_role', to_regprocedure(f.fn), 'execute')
       and not has_function_privilege('authenticated', to_regprocedure(f.fn), 'execute')
       and not has_function_privilege('anon', to_regprocedure(f.fn), 'execute')
  from (values ('student_submit.work(text,uuid,text)'), ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)'),
               ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)'),
               ('student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)'),
               ('student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)'), ('student_submit.rec_link(text,uuid,uuid,text,uuid,text)')) f(fn)
union all
select 'the helpers still run for no client role: ' || f.fn,
       not exists (select 1 from (values ('anon'), ('authenticated'), ('service_role')) r(role)
                    where has_function_privilege(r.role, to_regprocedure(f.fn), 'execute'))
  from (values ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)'),
               ('student_submit._rec_ctx(text,uuid,uuid,boolean)'), ('public._assessment_work_json(uuid)')) f(fn)
union all
select 'a signed-in teacher can still read a class''s work; a visitor cannot',
       has_function_privilege('authenticated', to_regprocedure('public.list_course_submissions(uuid)'), 'execute')
       and not has_function_privilege('anon', to_regprocedure('public.list_course_submissions(uuid)'), 'execute')
union all
select 'the two columns: boolean, not null, default true',
       (select count(*) from pg_attribute a join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
         where a.attrelid = 'public.assessment'::regclass and not a.attisdropped and a.attnotnull
           and a.atttypid = 'boolean'::regtype and a.attname in ('takes_photos', 'takes_writing')
           and pg_get_expr(d.adbin, d.adrelid) = 'true') = 2
union all
select 'a piece that takes work takes at least one kind (the check)',
       coalesce((select pg_get_constraintdef(c.oid) from pg_constraint c
                  where c.conrelid = 'public.assessment'::regclass and c.conname = 'assessment_takes_one_check' and c.convalidated)
                = 'CHECK (((students_send = ''nothing''::text) OR takes_photos OR (students_send = ''photos_files''::text) OR takes_writing OR takes_recording OR takes_link))', false)
union all
select 'every piece still takes photos and writing (nothing was turned off by the file)',
       not exists (select 1 from public.assessment a where not a.takes_photos or not a.takes_writing)
union all
select 'the rule: Yes, Photos takes photos and writing and nothing else',
       public._work_takes('photos', true, true, false, false)
       = '{"photos": true, "files": false, "writing": true, "recording": false, "link": false}'::jsonb
union all
select 'the rule: a send is held to it (writing refused with Text Editor off; a page that does not say taken with Files on)',
       student_submit._kind_off('{"photos": false, "files": true, "writing": false, "recording": false, "link": false}'::jsonb, '[]'::jsonb, true)
       and not student_submit._kind_off('{"photos": false, "files": true, "writing": false, "recording": false, "link": false}'::jsonb,
                                        '[{"width": 10}]'::jsonb, false)
union all
select 'the rule: a page from a Word file goes by Text Editor, not Files',
       not student_submit._kind_off('{"photos": false, "files": false, "writing": true, "recording": false, "link": false}'::jsonb,
                                    '[{"from": "word"}]'::jsonb, true)
       and student_submit._kind_off('{"photos": true, "files": true, "writing": false, "recording": false, "link": false}'::jsonb,
                                    '[{"from": "word"}]'::jsonb, false)
union all
select 'a file sent as it is, and a Word file''s original, are not asked about: a send with no pages and no writing is never refused',
       not student_submit._kind_off('{"photos": true, "files": false, "writing": true, "recording": false, "link": false}'::jsonb, '[]'::jsonb, false)
       and not student_submit._kind_off('{"photos": false, "files": false, "writing": false, "recording": true, "link": false}'::jsonb, '[]'::jsonb, false)
order by 1;
