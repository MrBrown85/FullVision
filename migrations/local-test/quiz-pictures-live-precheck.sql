-- Read-only pre-check, before the apply of migrations/2026120804_quiz_pictures.sql (2026-12-08).
-- SELECTs only. It returns the rows that differ from what the file was written and tested against. No rows means
-- ready. Run it with public on the search path, as Supabase's SQL tools do.
with want(sig, md5) as (values
    -- FINGERPRINTS-BEGIN precheck
    ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
    ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
    ('public._work_hold()', 'e0479f5f0ab703fd3cd77f677ec34eb2'),
    ('public._fv_timezone(text)', '028dfb6cb7ab9cf43e29b0267a65d8d6'),
    ('public._term_last_day(jsonb,date)', '34b133733b06360dbb295ecb19a8ae9d'),
    ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
    ('student_submit._quiz_window(uuid,uuid,uuid)', '0fc4098c7606df2810d9d8b2c576574f'),
    ('student_submit._listed(public.assessment,date)', 'ee5745a778e8ac1cb56f013d1c3e034e'),
    ('student_submit.removal_batch(integer)', '964eef99a747dc7180d4ad61bd19b1db'),
    ('student_submit.removal_done(bigint[])', '0414f8b4f5b2429c1799dde1a68179d3')
    -- FINGERPRINTS-END
),
checks(check_name, value) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent')
      from want w
     where md5(pg_get_functiondef(to_regprocedure(w.sig))) is distinct from w.md5
    union all
    select 'a table named quiz_picture is already there', 'quiz_picture'
     where to_regclass('public.quiz_picture') is not null
    union all
    select 'a function the file makes is already there', p.oid::regprocedure::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'student_submit', 'fv_private') and p.proname ~ 'quiz_picture'
    union all
    select 'a bucket named quiz-pictures is already there', b.id from storage.buckets b where b.id = 'quiz-pictures'
    union all
    select 'the policies on storage.objects are not the nineteen the file was written against',
           (select string_agg(p.polname, ', ' order by p.polname collate "C") from pg_policy p where p.polrelid = 'storage.objects'::regclass)
     where (select string_agg(p.polname, ', ' order by p.polname collate "C") from pg_policy p where p.polrelid = 'storage.objects'::regclass)
           is distinct from 'fv_bulletin_files_fence, fv_bulletin_files_read, fv_bulletin_files_teachers_only, fv_bulletin_files_upload, fv_handout_files_fence, fv_handout_files_read, fv_handout_files_teachers_only, fv_handout_files_upload, fv_handouts_read, fv_handouts_upload, fv_student_audio_fence, fv_student_audio_read, fv_student_audio_teachers_only, fv_student_photos_fence, fv_student_photos_read, fv_student_photos_teachers_only, fv_student_photos_upload, fv_student_takes_closed, fv_work_originals_closed'
    union all
    select 'storage.objects has row security off', 'off'
     where not (select relrowsecurity from pg_class where oid = 'storage.objects'::regclass)
    union all
    select 'a question already names a picture', count(*)::text
      from public.quiz_question q where q.body ? 'picture' having count(*) > 0
    union all
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'the role running this does not own quiz, quiz_question and student_submit._session_class', current_user::text
     where (select relowner from pg_class where oid = to_regclass('public.quiz')) is distinct from (select oid from pg_roles where rolname = current_user)
        or (select relowner from pg_class where oid = to_regclass('public.quiz_question')) is distinct from (select oid from pg_roles where rolname = current_user)
        or (select proowner from pg_proc where oid = to_regprocedure('student_submit._session_class(text,uuid)'))
               is distinct from (select oid from pg_roles where rolname = current_user)
)
select * from checks order by check_name collate "C", value collate "C";
