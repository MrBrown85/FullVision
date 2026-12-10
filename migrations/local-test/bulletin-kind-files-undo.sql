-- Undo for migrations/2026121001_bulletin_kind_and_files.sql (2026-12-09). Puts the four functions it patched back
-- exactly as live had them before the file (their text below is pg_get_functiondef's, from a database rebuilt from
-- migrations/baseline/, whose md5s live matches) and drops add_bulletin_file and remove_bulletin_file.
-- DELETES NO ROW: a bulletin whose kind was changed keeps its new kind; a file added stays, and one whose upload was
-- never finished stays 'uploading' (students never see it; it counts toward the page limits) until its bulletin is
-- deleted. A file already removed stays removed (its pages are queued). The app's Edit screen then gets "no such
-- function" for an add or a remove, which it must hold as it holds any refused write.
-- One transaction; safe to run twice; on a database without the file it changes nothing. It stops with nothing
-- changed if a function is neither as the file leaves it nor as it was before.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f   record;
    _md5 text;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('fv_private.bulletin_patched(bulletin,jsonb,boolean)', '1bcc54d503ed3ce4853ba60bd4ec9e15', 'c89216a349964fc16d39033a365ccaf6'),
            ('public.edit_bulletin(uuid,jsonb,uuid)', '82e04926acae75eb5a55d409378e8555', '5583fb3f7d1191e57e439870646ba6e7'),
            ('public.finish_bulletin_file(uuid,uuid)', '586c687c40a8889fd2d661ee44735fb2', '5ff81d27ecf035324eaf5782a899d8f9'),
            ('fv_private.bulletin_drop_expired(uuid)', 'b259bfbfa5312c4e9a115f89881315ed', '387a8b7f2cdbdd200903a12664e4f8a4'),
            ('public.add_bulletin_file(uuid,jsonb,uuid)', '4439dad16ba911b3872f533dd7b91c65', 'absent'),
            ('public.remove_bulletin_file(uuid,uuid)', 'c2625868c21aebc0d1f1b4f81098e440', 'absent')
            -- FINGERPRINTS-END
        ) as v(fn, becomes, before)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes and _md5 <> _f.before then
            raise exception '% is neither as 2026121001 leaves it nor as it was before (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
end
$guard$;

-- The four functions as live had them before the file.
CREATE OR REPLACE FUNCTION fv_private.bulletin_patched(p_b bulletin, p_patch jsonb, p_has_files boolean)
 RETURNS bulletin
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    if _k not in ('body', 'link_url', 'link_title', 'pinned', 'pinned_until', 'assessment_id', 'reactions_on') and not (_k = 'kind' and p_b.id is null) then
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

CREATE OR REPLACE FUNCTION public.edit_bulletin(p_bulletin_id uuid, p_patch jsonb, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
  if (_n.body, _n.link_url, _n.link_title, _n.pinned, _n.pinned_until, _n.assessment_id, _n.reactions_on)
   is distinct from (_o.body, _o.link_url, _o.link_title, _o.pinned, _o.pinned_until, _o.assessment_id, _o.reactions_on) then
    update bulletin
     set body = _n.body, link_url = _n.link_url, link_title = _n.link_title, pinned = _n.pinned, pinned_until = _n.pinned_until,
       assessment_id = _n.assessment_id, reactions_on = _n.reactions_on, updated_at = now(),
       edited_at = case when (_n.body, _n.link_url, _n.link_title) is distinct from (_o.body, _o.link_url, _o.link_title) then now() else edited_at end
    where id = _o.id;
  end if;
  _out := jsonb_build_object('bulletin', fv_private.bulletin_json(_o.id));
  perform fv_idem_store(p_idempotency_key, 'edit_bulletin', _out);
  return _out;
end;
$function$;

CREATE OR REPLACE FUNCTION public.finish_bulletin_file(p_bulletin_file_id uuid, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    if not exists (select 1 from bulletin_file x where x.bulletin_id = _f.bulletin_id and x.status = 'uploading') then
      update bulletin set posted_at = now(), updated_at = now() where id = _f.bulletin_id and posted_at is null;
    end if;
  end if;
  _out := jsonb_build_object('file_id', _f.id, 'bulletin', fv_private.bulletin_json(_f.bulletin_id));
  perform fv_idem_store(p_idempotency_key, 'finish_bulletin_file', _out);
  return _out;
end;
$function$;

CREATE OR REPLACE FUNCTION fv_private.bulletin_drop_expired(p_course_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  _n int;
begin
  perform set_config('fv.bulletin_removal_reason', 'bulletin_expired', true);
  perform pg_advisory_xact_lock(hashtext('fv.bulletin'), hashtext(p_course_id::text));
  delete from bulletin b where b.course_id = p_course_id and b.posted_at is null and b.created_at < now() - interval '2 hours';
  get diagnostics _n = row_count;
  perform set_config('fv.bulletin_removal_reason', '', true);
  return _n;
end;
$function$;


drop function if exists public.add_bulletin_file(uuid, jsonb, uuid);
drop function if exists public.remove_bulletin_file(uuid, uuid);

do $lastcheck$
declare
    _f record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo-check
            ('fv_private.bulletin_patched(bulletin,jsonb,boolean)', 'c89216a349964fc16d39033a365ccaf6'),
            ('public.edit_bulletin(uuid,jsonb,uuid)', '5583fb3f7d1191e57e439870646ba6e7'),
            ('public.finish_bulletin_file(uuid,uuid)', '5ff81d27ecf035324eaf5782a899d8f9'),
            ('fv_private.bulletin_drop_expired(uuid)', '387a8b7f2cdbdd200903a12664e4f8a4'),
            ('public.add_bulletin_file(uuid,jsonb,uuid)', 'absent'),
            ('public.remove_bulletin_file(uuid,uuid)', 'absent')
            -- FINGERPRINTS-END
        ) as v(fn, before)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.before then
            raise exception '% did not come back as it was. Nothing was changed.', _f.fn;
        end if;
    end loop;
end
$lastcheck$;

commit;
