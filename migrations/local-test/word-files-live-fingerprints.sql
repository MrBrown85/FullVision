-- Read-only. Before 2026113001_word_files.sql: every function it calls or patches, as it was tested against,
-- and nothing of its own there yet. Expected: no rows. A row names what differs: stop, nothing is applied.
select v.fn, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') as live, v.md5 as tested
  from (values
            ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
            ('public.fv_owns_enrollment(uuid)', '728526648388367393162be706f7f9ea'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('public._work_hold()', 'e0479f5f0ab703fd3cd77f677ec34eb2'),
            ('public._work_begin(uuid,uuid,uuid,text,text,uuid,jsonb,text,text,boolean,uuid,uuid)', '658a51b97817bfa115aa8dc048003c26'),
            ('public._writing_plain(jsonb)', 'a3879b9da077187277c9b3a882f6ebab'),
            ('public._writing_back_to_draft(uuid)', 'c555af37199c7cd50d72f73a6e57f777'),
            ('public._submission_json(uuid)', 'fe00bc0b12796163e57c273831213cae'),
            ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
            ('student_submit._send_session(text,uuid)', 'c39242f54850eeeada19945ac8123644'),
            ('student_submit._write_limit(uuid,text,integer)', 'c2edfa96402a2eb7a839db3c106e11a9'),
            ('public._work_drop_expired(uuid)', '417711d4dadba3966d0358baee0214f0'),
            ('public._photo_keep_class(uuid,timestamp with time zone)', '67d1ae88eeacd34543cc0a80f1055991'),
            ('public.get_submission_writing(uuid)', '0c6a5dcb8c91f786c6bccfffbe2822ac')
  ) as v(fn, md5)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') <> v.md5
union all
select 'public.submission_original', 'already there', 'absent' where to_regclass('public.submission_original') is not null
union all
select 'bucket work-originals', 'already there', 'absent' where exists (select 1 from storage.buckets where id = 'work-originals')
union all
select 'public.add_student_writing', 'already there', 'absent'
 where to_regprocedure('public.add_student_writing(uuid,uuid,jsonb,text,uuid)') is not null;
