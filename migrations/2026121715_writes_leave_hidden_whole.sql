-- 2026121715_writes_leave_hidden_whole.sql: writes that reach a whole class leave a hidden assessment as it is
-- (2026-12-17). Not applied. Sixth of seven (docs/plans/recently-deleted-plan.md, section 2).
--
-- == What broke, and why this file ==
-- A piece in Recently Deleted must come back whole with Restore. Three writes would damage it without naming it,
-- and three more would count it:
--   clear_row_scores (Clear Row) deletes a student's marks on every piece of the class. Its Undo puts back only
--   what the screen had, so a hidden piece's marks would be lost.
--   fv_private.term_rating_lists replaces a report comment's mentions with the list the app sends, which lacks a
--   hidden piece: saving the comment would drop the mention for good.
--   fv_private.bulletin_patched: a bulletin loaded before its piece was deleted is saved with assessment_id null
--   (the piece is no longer among the choices), which would drop its link.
--   delete_category and save_categories refuse while any piece uses the category, hidden ones included.
--   duplicate_assessment would copy a hidden piece.
--
-- == What it changes ==
-- clear_row_scores takes only pieces not hidden. term_rating_lists keeps the mentions of hidden pieces, and of
-- observations linked to them, and its history compares the lists without them. bulletin_patched keeps a link to a
-- hidden piece when a patch sends null, unless the same patch makes the bulletin an announcement. delete_category
-- and save_categories count pieces not hidden (a hidden piece's category is then set to none, as any piece's is).
-- duplicate_assessment refuses a hidden piece (P0002). duplicate_course copies no assessment, so it is unchanged.
--
-- == What it does to existing rows ==
-- Nothing.
--
-- == What applying it accepts ==
-- Nothing changes until 2026121716 hides a piece.
--
-- == The checks it makes first ==
-- PostgreSQL 17; 2026121714 is applied; every function it replaces is live's or this file's; the running role owns
-- them.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, version (17 only), search path. ASCII only.
--
-- == Locks ==
-- None beyond replacing the functions.
--
-- == How to apply ==
-- After 2026121714, as its own migration named writes_leave_hidden_whole. Undo:
-- local-test/recently-deleted-15-undo.sql.
--
-- One transaction: all or nothing. Safe to run twice.

begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

-- == 1. The checks, before anything changes ==
do $guard$
declare
    _f    record;
    _md5  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    -- Relied on, as live has them (or as the file before this one leaves them).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('public.list_course_dibels(uuid)', 'f2bb69be8ce369b86ce6de515b0c986f'),
            ('fv_private.class_lock_first(uuid[])', 'ac10eb85706365f9223de9e38ca212ec')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Each one this file replaces: live's (first run) or this file's (a second run), owned by the role running this.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('fv_private.bulletin_patched(public.bulletin,jsonb,boolean)', '1bcc54d503ed3ce4853ba60bd4ec9e15', 'fv_private.bulletin_patched(public.bulletin,jsonb,boolean)', '1232dab3eabb085f33bfdf5c078e9d41'),
            ('fv_private.term_rating_lists(uuid,jsonb)', '912ad835f768c744fae7d1723b25435d', 'fv_private.term_rating_lists(uuid,jsonb)', 'ac1a8d296308318392e675e9d4eca750'),
            ('public.clear_row_scores(uuid,uuid)', '6cca8cae1c6cd49d34b4878ff14641f6', 'public.clear_row_scores(uuid,uuid)', '3d6b515718937edebaa81b2a4c368e52'),
            ('public.delete_category(uuid)', '69811a77eef7783f0278f16a69ae7388', 'public.delete_category(uuid)', '13a9ab2f0ab4be9e9ea115df876ef202'),
            ('public.duplicate_assessment(uuid,uuid)', '3797369592647effba25aaedaa9f18d6', 'public.duplicate_assessment(uuid,uuid)', 'c5ee954f4f052bfa3dbf7f7877629705'),
            ('public.save_categories(uuid,jsonb,bigint,uuid)', '852d50f3884509ac296ed385ccf6d0ff', 'public.save_categories(uuid,jsonb,bigint,uuid)', 'f40c71f1327b3ff4d27918190adb9110')
            -- FINGERPRINTS-END
        ) as v(before_sig, before_md5, after_sig, after_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.before_sig))) is distinct from _f.before_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.after_sig))) is distinct from _f.after_md5 then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.',
                _f.before_sig, coalesce(md5(pg_get_functiondef(to_regprocedure(_f.before_sig))), 'absent'), _f.before_md5;
        end if;
        if _f.before_sig <> _f.after_sig and to_regprocedure(_f.before_sig) is not null and to_regprocedure(_f.after_sig) is not null then
            raise exception 'both % and % are there. Nothing was changed.', _f.before_sig, _f.after_sig;
        end if;
        if exists (select 1 from pg_proc where oid in (to_regprocedure(_f.before_sig), to_regprocedure(_f.after_sig)) and proowner <> _me) then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.before_sig, current_user;
        end if;
    end loop;
