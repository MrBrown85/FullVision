-- Read-only. Before 2026120205_work_kinds.sql, on live: SELECTs only, it changes nothing.
-- Expected: only rows that start "count:". Any other row names what differs from what the file was tested
-- against: stop, nothing is applied. (The md5 list is built from the migration's own by work_kinds.py
-- fingerprints.)
-- Dec 1 on live (after 2026120204): only count rows. 209 pieces: 98 take nothing, 27 photos, 84 photos_files; none
-- takes a recording or a link. No Word, .doc or Pages file kept on any piece; no send carries writing.
select v.fn as what, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') as live, v.md5 as tested
  from (values
            -- FINGERPRINTS-BEGIN live
            ('student_submit.send_start(text,uuid,uuid,jsonb,text,text,uuid,text)', 'e1ccea79acc7dedcbbe10da2a4548643'),
            ('student_submit.replace(text,uuid,uuid,jsonb,text,text,uuid,text)', '1dad4dba0d66dcd87820b72485ecb28c'),
            ('student_submit.writing_start(text,uuid,uuid,text,jsonb,integer,text,text,uuid,text)', '49e18446699e681a1cf843e348bd89ac'),
            ('student_submit.file_start(text,uuid,uuid,text,text,bigint,text,text,uuid,text)', 'cc05cace07fec4df9a40e39f457019dd'),
            ('student_submit.original_start(text,uuid,uuid,bigint,text)', 'ee5977f3ef3c016bdac4d470240794f7'),
            ('student_submit.writing_save(text,uuid,uuid,jsonb,integer,text)', 'be98cfa8f342ffb87d3453ca39d6bd6c'),
            ('public.list_course_submissions_since(uuid,text)', 'e049269c4cb6b33dda39919a4e614678'),
            ('public._assessment_work_json(uuid)', '7d6c4ec11842c13d6d1c2da74f2e868b'),
            ('public.set_assessment_student_work(uuid,jsonb,uuid)', '5e0739e369e11059098be427ece2eaba'),
            ('public.set_assessment_recording(uuid,jsonb,uuid)', 'b23a740d333e918996ea493ce46080e8'),
            ('public.list_course_submissions(uuid)', '525db92cdf4129afb9e2bc15aa7d4725'),
            ('student_submit.work(text,uuid,text)', '99e40fcbb96e14a007e674d99adc0f31'),
            ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', 'ac971be89e84e18103eea2e7be220ab6'),
            ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', 'a489d7771345b6a75c43cd038733b715'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', '323fad058910c01e936cd4b5ddb7a063'),
            ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)', '9181024c1de56b7dfdfaf44ea40a6351'),
            ('student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)', 'd75e3db8e2dbbf4e575bf2d28933e25c'),
            ('student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)', '3178834843aaf3f31aff54b7fcc72961'),
            ('student_submit.rec_link(text,uuid,uuid,text,uuid,text)', 'db9eb9e47a25e0fd5b0d635eabbf6ceb')
            -- FINGERPRINTS-END
  ) as v(fn, md5)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') <> v.md5
union all
select 'assessment_students_send_check on public.assessment',
       coalesce((select pg_get_constraintdef(c.oid) from pg_constraint c
                  where c.conrelid = to_regclass('public.assessment') and c.conname = 'assessment_students_send_check' and c.convalidated), 'absent'),
       'CHECK ((students_send = ANY (ARRAY[''nothing''::text, ''photos''::text, ''photos_files''::text])))'
 where coalesce((select pg_get_constraintdef(c.oid) from pg_constraint c
                  where c.conrelid = to_regclass('public.assessment') and c.conname = 'assessment_students_send_check' and c.convalidated), 'absent')
       <> 'CHECK ((students_send = ANY (ARRAY[''nothing''::text, ''photos''::text, ''photos_files''::text])))'
union all
select 'assessment_takes_one_check on public.assessment', 'already there', 'absent'
 where exists (select 1 from pg_constraint c where c.conrelid = to_regclass('public.assessment') and c.conname = 'assessment_takes_one_check')
union all
select 'public.assessment.' || a.attname, 'already there', 'absent'
  from pg_attribute a
 where a.attrelid = to_regclass('public.assessment') and not a.attisdropped and a.attname in ('takes_photos', 'takes_writing')
union all
select n.nspname || '.' || p.proname, 'already there', 'absent'
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where (n.nspname, p.proname) in (('public', '_work_takes'), ('student_submit', '_kind_off'))
union all
select 'the server', current_setting('server_version'), 'PostgreSQL 17'
 where current_setting('server_version_num')::int / 10000 <> 17
union all
select 'the owner of public.assessment', pg_get_userbyid(c.relowner)::text, current_user::text
  from pg_class c where c.oid = to_regclass('public.assessment') and pg_get_userbyid(c.relowner) <> current_user
union all
select 'count: pieces set to ' || a.students_send
           || case when a.takes_recording then ', a recording' else '' end
           || case when a.takes_link then ', a link' else '' end, count(*)::text, ''
  from public.assessment a group by 1
union all
select 'count: pieces that take a link and no recording (allowed before and after)', count(*)::text, ''
  from public.assessment a where a.takes_link and not a.takes_recording
union all
-- Not changed by the file: a piece set to photos still keeps a Word file and takes a file sent as it is (slice D2).
select 'count: Word, .doc and Pages files kept on pieces set to photos (Files off; still taken until D2)', count(*)::text, ''
  from public.submission_original o join public.submission s on s.id = o.submission_id
  join public.assessment a on a.id = s.assessment_id
 where a.students_send = 'photos'
union all
select 'count: Word, .doc and Pages files kept on any piece', count(*)::text, '' from public.submission_original
union all
select 'count: sends that carry writing', count(*)::text, '' from public.submission_writing
order by 1;
