-- A sent bulletin's kind and files can be changed from Edit (2026-12-09). NOT APPLIED. After 2026111801 (live).
--
-- THIS FILE CHANGES NO EXISTING ROW WHEN APPLIED. It patches four bulletin functions and adds two. One of the two,
-- remove_bulletin_file, DELETES a bulletin's file (its row, and its pages in storage through the removal queue)
-- when the teacher asks; bulletin_drop_expired now also DELETES a file added to a posted bulletin whose upload was
-- never finished in two hours.
--
-- == Why ==
-- Colin, Dec 9 2026: a teacher must be able to change everything about a sent bulletin from the Edit screen, on
-- desktop and phone: its kind (Announcement or Reminder) and its files (add a photo or a PDF, remove one; a swap is
-- a remove and an add). Until now edit_bulletin refused kind, and a posted bulletin's files could not change.
--
-- == What it changes that exists ==
--   fv_private.bulletin_patched     takes kind on an edit too (it took it only on a post). Every other rule is as it
--       was: a kind is announcement or reminder; only a pinned reminder may stay pinned until a date; and so on.
--   public.edit_bulletin            compares and writes kind; a change of kind sets edited_at, as new words or a new
--       link do (students see "Edited").
--   public.finish_bulletin_file     when a file becomes ready on a bulletin students can already see, the bulletin's
--       edited_at and updated_at are set to now. Nothing else changes.
--   fv_private.bulletin_drop_expired also deletes, under the class's lock, a file still uploading two hours after its
--       start on a POSTED bulletin (an added file whose upload never finished); the existing trigger queues its pages
--       (reason bulletin_expired), as for a bulletin never finished. It answers how many bulletins and files went.
--
-- == What it adds ==
--   public.add_bulletin_file(bulletin, file, key)   a signed-in teacher's own posted bulletin gains one file:
--       { kind: photo or pdf, title, pages }, checked exactly as post_bulletin checks each file, with its messages.
--       The bulletin's pages (every file, ready or still uploading) and the new ones: 20 at most; the class: 2000 at
--       most. One bulletin_file row, uploading, after the bulletin's last. Answers { bulletin, file_id, bucket }. The
--       app uploads the pages to the file's paths in bulletin_json (the storage policies already let the owner write
--       a file's pages while it uploads) and calls finish_bulletin_file, which makes it ready. Students never see a
--       file until it is ready (student_submit.bulletins and bulletin_file_links read ready files only).
--       Refused: not a posted bulletin (22023 'files can be added only to a posted bulletin'); not the teacher's, or
--       not there (P0002 'bulletin not found').
--   public.remove_bulletin_file(file, key)          DELETES one file of a signed-in teacher's own bulletin. Its pages
--       are queued for the removal worker by the existing trigger, reason bulletin_file_removed. A posted bulletin's
--       edited_at and updated_at are set to now. On a bulletin not yet posted, once no file is left uploading it is
--       posted, as finish_bulletin_file posts it. Refused (22023 'a bulletin needs words, a link or a file') when the
--       bulletin would be left with no words, no link and no other ready file; P0002 'bulletin file not found' when
--       the file is not the teacher's or not there. Answers { bulletin }.
--   Both: signed-in teachers only (authenticated; no visitor or service role), the class's lock as every bulletin
--   write takes it, and idempotent through p_idempotency_key (fv_idem_check, fv_idem_store).
--
-- == What it does to existing rows ==
-- Nothing when applied. Read on live, read-only, 2026-12-09 (local-test/bulletin-kind-files-live-precheck.sql): 32
-- bulletins, all posted, 1 file, and no posted bulletin with a file still uploading, so nothing is dropped by the new
-- rule until a teacher adds a file.
--
-- == What applying it accepts ==
-- A teacher can change a sent bulletin's kind and its files; students see it marked Edited. A file a teacher removes
-- is gone, with its pages. A file added to a posted bulletin and not finished in two hours is dropped the next time
-- the class's bulletins are listed, posted to or finished. A posted bulletin whose only content was such a file
-- (its words cleared while the file uploaded) is left with nothing to show until the teacher edits it.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns the bulletin tables and
-- the four functions it patches; bulletin and bulletin_file have the columns it was tested with; the trigger
-- bulletin_file_removed is on bulletin_file as 2026111801 made it; submission_file_removal keeps unique (bucket,
-- path); the four storage policies on bulletin-files are 2026111801's; every function it calls or relies on, and each
-- it patches, is the one it was tested against (md5 of pg_get_functiondef with public on the search path), or, for
-- one it patches or adds, as this file leaves it (a second run); and no other function has a new one's name. Its last
-- step checks that everything came out as written.
--
-- == What it does not depend on ==
-- Collation and locale: nothing is sorted or compared as text but fixed words. Time zone: two hours is now() less an
-- interval. Version: the guard stops on anything but 17. Search path: the file sets its own and every function pins
-- its own. The applying role: its ownership is checked; grants are made by name. Plain ASCII, and no backslash-u
-- escape (the apply route rewrites those); the one backslash is the link rule's, as 2026111801 has it.
--
-- == Locks ==
-- Applying it takes no table lock (functions only). Every bulletin write takes the class's advisory lock first
-- (pg_advisory_xact_lock(hashtext('fv.bulletin'), hashtext(class))), after the idempotency key's; the two new ones
-- do too, then the bulletin row, then the file row. Rehearsed against each other and against edit, finish, delete
-- and the list's drop, in both orders, while another session held the class's lock: no deadlock.
--
-- == How to apply ==
-- Only on the owner's OK (rule 1). Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-10-bulletin-kind-and-files.md).
--   0. local-test/bulletin-kind-files-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/bulletin-kind-files-live-precheck.sql, read-only. Expected: no row NOT OK.
--   2. This whole file as one migration named bulletin_kind_and_files.
--   3. local-test/bulletin-kind-files-live-postcheck.sql. Every row ok.
-- Undo: local-test/bulletin-kind-files-undo.sql puts the four functions back byte for byte and drops the two new
-- ones. It deletes no row: a kind changed stays changed, a file added stays (an unfinished one stays uploading,
-- never shown to students, until its bulletin is deleted).
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f   record;
    _md5 text;
    _c   text;
    _me  oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if to_regclass('public.bulletin') is null or to_regclass('public.bulletin_file') is null then
        raise exception '2026111801_bulletins.sql is not applied. Nothing was changed.';
    end if;
    if (select relowner from pg_class where oid = 'public.bulletin'::regclass) is distinct from _me
       or (select relowner from pg_class where oid = 'public.bulletin_file'::regclass) is distinct from _me
       or exists (select 1 from (values ('fv_private.bulletin_patched(bulletin,jsonb,boolean)'), ('public.edit_bulletin(uuid,jsonb,uuid)'),
                                        ('public.finish_bulletin_file(uuid,uuid)'), ('fv_private.bulletin_drop_expired(uuid)')) v(fn)
                   where (select proowner from pg_proc where oid = to_regprocedure(v.fn)) is distinct from _me) then
        raise exception 'Run this as the owner of the bulletin tables and functions (% is not). Nothing was changed.', current_user;
    end if;
    select string_agg(attname || ' ' || format_type(atttypid, atttypmod), ', ' order by attnum) into _c
      from pg_attribute where attrelid = 'public.bulletin'::regclass and attnum > 0 and not attisdropped;
    if _c is distinct from 'id uuid, course_id uuid, kind text, body text, link_url text, link_title text, pinned boolean, pinned_until date, assessment_id uuid, reactions_on boolean, shown_again_at timestamp with time zone, posted_at timestamp with time zone, edited_at timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone, idempotency_key uuid' then
        raise exception 'bulletin is not as 2026111801 made it (found %). Nothing was changed.', _c;
    end if;
    select string_agg(attname || ' ' || format_type(atttypid, atttypmod), ', ' order by attnum) into _c
      from pg_attribute where attrelid = 'public.bulletin_file'::regclass and attnum > 0 and not attisdropped;
    if _c is distinct from 'id uuid, course_id uuid, bulletin_id uuid, kind text, title text, page_count integer, bytes bigint, status text, position integer, created_at timestamp with time zone' then
        raise exception 'bulletin_file is not as 2026111801 made it (found %). Nothing was changed.', _c;
    end if;
    if not exists (select 1 from pg_trigger t
                    where t.tgrelid = 'public.bulletin_file'::regclass and t.tgname = 'bulletin_file_removed' and not t.tgisinternal
                      and t.tgenabled = 'O' and t.tgtype = 9 and t.tgfoid = to_regprocedure('fv_private.bulletin_file_removed()')) then
        raise exception 'the trigger bulletin_file_removed is not on bulletin_file as 2026111801 made it: a removed file''s pages would not be queued. Nothing was changed.';
    end if;
    if not exists (select 1 from pg_constraint where conrelid = 'public.submission_file_removal'::regclass and contype = 'u'
                    and pg_get_constraintdef(oid) = 'UNIQUE (bucket, path)') then
        raise exception 'submission_file_removal has no unique (bucket, path). Nothing was changed.';
    end if;
    if (select md5(string_agg(polname || polcmd::text || polpermissive::text || coalesce(pg_get_expr(polqual, polrelid), '') || coalesce(pg_get_expr(polwithcheck, polrelid), ''), ',' order by polname collate "C"))
          from pg_policy where polrelid = 'storage.objects'::regclass and polname ~ '^fv_bulletin_files_') is distinct from 'f47bbf23863608c3e1310969de4f36ee' then
        raise exception 'the storage policies of bulletin-files are not 2026111801''s. Nothing was changed.';
    end if;
    -- What the new code calls or relies on, as live has it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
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
            ('student_submit._bulletin_visible(uuid,uuid)', 'cab9dc514218ac1839b112895e2baa11')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Patched: as live has it, or as this file leaves it (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('fv_private.bulletin_patched(bulletin,jsonb,boolean)', 'c89216a349964fc16d39033a365ccaf6', '1bcc54d503ed3ce4853ba60bd4ec9e15'),
            ('public.edit_bulletin(uuid,jsonb,uuid)', '5583fb3f7d1191e57e439870646ba6e7', '82e04926acae75eb5a55d409378e8555'),
            ('public.finish_bulletin_file(uuid,uuid)', '5ff81d27ecf035324eaf5782a899d8f9', '586c687c40a8889fd2d661ee44735fb2'),
            ('fv_private.bulletin_drop_expired(uuid)', '387a8b7f2cdbdd200903a12664e4f8a4', 'b259bfbfa5312c4e9a115f89881315ed')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    -- New: absent, or as this file leaves it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN new
            ('public.add_bulletin_file(uuid,jsonb,uuid)', '4439dad16ba911b3872f533dd7b91c65'),
            ('public.remove_bulletin_file(uuid,uuid)', 'c2625868c21aebc0d1f1b4f81098e440')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% already exists, and is not as this file leaves it (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    select string_agg(p.oid::regprocedure::text, ', ' order by p.oid::regprocedure::text collate "C") into _c
      from pg_proc p
     where p.proname in ('add_bulletin_file', 'remove_bulletin_file')
       and p.oid is distinct from to_regprocedure('public.add_bulletin_file(uuid,jsonb,uuid)')
       and p.oid is distinct from to_regprocedure('public.remove_bulletin_file(uuid,uuid)');
    if _c is not null then
        raise exception 'a function named add_bulletin_file or remove_bulletin_file with other arguments or in another schema is there (%). Nothing was changed.', _c;
    end if;
end
$guard$;

-- == 1. A change applied, after every rule (22023), for post and edit: kind may now be changed on an edit ==
create or replace function fv_private.bulletin_patched(p_b public.bulletin, p_patch jsonb, p_has_files boolean)
 returns public.bulletin language plpgsql stable set search_path to 'public', 'pg_temp'
as $function$
declare
  _p jsonb := coalesce(p_patch, 'null'::jsonb);
  _k text;
  _v jsonb;
  _t text;
  _why text;
begin
  if jsonb_typeof(_p) <> 'object' then
    raise exception 'a bulletin is an object' using errcode = '22023';
  end if;
  for _k, _v in select key, value from jsonb_each(_p) loop
    _t := case when _k in ('pinned', 'reactions_on') then 'boolean' else 'string' end;
    if _k not in ('kind', 'body', 'link_url', 'link_title', 'pinned', 'pinned_until', 'assessment_id', 'reactions_on') then
      raise exception 'a bulletin has no % that can be set', _k using errcode = '22023';
    end if;
    if jsonb_typeof(_v) not in (_t, 'null') then
      raise exception '% must be a %', _k, _t using errcode = '22023';
    end if;
    _t := nullif(regexp_replace(_v #>> '{}', '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
    begin
      case _k
        when 'kind' then p_b.kind := _t;
        when 'body' then p_b.body := coalesce(_t, '');
        when 'link_url' then p_b.link_url := _t;
        when 'link_title' then p_b.link_title := _t;
        when 'pinned' then p_b.pinned := coalesce(_t::boolean, false);
        when 'reactions_on' then p_b.reactions_on := coalesce(_t::boolean, false);
        when 'pinned_until' then
          if _t !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception using errcode = '22007'; end if;
          p_b.pinned_until := _t::date;
        else p_b.assessment_id := _t::uuid;
      end case;
    exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then
      raise exception '% must be a %', _k, case _k when 'pinned_until' then 'date' else 'id' end using errcode = '22023';
    end;
  end loop;
  if p_b.link_url is null and not (_p ? 'link_title' and p_b.link_title is not null) then p_b.link_title := null; end if;
  if _p ? 'pinned' and not p_b.pinned and not (_p ? 'pinned_until' and p_b.pinned_until is not null) then p_b.pinned_until := null; end if;
  _why := case
    when p_b.kind is null or p_b.kind not in ('announcement', 'reminder') then 'a bulletin is an announcement or a reminder'
    when char_length(p_b.body) > 2000 then 'a bulletin''s words can be 2000 characters at most'
    when char_length(p_b.link_url) > 2000 or p_b.link_url !~* '^https?://[^[:space:][:cntrl:]/?#@\\]+([/?#][^[:space:][:cntrl:]]*)?$'
       or p_b.link_url ~ ('[' || chr(8203) || '-' || chr(8207) || chr(8234) || '-' || chr(8238) || chr(8288) || '-' || chr(8297) || chr(65279) || ']')
      then 'a link must start with http:// or https:// and a host (no name or password), with no spaces or hidden characters, 2000 characters at most'
    when p_b.link_title is not null and p_b.link_url is null then 'a link''s name needs a link'
    when char_length(p_b.link_title) > 200 then 'a link''s name can be 200 characters at most'
    when p_b.pinned_until is not null and p_b.kind <> 'reminder' then 'only a reminder can stay pinned until a date'
    when p_b.pinned_until is not null and not p_b.pinned then 'a date to stay pinned until needs the reminder pinned'
    when (_p ? 'pinned' or _p ? 'pinned_until')
      and p_b.pinned_until < (select (now() at time zone _fv_timezone(c.timezone))::date from course c where c.id = p_b.course_id)
      then 'the date to stay pinned until has passed'
    when p_b.assessment_id is not null and not exists (select 1 from assessment a where a.id = p_b.assessment_id and a.course_id = p_b.course_id)
      then 'the linked assessment is not in this class'
    when p_b.body = '' and p_b.link_url is null and not p_has_files then 'a bulletin needs words, a link or a file'
  end;
  if _why is not null then
    raise exception '%', _why using errcode = '22023';
  end if;
  return p_b;
end;
$function$;

-- == 2. Uploads not finished in two hours go, under the class's lock: a bulletin never posted, and a file added to a posted one ==
create or replace function fv_private.bulletin_drop_expired(p_course_id uuid)
 returns integer language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare
  _n int;
  _m int;
begin
  perform set_config('fv.bulletin_removal_reason', 'bulletin_expired', true);
  perform pg_advisory_xact_lock(hashtext('fv.bulletin'), hashtext(p_course_id::text));
  delete from bulletin b where b.course_id = p_course_id and b.posted_at is null and b.created_at < now() - interval '2 hours';
  get diagnostics _n = row_count;
  -- 2026121001: a file added to a posted bulletin (add_bulletin_file) whose upload was never finished.
  delete from bulletin_file f using bulletin b
   where b.id = f.bulletin_id and b.course_id = p_course_id and f.course_id = p_course_id and b.posted_at is not null
     and f.status = 'uploading' and f.created_at < now() - interval '2 hours';
  get diagnostics _m = row_count;
  perform set_config('fv.bulletin_removal_reason', '', true);
  return _n + _m;
end;
$function$;

-- == 3. A file ready on a bulletin students can already see marks the bulletin edited ==
-- Not there: an answer, so an expired upload's drop is kept.
create or replace function public.finish_bulletin_file(p_bulletin_file_id uuid, p_idempotency_key uuid default null)
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare
  _cached jsonb;
  _course uuid;
  _f bulletin_file%rowtype;
  _missing jsonb;
  _bad jsonb;
  _bytes bigint;
  _out jsonb;
begin
  if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
  _cached := fv_idem_check(p_idempotency_key, 'finish_bulletin_file');
  if _cached is not null then return _cached; end if;
  select f.course_id into _course from bulletin_file f where f.id = p_bulletin_file_id and fv_owns_course(f.course_id);
  if _course is not null then
    perform pg_advisory_xact_lock(hashtext('fv.bulletin'), hashtext(_course::text));
    perform fv_private.bulletin_drop_expired(_course);
    select * into _f from bulletin_file where id = p_bulletin_file_id for update;
  end if;
  if _f.id is null then
    return jsonb_build_object('file_id', p_bulletin_file_id, 'status', 'gone');
  end if;
  if _f.status = 'uploading' then
    select coalesce(jsonb_agg(g.n order by g.n) filter (where o.n is null), '[]'::jsonb),
       coalesce(jsonb_agg(g.n order by g.n) filter (where o.n is not null and (o.mimetype = 'image/jpeg' and o.bytes between 1 and 2097152) is not true), '[]'::jsonb),
       sum(o.bytes)
     into _missing, _bad, _bytes
     from generate_series(1, _f.page_count) g(n)
     left join lateral (select g.n, nullif(x.metadata->>'size', '')::bigint bytes, x.metadata->>'mimetype' mimetype
               from storage.objects x where x.bucket_id = 'bulletin-files' and x.name = fv_private.bulletin_file_path(_f.course_id, _f.id, g.n) collate "C"
                and x.archived_at is null and not x.is_delete_marker limit 1) o on true;
    if _missing <> '[]'::jsonb or _bad <> '[]'::jsonb then
      return jsonb_build_object('file_id', _f.id, 'bulletin', fv_private.bulletin_json(_f.bulletin_id), 'missing', _missing, 'bad', _bad);
    end if;
    update bulletin_file set status = 'ready', bytes = _bytes where id = _f.id;
    -- 2026121001: a file added to a bulletin students can already see: they see it as edited.
    update bulletin set edited_at = now(), updated_at = now() where id = _f.bulletin_id and posted_at is not null;
    if not exists (select 1 from bulletin_file x where x.bulletin_id = _f.bulletin_id and x.status = 'uploading') then
      update bulletin set posted_at = now(), updated_at = now() where id = _f.bulletin_id and posted_at is null;
    end if;
  end if;
  _out := jsonb_build_object('file_id', _f.id, 'bulletin', fv_private.bulletin_json(_f.bulletin_id));
  perform fv_idem_store(p_idempotency_key, 'finish_bulletin_file', _out);
  return _out;
end;
$function$;

-- == 4. Edit: the kind too, and a new kind marks the bulletin edited ==
create or replace function public.edit_bulletin(p_bulletin_id uuid, p_patch jsonb, p_idempotency_key uuid default null)
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare
  _cached jsonb;
  _course uuid;
  _o bulletin%rowtype;
  _n bulletin%rowtype;
  _out jsonb;
begin
  if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
  _cached := fv_idem_check(p_idempotency_key, 'edit_bulletin');
  if _cached is not null then return _cached; end if;
  select b.course_id into _course from bulletin b where b.id = p_bulletin_id and fv_owns_course(b.course_id);
  if _course is not null then
    perform pg_advisory_xact_lock(hashtext('fv.bulletin'), hashtext(_course::text));
    select * into _o from bulletin where id = p_bulletin_id for update;
  end if;
  if _o.id is null then
    raise exception 'bulletin not found' using errcode = 'P0002';
  end if;
  _n := fv_private.bulletin_patched(_o, p_patch, exists (select 1 from bulletin_file f where f.bulletin_id = _o.id));
  if (_n.kind, _n.body, _n.link_url, _n.link_title, _n.pinned, _n.pinned_until, _n.assessment_id, _n.reactions_on)
   is distinct from (_o.kind, _o.body, _o.link_url, _o.link_title, _o.pinned, _o.pinned_until, _o.assessment_id, _o.reactions_on) then
    update bulletin
     set kind = _n.kind, body = _n.body, link_url = _n.link_url, link_title = _n.link_title, pinned = _n.pinned, pinned_until = _n.pinned_until,
       assessment_id = _n.assessment_id, reactions_on = _n.reactions_on, updated_at = now(),
       edited_at = case when (_n.kind, _n.body, _n.link_url, _n.link_title) is distinct from (_o.kind, _o.body, _o.link_url, _o.link_title) then now() else edited_at end
    where id = _o.id;
  end if;
  _out := jsonb_build_object('bulletin', fv_private.bulletin_json(_o.id));
  perform fv_idem_store(p_idempotency_key, 'edit_bulletin', _out);
  return _out;
end;
$function$;

-- == 5. A file added to a posted bulletin ==
create or replace function public.add_bulletin_file(p_bulletin_id uuid, p_file jsonb, p_idempotency_key uuid default null)
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare
  _cached jsonb;
  _course uuid;
  _b bulletin%rowtype;
  _f jsonb := case when jsonb_typeof(p_file) = 'object' then p_file else '{}'::jsonb end;
  _pages int;
  _id uuid;
  _out jsonb;
begin
  if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
  _cached := fv_idem_check(p_idempotency_key, 'add_bulletin_file');
  if _cached is not null then return _cached; end if;
  select b.course_id into _course from bulletin b where b.id = p_bulletin_id and fv_owns_course(b.course_id);
  if _course is not null then
    perform pg_advisory_xact_lock(hashtext('fv.bulletin'), hashtext(_course::text));
    perform fv_private.bulletin_drop_expired(_course);
    -- Re-read under the lock.
    select * into _b from bulletin where id = p_bulletin_id for update;
  end if;
  if _b.id is null then
    raise exception 'bulletin not found' using errcode = 'P0002';
  elsif _b.posted_at is null then
    raise exception 'files can be added only to a posted bulletin' using errcode = '22023';
  end if;
  -- Exactly as post_bulletin checks each file.
  if exists (select 1 from jsonb_object_keys(_f) k where k not in ('kind', 'title', 'pages'))
   or coalesce(_f->>'kind', '') not in ('photo', 'pdf') or jsonb_typeof(_f->'pages') is distinct from 'number'
   or jsonb_typeof(coalesce(_f->'title', '""')) not in ('string', 'null')
   or _f->>'pages' !~ (case when _f->>'kind' = 'photo' then '^1$' else '^([1-9]|1[0-9]|20)$' end) then
    raise exception 'a file is { kind: photo or pdf, title, pages }: a photo is 1 page, a PDF 1 to 20' using errcode = '22023';
  end if;
  if char_length(regexp_replace(coalesce(_f->>'title', ''), '^[[:space:]]+|[[:space:]]+$', '', 'g')) > 200 then
    raise exception 'a file''s name can be 200 characters at most' using errcode = '22023';
  end if;
  _pages := (_f->>'pages')::int;
  -- Every file of the bulletin counts, ready or still uploading.
  if _pages + (select coalesce(sum(f.page_count), 0) from bulletin_file f where f.bulletin_id = _b.id) > 20 then
    raise exception 'a bulletin can have 20 pages at most' using errcode = '22023';
  end if;
  if _pages + (select coalesce(sum(f.page_count), 0) from bulletin_file f where f.course_id = _b.course_id) > 2000 then
    raise exception 'a class can hold 2000 bulletin pages at most: delete some bulletins with files first' using errcode = '22023';
  end if;
  insert into bulletin_file (course_id, bulletin_id, kind, title, page_count, position)
  values (_b.course_id, _b.id, _f->>'kind',
      coalesce(nullif(regexp_replace(coalesce(_f->>'title', ''), '^[[:space:]]+|[[:space:]]+$', '', 'g'), ''), case when _f->>'kind' = 'photo' then 'Photo' else 'PDF' end),
      _pages, (select coalesce(max(f.position), 0) + 1 from bulletin_file f where f.bulletin_id = _b.id))
  returning id into _id;
  _out := jsonb_build_object('bulletin', fv_private.bulletin_json(_b.id), 'file_id', _id, 'bucket', 'bulletin-files');
  perform fv_idem_store(p_idempotency_key, 'add_bulletin_file', _out);
  return _out;
end;
$function$;

-- == 6. DELETES one file of a bulletin; its pages are queued for removal by the trigger bulletin_file_removed ==
create or replace function public.remove_bulletin_file(p_bulletin_file_id uuid, p_idempotency_key uuid default null)
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare
  _cached jsonb;
  _course uuid;
  _bid uuid;
  _b bulletin%rowtype;
  _f bulletin_file%rowtype;
  _out jsonb;
begin
  if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
  _cached := fv_idem_check(p_idempotency_key, 'remove_bulletin_file');
  if _cached is not null then return _cached; end if;
  select f.course_id, f.bulletin_id into _course, _bid from bulletin_file f where f.id = p_bulletin_file_id and fv_owns_course(f.course_id);
  if _course is not null then
    perform pg_advisory_xact_lock(hashtext('fv.bulletin'), hashtext(_course::text));
    -- Re-read under the lock: the bulletin first, then the file, as delete_bulletin's cascade takes them.
    select * into _b from bulletin where id = _bid for update;
    select * into _f from bulletin_file where id = p_bulletin_file_id and bulletin_id = _bid for update;
  end if;
  if _f.id is null then
    raise exception 'bulletin file not found' using errcode = 'P0002';
  end if;
  if _b.body = '' and _b.link_url is null
     and not exists (select 1 from bulletin_file x where x.bulletin_id = _b.id and x.id <> _f.id and x.status = 'ready') then
    raise exception 'a bulletin needs words, a link or a file' using errcode = '22023';
  end if;
  perform set_config('fv.bulletin_removal_reason', 'bulletin_file_removed', true);
  delete from bulletin_file where id = _f.id;
  perform set_config('fv.bulletin_removal_reason', '', true);
  if _b.posted_at is not null then
    update bulletin set edited_at = now(), updated_at = now() where id = _b.id;
  elsif not exists (select 1 from bulletin_file x where x.bulletin_id = _b.id and x.status = 'uploading') then
    -- Not yet posted, and nothing left uploading: posted now, as finish_bulletin_file posts it.
    update bulletin set posted_at = now(), updated_at = now() where id = _b.id;
  end if;
  _out := jsonb_build_object('bulletin', fv_private.bulletin_json(_b.id));
  perform fv_idem_store(p_idempotency_key, 'remove_bulletin_file', _out);
  return _out;
end;
$function$;

-- == 7. Who can run the two new ones: a signed-in teacher only ==
revoke all on function public.add_bulletin_file(uuid, jsonb, uuid) from public, anon, authenticated, service_role;
revoke all on function public.remove_bulletin_file(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.add_bulletin_file(uuid, jsonb, uuid) to authenticated;
grant execute on function public.remove_bulletin_file(uuid, uuid) to authenticated;

-- == 8. Everything came out as written ==
do $lastcheck$
declare
    _f record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN check
            ('fv_private.bulletin_patched(bulletin,jsonb,boolean)', '1bcc54d503ed3ce4853ba60bd4ec9e15'),
            ('public.edit_bulletin(uuid,jsonb,uuid)', '82e04926acae75eb5a55d409378e8555'),
            ('public.finish_bulletin_file(uuid,uuid)', '586c687c40a8889fd2d661ee44735fb2'),
            ('fv_private.bulletin_drop_expired(uuid)', 'b259bfbfa5312c4e9a115f89881315ed'),
            ('public.add_bulletin_file(uuid,jsonb,uuid)', '4439dad16ba911b3872f533dd7b91c65'),
            ('public.remove_bulletin_file(uuid,uuid)', 'c2625868c21aebc0d1f1b4f81098e440')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written. Nothing was changed.', _f.fn;
        end if;
    end loop;
    if exists (select 1 from pg_proc p
                where p.pronamespace in ('public'::regnamespace, 'fv_private'::regnamespace) and p.proname ~ 'bulletin'
                  and (has_function_privilege('anon', p.oid, 'execute')
                       or (has_function_privilege('service_role', p.oid, 'execute') and p.proname <> 'show_bulletin_again'))) then
        raise exception 'a visitor, or the service role, can run a bulletin function. Nothing was changed.';
    end if;
    if not has_function_privilege('authenticated', 'public.add_bulletin_file(uuid,jsonb,uuid)', 'execute')
       or not has_function_privilege('authenticated', 'public.remove_bulletin_file(uuid,uuid)', 'execute')
       or not has_function_privilege('authenticated', 'public.edit_bulletin(uuid,jsonb,uuid)', 'execute')
       or not has_function_privilege('authenticated', 'public.finish_bulletin_file(uuid,uuid)', 'execute')
       or has_function_privilege('authenticated', 'fv_private.bulletin_drop_expired(uuid)', 'execute')
       or has_function_privilege('authenticated', 'fv_private.bulletin_patched(bulletin,jsonb,boolean)', 'execute') then
        raise exception 'the grants on the bulletin functions are not as written. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
