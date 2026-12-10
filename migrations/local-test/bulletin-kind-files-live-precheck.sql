-- Read-only pre-check, before the apply of migrations/2026121001_bulletin_kind_and_files.sql (2026-12-09).
-- SELECTs only. Each row is a check (result ok or NOT OK) or a count (result count). Ready means no row NOT OK. The
-- count rows say what the new drop rule would take at once: files still uploading on a posted bulletin, over two
-- hours after their start (expected 0: before this file a bulletin is posted only when every file is ready). Run it
-- with public on the search path, as Supabase's SQL tools do.
with want(sig, md5) as (values
    -- FINGERPRINTS-BEGIN precheck
    ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('public._fv_timezone(text)', '028dfb6cb7ab9cf43e29b0267a65d8d6'),
    ('fv_private.bulletin_json(uuid)', 'a9ff292bcbce828af1020e58a5dae1c1'),
    ('fv_private.bulletin_audience(uuid)', '0cd8d6cc98739a5b53af1916ac0d0be3'),
    ('fv_private.bulletin_pinned_now(boolean,date,text)', '3d68484d7051fd8f380fe2a84c401546'),
    ('fv_private.bulletin_file_path(uuid,uuid,integer)', '382dc77b5c162295891790d42fb13763'),
    ('fv_private.bulletin_file_path_parts(text)', '91ebfc1cf60827326b6b56db3bca3d66'),
    ('fv_private.bulletin_file_upload_allowed(text)', '8a17cc9d6971e5d3e9dc8e3e8975c8aa'),
    ('fv_private.bulletin_file_read_allowed(text)', 'a7ac859897b34bceedc19e79bec0db1d'),
    ('fv_private.bulletin_file_removed()', 'f5d9ff024d8f189564993de228d302b0'),
    ('public.post_bulletin(uuid,jsonb,jsonb,uuid)', 'b383dee60c48bea8edf769bdfd2a4a41'),
    ('public.list_bulletins(uuid)', 'fc94d54275b68e231365361c0ba2815a'),
    ('public.delete_bulletin(uuid,uuid)', '8e7cca634add4151e773ac344b8d1331'),
    ('student_submit.bulletins(text,uuid,text)', '4753e0fa8727403e1311be6c224fd025'),
    ('student_submit.bulletin_file_links(text,uuid,uuid,text)', '5e93daec794c4f5f5b936c385e4905ca'),
    ('student_submit._bulletin_visible(uuid,uuid)', 'cab9dc514218ac1839b112895e2baa11'),
    ('fv_private.bulletin_patched(bulletin,jsonb,boolean)', 'c89216a349964fc16d39033a365ccaf6'),
    ('public.edit_bulletin(uuid,jsonb,uuid)', '5583fb3f7d1191e57e439870646ba6e7'),
    ('public.finish_bulletin_file(uuid,uuid)', '5ff81d27ecf035324eaf5782a899d8f9'),
    ('fv_private.bulletin_drop_expired(uuid)', '387a8b7f2cdbdd200903a12664e4f8a4')
    -- FINGERPRINTS-END
),
late as (
    select f.* from public.bulletin_file f join public.bulletin b on b.id = f.bulletin_id
     where b.posted_at is not null and f.status = 'uploading'
),
checks(check_name, value, good) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent'),
           md5(pg_get_functiondef(to_regprocedure(w.sig))) is not distinct from w.md5
      from want w
    union all
    select 'bulletin_file has its trigger bulletin_file_removed (2026111801)', '',
           exists (select 1 from pg_trigger t
                    where t.tgrelid = to_regclass('public.bulletin_file') and t.tgname = 'bulletin_file_removed'
                      and not t.tgisinternal and t.tgenabled = 'O' and t.tgtype = 9
                      and t.tgfoid = to_regprocedure('fv_private.bulletin_file_removed()'))
    union all
    select 'bulletin has the columns the file was tested with', '',
           (select string_agg(attname || ' ' || format_type(atttypid, atttypmod), ', ' order by attnum)
              from pg_attribute where attrelid = 'public.bulletin'::regclass and attnum > 0 and not attisdropped)
           = 'id uuid, course_id uuid, kind text, body text, link_url text, link_title text, pinned boolean, pinned_until date, assessment_id uuid, reactions_on boolean, shown_again_at timestamp with time zone, posted_at timestamp with time zone, edited_at timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone, idempotency_key uuid'
    union all
    select 'bulletin_file has the columns the file was tested with', '',
           (select string_agg(attname || ' ' || format_type(atttypid, atttypmod), ', ' order by attnum)
              from pg_attribute where attrelid = 'public.bulletin_file'::regclass and attnum > 0 and not attisdropped)
           = 'id uuid, course_id uuid, bulletin_id uuid, kind text, title text, page_count integer, bytes bigint, status text, position integer, created_at timestamp with time zone'
    union all
    select 'submission_file_removal keeps unique (bucket, path)', '',
           exists (select 1 from pg_constraint where conrelid = 'public.submission_file_removal'::regclass and contype = 'u'
                    and pg_get_constraintdef(oid) = 'UNIQUE (bucket, path)')
    union all
    select 'the storage policies of bulletin-files are 2026111801''s', '',
           (select md5(string_agg(polname || polcmd::text || polpermissive::text || coalesce(pg_get_expr(polqual, polrelid), '') || coalesce(pg_get_expr(polwithcheck, polrelid), ''), ',' order by polname collate "C"))
              from pg_policy where polrelid = 'storage.objects'::regclass and polname ~ '^fv_bulletin_files_') = 'f47bbf23863608c3e1310969de4f36ee'
    union all
    select 'no function named add_bulletin_file or remove_bulletin_file yet', coalesce(string_agg(p.oid::regprocedure::text, ', '), ''),
           count(*) = 0
      from pg_proc p where p.proname in ('add_bulletin_file', 'remove_bulletin_file')
    union all
    select 'PostgreSQL major version 17', current_setting('server_version_num'),
           current_setting('server_version_num')::int / 10000 = 17
    union all
    select 'the role running this owns the bulletin tables and the four functions', current_user::text,
           (select bool_and(o = (select oid from pg_roles where rolname = current_user)) from (
               select relowner o from pg_class where oid in (to_regclass('public.bulletin'), to_regclass('public.bulletin_file'))
               union all
               select proowner from pg_proc where oid in (to_regprocedure('fv_private.bulletin_patched(bulletin,jsonb,boolean)'),
                   to_regprocedure('public.edit_bulletin(uuid,jsonb,uuid)'), to_regprocedure('public.finish_bulletin_file(uuid,uuid)'),
                   to_regprocedure('fv_private.bulletin_drop_expired(uuid)'))) x)
)
select r.check_name, r.value, r.result
  from (select check_name, value, case when good then 'ok' else 'NOT OK' end as result, case when good then 1 else 0 end as k from checks
        union all
        select 'files uploading on a posted bulletin', count(*)::text, 'count', 2 from late
        union all
        select 'of them over two hours old (dropped at once)', count(*) filter (where created_at < now() - interval '2 hours')::text, 'count', 2 from late
        union all
        select 'bulletins in all', count(*)::text, 'count', 2 from public.bulletin
        union all
        select 'bulletins posted', count(*) filter (where posted_at is not null)::text, 'count', 2 from public.bulletin
        union all
        select 'bulletin files in all', count(*)::text, 'count', 2 from public.bulletin_file) r
 order by r.k, r.check_name collate "C";