end
$guard$;

-- == 2. The writes ==
CREATE OR REPLACE FUNCTION public.clear_row_scores(p_enrollment_id uuid, p_course_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _n int;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The class before any score or mark row: the one order every writer of marks follows (2026121101).
    perform fv_private.class_lock_first(array[p_course_id]);
    -- 2026121715: a piece in Recently Deleted keeps its marks, to come back whole.

    delete from score
     where enrollment_id = p_enrollment_id
       and assessment_id in (select id from assessment where course_id = p_course_id and deleted_at is null);
    get diagnostics _n = row_count;
    delete from rubric_score
     where enrollment_id = p_enrollment_id
       and assessment_id in (select id from assessment where course_id = p_course_id and deleted_at is null);
    delete from tag_score
     where enrollment_id = p_enrollment_id
       and assessment_id in (select id from assessment where course_id = p_course_id and deleted_at is null);
    return _n;
end; $function$;

CREATE OR REPLACE FUNCTION fv_private.term_rating_lists(p_tr_id uuid, p_payload jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _elem jsonb; _u uuid;
    _old_dim_map jsonb; _new_dim_map jsonb := '{}';
    _sec_id uuid; _rating int;
    _kv record;
begin
    if not fv_owns_term_rating(p_tr_id) then
        raise exception 'term rating not found' using errcode = 'P0002';
    end if;

    if p_payload ? 'dimensions' and jsonb_typeof(p_payload->'dimensions') = 'array' then
        select jsonb_object_agg(section_id::text, rating::text)
          into _old_dim_map
          from term_rating_dimension where term_rating_id = p_tr_id;
        _old_dim_map := coalesce(_old_dim_map, '{}'::jsonb);

        delete from term_rating_dimension where term_rating_id = p_tr_id;

        for _elem in select * from jsonb_array_elements(p_payload->'dimensions') loop
            _sec_id := (_elem->>'section_id')::uuid;
            _rating := (_elem->>'rating')::int;
            if _rating < 1 or _rating > 4 then
                raise exception 'dimension rating must be 1..4' using errcode = '22023';
            end if;
            insert into term_rating_dimension (term_rating_id, section_id, rating)
            values (p_tr_id, _sec_id, _rating);
            _new_dim_map := _new_dim_map || jsonb_build_object(_sec_id::text, _rating::text);
        end loop;

        -- Audit changes/adds/removes
        for _kv in select key as k, value as v from jsonb_each_text(_new_dim_map) loop
            perform fv_private.term_rating_audit_field(p_tr_id,
                'dimension:' || _kv.k,
                _old_dim_map->>_kv.k,
                _kv.v);
        end loop;
        for _kv in select key as k, value as v from jsonb_each_text(_old_dim_map) where not (_new_dim_map ? key) loop
            perform fv_private.term_rating_audit_field(p_tr_id,
                'dimension:' || _kv.k,
                _kv.v, null);
        end loop;
    end if;

    if p_payload ? 'strength_tags' and jsonb_typeof(p_payload->'strength_tags') = 'array' then
        perform fv_private.term_rating_audit_field(p_tr_id, 'strength_tags',
            (select string_agg(tag_id::text, ',' order by tag_id) from term_rating_strength where term_rating_id = p_tr_id),
            (select string_agg((v #>> '{}')::text, ',' order by (v #>> '{}'))
               from jsonb_array_elements(p_payload->'strength_tags') v));
        delete from term_rating_strength where term_rating_id = p_tr_id;
        for _u in select (v #>> '{}')::uuid from jsonb_array_elements(p_payload->'strength_tags') v loop
            insert into term_rating_strength (term_rating_id, tag_id) values (p_tr_id, _u) on conflict do nothing;
        end loop;
    end if;

    if p_payload ? 'growth_tags' and jsonb_typeof(p_payload->'growth_tags') = 'array' then
        perform fv_private.term_rating_audit_field(p_tr_id, 'growth_tags',
            (select string_agg(tag_id::text, ',' order by tag_id) from term_rating_growth_area where term_rating_id = p_tr_id),
            (select string_agg((v #>> '{}')::text, ',' order by (v #>> '{}'))
               from jsonb_array_elements(p_payload->'growth_tags') v));
        delete from term_rating_growth_area where term_rating_id = p_tr_id;
        for _u in select (v #>> '{}')::uuid from jsonb_array_elements(p_payload->'growth_tags') v loop
            insert into term_rating_growth_area (term_rating_id, tag_id) values (p_tr_id, _u) on conflict do nothing;
        end loop;
    end if;

    if p_payload ? 'mention_assessments' and jsonb_typeof(p_payload->'mention_assessments') = 'array' then
        perform fv_private.term_rating_audit_field(p_tr_id, 'mention_assessments',
            (select string_agg(assessment_id::text, ',' order by assessment_id) from term_rating_assessment
              where term_rating_id = p_tr_id and not exists (select 1 from assessment hx where hx.id = term_rating_assessment.assessment_id and hx.deleted_at is not null)),
            (select string_agg((v #>> '{}')::text, ',' order by (v #>> '{}'))
               from jsonb_array_elements(p_payload->'mention_assessments') v));
        -- 2026121715: a mention of a piece in Recently Deleted is kept (the app's list lacks it).
        delete from term_rating_assessment where term_rating_id = p_tr_id and not exists (select 1 from assessment hx where hx.id = term_rating_assessment.assessment_id and hx.deleted_at is not null);
        for _u in select (v #>> '{}')::uuid from jsonb_array_elements(p_payload->'mention_assessments') v loop
            insert into term_rating_assessment (term_rating_id, assessment_id) values (p_tr_id, _u) on conflict do nothing;
        end loop;
    end if;

    if p_payload ? 'mention_observations' and jsonb_typeof(p_payload->'mention_observations') = 'array' then
        perform fv_private.term_rating_audit_field(p_tr_id, 'mention_observations',
            (select string_agg(observation_id::text, ',' order by observation_id) from term_rating_observation
              where term_rating_id = p_tr_id and not exists (select 1 from observation ho join assessment hx on hx.id = ho.assessment_id
                                                            where ho.id = term_rating_observation.observation_id and hx.deleted_at is not null)),
            (select string_agg((v #>> '{}')::text, ',' order by (v #>> '{}'))
               from jsonb_array_elements(p_payload->'mention_observations') v));
        -- 2026121715: and so is one of an observation linked to such a piece.
        delete from term_rating_observation where term_rating_id = p_tr_id and not exists (select 1 from observation ho join assessment hx on hx.id = ho.assessment_id
                                                            where ho.id = term_rating_observation.observation_id and hx.deleted_at is not null);
        for _u in select (v #>> '{}')::uuid from jsonb_array_elements(p_payload->'mention_observations') v loop
            insert into term_rating_observation (term_rating_id, observation_id) values (p_tr_id, _u) on conflict do nothing;
        end loop;
    end if;
end;
$function$;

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
        else
          -- 2026121715: a bulletin loaded before its piece went to Recently Deleted is saved with no piece chosen;
          -- the link is kept, unless the same patch makes it an announcement.
          if _t is null and (_p->>'kind') is distinct from 'announcement'
             and exists (select 1 from assessment x where x.id = p_b.assessment_id and x.deleted_at is not null) then
            null;
          else
            p_b.assessment_id := _t::uuid;
          end if;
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

CREATE OR REPLACE FUNCTION public.delete_category(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _course uuid;
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    select course_id into _course from category where id = p_id;
    if _course is not null
       and exists (select 1 from assessment where category_id = p_id and deleted_at is null)   -- 2026121715
       and exists (select 1 from category where course_id = _course and id <> p_id) then
        raise exception 'category in use: move its assessments to another category first'
            using errcode = 'P0001';
    end if;

    delete from category where id = p_id;
    if not found then
        raise exception 'category not found' using errcode = 'P0002';
    end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_categories(p_course_id uuid, p_categories jsonb, p_if_version bigint DEFAULT NULL::bigint, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS uuid[]
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _row jsonb;
    _id uuid;
    _name text;
    _mode text;
    _ids uuid[] := '{}';
    _keep uuid[];
    _ord int := 0;
    _total numeric;
    _count int;
    _cached jsonb;
    _version bigint;
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    _cached := fv_idem_check(p_idempotency_key, 'save_categories');
    if _cached is not null then
        return array(select jsonb_array_elements_text(_cached->'ids'))::uuid[];
    end if;

    if p_categories is null or jsonb_typeof(p_categories) <> 'array' then
        raise exception 'categories must be an array' using errcode = '22023';
    end if;

    -- The class's one lock for its list: two saves of it run one after the other.
    select categories_version into _version from course
     where id = p_course_id and teacher_id = (select auth.uid()) and deleted_at is null
       for no key update;
    if not found then
        raise exception 'course not found' using errcode = 'P0002';
    end if;
    -- Made over a list that has since changed (on another device): refused, nothing changed.
    if p_if_version is not null and p_if_version <> _version then
        raise exception 'categories changed on another device' using errcode = 'PT409';
    end if;

    select coalesce(sum(coalesce((e->>'weight')::numeric, 0)), 0), count(*)
      into _total, _count
      from jsonb_array_elements(p_categories) e;
    if _count > 0 and _total <> 100 then
        raise exception 'category weights must total 100 (they total %)', _total
            using errcode = '23514';
    end if;

    select coalesce(array_agg((e->>'id')::uuid), '{}')
      into _keep
      from jsonb_array_elements(p_categories) e
     where nullif(e->>'id', '') is not null;

    if _count > 0 and exists (
        select 1 from category c
         where c.course_id = p_course_id
           and not (c.id = any (_keep))
           and exists (select 1 from assessment a where a.category_id = c.id and a.deleted_at is null)   -- 2026121715
    ) then
        raise exception 'category in use: move its assessments to another category first'
            using errcode = 'P0001';
    end if;

    delete from category c where c.course_id = p_course_id and not (c.id = any (_keep));

    for _row in select * from jsonb_array_elements(p_categories) loop
        _name := btrim(coalesce(_row->>'name', ''));
        if _name = '' then
            raise exception 'every category needs a name' using errcode = '22023';
        end if;
        _mode := nullif(_row->>'calc_mode', '');
        if _mode is not null and _mode not in ('points', 'percent') then
            raise exception 'calc_mode must be points or percent' using errcode = '22023';
        end if;
        _id := nullif(_row->>'id', '')::uuid;
        if _id is null then
            insert into category (course_id, name, weight, display_order, calc_mode)
            values (p_course_id, _name, coalesce((_row->>'weight')::numeric, 0), _ord,
                    coalesce(_mode, 'points'))
            returning id into _id;
        else
            update category set
                name = _name,
                weight = coalesce((_row->>'weight')::numeric, 0),
                display_order = _ord,
                calc_mode = coalesce(_mode, calc_mode),
                updated_at = now()
             where id = _id and course_id = p_course_id;
            if not found then
                raise exception 'category not found' using errcode = 'P0002';
            end if;
        end if;
        _ids := _ids || _id;
        _ord := _ord + 1;
    end loop;

    -- Every accepted save raises the version once, whether a row changed or not (the trigger's own statement).
    update course set categories_version = categories_version + 1, categories_version_xact = pg_current_xact_id()
     where id = p_course_id and categories_version_xact is distinct from pg_current_xact_id();

    perform fv_idem_store(p_idempotency_key, 'save_categories', jsonb_build_object('ids', to_jsonb(_ids)));
    return _ids;
end;
$function$;

CREATE OR REPLACE FUNCTION public.duplicate_assessment(p_src_id uuid, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _new_id   uuid;
    _course   uuid;
    _module   uuid;
    _next_pos int;
    _cached   jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    _cached := fv_idem_check(p_idempotency_key, 'duplicate_assessment');
    if _cached is not null then
        return (_cached->>'id')::uuid;
    end if;

    select course_id, module_id into _course, _module
      from assessment
     where id = p_src_id and deleted_at is null;   -- 2026121715: not one in Recently Deleted
    if _course is null then raise exception 'assessment not found' using errcode = 'P0002'; end if;

    select coalesce(max(display_order) + 1, 0) into _next_pos
      from assessment
     where course_id = _course
       and module_id is not distinct from _module;

    insert into assessment (course_id, category_id, title, description, date_assigned, due_date,
                            score_mode, max_points, weight, evidence_type,
                            rubric_id, module_id, collab_mode, collab_config, display_order,
                            core_competency_ids, is_draft, students_see_factored)
    select course_id, category_id, title || ' (copy)', description, date_assigned, due_date,
           score_mode, max_points, weight, evidence_type,
           rubric_id, module_id, collab_mode, collab_config, _next_pos,
           core_competency_ids, is_draft, students_see_factored
      from assessment
     where id = p_src_id
    returning id into _new_id;

    insert into assessment_tag (assessment_id, tag_id)
    select _new_id, tag_id from assessment_tag where assessment_id = p_src_id;

    perform fv_idem_store(p_idempotency_key, 'duplicate_assessment', jsonb_build_object('id', _new_id));
    return _new_id;
end; $function$;

-- == The last check: everything as written ==
do $final$
declare
    _f    record;
    _md5  text;
    _got  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('fv_private.bulletin_patched(public.bulletin,jsonb,boolean)', '1232dab3eabb085f33bfdf5c078e9d41', '', ''),
            ('fv_private.term_rating_lists(uuid,jsonb)', 'ac1a8d296308318392e675e9d4eca750', '', 'authenticated'),
            ('public.clear_row_scores(uuid,uuid)', '3d6b515718937edebaa81b2a4c368e52', '', 'authenticated, service_role'),
            ('public.delete_category(uuid)', '13a9ab2f0ab4be9e9ea115df876ef202', '', 'authenticated, service_role'),
            ('public.duplicate_assessment(uuid,uuid)', 'c5ee954f4f052bfa3dbf7f7877629705', '', 'authenticated, service_role'),
            ('public.save_categories(uuid,jsonb,bigint,uuid)', 'f40c71f1327b3ff4d27918190adb9110', '', 'authenticated, service_role')
            -- FINGERPRINTS-END
        ) as v(fn, becomes, old_sig, may)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        if _f.old_sig <> '' and to_regprocedure(_f.old_sig) is not null then
            _bad := _bad || format('%s is still there', _f.old_sig);
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner
                   -- the edge function's login has its grants on live, and CREATE OR REPLACE keeps them
                   and a.grantee is distinct from to_regrole('fv_student_submit')) x;
        if coalesce(_got, '') is distinct from _f.may then
            _bad := _bad || format('grant: %s may be run by %s, not %s', _f.fn, coalesce(_got, 'its owner only'), _f.may);
        end if;
    end loop;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
