-- The seven undo files of 2026121710 to 16, newest first, one after another. Each is its own transaction.

-- Undo of 2026121716_assessment_recently_deleted.sql. Run it before recently-deleted-15-undo.sql.
-- Puts back the functions as they were before it and drops the four functions it made; it refuses while any piece is in Recently Deleted. Safe without the file and safe twice.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
do $guard$
declare
    _f record;
    _h boolean;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('public.fv_retention_cleanup()', 'ec92c3bfdf6b9c3e4ea8ddd24769b609', 'public.fv_retention_cleanup()', '3f0e09cda9188a90b83293ad1069e331'),
            ('public.delete_assessment(uuid)', '3cfeec6333de8b94e29461282bea4e49', 'public.delete_assessment(uuid,uuid,bigint)', '058c245f2d4b48a1904ef033da39c8ce')
            -- FINGERPRINTS-END
        ) as v(old_sig, old_md5, new_sig, new_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.old_sig))) is distinct from _f.old_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.new_sig))) is distinct from _f.new_md5 then
            raise exception '% is neither as the file left it nor as it was before it. Nothing was changed.', _f.new_sig;
        end if;
    end loop;
    if exists (select 1 from pg_attribute where attrelid = 'public.assessment'::regclass and attname = 'deleted_at' and not attisdropped) then
        execute 'select exists (select 1 from public.assessment where deleted_at is not null)' into _h;
        if _h then
            raise exception 'An assessment is in Recently Deleted: restore or delete it for good first (or use recently-deleted-stop.sql). Nothing was changed.';
        end if;
    end if;
end
$guard$;

-- OLD-FUNCTIONS-BEGIN
CREATE OR REPLACE FUNCTION public.fv_retention_cleanup()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _teachers_purged int;
    _courses_purged int;
    _students_purged int;
    _purge_students uuid[];
    _score_audit_purged int;
    _tr_audit_purged    int;
    _mark_audit_purged  int;
    _take_back_purged   int;
begin
    -- Hard-delete teachers whose soft-delete passed the 30-day grace window.
    -- Cascades: teacher -> student/enrollment/score/observation/term_rating/etc.
    delete from teacher
     where deleted_at is not null
       and deleted_at < now() - interval '30 days';
    get diagnostics _teachers_purged = row_count;

    -- Hard-delete classes whose soft-delete passed the 30-day grace window.
    -- Cascades through enrollment, assessment, observation, etc. Remember
    -- their students first so the ones left with no class go too.
    select coalesce(array_agg(distinct e.student_id), '{}')
      into _purge_students
      from enrollment e
      join course c on c.id = e.course_id
     where c.deleted_at is not null
       and c.deleted_at < now() - interval '30 days';

    delete from course
     where deleted_at is not null
       and deleted_at < now() - interval '30 days';
    get diagnostics _courses_purged = row_count;

    delete from student s
     where s.id = any(_purge_students)
       and not exists (select 1 from enrollment e where e.student_id = s.id);
    get diagnostics _students_purged = row_count;

    -- Audit retention: 2 years.
    delete from score_audit where changed_at < now() - interval '2 years';
    get diagnostics _score_audit_purged = row_count;

    delete from term_rating_audit where changed_at < now() - interval '2 years';
    get diagnostics _tr_audit_purged = row_count;

    delete from mark_audit where changed_at < now() - interval '2 years';
    get diagnostics _mark_audit_purged = row_count;

    delete from grade_return_take_back where created_at < now() - interval '2 years';
    get diagnostics _take_back_purged = row_count;

    return jsonb_build_object(
        'teachers_purged',     _teachers_purged,
        'courses_purged',      _courses_purged,
        'students_purged',     _students_purged,
        'score_audit_purged',  _score_audit_purged,
        'term_rating_audit_purged', _tr_audit_purged,
        'mark_audit_purged',   _mark_audit_purged,
        'take_back_purged',    _take_back_purged,
        'ran_at', now()
    );
end; $function$;

drop function if exists public.delete_assessment(uuid,uuid,bigint);
CREATE OR REPLACE FUNCTION public.delete_assessment(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    -- The piece, then the class, before its scores and marks go with it: the one order every writer of marks follows
    -- (2026121101).
    perform fv_private.delete_lock_first('assessment', p_id);
    delete from assessment where id = p_id;
    if not found then raise exception 'assessment not found' using errcode = 'P0002'; end if;
end; $function$;
revoke all on function public.delete_assessment(uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_assessment(uuid) to authenticated, service_role;

-- OLD-FUNCTIONS-END
drop function if exists public.restore_assessment(uuid,uuid,bigint);
drop function if exists public.delete_assessment_forever(uuid,timestamp with time zone,uuid);
drop function if exists public.list_deleted_assessments(uuid);
notify pgrst, 'reload schema';
commit;

-- Undo of 2026121715_writes_leave_hidden_whole.sql. Run it before recently-deleted-14-undo.sql.
-- Puts back the functions as they were before it. Safe without the file and safe twice.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
do $guard$
declare
    _f record;
    _h boolean;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('fv_private.bulletin_patched(public.bulletin,jsonb,boolean)', '1bcc54d503ed3ce4853ba60bd4ec9e15', 'fv_private.bulletin_patched(public.bulletin,jsonb,boolean)', '1232dab3eabb085f33bfdf5c078e9d41'),
            ('fv_private.term_rating_lists(uuid,jsonb)', '912ad835f768c744fae7d1723b25435d', 'fv_private.term_rating_lists(uuid,jsonb)', 'ac1a8d296308318392e675e9d4eca750'),
            ('public.clear_row_scores(uuid,uuid)', '6cca8cae1c6cd49d34b4878ff14641f6', 'public.clear_row_scores(uuid,uuid)', '3d6b515718937edebaa81b2a4c368e52'),
            ('public.delete_category(uuid)', '69811a77eef7783f0278f16a69ae7388', 'public.delete_category(uuid)', '13a9ab2f0ab4be9e9ea115df876ef202'),
            ('public.duplicate_assessment(uuid,uuid)', '3797369592647effba25aaedaa9f18d6', 'public.duplicate_assessment(uuid,uuid)', 'c5ee954f4f052bfa3dbf7f7877629705'),
            ('public.save_categories(uuid,jsonb,bigint,uuid)', '852d50f3884509ac296ed385ccf6d0ff', 'public.save_categories(uuid,jsonb,bigint,uuid)', 'f40c71f1327b3ff4d27918190adb9110')
            -- FINGERPRINTS-END
        ) as v(old_sig, old_md5, new_sig, new_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.old_sig))) is distinct from _f.old_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.new_sig))) is distinct from _f.new_md5 then
            raise exception '% is neither as the file left it nor as it was before it. Nothing was changed.', _f.new_sig;
        end if;
    end loop;
end
$guard$;

-- OLD-FUNCTIONS-BEGIN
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
            (select string_agg(assessment_id::text, ',' order by assessment_id) from term_rating_assessment where term_rating_id = p_tr_id),
            (select string_agg((v #>> '{}')::text, ',' order by (v #>> '{}'))
               from jsonb_array_elements(p_payload->'mention_assessments') v));
        delete from term_rating_assessment where term_rating_id = p_tr_id;
        for _u in select (v #>> '{}')::uuid from jsonb_array_elements(p_payload->'mention_assessments') v loop
            insert into term_rating_assessment (term_rating_id, assessment_id) values (p_tr_id, _u) on conflict do nothing;
        end loop;
    end if;

    if p_payload ? 'mention_observations' and jsonb_typeof(p_payload->'mention_observations') = 'array' then
        perform fv_private.term_rating_audit_field(p_tr_id, 'mention_observations',
            (select string_agg(observation_id::text, ',' order by observation_id) from term_rating_observation where term_rating_id = p_tr_id),
            (select string_agg((v #>> '{}')::text, ',' order by (v #>> '{}'))
               from jsonb_array_elements(p_payload->'mention_observations') v));
        delete from term_rating_observation where term_rating_id = p_tr_id;
        for _u in select (v #>> '{}')::uuid from jsonb_array_elements(p_payload->'mention_observations') v loop
            insert into term_rating_observation (term_rating_id, observation_id) values (p_tr_id, _u) on conflict do nothing;
        end loop;
    end if;
end;
$function$;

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

    delete from score
     where enrollment_id = p_enrollment_id
       and assessment_id in (select id from assessment where course_id = p_course_id);
    get diagnostics _n = row_count;
    delete from rubric_score
     where enrollment_id = p_enrollment_id
       and assessment_id in (select id from assessment where course_id = p_course_id);
    delete from tag_score
     where enrollment_id = p_enrollment_id
       and assessment_id in (select id from assessment where course_id = p_course_id);
    return _n;
end; $function$;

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
       and exists (select 1 from assessment where category_id = p_id)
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
     where id = p_src_id;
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
           and exists (select 1 from assessment a where a.category_id = c.id)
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

-- OLD-FUNCTIONS-END
commit;

-- Undo of 2026121714_hidden_from_lists.sql. Run it before recently-deleted-13-undo.sql.
-- Puts back the functions as they were before it. Safe without the file and safe twice.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
do $guard$
declare
    _f record;
    _h boolean;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('fv_private.bulletin_json(uuid)', 'a9ff292bcbce828af1020e58a5dae1c1', 'fv_private.bulletin_json(uuid)', 'f492a76455683d0effbca538cf10e21e'),
            ('public._push_class_to_grade(uuid,uuid)', '0c1e0557ecddacc049ca279532205c8e', 'public._push_class_to_grade(uuid,uuid)', '175c0a42c5db58d10c661d2eae7e5f91'),
            ('public.course_draft_count(uuid)', '0b3297d61eac0f02f18c3990f6593222', 'public.course_draft_count(uuid)', '329514fd3eb7030a0aa8d53a37f93fa7'),
            ('public.fv_status_counts(uuid,uuid)', '099ffee42b63f7a6ff8f9aca37402e79', 'public.fv_status_counts(uuid,uuid)', 'a566b1a388fabc857364f3a1b49bab64'),
            ('public.get_submission_writing(uuid)', 'ee84838d33a1add2cc9e61877b63045d', 'public.get_submission_writing(uuid)', '3ea4d44444440dee630e56ec49af459e'),
            ('public.list_assessment_copies(uuid)', '6fdf67f7a6fdfe01e42591ec71094ff1', 'public.list_assessment_copies(uuid)', '7272f5352cbf673364452b6c6e080d61'),
            ('public.list_assessment_markup(uuid)', '5e64579a923a0f0c02791b6428e54d98', 'public.list_assessment_markup(uuid)', '95253251dfffb9ed8c0db905564bcef7'),
            ('public.list_course_dibels(uuid)', '0f6fd1686f081e0c9fee718237976b2e', 'public.list_course_dibels(uuid)', 'f2bb69be8ce369b86ce6de515b0c986f'),
            ('public.list_course_feedback(uuid)', '7fbe6b367a0c28fd4dd2b894f0dc7711', 'public.list_course_feedback(uuid)', '1473dad7710c52d3b978fbd32a4ae6d5'),
            ('public.list_course_grade_returns(uuid)', '83010b945bff592d14c4e6804c58eb5e', 'public.list_course_grade_returns(uuid)', '75c6829731aaadc5501bd8493da73ada'),
            ('public.list_course_recordings(uuid)', 'b2bbd547823379abf464a015060164f9', 'public.list_course_recordings(uuid)', '916b5d2793f2211eb261a2b6bf8370dc'),
            ('public.list_course_resources(uuid)', 'aedc2494e8d6236cc287a0c1afc9b412', 'public.list_course_resources(uuid)', '193ba912bd39f1cd130cd91f0bc643a9'),
            ('public.list_course_submissions(uuid)', 'd1c743247920e9d73b30e2a2e2834aba', 'public.list_course_submissions(uuid)', '53a3b7986ab4ce8f139db07f0fa79ef6'),
            ('public.list_no_school_days(uuid)', 'f3457a0747b2896284dcede6ad0bbe44', 'public.list_no_school_days(uuid)', '4f29b8d2cf7b1bcba3f714f1c53bc239'),
            ('public.list_quiz(uuid)', '4b5a877bdade0126970b90acbfa613d7', 'public.list_quiz(uuid)', 'ea28e7fdf53f360eb2e7ca23ded1156d'),
            ('public.list_quiz_pictures(uuid)', '506b00d5f466cfdf2ce876fc010e9cb8', 'public.list_quiz_pictures(uuid)', '36893ed9bbda6558d029d2cd3125265a'),
            ('public.list_quiz_tries(uuid)', 'cbd3dd99631ef1edce26b9b70dbfc51d', 'public.list_quiz_tries(uuid)', 'edc61804daa56fac476a9af281533687'),
            ('public.list_quiz_written(uuid)', '13cfdf585e9a343d8a6e416481bdc195', 'public.list_quiz_written(uuid)', 'a2ef12edd415cefbeb5d0dabc7fc1f93'),
            ('public.list_team_requests(uuid)', '982b1ce655866ec38a6199c439bbde1a', 'public.list_team_requests(uuid)', 'c95d90fbbe06c18c1a6a955cf301e147')
            -- FINGERPRINTS-END
        ) as v(old_sig, old_md5, new_sig, new_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.old_sig))) is distinct from _f.old_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.new_sig))) is distinct from _f.new_md5 then
            raise exception '% is neither as the file left it nor as it was before it. Nothing was changed.', _f.new_sig;
        end if;
    end loop;
end
$guard$;

-- OLD-FUNCTIONS-BEGIN
CREATE OR REPLACE FUNCTION fv_private.bulletin_json(p_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with a as (select * from fv_private.bulletin_audience((select course_id from bulletin where id = p_id)) where state = 'can_see')
  select jsonb_build_object(
       'id', b.id, 'kind', b.kind, 'body', b.body, 'link_url', b.link_url, 'link_title', b.link_title,
       'pinned', fv_private.bulletin_pinned_now(b.pinned, b.pinned_until, c.timezone), 'pinned_until', b.pinned_until,
       'assessment_id', b.assessment_id, 'reactions_on', b.reactions_on, 'visible', b.posted_at is not null,
       'posted_at', b.posted_at, 'shown_again_at', b.shown_again_at, 'edited_at', b.edited_at,
       'created_at', b.created_at, 'updated_at', b.updated_at, 'idempotency_key', b.idempotency_key,
       'files', coalesce((select jsonb_agg(jsonb_build_object(
              'id', f.id, 'kind', f.kind, 'title', f.title, 'page_count', f.page_count, 'bytes', f.bytes,
              'status', f.status, 'position', f.position, 'created_at', f.created_at,
              'paths', (select jsonb_agg(fv_private.bulletin_file_path(f.course_id, f.id, n) order by n) from generate_series(1, f.page_count) n))
             || case when f.status = 'uploading' then jsonb_build_object('finish_by', f.created_at + interval '2 hours') else '{}'::jsonb end
             order by f.position, f.id)
          from bulletin_file f where f.bulletin_id = b.id), '[]'::jsonb),
       'seen', (select count(*) from bulletin_seen s join a on a.enrollment_id = s.enrollment_id where s.bulletin_id = b.id),
       'can_see', (select count(*) from a),
       'reactions', (select jsonb_build_object('got_it', count(*) filter (where r.word = 'got_it'),
                           'done', count(*) filter (where r.word = 'done'),
                           'question', count(*) filter (where r.word = 'question'))
               from bulletin_reaction r join a on a.enrollment_id = r.enrollment_id where r.bulletin_id = b.id))
   from bulletin b join course c on c.id = b.course_id
  where b.id = p_id;
$function$;

CREATE OR REPLACE FUNCTION public._push_class_to_grade(p_course_id uuid, p_assessment_id uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    with
    crs as (select c.id from course c
             where c.id = p_course_id and c.deleted_at is null and c.student_page_enabled and c.send_work),
    -- The class list (getStudents: withdrawn students are not on it).
    enr as (select e.id from enrollment e join crs on crs.id = e.course_id where e.withdrawn_at is null),
    -- Every piece but a DIBELS benchmark, Drafts included (a revision on one still counts).
    asm as (select a.id, a.is_draft, a.students_send, a.group_work, a.score_mode, a.collab_mode,
                   case when jsonb_typeof(a.collab_config) = 'object' then a.collab_config else '{}'::jsonb end as cfg
              from assessment a join crs on crs.id = a.course_id
             where a.score_mode <> 'dibels' and (p_assessment_id is null or a.id = p_assessment_id)),
    stat as (select s.enrollment_id as eid, s.assessment_id as aid, s.status
               from score s join enr on enr.id = s.enrollment_id join asm on asm.id = s.assessment_id),
    -- Work handed in: a student's own (getStudentSubmission).
    sent as (select distinct s.assessment_id as aid, s.enrollment_id as eid
               from submission s join asm on asm.id = s.assessment_id join enr on enr.id = s.enrollment_id
              where s.state = 'sent'),
    -- 1. A revision: the newest request, as the server reads it, when open, sent or grading and not Missing or Excused.
    rev as (select distinct on (r.assessment_id, r.enrollment_id) r.assessment_id as aid, r.enrollment_id as eid, r.id
              from revision_request r join asm on asm.id = r.assessment_id join enr on enr.id = r.enrollment_id
             order by r.assessment_id, r.enrollment_id, r.created_at desc, r.id desc),
    revopen as (select rev.aid, rev.eid, x.state
                  from rev
                  cross join lateral (select public._revision_state(rev.id)->>'state' as state) x
                  left join stat on stat.aid = rev.aid and stat.eid = rev.eid
                 where x.state in ('open', 'sent', 'grading')
                   and coalesce(stat.status, '') not in ('NS', 'EXC')),
    -- The pairs or groups of a piece done in pairs or groups (getCollabGroupOf, groupGradingUnits): each list,
    -- in order, with its members in order (duplicates kept, as the app keeps them).
    lists as (select a.id as aid, l.ord, l.list
                from asm a
               cross join lateral jsonb_array_elements(
                         case when jsonb_typeof(a.cfg->(case a.collab_mode when 'pairs' then 'pairs' else 'groups' end)) = 'array'
                              then a.cfg->(case a.collab_mode when 'pairs' then 'pairs' else 'groups' end)
                              else '[]'::jsonb end) with ordinality as l(list, ord)
               where a.collab_mode in ('pairs', 'groups')),
    members as (select lists.aid, lists.ord, m.item #>> '{}' as member
                  from lists
                 cross join lateral jsonb_array_elements(case when jsonb_typeof(lists.list) = 'array' then lists.list else '[]'::jsonb end)
                       as m(item)
                 -- an id is matched exactly, as indexOf matches it
                 where jsonb_typeof(m.item) = 'string'),
    -- 6. One per Group: the first list naming the student, its members on the class list, two or more.
    firstlist as (select distinct on (mb.aid, enr.id) mb.aid, enr.id as eid, mb.ord
                    from members mb
                    join asm on asm.id = mb.aid and asm.group_work = 'group'
                    join enr on enr.id::text = mb.member
                   order by mb.aid, enr.id, mb.ord),
    grp as (select f.aid, f.eid,
                   (select count(*) from members mb join enr on enr.id::text = mb.member
                     where mb.aid = f.aid and mb.ord = f.ord) as n,
                   exists (select 1 from members mb join enr on enr.id::text = mb.member
                            join sent on sent.aid = mb.aid and sent.eid = enr.id
                           where mb.aid = f.aid and mb.ord = f.ord) as work_in
              from firstlist f),
    -- Steps 2 to 6 for each student with work in, their own or their group's.
    cand as (select aid, eid from sent
             union
             select aid, eid from grp where n >= 2 and work_in),
    norm as (select c.aid, c.eid
               from cand c
               join asm a on a.id = c.aid
               left join stat on stat.aid = c.aid and stat.eid = c.eid
              where not exists (select 1 from revopen r where r.aid = c.aid and r.eid = c.eid)
                and not coalesce((select g.is_draft from grade_return g
                                   where g.enrollment_id = c.eid and g.assessment_id = c.aid), false)
                and not a.is_draft and a.students_send <> 'nothing'
                and not public._push_cell_graded(c.eid, c.aid, p_course_id, a.score_mode)
                and (exists (select 1 from sent where sent.aid = c.aid and sent.eid = c.eid)
                     or coalesce(stat.status, '') not in ('NS', 'EXC'))),
    tograde as (select aid, eid from norm
                union
                select aid, eid from revopen where state = 'sent'),
    -- Counting: a pair or group graded together once (groupGradingUnits over the whole class list).
    rmembers as (select mb.aid, mb.ord, mb.member, enr.id as eid,
                        coalesce(jsonb_typeof(a.cfg->'gradedSeparately') = 'array'
                                 and (a.cfg->'gradedSeparately') @> jsonb_build_array(mb.member), false) as separate
                   from members mb
                   join enr on enr.id::text = mb.member
                   join asm a on a.id = mb.aid),
    -- listed: the piece's pairs or groups list is not empty (groupGradingUnits is not null).
    piece as (select a.id as aid, exists (select 1 from lists l where l.aid = a.id) as listed
                from asm a)
    select coalesce(sum(
               case when not p.listed then (select count(*) from tograde t where t.aid = p.aid)
                    else
                        -- each pair or group with a linked member To Grade
                        (select count(*) from (select distinct rm.ord from rmembers rm
                                                where rm.aid = p.aid and not rm.separate
                                                  and exists (select 1 from tograde t where t.aid = rm.aid and t.eid = rm.eid)) x)
                        -- each member Graded Separately who is To Grade, once for each list naming them
                      + (select count(*) from rmembers rm
                          where rm.aid = p.aid and rm.separate
                            and exists (select 1 from tograde t where t.aid = rm.aid and t.eid = rm.eid))
                        -- each student To Grade in no pair or group
                      + (select count(*) from tograde t
                          where t.aid = p.aid and not exists (select 1 from rmembers rm where rm.aid = t.aid and rm.eid = t.eid))
               end), 0)::int
      from piece p;
$function$;

CREATE OR REPLACE FUNCTION public.course_draft_count(p_course_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    select count(*)::int
      from grade_return g
      join enrollment e on e.id = g.enrollment_id
      join assessment a on a.id = g.assessment_id
     where e.course_id = p_course_id and (g.is_draft or g.taken_back_at is not null)
       -- a DIBELS benchmark is not a grade that is returned (2026110905)
       and a.score_mode <> 'dibels';
$function$;

CREATE OR REPLACE FUNCTION public.fv_status_counts(p_enrollment_id uuid, p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
    graded int := 0;
    ns_cnt int := 0;
    excused int := 0;
    late_cnt int := 0;
    not_yet_graded int := 0;
    a record;
    s score%rowtype;
begin
    for a in select id from assessment where course_id = p_course_id loop
        select * into s from score
          where enrollment_id = p_enrollment_id and assessment_id = a.id;
        if not found then
            not_yet_graded := not_yet_graded + 1;
        elsif s.status = 'NS' then
            ns_cnt := ns_cnt + 1;
        elsif s.status = 'EXC' then
            excused := excused + 1;
        elsif s.status = 'LATE' then
            late_cnt := late_cnt + 1;
            if s.value is not null then graded := graded + 1;
            else not_yet_graded := not_yet_graded + 1; end if;
        elsif s.value is not null then
            graded := graded + 1;
        else
            not_yet_graded := not_yet_graded + 1;
        end if;
    end loop;
    return jsonb_build_object(
        'graded', graded, 'ns', ns_cnt, 'excused', excused,
        'late', late_cnt, 'not_yet_graded', not_yet_graded
    );
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_submission_writing(p_submission_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- The writing handed in with a submission of the teacher's class, with the teacher's working comments.
-- P0002 for anything else: never there, a draft, unfinished, deleted, another teacher's.
declare
    _r jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    select jsonb_build_object(
               'submission_id', s.id, 'assessment_id', s.assessment_id, 'enrollment_id', s.enrollment_id,
               'version', s.version, 'sent_at', s.sent_at, 'body', w.body, 'chars', w.chars,
               'comments', coalesce(c.working->'comments', '[]'::jsonb), 'rev', coalesce(c.working_rev, 0),
               'given_rev', c.given_rev,
               -- 2026113001: the Word file it came from, when one is kept
               'original_bytes', (select o.bytes from submission_original o where o.submission_id = s.id and o.status = 'ready'),
               'waiting', c.given_rev is distinct from c.working_rev
                          and not (c.given is null and jsonb_array_length(coalesce(c.working->'comments', '[]'::jsonb)) = 0)
                          and a.students_see_markup)
      into _r
      from submission s
      join submission_writing w on w.submission_id = s.id
      join assessment a on a.id = s.assessment_id
      left join writing_comments c on c.submission_id = s.id
     where s.id = p_submission_id and s.state = 'sent' and fv_owns_course(s.course_id);
    if _r is null then
        raise exception 'writing not found' using errcode = 'P0002';
    end if;
    return _r;
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_assessment_copies(p_copy_group uuid)
 RETURNS TABLE(assessment_id uuid, course_id uuid, course_name text, title text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    select a.id, a.course_id, c.name, a.title
      from assessment a
      join course c on c.id = a.course_id
     where p_copy_group is not null
       and a.copy_group = p_copy_group
       and c.teacher_id = (select auth.uid())
       and c.deleted_at is null
       and not c.is_archived
     order by c.display_order, c.name;
$function$;

CREATE OR REPLACE FUNCTION public.list_assessment_markup(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id) then
        raise exception 'assessment not found' using errcode = 'P0002';
    end if;
    return coalesce((
        select jsonb_agg(jsonb_build_object(
                   'file_id', m.file_id, 'enrollment_id', m.enrollment_id, 'rev', m.working_rev, 'marks', m.working,
                   'saved_at', m.working_at, 'given', m.given, 'given_rev', m.given_rev, 'given_at', m.given_at,
                   'waiting', m.given_rev is distinct from m.working_rev
                              and not (m.given is null and jsonb_array_length(coalesce(m.working->'marks', '[]'::jsonb)) = 0)
                              and a.students_see_markup) order by m.enrollment_id, m.file_id)
          from markup m join assessment a on a.id = m.assessment_id
         where m.assessment_id = p_assessment_id), '[]'::jsonb);
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_course_dibels(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'enrollment_id', d.enrollment_id,
           'assessment_id', d.assessment_id,
           'period', d.period,
           'orf_wrc', d.orf_wrc,
           'orf_errors', d.orf_errors,
           'maze_correct', d.maze_correct,
           'maze_incorrect', d.maze_incorrect
         ) order by d.assessment_id, d.enrollment_id, d.period), '[]'::jsonb)
    from dibels_score d
    join enrollment e on e.id = d.enrollment_id
   where e.course_id = p_course_id;
$function$;

CREATE OR REPLACE FUNCTION public.list_course_feedback(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_course(p_course_id) then
        raise exception 'course not found' using errcode = 'P0002';
    end if;
    return jsonb_build_object(
        'course', (select jsonb_build_object('reflect_on_feedback', c.reflect_on_feedback, 'show_my_learning', c.show_my_learning)
                     from course c where c.id = p_course_id),
        'markup', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'file_id', m.file_id, 'assessment_id', m.assessment_id, 'enrollment_id', m.enrollment_id,
                       'rev', m.working_rev, 'given_rev', m.given_rev, 'given_at', m.given_at,
                       'waiting', m.given_rev is distinct from m.working_rev
                                  and not (m.given is null and jsonb_array_length(coalesce(m.working->'marks', '[]'::jsonb)) = 0)
                                  and a.students_see_markup) order by m.assessment_id, m.enrollment_id, m.file_id)
              from markup m join assessment a on a.id = m.assessment_id where m.course_id = p_course_id), '[]'::jsonb),
        'revisions', coalesce((
            select jsonb_agg(_revision_json(r.id) order by r.created_at, r.id)
              from revision_request r where r.course_id = p_course_id), '[]'::jsonb),
        'reflections', coalesce((
            select jsonb_agg(_reflection_json(f.id) order by f.sent_at, f.id)
              from feedback_reflection f join course c on c.id = f.course_id
             where f.course_id = p_course_id and c.reflect_on_feedback), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_course_grade_returns(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
    select coalesce(jsonb_object_agg(x.assessment_id::text, x.students), '{}'::jsonb)
      from (select g.assessment_id,
                   jsonb_object_agg(g.enrollment_id::text, jsonb_strip_nulls(jsonb_build_object(
                       'is_draft', g.is_draft, 'returned_at', g.returned_at, 'updated_at', g.updated_at,
                       -- 2026121701: taken back and not returned since: To Return, grade or no grade
                       'taken_back_at', g.taken_back_at,
                       'returned_copy', g.returned_copy, 'previous_copy', g.previous_copy,
                       -- E3: the Note for the Report the returned grade went out with, while a
                       -- regrade of it is open (sent only then; held_note null is an empty note)
                       'held_note_at', case when g.is_draft and g.returned_at is not null and g.held_note_at = g.returned_at
                                            then g.held_note_at end,
                       'held_note', case when g.is_draft and g.returned_at is not null and g.held_note_at = g.returned_at
                                         then g.held_note end))) as students
              from grade_return g
              join enrollment e on e.id = g.enrollment_id
              join assessment a on a.id = g.assessment_id
             where e.course_id = p_course_id
               -- a row with nothing to say (a grade cleared, a save in flight) is left out.
               -- seen_at is the student's own and is not sent to the teacher, and a DIBELS
               -- benchmark is not a grade that is returned (2026110905).
               and (g.is_draft or g.returned_at is not null or g.taken_back_at is not null)
               and a.score_mode <> 'dibels'
             group by g.assessment_id) x;
$function$;

CREATE OR REPLACE FUNCTION public.list_course_recordings(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- Every recording and link sent in the class, for its teacher (2026120102): the parts as they were sent, each
-- with its file's name (read through the bucket's policy) and whether the file is still kept; the students' and
-- the teacher's transcripts; the comments at a moment; and each piece's recording settings.
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_course(p_course_id) then
        raise exception 'course not found' using errcode = 'P0002';
    end if;
    return jsonb_build_object(
        'bucket', 'student-audio',
        'settings', coalesce((
            select jsonb_agg(jsonb_build_object('assessment_id', a.id, 'takes_recording', a.takes_recording,
                                                'recording_minutes', a.recording_minutes, 'recording_minutes_per', a.recording_minutes_per,
                                                'takes_link', a.takes_link, 'self_groups', a.self_groups, 'self_group_max', a.self_group_max)
                             order by a.id)
              from assessment a
             where a.course_id = p_course_id
               and (a.takes_recording or a.takes_link or a.recording_minutes is not null or a.self_groups <> 'no'
                    or a.self_group_max is not null or a.recording_minutes_per <> 'all')), '[]'::jsonb),
        'recordings', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'submission_id', s.id, 'assessment_id', s.assessment_id, 'enrollment_id', s.enrollment_id,
                       'sent_by', r.sent_by, 'sent_at', r.sent_at, 'is_late', r.is_late, 'ms', r.ms, 'version', s.version,
                       -- Sent Again: the first sending's snapshot, from the revision request that asked for this one
                       'first', case when s.version > 1 then (
                           select jsonb_build_object('submission_id', fr.submission_id, 'sent_at', fr.sent_at, 'ms', fr.ms,
                                                     'parts', (select jsonb_agg(x || jsonb_build_object('path', p.path, 'kept', p.id is not null)
                                                                                order by n)
                                                                 from jsonb_array_elements(fr.parts) with ordinality as t(x, n)
                                                                 left join recording_part p on p.id = (x->>'id')::uuid and p.status = 'ready'))
                             from revision_request q join submission_recording fr on fr.submission_id = q.first_submission_id
                            where q.assessment_id = s.assessment_id and q.enrollment_id = s.enrollment_id and q.state <> 'cancelled'
                            order by q.created_at desc, q.id limit 1) end,
                       'parts', (select jsonb_agg(x || jsonb_build_object('path', p.path, 'peaks', coalesce(p.peaks, '[]'::jsonb),
                                                                          'at', p.created_at, 'kept', p.id is not null)
                                                  order by n)
                                   from jsonb_array_elements(r.parts) with ordinality as t(x, n)
                                   left join recording_part p on p.id = (x->>'id')::uuid and p.status = 'ready'),
                       'transcript', case when r.transcript is not null then r.transcript || jsonb_build_object('by', 'students') end,
                       'teacher_transcript', (select t.transcript || jsonb_build_object('by', 'teacher', 'updated_at', t.updated_at)
                                                from recording_transcript t where t.submission_id = s.id),
                       'comments', coalesce((select c.comments from recording_comments c where c.submission_id = s.id), '[]'::jsonb),
                       'comments_rev', coalesce((select c.rev from recording_comments c where c.submission_id = s.id), 0))
                     order by r.sent_at, s.id)
              from submission s join submission_recording r on r.submission_id = s.id
             where s.course_id = p_course_id and s.state = 'sent'), '[]'::jsonb),
        'links', coalesce((
            select jsonb_agg(jsonb_build_object('submission_id', s.id, 'assessment_id', s.assessment_id, 'enrollment_id', s.enrollment_id,
                                                'sent_by', l.sent_by, 'url', l.url, 'at', l.added_at)
                             order by l.added_at, s.id)
              from submission s join submission_link l on l.submission_id = s.id
             where s.course_id = p_course_id and s.state = 'sent'), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_course_resources(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_course(p_course_id) then
        raise exception 'course not found' using errcode = 'P0002';
    end if;
    return coalesce((
        select jsonb_agg(_assessment_resource_json(r.id) order by r.assessment_id, r.position, r.created_at, r.id)
          from assessment_resource r
         where r.course_id = p_course_id
           and not (r.status = 'uploading' and r.created_at < now() - _work_hold())), '[]'::jsonb);
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_course_submissions(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_course(p_course_id) then
        raise exception 'course not found' using errcode = 'P0002';
    end if;
    return jsonb_build_object(
        'bucket', _work_bucket(),
        -- 2026120205: this server keeps the five kinds of work (takes_photos, takes_writing); the app asks before
        -- it sends one, and a class with no piece has no row to show it
        'work_kinds', true,
        'course', (select jsonb_build_object('send_work', c.send_work, 'keep_photos_until', c.keep_photos_until)
                     from course c where c.id = p_course_id),
        'assessments', coalesce((
            select jsonb_agg(_assessment_work_json(a.id) order by a.id)
              from assessment a where a.course_id = p_course_id), '[]'::jsonb),
        -- handed in: never one with a page missing
        'submissions', coalesce((
            select jsonb_agg(_submission_json(s.id) - 'intent' - 'target_id' order by s.sent_at, s.id)
              from submission s where s.course_id = p_course_id and s.state = 'sent'), '[]'::jsonb),
        -- the teacher's own uploads that are not finished and still hold their place
        'uploads', coalesce((
            select jsonb_agg(_submission_json(s.id) || jsonb_build_object('finish_by', s.created_at + _work_hold()) order by s.created_at, s.id)
              from submission s
             where s.course_id = p_course_id and s.state = 'sending' and s.sent_by = 'teacher'
               and s.created_at >= now() - _work_hold()), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_no_school_days(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    -- A day School Is On again (is_off false) is left out. Row security gives another teacher nothing.
    select coalesce(jsonb_object_agg(to_char(d.day, 'YYYY-MM-DD'), d.moves), '{}'::jsonb)
      from no_school_day d
     where d.course_id = p_course_id and d.is_off;
$function$;

CREATE OR REPLACE FUNCTION public.list_quiz(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;
    return fv_private.quiz_json(p_assessment_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_quiz_pictures(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id) then
        raise exception 'quiz not found' using errcode = 'P0002';
    end if;
    return jsonb_build_object('pictures', coalesce(
        (select jsonb_agg(_quiz_picture_json(p.id) order by p.created_at, p.id)
           from quiz_picture p where p.assessment_id = p_assessment_id), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_quiz_tries(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;
    -- Sent tries only. Of an unsent try, two booleans and nothing else.
    return jsonb_build_object('students', coalesce((
        select jsonb_agg(jsonb_build_object(
                   'enrollment_id', e.id,
                   'sent', (select count(*) from quiz_attempt t where t.assessment_id = x.id and t.enrollment_id = e.id and t.sent_at is not null),
                   'in_progress', exists (select 1 from quiz_attempt t where t.assessment_id = x.id and t.enrollment_id = e.id
                                             and t.sent_at is null and t.started_at is not null),
                   'reopened', exists (select 1 from quiz_attempt t where t.assessment_id = x.id and t.enrollment_id = e.id
                                          and t.sent_at is null and t.reopened_at is not null),
                   'tries', coalesce((
                       select jsonb_agg(jsonb_build_object(
                                  'attempt_id', t.id, 'try', t.try, 'started_at', t.started_at, 'sent_at', t.sent_at,
                                  'reopened_at', t.reopened_at, 'question_order', t.question_order,
                                  'marked', t.marked, 'marked_at', t.marked_at,
                                  'answers', coalesce((
                                      select jsonb_agg(jsonb_build_object('question_id', a.question_id, 'answer', a.answer, 'saved_at', a.saved_at,
                                                                          'given_points', a.given_points, 'given_level', a.given_level, 'note', a.note,
                                                                          -- 2026120901: given before a change made while the try was open.
                                                                          'before_change', coalesce(t.changed_at_send ? a.question_id::text, false)) order by a.question_id)
                                        from quiz_answer a where a.attempt_id = t.id), '[]'::jsonb),
                                  -- 2026120501: the teacher's word on each answer (quiz_review).
                                  'reviews', coalesce((
                                      select jsonb_agg(jsonb_build_object('question_id', v.question_id, 'reason', v.reason, 'points', v.points,
                                                                          'note', v.note, 'note_only_me', v.note_only_me,
                                                                          'updated_at', v.updated_at) order by v.question_id)
                                        from quiz_review v where v.attempt_id = t.id), '[]'::jsonb),
                                  -- 2026120802: the student's fixes of this try's answers (quiz_fix).
                                  'fixes', coalesce((
                                      select jsonb_agg(jsonb_build_object('question_id', f.question_id, 'answer', f.answer, 'why', f.why,
                                                                          'sent_at', f.sent_at) order by f.question_id)
                                        from quiz_fix f where f.attempt_id = t.id), '[]'::jsonb))
                              order by t.try)
                         from quiz_attempt t
                        where t.assessment_id = x.id and t.enrollment_id = e.id and t.sent_at is not null), '[]'::jsonb))
               order by e.roster_position, e.id)
          from assessment x
          join quiz z on z.assessment_id = x.id
          join enrollment e on e.course_id = x.course_id
         where x.id = p_assessment_id and e.withdrawn_at is null), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_quiz_written(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    -- A cell undone (mark null) is left out. Row security gives another teacher nothing.
    select coalesce(jsonb_object_agg(w.enrollment_id::text || '|' || w.target, w.mark), '{}'::jsonb)
      from quiz_written_mark w
     where w.assessment_id = p_assessment_id and w.mark is not null;
$function$;

CREATE OR REPLACE FUNCTION public.list_team_requests(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- The groups students made that stand in a class (asking or OK'd), by piece: who is in each, who removed whom, and
-- what its members have handed in or started so far (pages; writing). The class's teacher only. Reads only.
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_course(p_course_id) then raise exception 'course not found' using errcode = 'P0002'; end if;
    return jsonb_build_object('teams', coalesce((
        select jsonb_agg(jsonb_build_object(
                   'id', t.id, 'assessment_id', t.assessment_id, 'code', t.code, 'state', t.state,
                   'started_by', t.started_by, 'asked_at', t.asked_at, 'answered_at', t.answered_at,
                   'members', (select coalesce(jsonb_agg(jsonb_build_object('enrollment_id', m.enrollment_id, 'joined_at', m.joined_at)
                                                         order by m.joined_at, m.id), '[]'::jsonb)
                                 from assessment_team_member m join enrollment e on e.id = m.enrollment_id
                                where m.team_id = t.id and m.left_at is null and e.withdrawn_at is null),
                   'removed', (select coalesce(jsonb_agg(jsonb_build_object('enrollment_id', m.enrollment_id, 'by', m.removed_by, 'at', m.left_at)
                                                         order by m.left_at, m.id), '[]'::jsonb)
                                 from assessment_team_member m where m.team_id = t.id and m.left_why = 'removed'),
                   'added', jsonb_build_object(
                       'photos', (select count(*) from submission s join submission_file f on f.submission_id = s.id
                                   join assessment_team_member m on m.enrollment_id = s.enrollment_id
                                  where m.team_id = t.id and m.left_at is null and s.assessment_id = t.assessment_id
                                    and s.state = 'sent'),
                       'writing', exists (select 1 from submission s join submission_writing w on w.submission_id = s.id
                                   join assessment_team_member m on m.enrollment_id = s.enrollment_id
                                  where m.team_id = t.id and m.left_at is null and s.assessment_id = t.assessment_id
                                    and s.state = 'sent')))
               order by t.asked_at, t.id)
          from assessment_team t
         where t.course_id = p_course_id and t.state in ('asking', 'ok')), '[]'::jsonb));
end;
$function$;

-- OLD-FUNCTIONS-END
commit;

-- Undo of 2026121713_hidden_from_class_reads.sql. Run it before recently-deleted-12-undo.sql.
-- Puts back the functions as they were before it. Safe without the file and safe twice.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
do $guard$
declare
    _f record;
    _h boolean;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('public.get_assessment_detail(uuid)', '55d1f49f14d78a713eebadfd20417afa', 'public.get_assessment_detail(uuid)', 'c5c028282091a85a98a8008adb062816'),
            ('public.get_learning_map(uuid)', '151c16b70a6f7e70a87985463c62123d', 'public.get_learning_map(uuid)', '7b493867abad66b872aa2c3359b3fcb0'),
            ('public.get_observations(uuid,jsonb,integer,integer)', '184fc8e045969e593ea641901bf2f0c3', 'public.get_observations(uuid,jsonb,integer,integer)', 'd22103887511ce704ee2909610f5482b'),
            ('public.get_student_profile(uuid)', '32fdc89e09de01707c290d60ee3fed64', 'public.get_student_profile(uuid)', '8fe8fb394beb06dd4db28c31882c9b25'),
            ('public.get_withdrawn_student_records(uuid)', 'f0fcd70ecf38d2fdfd8dae40c60cdabf', 'public.get_withdrawn_student_records(uuid)', '600dae121a76247d0cd3f4b5998677f2'),
            ('public.list_course_student_profiles(uuid)', '382e0819ec46b04a2d431b7e00bcb609', 'public.list_course_student_profiles(uuid)', '6a1b6ce01283970193de7d4190f89b6a')
            -- FINGERPRINTS-END
        ) as v(old_sig, old_md5, new_sig, new_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.old_sig))) is distinct from _f.old_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.new_sig))) is distinct from _f.new_md5 then
            raise exception '% is neither as the file left it nor as it was before it. Nothing was changed.', _f.new_sig;
        end if;
    end loop;
end
$guard$;

-- OLD-FUNCTIONS-BEGIN
CREATE OR REPLACE FUNCTION public.get_assessment_detail(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
    _a assessment%rowtype;
    _course course%rowtype;
    _category category%rowtype;  _has_cat bool := false;
    _module module%rowtype;      _has_mod bool := false;
    _rubric rubric%rowtype;      _has_rub bool := false;
    _criteria jsonb;
    _crit_tags jsonb;
    _linked_tags jsonb;
    _cells jsonb;
begin
    select * into _a from assessment where id = p_assessment_id;
    if not found then
        raise exception 'assessment not found or not owned';
    end if;
    select * into _course from course where id = _a.course_id;

    if _a.category_id is not null then
        select * into _category from category where id = _a.category_id;
        _has_cat := found;
    end if;
    if _a.module_id is not null then
        select * into _module from module where id = _a.module_id;
        _has_mod := found;
    end if;
    if _a.rubric_id is not null then
        select * into _rubric from rubric where id = _a.rubric_id;
        _has_rub := found;

        select coalesce(jsonb_agg(to_jsonb(c) order by c.display_order, c.name), '[]'::jsonb)
          into _criteria
          from criterion c where c.rubric_id = _a.rubric_id;

        select coalesce(jsonb_agg(jsonb_build_object(
                 'criterion_id', ct.criterion_id,
                 'tag_id',       ct.tag_id,
                 'tag_code',     t.code,
                 'tag_label',    t.label,
                 'section_id',   t.section_id
               )), '[]'::jsonb)
          into _crit_tags
          from criterion_tag ct
          join criterion c on c.id = ct.criterion_id
          join tag t on t.id = ct.tag_id
         where c.rubric_id = _a.rubric_id;
    else
        _criteria := '[]'::jsonb;
        _crit_tags := '[]'::jsonb;
    end if;

    -- Linked tags (via assessment_tag).
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', t.id, 'code', t.code, 'label', t.label,
             'i_can_text', t.i_can_text, 'section_id', t.section_id
           ) order by t.display_order, t.label), '[]'::jsonb)
      into _linked_tags
      from assessment_tag at
      join tag t on t.id = at.tag_id
     where at.assessment_id = p_assessment_id;

    -- Per-cell state for every active enrollment.
    with enrs as (
      select e.id as enrollment_id, e.student_id, e.roster_position, e.is_flagged,
             s.first_name, s.last_name, s.preferred_name
        from enrollment e join student s on s.id = e.student_id
       where e.course_id = _a.course_id and e.withdrawn_at is null
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'enrollment_id',   enrs.enrollment_id,
             'student_id',      enrs.student_id,
             'first_name',      enrs.first_name,
             'last_name',       enrs.last_name,
             'preferred_name',  enrs.preferred_name,
             'roster_position', enrs.roster_position,
             'is_flagged',      enrs.is_flagged,
             'score', (
                select to_jsonb(s) from score s
                 where s.enrollment_id = enrs.enrollment_id
                   and s.assessment_id = p_assessment_id
             ),
             'overall', to_jsonb(fv_assessment_overall(enrs.enrollment_id, p_assessment_id)),
             'rubric_scores', coalesce((
                select jsonb_agg(jsonb_build_object('criterion_id', rs.criterion_id, 'value', rs.value, 'modifier', rs.modifier))
                  from rubric_score rs
                 where rs.enrollment_id = enrs.enrollment_id
                   and rs.assessment_id = p_assessment_id
             ), '[]'::jsonb),
             'tag_scores', coalesce((
                select jsonb_agg(jsonb_build_object('tag_id', ts.tag_id, 'value', ts.value, 'modifier', ts.modifier))
                  from tag_score ts
                 where ts.enrollment_id = enrs.enrollment_id
                   and ts.assessment_id = p_assessment_id
             ), '[]'::jsonb)
           ) order by enrs.roster_position, enrs.last_name, enrs.first_name), '[]'::jsonb)
      into _cells
      from enrs;

    return jsonb_build_object(
      'assessment',     to_jsonb(_a),
      'course',         to_jsonb(_course),
      'category',       case when _has_cat then to_jsonb(_category) else null end,
      'module',         case when _has_mod then to_jsonb(_module)   else null end,
      'rubric',         case when _has_rub then to_jsonb(_rubric)   else null end,
      'criteria',       _criteria,
      'criterion_tags', _crit_tags,
      'linked_tags',    _linked_tags,
      'cells',          _cells
    );
end; $function$;

CREATE OR REPLACE FUNCTION public.get_learning_map(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
    _course course%rowtype;
    _groups jsonb;
    _subjects jsonb;
begin
    select * into _course from course where id = p_course_id;
    if not found then
        raise exception 'course not found or not owned';
    end if;

    -- Competency groups (flat list; sections reference them by id).
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', cg.id, 'name', cg.name, 'color', cg.color,
             'display_order', cg.display_order,
             'counts_as_one', cg.counts_as_one
           ) order by cg.display_order, cg.name), '[]'::jsonb)
      into _groups
      from competency_group cg
     where cg.course_id = p_course_id;

    -- Per-tag class_avg: most-recent tag_score per (student, tag), averaged.
    -- Includes only enrollments that are still active (withdrawn_at is null).
    with
    active_enr as (
      select id from enrollment where course_id = p_course_id and withdrawn_at is null
    ),
    -- Most-recent tag_score per (enrollment, tag): dedup to the latest updated_at.
    latest_ts as (
      select distinct on (ts.enrollment_id, ts.tag_id)
             ts.enrollment_id, ts.tag_id, ts.value + ts.modifier / 3.0 as value
        from (select * from tag_score where value is not null) ts
        join active_enr e on e.id = ts.enrollment_id
       order by ts.enrollment_id, ts.tag_id, ts.updated_at desc
    ),
    tag_avg as (
      select tag_id, round(avg(value)::numeric, 2) as class_avg
        from latest_ts
       group by tag_id
    ),
    -- Per-tag coverage: how many course assessments target this tag.
    tag_cov as (
      select at.tag_id, count(distinct at.assessment_id) as coverage
        from assessment_tag at
        join assessment a on a.id = at.assessment_id
       where a.course_id = p_course_id
       group by at.tag_id
    ),
    -- Tags hydrated with avg + coverage.
    tags_hydrated as (
      select t.id, t.section_id, t.code, t.label, t.i_can_text, t.i_can_statements, t.source_text, t.bank_id, t.display_order,
             tag_avg.class_avg,
             coalesce(tag_cov.coverage, 0) as coverage_count
        from tag t
        join section s on s.id = t.section_id
        left join tag_avg on tag_avg.tag_id = t.id
        left join tag_cov on tag_cov.tag_id = t.id
       where s.course_id = p_course_id
    ),
    -- Group tags into their owning section.
    sections_with_tags as (
      select s.id as section_id, s.subject_id, s.name, s.display_order,
             s.competency_group_id,
             coalesce(jsonb_agg(
               jsonb_build_object(
                 'id', t.id, 'code', t.code, 'label', t.label,
                 'i_can_text', t.i_can_text, 'i_can_statements', to_jsonb(t.i_can_statements), 'source_text', t.source_text,
                 'bank_id', t.bank_id,
                 'display_order', t.display_order,
                 'class_avg', t.class_avg,
                 'coverage_count', t.coverage_count
               ) order by t.display_order, t.label
             ) filter (where t.id is not null), '[]'::jsonb) as tags
        from section s
        left join tags_hydrated t on t.section_id = s.id
       where s.course_id = p_course_id and s.removed_at is null
       group by s.id, s.subject_id, s.name, s.display_order, s.competency_group_id
    ),
    subjects_with_sections as (
      select subj.id, subj.name, subj.display_order,
             coalesce(jsonb_agg(
               jsonb_build_object(
                 'id', sec.section_id,
                 'name', sec.name,
                 'display_order', sec.display_order,
                 'competency_group_id', sec.competency_group_id,
                 'tags', sec.tags
               ) order by sec.display_order, sec.name
             ) filter (where sec.section_id is not null), '[]'::jsonb) as sections
        from subject subj
        left join sections_with_tags sec on sec.subject_id = subj.id
       where subj.course_id = p_course_id
       group by subj.id, subj.name, subj.display_order
    )
    select coalesce(jsonb_agg(
             jsonb_build_object(
               'id', sws.id, 'name', sws.name,
               'display_order', sws.display_order,
               'sections', sws.sections
             ) order by sws.display_order, sws.name
           ), '[]'::jsonb)
      into _subjects
      from subjects_with_sections sws;

    return jsonb_build_object(
      'competency_groups', _groups,
      'subjects', _subjects
    );
end; $function$;

CREATE OR REPLACE FUNCTION public.get_observations(p_course_id uuid, p_filters jsonb DEFAULT '{}'::jsonb, p_page integer DEFAULT 1, p_page_size integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
    _filters jsonb := coalesce(p_filters, '{}'::jsonb);
    _page int := greatest(coalesce(p_page, 1), 1);
    _size int := least(greatest(coalesce(p_page_size, 50), 1), 200);
    _offset int := (_page - 1) * _size;
    _total bigint;
    _ids uuid[];
    _rows jsonb;
    _students_index jsonb;
    _tags_index jsonb;
    _ctags_index jsonb;
    _enr_filter uuid[];
    _sent_filter text[];
    _tag_filter uuid[];
    _ctag_filter uuid[];
    _asmt_filter uuid;
    _search text;
    _since timestamptz;
    _until timestamptz;
begin
    -- Unpack filters.
    if _filters ? 'enrollment_id' and nullif(_filters->>'enrollment_id','') is not null then
        _enr_filter := array[(_filters->>'enrollment_id')::uuid];
    end if;
    if _filters ? 'enrollment_ids' and jsonb_typeof(_filters->'enrollment_ids') = 'array' then
        select array_agg((v #>> '{}')::uuid) into _enr_filter
          from jsonb_array_elements(_filters->'enrollment_ids') v;
    end if;

    if _filters ? 'sentiment' and nullif(_filters->>'sentiment','') is not null then
        _sent_filter := array[_filters->>'sentiment'];
    end if;
    if _filters ? 'sentiments' and jsonb_typeof(_filters->'sentiments') = 'array' then
        select array_agg(v #>> '{}') into _sent_filter
          from jsonb_array_elements(_filters->'sentiments') v;
    end if;

    if _filters ? 'tag_ids' and jsonb_typeof(_filters->'tag_ids') = 'array' then
        select array_agg((v #>> '{}')::uuid) into _tag_filter
          from jsonb_array_elements(_filters->'tag_ids') v;
    end if;
    if _filters ? 'custom_tag_ids' and jsonb_typeof(_filters->'custom_tag_ids') = 'array' then
        select array_agg((v #>> '{}')::uuid) into _ctag_filter
          from jsonb_array_elements(_filters->'custom_tag_ids') v;
    end if;

    if _filters ? 'assessment_id' and nullif(_filters->>'assessment_id','') is not null then
        _asmt_filter := (_filters->>'assessment_id')::uuid;
    end if;
    _search := nullif(_filters->>'search', '');
    _since  := nullif(_filters->>'since', '')::timestamptz;
    _until  := nullif(_filters->>'until', '')::timestamptz;

    -- Find matching observation IDs.
    with
    base as (
      select o.id, o.created_at
        from observation o
       where o.course_id = p_course_id
         and o.follow_up_of is null
         and (_sent_filter is null or o.sentiment = any(_sent_filter))
         and (_asmt_filter is null or o.assessment_id = _asmt_filter)
         and (_search     is null or o.body ilike '%' || _search || '%')
         and (_since      is null or o.created_at >= _since)
         and (_until      is null or o.created_at <= _until)
    ),
    filtered as (
      select b.id, b.created_at
        from base b
       where (_enr_filter is null or exists (
               select 1 from observation_student os
                where os.observation_id = b.id and os.enrollment_id = any(_enr_filter)))
         and (_tag_filter is null or exists (
               select 1 from observation_tag ot
                where ot.observation_id = b.id and ot.tag_id = any(_tag_filter)))
         and (_ctag_filter is null or exists (
               select 1 from observation_custom_tag oct
                where oct.observation_id = b.id and oct.custom_tag_id = any(_ctag_filter)))
    ),
    paged as (
      select id from filtered
       order by created_at desc
       offset _offset limit _size
    )
    select count(*) from filtered into _total;

    select array_agg(id) into _ids from (
      select id from observation o
       where o.course_id = p_course_id
         and o.follow_up_of is null
         and (_sent_filter is null or o.sentiment = any(_sent_filter))
         and (_asmt_filter is null or o.assessment_id = _asmt_filter)
         and (_search     is null or o.body ilike '%' || _search || '%')
         and (_since      is null or o.created_at >= _since)
         and (_until      is null or o.created_at <= _until)
         and (_enr_filter is null or exists (
               select 1 from observation_student os
                where os.observation_id = o.id and os.enrollment_id = any(_enr_filter)))
         and (_tag_filter is null or exists (
               select 1 from observation_tag ot
                where ot.observation_id = o.id and ot.tag_id = any(_tag_filter)))
         and (_ctag_filter is null or exists (
               select 1 from observation_custom_tag oct
                where oct.observation_id = o.id and oct.custom_tag_id = any(_ctag_filter)))
       order by o.created_at desc
       offset _offset limit _size
    ) x;

    -- Hydrate rows.
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', o.id, 'body', o.body,
             'sentiment', o.sentiment, 'context_type', o.context_type,
             'assessment_id', o.assessment_id,
             'created_at', o.created_at, 'updated_at', o.updated_at,
             'dims', to_jsonb(coalesce(o.dims, '{}'::text[])),
             'level', o.level,
             'enrollment_ids', coalesce((
                select jsonb_agg(os.enrollment_id)
                  from observation_student os where os.observation_id = o.id
             ), '[]'::jsonb),
             'tag_ids', coalesce((
                select jsonb_agg(ot.tag_id)
                  from observation_tag ot where ot.observation_id = o.id
             ), '[]'::jsonb),
             'custom_tag_ids', coalesce((
                select jsonb_agg(oct.custom_tag_id)
                  from observation_custom_tag oct where oct.observation_id = o.id
             ), '[]'::jsonb)
           ) order by o.created_at desc), '[]'::jsonb)
      into _rows
      from observation o
     where o.id = any(coalesce(_ids, '{}'::uuid[]));

    -- Students index: limited to the enrollments referenced by the page.
    select coalesce(jsonb_object_agg(e.id, jsonb_build_object(
             'first_name', s.first_name,
             'last_name',  s.last_name,
             'preferred_name', s.preferred_name,
             'roster_position', e.roster_position
           )), '{}'::jsonb)
      into _students_index
      from enrollment e
      join student s on s.id = e.student_id
     where e.id in (
       select os.enrollment_id from observation_student os
        where os.observation_id = any(coalesce(_ids, '{}'::uuid[]))
     );

    -- Tags index: all tags referenced by the page.
    select coalesce(jsonb_object_agg(t.id, jsonb_build_object(
             'code', t.code, 'label', t.label, 'section_id', t.section_id
           )), '{}'::jsonb)
      into _tags_index
      from tag t
     where t.id in (
       select ot.tag_id from observation_tag ot
        where ot.observation_id = any(coalesce(_ids, '{}'::uuid[]))
     );

    select coalesce(jsonb_object_agg(ct.id, jsonb_build_object('label', ct.label)), '{}'::jsonb)
      into _ctags_index
      from custom_tag ct
     where ct.id in (
       select oct.custom_tag_id from observation_custom_tag oct
        where oct.observation_id = any(coalesce(_ids, '{}'::uuid[]))
     );

    return jsonb_build_object(
      'observations',  _rows,
      'total',         _total,
      'page',          _page,
      'page_size',     _size,
      'has_more',      _offset + _size < _total,
      'students_index',    _students_index,
      'tags_index',        _tags_index,
      'custom_tags_index', _ctags_index,
      -- Follow-ups of the page's observations (2026111703).
      'follow_ups', coalesce((
         select jsonb_agg(jsonb_build_object(
                  'id', f.id, 'follow_up_of', f.follow_up_of, 'kind', f.follow_up_kind, 'body', f.body,
                  'created_at', f.created_at, 'updated_at', f.updated_at) order by f.created_at)
           from observation f where f.follow_up_of = any(coalesce(_ids, '{}'::uuid[]))), '[]'::jsonb)
    );
end; $function$;

CREATE OR REPLACE FUNCTION public.get_student_profile(p_enrollment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
    enr         enrollment%rowtype;
    stu         student%rowtype;
    course_row  course%rowtype;
    _tree       jsonb;
begin
    select * into enr from enrollment where id = p_enrollment_id;
    if not found then
        raise exception 'enrollment not found or not owned';
    end if;
    select * into stu from student where id = enr.student_id;
    select * into course_row from course where id = enr.course_id;

    -- Compose the competency tree: subjects → sections → tags, each tag
    -- carrying the student's latest tag_score value.
    with
    groups as (
      select jsonb_agg(jsonb_build_object(
               'id', cg.id, 'name', cg.name, 'color', cg.color,
               'display_order', cg.display_order
             ) order by cg.display_order, cg.name) as groups_jsonb
        from competency_group cg where cg.course_id = enr.course_id
    ),
    latest_ts as (
      select distinct on (ts.tag_id)
             ts.tag_id, ts.value + ts.modifier / 3.0 as value
        from (select * from tag_score where value is not null) ts
       where ts.enrollment_id = p_enrollment_id
       order by ts.tag_id, ts.updated_at desc
    ),
    tag_rows as (
      select t.id, t.section_id, t.code, t.label, t.i_can_text, t.display_order,
             lts.value as latest_value,
             (select count(distinct at.assessment_id)
                from assessment_tag at
                join assessment a on a.id = at.assessment_id
               where at.tag_id = t.id and a.course_id = enr.course_id) as coverage_count
        from tag t
        join section s on s.id = t.section_id
        left join latest_ts lts on lts.tag_id = t.id
       where s.course_id = enr.course_id
    ),
    sections_with_tags as (
      select s.id as section_id, s.subject_id, s.name, s.display_order,
             s.competency_group_id,
             fv_section_proficiency(p_enrollment_id, s.id) as proficiency,
             (select to_jsonb(o.*) from section_override o
               where o.enrollment_id = p_enrollment_id and o.section_id = s.id) as override,
             coalesce(jsonb_agg(jsonb_build_object(
               'id', t.id, 'code', t.code, 'label', t.label,
               'i_can_text', t.i_can_text,
               'display_order', t.display_order,
               'latest_value', t.latest_value,
               'coverage_count', t.coverage_count
             ) order by t.display_order, t.label) filter (where t.id is not null), '[]'::jsonb) as tags
        from section s
        left join tag_rows t on t.section_id = s.id
       where s.course_id = enr.course_id and s.removed_at is null
       group by s.id, s.subject_id, s.name, s.display_order, s.competency_group_id
    ),
    subjects_with_sections as (
      select subj.id, subj.name, subj.display_order,
             coalesce(jsonb_agg(jsonb_build_object(
               'id', swt.section_id,
               'name', swt.name,
               'display_order', swt.display_order,
               'competency_group_id', swt.competency_group_id,
               'proficiency', swt.proficiency,
               'override',    swt.override,
               'tags',        swt.tags
             ) order by swt.display_order, swt.name) filter (where swt.section_id is not null), '[]'::jsonb) as sections
        from subject subj
        left join sections_with_tags swt on swt.subject_id = subj.id
       where subj.course_id = enr.course_id
       group by subj.id, subj.name, subj.display_order
    )
    select jsonb_build_object(
      'competency_groups', coalesce((select groups_jsonb from groups), '[]'::jsonb),
      'subjects', coalesce(jsonb_agg(jsonb_build_object(
         'id', sws.id, 'name', sws.name,
         'display_order', sws.display_order,
         'sections', sws.sections
      ) order by sws.display_order, sws.name), '[]'::jsonb)
    )
    into _tree
    from subjects_with_sections sws;

    return jsonb_build_object(
        'student', to_jsonb(stu),
        'enrollment', to_jsonb(enr),
        'course', to_jsonb(course_row),
        'overall_proficiency',
            case when course_row.grading_system in ('proficiency','both')
                 then fv_overall_proficiency(p_enrollment_id, enr.course_id)
                 else null end,
        'letter',
            case when course_row.grading_system in ('letter','both')
                 then fv_course_letter_pipeline(p_enrollment_id, enr.course_id)
                 else null end,
        'counts', fv_status_counts(p_enrollment_id, enr.course_id),
        'notes', (
            select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc), '[]'::jsonb)
              from note n where n.enrollment_id = p_enrollment_id
        ),
        'goals', (
            select coalesce(jsonb_agg(to_jsonb(g)), '[]'::jsonb)
              from goal g where g.enrollment_id = p_enrollment_id
        ),
        'reflections', (
            select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb)
              from reflection r where r.enrollment_id = p_enrollment_id
        ),
        'competency_tree', _tree
    );
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_withdrawn_student_records(p_enrollment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  _withdrawn_at timestamptz;
begin
  select e.withdrawn_at into _withdrawn_at from public.enrollment e where e.id = p_enrollment_id;
  if not found then
    raise exception 'enrollment % not found', p_enrollment_id using errcode = 'P0002';
  end if;
  if _withdrawn_at is null then
    raise exception 'enrollment % is not withdrawn', p_enrollment_id using errcode = '22023';
  end if;

  return jsonb_build_object(
    'scores', coalesce((
      select jsonb_agg(jsonb_build_object(
               'assessment', a.title, 'date', coalesce(a.due_date, a.date_assigned),
               'score_mode', a.score_mode, 'max_points', a.max_points, 'out_of', sc.out_of,
               'value', sc.value, 'modifier', sc.modifier, 'status', sc.status, 'comment', sc.comment)
             order by coalesce(a.due_date, a.date_assigned), a.title)
        from public.score sc
        join public.assessment a on a.id = sc.assessment_id
       where sc.enrollment_id = p_enrollment_id), '[]'::jsonb),
    'tag_scores', coalesce((
      select jsonb_agg(jsonb_build_object(
               'assessment', a.title, 'date', coalesce(a.due_date, a.date_assigned),
               'code', t.code, 'competency', t.label,
               'value', ts.value, 'modifier', ts.modifier)
             order by coalesce(a.due_date, a.date_assigned), a.title, t.label)
        from public.tag_score ts
        join public.assessment a on a.id = ts.assessment_id
        join public.tag t on t.id = ts.tag_id
       where ts.enrollment_id = p_enrollment_id), '[]'::jsonb),
    'rubric_scores', coalesce((
      select jsonb_agg(jsonb_build_object(
               'assessment', a.title, 'date', coalesce(a.due_date, a.date_assigned),
               'criterion', c.name, 'value', rs.value, 'modifier', rs.modifier, 'comment', rs.comment, 'beyond', rs.beyond, 'own', rs.own_comment)
             order by coalesce(a.due_date, a.date_assigned), a.title, c.display_order)
        from public.rubric_score rs
        join public.assessment a on a.id = rs.assessment_id
        join public.criterion c on c.id = rs.criterion_id
       where rs.enrollment_id = p_enrollment_id), '[]'::jsonb),
    'observations', coalesce((
      select jsonb_agg(jsonb_build_object(
               'date', o.created_at, 'sentiment', o.sentiment, 'context', o.context_type, 'body', o.body)
             order by o.created_at)
        from public.observation o
        join public.observation_student os on os.observation_id = o.id
       where os.enrollment_id = p_enrollment_id), '[]'::jsonb)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_course_student_profiles(p_course_id uuid)
 RETURNS TABLE(student jsonb, enrollment jsonb, overall_proficiency numeric, letter jsonb, counts jsonb, goals jsonb, reflections jsonb, section_overrides jsonb, is_flagged boolean, recent_observations jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    select
        to_jsonb(s.*) as student,
        to_jsonb(e.*) as enrollment,
        case when c.grading_system in ('proficiency','both')
             then fv_overall_proficiency(e.id, e.course_id)
             else null end as overall_proficiency,
        case when c.grading_system in ('letter','both')
             then fv_course_letter_pipeline(e.id, e.course_id)
             else jsonb_build_object('Q', null, 'R', null, 'S', null) end as letter,
        fv_status_counts(e.id, e.course_id) as counts,
        coalesce((
            select jsonb_object_agg(g.section_id::text, g.body)
              from goal g
             where g.enrollment_id = e.id
        ), '{}'::jsonb) as goals,
        coalesce((
            select jsonb_object_agg(
                r.section_id::text,
                jsonb_build_object(
                    'confidence', r.confidence,
                    'text',       r.body,
                    'date',       r.updated_at
                )
            )
              from reflection r
             where r.enrollment_id = e.id
        ), '{}'::jsonb) as reflections,
        coalesce((
            select jsonb_object_agg(
                so.section_id::text,
                jsonb_build_object(
                    'level',      so.level,
                    'reason',     so.reason,
                    'date',       so.updated_at,
                    'calculated', fv_section_proficiency(e.id, so.section_id)
                )
            )
              from section_override so
             where so.enrollment_id = e.id
        ), '{}'::jsonb) as section_overrides,
        e.is_flagged,
        coalesce((
            select jsonb_agg(
                jsonb_build_object(
                    'id',          ro.id,
                    'text',        ro.body,
                    'sentiment',   ro.sentiment,
                    'context',     ro.context_type,
                    'created_at',  ro.created_at,
                    'observed_at', ro.created_at
                )
                order by ro.created_at desc
            )
            from (
                select o.*
                  from observation o
                  join observation_student os on os.observation_id = o.id
                 where o.course_id = e.course_id
                   and os.enrollment_id = e.id
                 order by o.created_at desc
                 limit 3
            ) ro
        ), '[]'::jsonb) as recent_observations
    from enrollment e
    join student s on s.id = e.student_id
    join course c on c.id = e.course_id
    where e.course_id = p_course_id
      and e.withdrawn_at is null
    order by e.roster_position nulls last, s.last_name, s.first_name;
$function$;

-- OLD-FUNCTIONS-END
commit;

-- Undo of 2026121712_hidden_from_class_load.sql. Run it before recently-deleted-11-undo.sql.
-- Puts back the functions as they were before it. Safe without the file and safe twice.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
do $guard$
declare
    _f record;
    _h boolean;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('public.get_class_bundle(uuid,bigint)', 'f1a9e13f5b152e62feeda5f5fb3d934b', 'public.get_class_bundle(uuid,bigint)', '00096dab93525bcd824f326900355f92'),
            ('public.get_gradebook(uuid)', '7c685561e2564210b3737d241e16d754', 'public.get_gradebook(uuid)', '88d3cdf982d1dcb3af45d8f74bdb3e32')
            -- FINGERPRINTS-END
        ) as v(old_sig, old_md5, new_sig, new_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.old_sig))) is distinct from _f.old_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.new_sig))) is distinct from _f.new_md5 then
            raise exception '% is neither as the file left it nor as it was before it. Nothing was changed.', _f.new_sig;
        end if;
    end loop;
end
$guard$;

-- OLD-FUNCTIONS-BEGIN
CREATE OR REPLACE FUNCTION public.get_class_bundle(p_course_id uuid, p_if_version bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare
    _course public.course%rowtype;
    _version bigint;
    _gradebook jsonb;
    _learning_map jsonb;
    _rubrics jsonb;
    _observations jsonb;
    _profiles jsonb;
    _term_ratings jsonb;
    _report_config jsonb;
    _custom_tags jsonb;
    _observation_templates jsonb;
    _course_config jsonb;
    _withdrawn jsonb;
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    -- The only access check: everything below reads by p_course_id.
    select * into _course from public.course
     where id = p_course_id and teacher_id = (select auth.uid()) and deleted_at is null;
    if not found then
        raise exception 'course not found or not owned' using errcode = 'P0002';
    end if;

    select coalesce((select version from public.course_sync_cursor where course_id = p_course_id), 0) into _version;
    if p_if_version is not null and p_if_version = _version then
        return jsonb_build_object('not_modified', true, 'version', _version);
    end if;

    -- -- Gradebook: get_gradebook's roster, assessments, categories and
    --    modules, with scores as compact rows instead of `cells`.
    with
    enr as (
        select e.*, s.first_name, s.last_name, s.preferred_name, s.pronouns,
               s.student_number, s.email, s.date_of_birth,
               (row_number() over (order by e.roster_position, s.last_name, s.first_name, e.id) - 1)::int as ix
          from public.enrollment e join public.student s on s.id = e.student_id
         where e.course_id = p_course_id and e.withdrawn_at is null
    ),
    asm as (
        select a.*, (row_number() over (order by a.display_order, a.created_at, a.id) - 1)::int as ix
          from public.assessment a where a.course_id = p_course_id
    ),
    tg as (
        select t.id, (row_number() over (order by t.id) - 1)::int as ix
          from public.tag t join public.section sec on sec.id = t.section_id
         where sec.course_id = p_course_id
    ),
    cr as (
        select c.id, (row_number() over (order by c.id) - 1)::int as ix
          from public.criterion c join public.rubric r on r.id = c.rubric_id
         where r.course_id = p_course_id
    ),
    ck as (
        select ck.id, (row_number() over (order by ck.id) - 1)::int as ix
          from public.criterion_check ck
          join public.criterion c on c.id = ck.criterion_id
          join public.rubric r on r.id = c.rubric_id
         where r.course_id = p_course_id
    ),
    asm_tags as (
        select at.assessment_id, jsonb_agg(at.tag_id order by t.display_order, t.label) as tag_ids
          from public.assessment_tag at
          join public.tag t on t.id = at.tag_id
          join asm on asm.id = at.assessment_id
         group by at.assessment_id
    )
    select jsonb_build_object(
        'course', to_jsonb(_course),
        'students', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'enrollment_id', enr.id, 'student_id', enr.student_id,
                       'first_name', enr.first_name, 'last_name', enr.last_name,
                       'preferred_name', enr.preferred_name, 'pronouns', enr.pronouns,
                       'student_number', enr.student_number, 'email', enr.email,
                       'date_of_birth', enr.date_of_birth, 'designations', enr.designations,
                       'enrolled_at', enr.enrolled_at, 'roster_position', enr.roster_position,
                       'is_flagged', enr.is_flagged
                   ) order by enr.ix)
              from enr), '[]'::jsonb),
        'assessments', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'id', asm.id, 'title', asm.title, 'description', asm.description,
                       'category_id', asm.category_id, 'score_mode', asm.score_mode,
                       'max_points', asm.max_points, 'weight', asm.weight,
                       'evidence_type', asm.evidence_type, 'rubric_id', asm.rubric_id,
                       'module_id', asm.module_id, 'collab_mode', asm.collab_mode,
                       'collab_config', asm.collab_config, 'has_rubric', asm.rubric_id is not null,
                       'date_assigned', asm.date_assigned, 'due_date', asm.due_date,
                       'display_order', asm.display_order,
                       'tag_ids', coalesce(asm_tags.tag_ids, '[]'::jsonb),
                       'copy_group', asm.copy_group,
                       'core_competency_ids', to_jsonb(asm.core_competency_ids),
                       'created_at', asm.created_at,
                       'is_draft', asm.is_draft,
                       'students_see_factored', asm.students_see_factored,
                       -- A quiz piece (2026120507): its points dropped for everyone, and the students (their ix) with
                       -- a Text answer still to assess, as shared/calc.js marks one.
                       'quiz_dropped_points', (
                           select sum(q.points) from public.quiz_question q
                            where q.assessment_id = asm.id and q.archived_at is null and q.for_everyone = 'dropped'),
                       -- 2026120801: Writes Later, the students (their ix) with a day, and the day.
                       'quiz_later', (
                           select jsonb_agg(jsonb_build_array(enr.ix, l.write_on) order by enr.ix)
                             from public.quiz_write_later l join enr on enr.id = l.enrollment_id
                            where l.assessment_id = asm.id),
                       'quiz_assessing', (
                           select jsonb_agg(w.ix order by w.ix) from (
                               select distinct enr.ix
                                 from public.quiz_attempt t
                                 join enr on enr.id = t.enrollment_id
                                 join public.quiz_answer an on an.attempt_id = t.id
                                 join public.quiz_question q on q.id = an.question_id
                                 left join public.quiz_review v on v.attempt_id = t.id and v.question_id = q.id
                                where t.assessment_id = asm.id and t.sent_at is not null
                                  and asm.score_mode is distinct from 'complete'
                                  and q.kind = 'text' and q.archived_at is null and q.for_everyone is null
                                  and an.given_points is null and v.reason is null
                                  -- Not one marked Not Submitted or Excused here, whom no Return gives a grade.
                                  and not exists (select 1 from public.score sc where sc.enrollment_id = t.enrollment_id
                                                     and sc.assessment_id = asm.id and sc.status in ('NS', 'EXC'))
                               -- 2026120805: and a Short Answer the key does not take, its Other Answers To Assess, and
                               -- a Number With a Unit typed without the unit Unit Required asks for, Missing Unit To
                               -- Assess, as shared/calc.js marks them. Every student is read, whatever their grade's
                               -- state: a grade made a draft later on this device moves the class's version as the
                               -- device's own echo, so a list that left out students without a draft would stay wrong
                               -- until another device's change. Each student's answers are read only until one waits,
                               -- the key's rules before the answer.
                               union
                               select enr.ix
                                 from enr
                                where asm.score_mode is distinct from 'complete'
                                  and not exists (select 1 from public.score sc where sc.enrollment_id = enr.id
                                                     and sc.assessment_id = asm.id and sc.status in ('NS', 'EXC'))
                                  and exists (
                                      select 1
                                        from public.quiz_attempt t
                                        join public.quiz_answer an on an.attempt_id = t.id
                                        join public.quiz_question q on q.id = an.question_id and q.assessment_id = asm.id
                                        left join public.quiz_key k on k.question_id = q.id
                                        left join public.quiz_review v on v.attempt_id = t.id and v.question_id = q.id
                                       where t.enrollment_id = enr.id and t.assessment_id = asm.id and t.sent_at is not null
                                         and q.kind in ('short', 'number') and q.archived_at is null and q.for_everyone is null
                                         and an.given_points is null and v.reason is null
                                         and ((q.kind = 'short' and (k.rules->'others') is distinct from '"wrong"'::jsonb
                                               and fv_private.quiz_short_waits(an.answer, k.answer, k.accepted, k.rules))
                                              or (q.kind = 'number' and k.rules->'unit_required' = 'true'::jsonb
                                                  and k.rules->'missing_unit' = '"assess"'::jsonb
                                                  and fv_private.quiz_number_waits(an.answer, q.body, k.answer, k.tolerance,
                                                                                   k.accepted, k.rules)))
                                      -- Kept a subquery a student at a time, so it stops at the first answer that waits.
                                      offset 0)) w)
                   ) order by asm.ix)
              from asm left join asm_tags on asm_tags.assessment_id = asm.id), '[]'::jsonb),
        'categories', coalesce((
            select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'weight', c.weight,
                                                'display_order', c.display_order, 'calc_mode', c.calc_mode) order by c.display_order)
              from public.category c where c.course_id = p_course_id), '[]'::jsonb),
        'modules', coalesce((
            select jsonb_agg(jsonb_build_object('id', m.id, 'course_id', m.course_id, 'name', m.name,
                                                'color', m.color, 'display_order', m.display_order,
                                                'created_at', m.created_at, 'updated_at', m.updated_at)
                             order by m.display_order)
              from public.module m where m.course_id = p_course_id), '[]'::jsonb),
        -- Positions in tag_rows and criterion_rows point into these.
        'tag_index', coalesce((select jsonb_agg(tg.id order by tg.ix) from tg), '[]'::jsonb),
        'criterion_index', coalesce((select jsonb_agg(cr.id order by cr.ix) from cr), '[]'::jsonb),
        'check_index', coalesce((select jsonb_agg(ck.id order by ck.ix) from ck), '[]'::jsonb),
        -- [student, assessment, value, status, comment, modifier, report_note, out_of]
        'score_rows', coalesce((
            select jsonb_agg(jsonb_build_array(enr.ix, asm.ix, s.value, s.status, s.comment, s.modifier, s.report_note, s.out_of))
              from public.score s
              join enr on enr.id = s.enrollment_id
              join asm on asm.id = s.assessment_id), '[]'::jsonb),
        -- [student, assessment, tag, value, modifier, comment]
        'tag_rows', coalesce((
            select jsonb_agg(jsonb_build_array(enr.ix, asm.ix, tg.ix, t.value, t.modifier, t.comment))
              from public.tag_score t
              join enr on enr.id = t.enrollment_id
              join asm on asm.id = t.assessment_id
              join tg on tg.id = t.tag_id), '[]'::jsonb),
        -- [student, assessment, criterion, value, modifier, comment, beyond, own]
        'criterion_rows', coalesce((
            select jsonb_agg(jsonb_build_array(enr.ix, asm.ix, cr.ix, r.value, r.modifier, r.comment, r.beyond, r.own_comment))
              from public.rubric_score r
              join enr on enr.id = r.enrollment_id
              join asm on asm.id = r.assessment_id
              join cr on cr.id = r.criterion_id), '[]'::jsonb),
        -- [student, assessment, check]: a ticked checkbox (rubric_check_score)
        'check_rows', coalesce((
            select jsonb_agg(jsonb_build_array(enr.ix, asm.ix, ck.ix))
              from public.rubric_check_score x
              join enr on enr.id = x.enrollment_id
              join asm on asm.id = x.assessment_id
              join ck on ck.id = x.check_id), '[]'::jsonb),
        -- [student, assessment, printed_at, hash]: a printed rubric (rubric_print)
        'print_rows', coalesce((
            select jsonb_agg(jsonb_build_array(enr.ix, asm.ix, p.printed_at, p.content_hash))
              from public.rubric_print p
              join enr on enr.id = p.enrollment_id
              join asm on asm.id = p.assessment_id), '[]'::jsonb)
    ) into _gradebook;

    -- -- Learning map: same shape as get_learning_map, without the per-tag
    --    class_avg and coverage_count (the client computes its own).
    with
    sections_with_tags as (
        select s.id as section_id, s.subject_id, s.name, s.display_order, s.competency_group_id,
               coalesce(jsonb_agg(jsonb_build_object(
                   'id', t.id, 'code', t.code, 'label', t.label, 'i_can_text', t.i_can_text, 'i_can_statements', to_jsonb(t.i_can_statements), 'source_text', t.source_text, 'bank_id', t.bank_id,
                   'display_order', t.display_order
               ) order by t.display_order, t.label) filter (where t.id is not null), '[]'::jsonb) as tags
          from public.section s
          left join public.tag t on t.section_id = s.id
         where s.course_id = p_course_id and s.removed_at is null
         group by s.id, s.subject_id, s.name, s.display_order, s.competency_group_id
    ),
    subjects_with_sections as (
        select subj.id, subj.name, subj.display_order,
               coalesce(jsonb_agg(jsonb_build_object(
                   'id', sec.section_id, 'name', sec.name, 'display_order', sec.display_order,
                   'competency_group_id', sec.competency_group_id, 'tags', sec.tags
               ) order by sec.display_order, sec.name) filter (where sec.section_id is not null), '[]'::jsonb) as sections
          from public.subject subj
          left join sections_with_tags sec on sec.subject_id = subj.id
         where subj.course_id = p_course_id
         group by subj.id, subj.name, subj.display_order
    )
    select jsonb_build_object(
        'competency_groups', coalesce((
            select jsonb_agg(jsonb_build_object('id', cg.id, 'name', cg.name, 'color', cg.color,
                                                'display_order', cg.display_order,
                                                'counts_as_one', cg.counts_as_one)
                             order by cg.display_order, cg.name)
              from public.competency_group cg where cg.course_id = p_course_id), '[]'::jsonb),
        'subjects', coalesce((
            select jsonb_agg(jsonb_build_object('id', sws.id, 'name', sws.name,
                                                'display_order', sws.display_order, 'sections', sws.sections)
                             order by sws.display_order, sws.name)
              from subjects_with_sections sws), '[]'::jsonb)
    ) into _learning_map;

    -- -- Rubrics: the rows the client read from three tables.
    select jsonb_build_object(
        'rubrics', coalesce((
            select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'created_at', r.created_at,
                                                'copy_group', r.copy_group, 'style', r.style, 'scale', r.scale,
                                                'overall_comments', r.overall_comments)
                             order by r.created_at, r.id)
              from public.rubric r where r.course_id = p_course_id), '[]'::jsonb),
        'criteria', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'id', c.id, 'rubric_id', c.rubric_id, 'name', c.name,
                       'level_4_descriptor', c.level_4_descriptor, 'level_3_descriptor', c.level_3_descriptor,
                       'level_2_descriptor', c.level_2_descriptor, 'level_1_descriptor', c.level_1_descriptor,
                       'level_5_descriptor', c.level_5_descriptor, 'level_6_descriptor', c.level_6_descriptor,
                       'level_4_value', c.level_4_value, 'level_3_value', c.level_3_value,
                       'level_2_value', c.level_2_value, 'level_1_value', c.level_1_value,
                       'weight', c.weight, 'display_order', c.display_order, 'comments', c.comments, 'grade_individually', c.grade_individually
                   ) order by c.display_order, c.id)
              from public.criterion c join public.rubric r on r.id = c.rubric_id
             where r.course_id = p_course_id), '[]'::jsonb),
        'criterion_tags', coalesce((
            select jsonb_agg(jsonb_build_object('criterion_id', ct.criterion_id, 'tag_id', ct.tag_id))
              from public.criterion_tag ct
              join public.criterion c on c.id = ct.criterion_id
              join public.rubric r on r.id = c.rubric_id
             where r.course_id = p_course_id), '[]'::jsonb),
        'rubric_tags', coalesce((
            select jsonb_agg(jsonb_build_object('rubric_id', rt.rubric_id, 'tag_id', rt.tag_id))
              from public.rubric_tag rt
              join public.rubric r on r.id = rt.rubric_id
             where r.course_id = p_course_id), '[]'::jsonb),
        'criterion_checks', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'id', ck.id, 'criterion_id', ck.criterion_id, 'level', ck.level,
                       'label', ck.label, 'display_order', ck.display_order
                   ) order by ck.display_order, ck.id)
              from public.criterion_check ck
              join public.criterion c on c.id = ck.criterion_id
              join public.rubric r on r.id = c.rubric_id
             where r.course_id = p_course_id), '[]'::jsonb)
    ) into _rubrics;

    -- -- Observations: the most recent 500, same row shape as
    --    get_observations, plus the total so the client knows what's older.
    with
    obs as (
        select o.* from public.observation o where o.course_id = p_course_id and o.follow_up_of is null
         order by o.created_at desc limit 500
    ),
    os as (
        select observation_id, jsonb_agg(enrollment_id) as ids
          from public.observation_student where observation_id in (select id from obs) group by observation_id
    ),
    ot as (
        select observation_id, jsonb_agg(tag_id) as ids
          from public.observation_tag where observation_id in (select id from obs) group by observation_id
    ),
    oct as (
        select observation_id, jsonb_agg(custom_tag_id) as ids
          from public.observation_custom_tag where observation_id in (select id from obs) group by observation_id
    )
    select jsonb_build_object(
        'observations', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'id', obs.id, 'body', obs.body, 'sentiment', obs.sentiment,
                       'context_type', obs.context_type, 'assessment_id', obs.assessment_id,
                       'created_at', obs.created_at, 'updated_at', obs.updated_at,
                       'dims', to_jsonb(coalesce(obs.dims, '{}'::text[])),
                       'level', obs.level,
                       'enrollment_ids', coalesce(os.ids, '[]'::jsonb),
                       'tag_ids', coalesce(ot.ids, '[]'::jsonb),
                       'custom_tag_ids', coalesce(oct.ids, '[]'::jsonb)
                   ) order by obs.created_at desc)
              from obs
              left join os on os.observation_id = obs.id
              left join ot on ot.observation_id = obs.id
              left join oct on oct.observation_id = obs.id), '[]'::jsonb),
        'total', (select count(*) from public.observation o where o.course_id = p_course_id and o.follow_up_of is null),
        -- Follow-ups of these observations (2026111703): never one of the observations above.
        'follow_ups', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'id', f.id, 'follow_up_of', f.follow_up_of, 'kind', f.follow_up_kind, 'body', f.body,
                       'created_at', f.created_at, 'updated_at', f.updated_at) order by f.created_at)
              from public.observation f where f.follow_up_of in (select id from obs)), '[]'::jsonb)
    ) into _observations;

    -- -- Profiles: same row shape as list_course_student_profiles, without the
    --    computed overall_proficiency / letter / counts and override
    --    'calculated', plus the notes it never returned.
    with
    enr as (
        select e.* from public.enrollment e where e.course_id = p_course_id and e.withdrawn_at is null
    ),
    g as (
        select enrollment_id, jsonb_object_agg(section_id::text, body) as v
          from public.goal where enrollment_id in (select id from enr) group by enrollment_id
    ),
    rf as (
        select enrollment_id, jsonb_object_agg(section_id::text, jsonb_build_object(
                   'confidence', confidence, 'text', body, 'date', updated_at)) as v
          from public.reflection where enrollment_id in (select id from enr) group by enrollment_id
    ),
    so as (
        select enrollment_id, jsonb_object_agg(section_id::text, jsonb_build_object(
                   'level', level, 'reason', reason, 'date', updated_at)) as v
          from public.section_override where enrollment_id in (select id from enr) group by enrollment_id
    ),
    nt as (
        select enrollment_id, jsonb_agg(jsonb_build_object('id', id, 'body', body, 'created_at', created_at)
                                        order by created_at) as v
          from public.note where enrollment_id in (select id from enr) group by enrollment_id
    ),
    recent as (
        select x.enrollment_id, jsonb_agg(jsonb_build_object(
                   'id', x.id, 'text', x.body, 'sentiment', x.sentiment, 'context', x.context_type,
                   'created_at', x.created_at, 'observed_at', x.created_at) order by x.created_at desc) as v
          from (
            select os.enrollment_id, o.id, o.body, o.sentiment, o.context_type, o.created_at,
                   row_number() over (partition by os.enrollment_id order by o.created_at desc) as rn
              from public.observation_student os
              join public.observation o on o.id = os.observation_id
             where o.course_id = p_course_id and os.enrollment_id in (select id from enr)
          ) x
         where x.rn <= 3
         group by x.enrollment_id
    )
    select coalesce(jsonb_agg(jsonb_build_object(
               'student', to_jsonb(s.*),
               'enrollment', to_jsonb(enr.*),
               'goals', coalesce(g.v, '{}'::jsonb),
               'reflections', coalesce(rf.v, '{}'::jsonb),
               'section_overrides', coalesce(so.v, '{}'::jsonb),
               'notes', coalesce(nt.v, '[]'::jsonb),
               'is_flagged', enr.is_flagged,
               'recent_observations', coalesce(recent.v, '[]'::jsonb)
           ) order by enr.roster_position, s.last_name, s.first_name), '[]'::jsonb)
      into _profiles
      from enr
      join public.student s on s.id = enr.student_id
      left join g on g.enrollment_id = enr.id
      left join rf on rf.enrollment_id = enr.id
      left join so on so.enrollment_id = enr.id
      left join nt on nt.enrollment_id = enr.id
      left join recent on recent.enrollment_id = enr.id;

    -- -- Term ratings, which the client never read back before.
    with
    tr as (
        select tr.* from public.term_rating tr
          join public.enrollment e on e.id = tr.enrollment_id
         where e.course_id = p_course_id
    )
    select coalesce(jsonb_agg(jsonb_build_object(
               'enrollment_id', tr.enrollment_id, 'term', tr.term,
               'narrative_html', tr.narrative_html,
               'work_habits_rating', tr.work_habits_rating,
               'participation_rating', tr.participation_rating,
               'social_traits', to_jsonb(coalesce(tr.social_traits, '{}'::text[])),
               'habits', coalesce(tr.habits, '{}'::jsonb), 'approved_at', tr.approved_at,
               'reporting_basis', tr.reporting_basis, 'ie_deadline', tr.ie_deadline,
               'draft_meta', tr.draft_meta,
               'created_at', tr.created_at, 'updated_at', tr.updated_at,
               'strength_tags', coalesce((select jsonb_agg(x.tag_id) from public.term_rating_strength x
                                           where x.term_rating_id = tr.id), '[]'::jsonb),
               'growth_tags', coalesce((select jsonb_agg(x.tag_id) from public.term_rating_growth_area x
                                         where x.term_rating_id = tr.id), '[]'::jsonb),
               'mention_assessments', coalesce((select jsonb_agg(x.assessment_id) from public.term_rating_assessment x
                                                 where x.term_rating_id = tr.id), '[]'::jsonb),
               'mention_observations', coalesce((select jsonb_agg(x.observation_id) from public.term_rating_observation x
                                                  where x.term_rating_id = tr.id), '[]'::jsonb)
           )), '[]'::jsonb)
      into _term_ratings
      from tr;

    select to_jsonb(rc) into _report_config from public.report_config rc where rc.course_id = p_course_id;

    select coalesce(jsonb_agg(ct.label order by ct.label), '[]'::jsonb)
      into _custom_tags
      from public.custom_tag ct where ct.course_id = p_course_id;

    -- The class's sentence starters, in the teacher's order.
    select coalesce(jsonb_agg(jsonb_build_object(
               'id', ot.id,
               'body', ot.body,
               'default_sentiment', ot.default_sentiment,
               'default_context_type', ot.default_context_type,
               'default_dims', ot.default_dims,
               'display_order', ot.display_order,
               'use_count', (select count(*) from public.observation o where o.template_id = ot.id)
           ) order by ot.display_order, ot.created_at, ot.id), '[]'::jsonb)
      into _observation_templates
      from public.observation_template ot where ot.teacher_id = (select auth.uid());

    -- Withdrawn students, newest first: who they are and when, nothing
    -- else. Their scores and records stay out of the bundle until re-enrol.
    select coalesce(jsonb_agg(jsonb_build_object(
               'enrollment_id', e.id, 'student_id', e.student_id,
               'first_name', s.first_name, 'last_name', s.last_name,
               'preferred_name', s.preferred_name, 'pronouns', s.pronouns,
               'student_number', s.student_number, 'email', s.email,
               'date_of_birth', s.date_of_birth, 'designations', e.designations,
               'enrolled_at', e.enrolled_at, 'roster_position', e.roster_position,
               'is_flagged', e.is_flagged, 'withdrawn_at', e.withdrawn_at
           ) order by e.withdrawn_at desc, s.last_name, s.first_name, e.id), '[]'::jsonb)
      into _withdrawn
      from public.enrollment e join public.student s on s.id = e.student_id
     where e.course_id = p_course_id and e.withdrawn_at is not null;

    -- Null means the class never saved one.
    _course_config := jsonb_build_object(
        'grading_scale', _course.grading_scale,
        'category_weights', _course.category_weights
    );

    return jsonb_build_object(
        'bundle_schema', 3,
        'version', _version,
        'gradebook', _gradebook,
        'learning_map', _learning_map,
        'rubrics', _rubrics,
        'observations', _observations,
        'profiles', _profiles,
        'term_ratings', _term_ratings,
        'report_config', _report_config,
        'custom_tags', _custom_tags,
        'observation_templates', _observation_templates,
        'course_config', _course_config,
        'withdrawn_students', _withdrawn
    );
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_gradebook(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
    course_row course%rowtype;
    students jsonb;
    assessments jsonb;
    categories jsonb;
    modules jsonb;
    cells jsonb;
    summaries jsonb;
begin
    select * into course_row from course where id = p_course_id;
    if not found then raise exception 'course not found or not owned'; end if;

    select jsonb_agg(jsonb_build_object(
               'enrollment_id', e.id,
               'student_id', s.id,
               'first_name', s.first_name,
               'last_name', s.last_name,
               'preferred_name', s.preferred_name,
               'pronouns', s.pronouns,
               'student_number', s.student_number,
               'email', s.email,
               'date_of_birth', s.date_of_birth,
               'designations', e.designations,
               'enrolled_at', e.enrolled_at,
               'roster_position', e.roster_position,
               'is_flagged', e.is_flagged
           ) order by e.roster_position, s.last_name, s.first_name)
      into students
      from enrollment e join student s on s.id = e.student_id
     where e.course_id = p_course_id and e.withdrawn_at is null;

    select jsonb_agg(jsonb_build_object(
               'id', a.id,
               'title', a.title,
               'description', a.description,
               'category_id', a.category_id,
               'score_mode', a.score_mode,
               'max_points', a.max_points,
               'weight', a.weight,
               'evidence_type', a.evidence_type,
               'rubric_id', a.rubric_id,
               'module_id', a.module_id,
               'collab_mode', a.collab_mode,
               'collab_config', a.collab_config,
               'has_rubric', a.rubric_id is not null,
               'date_assigned', a.date_assigned,
               'due_date', a.due_date,
               'display_order', a.display_order,
               'core_competency_ids', to_jsonb(a.core_competency_ids),
               'created_at', a.created_at,
               'is_draft', a.is_draft,
               'students_see_factored', a.students_see_factored,
               'tag_ids', coalesce((
                   select jsonb_agg(at.tag_id order by t.display_order, t.label)
                     from assessment_tag at
                     join tag t on t.id = at.tag_id
                    where at.assessment_id = a.id
               ), '[]'::jsonb)
           ) order by a.display_order, a.created_at)
      into assessments
      from assessment a where a.course_id = p_course_id;

    select jsonb_agg(jsonb_build_object(
               'id', cat.id, 'name', cat.name,
               'weight', cat.weight, 'display_order', cat.display_order, 'calc_mode', cat.calc_mode
           ) order by cat.display_order)
      into categories
      from category cat where cat.course_id = p_course_id;

    select jsonb_agg(jsonb_build_object(
               'id', m.id,
               'course_id', m.course_id,
               'name', m.name,
               'color', m.color,
               'display_order', m.display_order,
               'created_at', m.created_at,
               'updated_at', m.updated_at
           ) order by m.display_order)
      into modules
      from module m where m.course_id = p_course_id;

    with pairs as (
        select e.id as eid, a.id as aid,
               fv_assessment_overall(e.id, a.id) as ov
          from enrollment e cross join assessment a
         where e.course_id = p_course_id and e.withdrawn_at is null
           and a.course_id = p_course_id
    )
    select jsonb_object_agg(eid, cells_per_student)
      into cells
      from (
        select eid, jsonb_object_agg(
                       aid,
                       jsonb_build_object(
                           'kind', (ov).kind, 'value', (ov).value,
                           'score', (
                               select jsonb_build_object(
                                          'id', sc.id,
                                          'value', sc.value,
                                          'status', sc.status, 'out_of', sc.out_of,
                                          'comment', sc.comment,
                                          'scored_at', sc.scored_at,
                                          'updated_at', sc.updated_at
                                      )
                                 from score sc
                                where sc.enrollment_id = p.eid
                                  and sc.assessment_id = p.aid
                           ),
                           'tag_scores', coalesce((
                               select jsonb_agg(jsonb_build_object(
                                          'tag_id', ts.tag_id,
                                          'value', ts.value, 'modifier', ts.modifier
                                      ) order by ts.tag_id)
                                 from tag_score ts
                                where ts.enrollment_id = p.eid
                                  and ts.assessment_id = p.aid
                           ), '[]'::jsonb),
                           'rubric_scores', coalesce((
                               select jsonb_agg(jsonb_build_object(
                                          'criterion_id', rs.criterion_id,
                                          'value', rs.value, 'modifier', rs.modifier
                                      ) order by rs.criterion_id)
                                 from rubric_score rs
                                where rs.enrollment_id = p.eid
                                  and rs.assessment_id = p.aid
                           ), '[]'::jsonb)
                       )
                   ) as cells_per_student
          from pairs p group by eid
      ) x;

    select jsonb_object_agg(
               e.id,
               jsonb_build_object(
                   'letter', case when course_row.grading_system in ('letter','both')
                       then fv_course_letter_pipeline(e.id, p_course_id) else null end,
                   'overall_proficiency', case when course_row.grading_system in ('proficiency','both')
                       then fv_overall_proficiency(e.id, p_course_id) else null end,
                   'counts', fv_status_counts(e.id, p_course_id)
               )
           )
      into summaries
      from enrollment e
     where e.course_id = p_course_id and e.withdrawn_at is null;

    return jsonb_build_object(
        'course', to_jsonb(course_row),
        'students', coalesce(students, '[]'::jsonb),
        'assessments', coalesce(assessments, '[]'::jsonb),
        'categories', coalesce(categories, '[]'::jsonb),
        'modules', coalesce(modules, '[]'::jsonb),
        'cells', coalesce(cells, '{}'::jsonb),
        'row_summaries', coalesce(summaries, '{}'::jsonb)
    );
end;
$function$;

-- OLD-FUNCTIONS-END
commit;

-- Undo of 2026121711_assessment_deleted_at.sql. Run it before recently-deleted-10-undo.sql.
-- Puts back the functions as they were before it, and drops the two columns; it refuses while any piece is in Recently Deleted. Safe without the file and safe twice.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
do $guard$
declare
    _f record;
    _h boolean;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('student_submit._listed(public.assessment,date)', 'ee5745a778e8ac1cb56f013d1c3e034e', 'student_submit._listed(public.assessment,date)', '2ac03ef178fe39c1189a993d2d33915f'),
            ('student_submit.quiz_fix(text,uuid,uuid,jsonb,text)', '2046b1f068dec7c99c2f1e5a01b9431b', 'student_submit.quiz_fix(text,uuid,uuid,jsonb,text)', 'b7e41e3c8b46c288d64b8a3979784c98'),
            ('student_submit.rec_take_list(text,uuid,uuid,text,text)', 'e1b5762bc51a1ad2579320cdd5af4176', 'student_submit.rec_take_list(text,uuid,uuid,text,text)', 'e9dfa6b3236e9978e69f76435933aeaf'),
            ('student_submit.reply(text,uuid,uuid,jsonb,text)', '01e34733cb432bd27b9d463486c873ba', 'student_submit.reply(text,uuid,uuid,jsonb,text)', '2909b9b27ad2381a1092bdcbdfc5fae7'),
            ('student_submit.revision_finish(text,uuid,uuid,jsonb,text)', 'c318d2887499162bb1e8fe708f3ed923', 'student_submit.revision_finish(text,uuid,uuid,jsonb,text)', 'c2f2247d16c5d30b96a8cfe574095ac8'),
            ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', '8b4fd3d2811030d75d721c1bee3113f6', 'student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', 'abba039008d9216bf0aab43e519cf634'),
            ('student_submit.revision_unsend(text,uuid,uuid,text)', '2f462712bd33bba734fd4419652c8b9f', 'student_submit.revision_unsend(text,uuid,uuid,text)', '60974cac0ae4822f7218afa80e84415a'),
            ('student_submit.seen(text,uuid,uuid[],text)', '74a9d8ec7adf0d056ccb8294eea716de', 'student_submit.seen(text,uuid,uuid[],text)', 'f779f7dacc79d5ce24b3238a8d2802a2'),
            ('student_submit.teacher_original_link(uuid,uuid)', 'a714a04ebd64eef0459b4fab7a9acf8d', 'student_submit.teacher_original_link(uuid,uuid)', 'cd1e078dfade23e9c2f8459527e80429')
            -- FINGERPRINTS-END
        ) as v(old_sig, old_md5, new_sig, new_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.old_sig))) is distinct from _f.old_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.new_sig))) is distinct from _f.new_md5 then
            raise exception '% is neither as the file left it nor as it was before it. Nothing was changed.', _f.new_sig;
        end if;
    end loop;
    if exists (select 1 from pg_attribute where attrelid = 'public.assessment'::regclass and attname = 'deleted_at' and not attisdropped) then
        execute 'select exists (select 1 from public.assessment where deleted_at is not null)' into _h;
        if _h then
            raise exception 'An assessment is in Recently Deleted: restore or delete it for good first (or use recently-deleted-stop.sql). Nothing was changed.';
        end if;
    end if;
end
$guard$;

-- OLD-FUNCTIONS-BEGIN
CREATE OR REPLACE FUNCTION student_submit._listed(p_assessment assessment, p_today date)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO ''
AS $function$
    select not p_assessment.is_draft
       and (p_assessment.date_assigned is null or p_assessment.date_assigned <= p_today)
$function$;

CREATE OR REPLACE FUNCTION student_submit.quiz_fix(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_fixes jsonb, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _s     jsonb := student_submit._session_class(p_session_token, p_enrollment_id);
    _r     jsonb;
    _t     uuid;
    _it    jsonb;
    _q     quiz_question%rowtype;
    _a     jsonb;
    _why   text;
    _rows  jsonb := '[]'::jsonb;
    _no    jsonb;
    _at    timestamptz;
    -- What is trimmed from both ends of What Went Wrong: ASCII white space and the no-break spaces 160 and 8239, as
    -- every typed answer is (quiz_save, fv_private.quiz_answer_of).
    _edges constant text := chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(32) || chr(160) || chr(8239);
begin
    if _s ? 'error' then
        return jsonb_build_object('ok', false, 'error', _s->>'error');
    end if;
    -- The quiz for key share, then this student's quiz lock, as quiz_send takes them. No class lock: nothing here
    -- writes a grade or the grade's copy.
    perform 1 from quiz z where z.assessment_id = p_assessment_id
       and exists (select 1 from assessment a where a.id = z.assessment_id and a.course_id = (_s->>'course_id')::uuid) for key share;
    if not found then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    perform pg_advisory_xact_lock(hashtext('fv.quiz'), hashtext(p_assessment_id::text || ':' || p_enrollment_id::text));
    -- What this student is shown now, read after the locks: an answer is fixed only where that view offers it.
    _r := student_submit.quiz_result(p_session_token, p_enrollment_id, p_assessment_id, p_ip_hash);
    if not coalesce((_r->>'ok')::boolean, false) then
        return jsonb_build_object('ok', false, 'error', coalesce(_r->>'error', 'not_found'));
    end if;
    if not coalesce((_r->>'returned')::boolean, false) or jsonb_typeof(_r->'corrections') is distinct from 'object' then
        return jsonb_build_object('ok', false, 'error', 'not_fixable');
    end if;
    -- The try that was returned, as quiz_result reads it: the returned copy while a draft waits, else the grade's.
    select ((case when g.is_draft then g.returned_copy else public._grade_copy(p_enrollment_id, p_assessment_id) end)->'quiz'->>'try')::uuid
      into _t
      from grade_return g where g.enrollment_id = p_enrollment_id and g.assessment_id = p_assessment_id;
    -- Sent already: the fixes stand, and the same call again answers as the first did.
    if coalesce((_r->'corrections'->>'sent')::boolean, false) then
        return jsonb_build_object('ok', true, 'sent_at', (select max(f.sent_at) from quiz_fix f where f.attempt_id = _t));
    end if;
    if _t is null or jsonb_typeof(p_fixes) is distinct from 'array' or jsonb_array_length(p_fixes) not between 1 and 100 then
        return jsonb_build_object('ok', false, 'error', case when _t is null then 'not_fixable' else 'bad_fixes' end);
    end if;
    for _it in select v from jsonb_array_elements(p_fixes) v loop
        if (case when jsonb_typeof(_it) <> 'object' then true
                 else _it - 'question_id' - 'answer' - 'why' <> '{}'::jsonb or not (_it ? 'question_id' and _it ? 'answer')
                      or jsonb_typeof(_it->'question_id') <> 'string' or not pg_input_is_valid(_it->>'question_id', 'uuid')
                      or coalesce(jsonb_typeof(_it->'why'), 'null') not in ('string', 'null') end) then
            return jsonb_build_object('ok', false, 'error', 'bad_fixes');
        end if;
        -- A question the view offers to fix, named once.
        if not exists (select 1 from jsonb_array_elements(_r->'questions') x
                        where x->>'id' = lower(_it->>'question_id') and (x->>'can_fix')::boolean)
           or exists (select 1 from jsonb_array_elements(_rows) y where y->>'question_id' = lower(_it->>'question_id')) then
            return jsonb_build_object('ok', false, 'error', 'not_fixable');
        end if;
        select * into _q from quiz_question x
         where x.id = (_it->>'question_id')::uuid and x.assessment_id = p_assessment_id and x.archived_at is null;
        if not found then
            return jsonb_build_object('ok', false, 'error', 'not_fixable');
        end if;
        -- The answer's shape for its kind, as quiz_save checks it. A fix is an answer: none is refused.
        _a := null;
        if _q.kind = 'choice' then
            if jsonb_typeof(_it->'answer') = 'array'
               and jsonb_array_length(_it->'answer') between 1 and (case when _q.multiple then 20 else 1 end)
               and not exists (select 1 from jsonb_array_elements(_it->'answer') r
                                where not exists (select 1 from jsonb_array_elements(_q.choices) c where c->'id' = r))
               and (select count(distinct r) from jsonb_array_elements(_it->'answer') r) = jsonb_array_length(_it->'answer') then
                select jsonb_agg(r order by (r #>> '{}') collate "C") into _a from jsonb_array_elements(_it->'answer') r;
            end if;
        elsif _q.kind = 'true_false' then
            if jsonb_typeof(_it->'answer') = 'boolean' then
                _a := _it->'answer';
            end if;
        elsif _q.kind in ('short', 'blanks', 'match', 'order') or (_q.kind = 'number' and jsonb_typeof(_it->'answer') = 'string') then
            _a := fv_private.quiz_answer_of(_q.kind, _q.choices, _q.body, _it->'answer');
        elsif _q.kind = 'number' then
            if jsonb_typeof(_it->'answer') = 'number' and abs((_it->'answer' #>> '{}')::numeric) <= 1e12 then
                _a := _it->'answer';
            end if;
        end if;
        if _a is null then
            return jsonb_build_object('ok', false, 'error', 'bad_answer', 'question_id', _q.id);
        end if;
        _why := nullif(btrim(_it->>'why', _edges), '');
        if char_length(_why) > 500 then
            return jsonb_build_object('ok', false, 'error', 'bad_fixes');
        end if;
        _rows := _rows || jsonb_build_object('question_id', _q.id, 'answer', _a, 'why', _why);
    end loop;
    _no := student_submit._write_limit((_s->>'card_id')::uuid, 'quiz', 600);
    if _no is not null then
        return _no;
    end if;
    _at := clock_timestamp();
    insert into quiz_fix (attempt_id, question_id, assessment_id, answer, why, sent_at)
    select _t, (y->>'question_id')::uuid, p_assessment_id, y->'answer', y->>'why', _at
      from jsonb_array_elements(_rows) y;
    return jsonb_build_object('ok', true, 'sent_at', _at);
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit.rec_take_list(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_device text, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
-- The student's own unfinished takes (one piece's, or every piece's when p_assessment_id is null). Reads only.
declare
    _in jsonb := _session_class(p_session_token, p_enrollment_id);
begin
    if _in ? 'error' then return jsonb_build_object('ok', false, 'error', _in->>'error'); end if;
    if not exists (select 1 from enrollment e where e.id = p_enrollment_id and e.withdrawn_at is null) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    return jsonb_build_object('ok', true, 'takes', coalesce((
        select jsonb_agg(_take_json(t, p_device) order by t.started_at, t.id)
          from recording_take t
         where t.enrollment_id = p_enrollment_id and (p_assessment_id is null or t.assessment_id = p_assessment_id)), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit.reply(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_reply jsonb, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _no    jsonb;
    _in    jsonb;
    _k     text;
    _sense text;
    _more  text;
    _plan  text;
    _f     feedback_reflection%rowtype;
begin
    if p_assessment_id is null then
        raise exception 'an assessment is needed' using errcode = '22023';
    end if;
    if p_reply is null or jsonb_typeof(p_reply) <> 'object' then
        raise exception 'the reply must be an object' using errcode = '22023';
    end if;
    for _k in select jsonb_object_keys(p_reply) loop
        if _k not in ('sense_now', 'follow_up', 'plan') then
            raise exception 'unknown field %', _k using errcode = '22023';
        end if;
    end loop;
    _sense := p_reply->>'sense_now';
    if jsonb_typeof(p_reply->'sense_now') is distinct from 'string' or _sense not in ('yes', 'not_sure') then
        raise exception 'sense_now must be yes or not_sure' using errcode = '22023';
    end if;
    if p_reply ? 'follow_up' and jsonb_typeof(p_reply->'follow_up') not in ('string', 'null') then
        raise exception 'follow_up must be text' using errcode = '22023';
    end if;
    _more := nullif(btrim(p_reply->>'follow_up'), '');
    if _more is not null and (_sense <> 'not_sure' or char_length(_more) > 1000) then
        raise exception 'a follow_up of 1 to 1000 characters goes only with not_sure' using errcode = '22023';
    end if;
    if p_reply ? 'plan' and jsonb_typeof(p_reply->'plan') not in ('string', 'null') then
        raise exception 'plan must be text' using errcode = '22023';
    end if;
    _plan := nullif(btrim(p_reply->>'plan'), '');
    if _plan is not null and (_sense <> 'yes' or char_length(_plan) > 1000) then
        raise exception 'a plan of 1 to 1000 characters goes only with yes' using errcode = '22023';
    end if;

    _in := _send_session(p_session_token, p_enrollment_id);
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    -- E6: thirty reflections and replies an hour for a card, counted before the class's lock is taken
    _no := student_submit._write_limit((_in->>'card_id')::uuid, 'reflect', 30);
    if _no is not null then
        return _no;
    end if;
    perform public._grade_return_lock_first((_in->>'course_id')::uuid);
    if not exists (select 1 from enrollment e where e.id = p_enrollment_id and e.withdrawn_at is null) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if not (select c.reflect_on_feedback from course c where c.id = (_in->>'course_id')::uuid) then
        return jsonb_build_object('ok', false, 'error', 'reflect_off');
    end if;
    select * into _f from feedback_reflection
     where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id and course_id = (_in->>'course_id')::uuid
       for update;
    if not found then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    -- 2026121702: the piece is taken back: the reflection and its answers are hidden with it
    if exists (select 1 from grade_return tb where tb.enrollment_id = p_enrollment_id and tb.assessment_id = p_assessment_id
                                               and tb.taken_back_at is not null) then
        return jsonb_build_object('ok', false, 'error', 'not_returned');
    end if;
    if _f.answer is null then
        return jsonb_build_object('ok', false, 'error', 'not_answered');
    end if;
    if _more is not null and _f.follow_up is not null and _f.follow_up is distinct from _more then
        return jsonb_build_object('ok', false, 'error', 'already_asked');
    end if;
    update feedback_reflection
       set sense_now = _sense,
           sense_now_at = case when sense_now is distinct from _sense then now() else coalesce(sense_now_at, now()) end,
           follow_up = coalesce(follow_up, _more),
           plan_at = case when _plan is null then plan_at when _plan is distinct from plan then now() else plan_at end,
           plan = coalesce(_plan, plan),
           updated_at = now()
     where id = _f.id
    returning * into _f;
    return jsonb_build_object('ok', true, 'reflection', jsonb_build_object(
        'sense_now', _f.sense_now, 'follow_up', _f.follow_up, 'plan', _f.plan, 'answer', _f.answer,
        'follow_up_answer', _f.follow_up_answer));
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit.revision_finish(p_session_token text, p_enrollment_id uuid, p_submission_id uuid, p_files jsonb, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _in      jsonb;
    _course  course%rowtype;
    _sub     submission%rowtype;
    _r       revision_request%rowtype;
    _st      jsonb;
    _state   jsonb;
    _expired boolean;
    _old     uuid;
    _version smallint;
begin
    if p_submission_id is null then
        raise exception 'a submission is needed' using errcode = '22023';
    end if;
    -- 2026112702: no files is a finish only for a send that carries writing.
    perform public._work_check_send_files(p_submission_id, p_files);
    _in := _send_session(p_session_token, p_enrollment_id);
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    perform public._grade_return_lock_first((_in->>'course_id')::uuid);
    select * into _course from course where id = (_in->>'course_id')::uuid;

    _expired := exists (select 1 from submission
                         where id = p_submission_id and enrollment_id = p_enrollment_id and course_id = _course.id
                           and sent_by = 'student' and state = 'sending' and created_at < now() - public._work_hold());
    perform public._work_drop_expired(_course.id);
    if _expired then
        return jsonb_build_object('ok', false, 'error', 'expired');
    end if;

    -- This student's own revision send (a version above 1), and no one else's.
    select * into _sub from submission
     where id = p_submission_id and enrollment_id = p_enrollment_id and course_id = _course.id
       and sent_by = 'student' and version > 1
       for update;
    if not found then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if _sub.state = 'sent' then
        return jsonb_build_object('ok', true, 'replayed', true, 'submission_id', _sub.id, 'version', _sub.version,
                                  'sent_at', _sub.sent_at, 'late', _sub.is_late,
                                  'pages', (select count(*) from submission_file f where f.submission_id = _sub.id));
    end if;
    if not exists (select 1 from enrollment e
                    where e.id = p_enrollment_id and e.course_id = _course.id and e.withdrawn_at is null) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if not _course.send_work then
        return jsonb_build_object('ok', false, 'error', 'send_off');
    end if;
    if (select a.students_send from assessment a where a.id = _sub.assessment_id) = 'nothing' then
        return jsonb_build_object('ok', false, 'error', 'not_taking_work');
    end if;
    if exists (select 1 from jsonb_array_elements(p_files) x
                where not exists (select 1 from submission_file f
                                   where f.submission_id = _sub.id and f.id = (x->>'file_id')::uuid)) then
        raise exception 'a file is not one of this send''s' using errcode = '22023';
    end if;
    perform public._revision_settle(p_enrollment_id, _sub.assessment_id, false);
    select * into _r from revision_request
     where assessment_id = _sub.assessment_id and enrollment_id = p_enrollment_id and state = 'open';
    _st := case when _r.id is null then null else public._revision_state(_r.id) end;
    if _r.id is null or _st->>'state' in ('grading', 'returned') then
        perform set_config('fv.work_removal_reason', 'abandoned', true);
        delete from submission where id = _sub.id;
        perform set_config('fv.work_removal_reason', '', true);
        return jsonb_build_object('ok', false, 'error', case when _r.id is null then 'no_revision' else 'grading_started' end);
    end if;
    -- The version this request takes now, as revision_start reckons it: the
    -- revision in (replaced), else the next. A send begun under a request
    -- taken back and asked again is not it: dropped, with an answer.
    _version := coalesce((_st->>'revision_version')::smallint,
                         (select max(s.version) from submission s
                           where s.assessment_id = _sub.assessment_id and s.enrollment_id = p_enrollment_id and s.state = 'sent') + 1,
                         _r.first_version + 1);
    if _sub.version <> _version then
        perform set_config('fv.work_removal_reason', 'abandoned', true);
        delete from submission where id = _sub.id;
        perform set_config('fv.work_removal_reason', '', true);
        return jsonb_build_object('ok', false, 'error', 'request_changed');
    end if;

    _state := public._work_files_state(_sub.id, p_files);
    if _state->'missing' <> '[]'::jsonb then
        return jsonb_build_object('ok', false, 'error', 'missing_pages', 'missing', _state->'missing');
    end if;
    if _state->'bad' <> '[]'::jsonb then
        return jsonb_build_object('ok', false, 'error', 'bad_file', 'files', _state->'bad');
    end if;

    perform public._work_settle_files(_sub.id, p_files);
    -- The revision it replaces, if one is in: the student's own pages go;
    -- pages the teacher added to it move to the new one, after its pages.
    _old := (_st->>'revision_submission_id')::uuid;
    if _old is not null then
        if (select s.sent_by from submission s where s.id = _old) <> 'student' then
            perform set_config('fv.work_removal_reason', 'abandoned', true);
            delete from submission where id = _sub.id;
            perform set_config('fv.work_removal_reason', '', true);
            return jsonb_build_object('ok', false, 'error', 'cannot_change');
        end if;
        update submission_file f
           set submission_id = _sub.id,
               page = (select count(*) from submission_file t where t.submission_id = _sub.id) + x.rn
          from (select t.id, row_number() over (order by t.page, t.id) as rn
                  from submission_file t where t.submission_id = _old and t.added_by = 'teacher') x
         where f.id = x.id;
        perform set_config('fv.work_removal_reason', 'replace', true);
        delete from submission where id = _old;
        perform set_config('fv.work_removal_reason', '', true);
    end if;
    update submission
       set state = 'sent', sent_at = now(), updated_at = now(),
           is_late = _r.revise_by is not null and (now() at time zone public._fv_timezone(_course.timezone))::date > _r.revise_by
     where id = _sub.id
    returning * into _sub;
    -- 2026112702: the draft it was sent from is done (a newer draft is kept).
    perform public._writing_draft_done(_sub.id);
    -- Grading of the revision starts when the grade next changes; it is
    -- returned by the next Return that gives a grade (returned_at as it is
    -- now, read under the class's lock: a Return that held the class while
    -- this send waited came before it).
    update revision_request
       set grade_mark = (select md5(coalesce(g.working_copy::text, '')) from (select 1) one
                           left join grade_return g on g.enrollment_id = p_enrollment_id and g.assessment_id = _sub.assessment_id),
           revision_in_at = _sub.sent_at,
           in_returned_at = (select g.returned_at from grade_return g
                              where g.enrollment_id = p_enrollment_id and g.assessment_id = _sub.assessment_id),
           updated_at = now()
     where id = _r.id;
    return jsonb_build_object('ok', true, 'replayed', false, 'submission_id', _sub.id, 'version', _sub.version,
                              'sent_at', _sub.sent_at, 'late', _sub.is_late,
                              'pages', (select count(*) from submission_file f where f.submission_id = _sub.id));
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit.revision_start(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_pages jsonb, p_note text, p_request_id uuid, p_ip_hash text, p_draft_rev integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _in      jsonb;
    _card    uuid;
    _course  course%rowtype;
    _a       assessment%rowtype;
    _r       revision_request%rowtype;
    _st      jsonb;
    _sub     submission%rowtype;
    _expired boolean;
    _version smallint;
    _n       int;
    _oldest  timestamptz;
    _late    boolean;
    _id      uuid;
    _took    jsonb;
begin
    if p_request_id is null then
        raise exception 'a request id is needed' using errcode = '22023';
    end if;
    if p_assessment_id is null then
        raise exception 'an assessment is needed' using errcode = '22023';
    end if;
    -- 2026112702: a revision with writing (p_draft_rev) may have no pages; pages it has keep the rule.
    if p_draft_rev is null or p_pages is distinct from '[]'::jsonb then
        perform public._work_check_pages(p_pages);
    end if;
    if char_length(coalesce(p_note, '')) > 1000 then
        raise exception 'the note is over 1000 characters' using errcode = '22023';
    end if;

    _in := _send_session(p_session_token, p_enrollment_id);
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    _card := (_in->>'card_id')::uuid;
    perform public._grade_return_lock_first((_in->>'course_id')::uuid);
    select * into _course from course where id = (_in->>'course_id')::uuid;

    _expired := exists (select 1 from submission
                         where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id and sent_by = 'student'
                           and request_id = p_request_id and state = 'sending'
                           and created_at < now() - public._work_hold());
    perform public._work_drop_expired(_course.id);

    if not exists (select 1 from enrollment e
                    where e.id = p_enrollment_id and e.course_id = _course.id and e.withdrawn_at is null) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if not _course.send_work then
        return jsonb_build_object('ok', false, 'error', 'send_off');
    end if;
    select * into _a from assessment where id = p_assessment_id and course_id = _course.id;
    if _a.id is null then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if _a.students_send = 'nothing' then
        return jsonb_build_object('ok', false, 'error', 'not_taking_work');
    end if;
    if _expired then
        return jsonb_build_object('ok', false, 'error', 'expired');
    end if;

    -- The same request again: the same answer, nothing new made or counted.
    select * into _sub from submission
     where assessment_id = _a.id and enrollment_id = p_enrollment_id and sent_by = 'student' and request_id = p_request_id;
    if found then
        return jsonb_build_object('ok', true, 'replayed', true, 'submission_id', _sub.id, 'state', _sub.state,
                                  'version', _sub.version, 'bucket', public._work_bucket(), 'late', _sub.is_late,
                                  'finish_by', case when _sub.state = 'sending' then _sub.created_at + public._work_hold() end,
                                  'files', case when _sub.state = 'sending' then public._work_upload_json(_sub.id) else '[]'::jsonb end);
    end if;

    -- 2026121702: the piece is taken back. (Not "not returned": a Return for Revision on marks with no grade leaves
    -- no returned date, and that revision starts.)
    if exists (select 1 from grade_return tb where tb.enrollment_id = p_enrollment_id and tb.assessment_id = _a.id
                                            and tb.taken_back_at is not null) then
        return jsonb_build_object('ok', false, 'error', 'not_returned');
    end if;
    perform public._revision_settle(p_enrollment_id, _a.id, false);
    select * into _r from revision_request where assessment_id = _a.id and enrollment_id = p_enrollment_id and state = 'open';
    if _r.id is null then
        return jsonb_build_object('ok', false, 'error', 'no_revision');
    end if;
    _st := public._revision_state(_r.id);
    if _st->>'state' in ('grading', 'returned') then
        return jsonb_build_object('ok', false, 'error', 'grading_started');
    end if;
    -- A revision in and not yet graded is replaced at the finish, and keeps
    -- its version; otherwise this is the next version.
    _version := coalesce((_st->>'revision_version')::smallint,
                         (select max(s.version) from submission s
                           where s.assessment_id = _a.id and s.enrollment_id = p_enrollment_id and s.state = 'sent') + 1,
                         _r.first_version + 1);

    -- 2026120205: a kind of work the piece does not take (pages or writing) is refused here, before
    -- anything is stored.
    if _kind_off(public._work_takes(_a.students_send, _a.takes_photos, _a.takes_writing, _a.takes_recording, _a.takes_link),
                 p_pages, p_draft_rev is not null) then
        return jsonb_build_object('ok', false, 'error', 'kind_off');
    end if;

    -- 2026112702: the writing is the student's draft at the revision the phone saved last, not empty.
    if p_draft_rev is not null then
        _took := public._writing_take(p_enrollment_id, _a.id, p_draft_rev);
        if _took is not null then
            return _took;
        end if;
    end if;

    -- Twenty sends an hour for one card, counted as Batch B counts them.
    delete from send_log where at < now() - interval '1 day';
    select count(*), min(at) into _n, _oldest from send_log where card_id = _card and at > now() - interval '1 hour';
    if _n >= 20 then
        return jsonb_build_object('ok', false, 'error', 'too_many',
                                  'retry_after_s', greatest(1, ceil(extract(epoch from (_oldest + interval '1 hour' - now())))::int));
    end if;

    -- A send this student started for the piece and never finished goes.
    perform set_config('fv.work_removal_reason', 'abandoned', true);
    delete from submission
     where assessment_id = _a.id and enrollment_id = p_enrollment_id and state = 'sending' and sent_by = 'student';
    perform set_config('fv.work_removal_reason', '', true);
    if public._work_class_full(_course.id, p_pages) is not null then
        return jsonb_build_object('ok', false, 'error', 'class_full');
    end if;

    _late := _r.revise_by is not null and (now() at time zone public._fv_timezone(_course.timezone))::date > _r.revise_by;
    insert into send_log (card_id) values (_card);
    _id := public._work_begin(_course.id, _a.id, p_enrollment_id, 'student', 'new', null,
                              p_pages, p_note, null, _late, _card, p_request_id);
    update submission set version = _version where id = _id;
    if p_draft_rev is not null then
        perform public._writing_attach(_id, p_draft_rev);
    end if;
    return jsonb_build_object('ok', true, 'replayed', false, 'submission_id', _id, 'state', 'sending', 'version', _version,
                              'bucket', public._work_bucket(), 'late', _late,
                              'finish_by', now() + public._work_hold(),
                              'files', public._work_upload_json(_id));
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit.revision_unsend(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _in        jsonb;
    _course    uuid;
    _r         revision_request%rowtype;
    _st        jsonb;
    _old       uuid;
    _cancelled int;
    _pages     int;
begin
    if p_assessment_id is null then
        raise exception 'an assessment is needed' using errcode = '22023';
    end if;
    _in := _send_session(p_session_token, p_enrollment_id);
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    _course := (_in->>'course_id')::uuid;
    perform public._grade_return_lock_first(_course);
    perform public._work_drop_expired(_course);
    if not exists (select 1 from assessment a where a.id = p_assessment_id and a.course_id = _course) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    perform set_config('fv.work_removal_reason', 'abandoned', true);
    delete from submission
     where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id and state = 'sending'
       and sent_by = 'student' and version > 1;
    get diagnostics _cancelled = row_count;
    perform set_config('fv.work_removal_reason', '', true);

    perform public._revision_settle(p_enrollment_id, p_assessment_id, false);
    select * into _r from revision_request where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id and state = 'open';
    _st := case when _r.id is null then null else public._revision_state(_r.id) end;
    _old := (_st->>'revision_submission_id')::uuid;
    if _r.id is null
       and (select r.state from revision_request r where r.assessment_id = p_assessment_id and r.enrollment_id = p_enrollment_id
             order by r.created_at desc, r.id limit 1) = 'done'
       and exists (select 1 from submission s
                    where s.assessment_id = p_assessment_id and s.enrollment_id = p_enrollment_id and s.state = 'sent' and s.version > 1) then
        -- the revision was returned: it is the teacher's now, as a graded first version is
        return jsonb_build_object('ok', false, 'error', 'grading_started');
    end if;
    if _old is null then
        return jsonb_build_object('ok', true, 'unsent', false, 'cancelled', _cancelled > 0, 'pages', 0);
    end if;
    if _st->>'state' <> 'sent' then
        return jsonb_build_object('ok', false, 'error', 'grading_started');
    end if;
    if (select s.sent_by from submission s where s.id = _old) <> 'student'
       or exists (select 1 from submission_file f where f.submission_id = _old and f.added_by = 'teacher') then
        return jsonb_build_object('ok', false, 'error', 'cannot_change');
    end if;
    select count(*) into _pages from submission_file f where f.submission_id = _old;
    -- 2026112702: the student's writing goes back to their draft (a newer draft is kept).
    perform public._writing_back_to_draft(_old);
    perform set_config('fv.work_removal_reason', 'unsend', true);
    delete from submission where id = _old;
    perform set_config('fv.work_removal_reason', '', true);
    update revision_request set grade_mark = null, revision_in_at = null, in_returned_at = null, updated_at = now() where id = _r.id;
    return jsonb_build_object('ok', true, 'unsent', true, 'cancelled', _cancelled > 0, 'pages', _pages);
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit.seen(p_session_token text, p_enrollment_id uuid, p_assessment_ids uuid[], p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _in jsonb := _session_class(p_session_token, p_enrollment_id);
    _n  int;
begin
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    -- grade_return is written only under the class's lock (2026110902, 4).
    perform public._grade_return_lock_first((_in->>'course_id')::uuid);
    insert into grade_return (enrollment_id, assessment_id, seen_at)
    select p_enrollment_id, a.id, clock_timestamp()
      from assessment a
     where a.id = any (coalesce(p_assessment_ids, '{}')) and a.course_id = (_in->>'course_id')::uuid
       -- a DIBELS benchmark is a reading record: nothing is returned, so nothing is seen (2026110905)
       and a.score_mode <> 'dibels'
       and exists (select 1 from enrollment e where e.id = p_enrollment_id)
     order by a.id
    on conflict (enrollment_id, assessment_id) do update set seen_at = excluded.seen_at;
    get diagnostics _n = row_count;
    return jsonb_build_object('ok', true, 'seen', _n);
end;
$function$;

CREATE OR REPLACE FUNCTION student_submit.teacher_original_link(p_teacher_id uuid, p_submission_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
-- The name of a ready original, for the class's teacher only, with the piece's title and the student's name
-- for the downloaded file's name. The edge function makes a 60-second link that downloads it, never shows it.
declare
    _r jsonb;
begin
    if not _original_teachers(p_teacher_id, p_submission_id) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    select jsonb_build_object('ok', true, 'bucket', 'work-originals', 'path', o.path, 'bytes', o.bytes, 'kind', split_part(o.path, '.', 2),
                              'title', a.title, 'first', st.first_name, 'last', st.last_name)
      into _r
      from submission_original o
      join submission s on s.id = o.submission_id
      join assessment a on a.id = s.assessment_id
      join enrollment e on e.id = s.enrollment_id
      join student st on st.id = e.student_id
     where o.submission_id = p_submission_id and o.status = 'ready';
    return coalesce(_r, jsonb_build_object('ok', false, 'error', 'not_found'));
end;
$function$;

-- OLD-FUNCTIONS-END
drop index if exists public.assessment_deleted_idx;
alter table public.assessment drop column if exists deleted_changed_at;
alter table public.assessment drop column if exists deleted_at;
commit;

-- Undo of 2026121710_score_history_stands_alone.sql. Run the undo files newest first: recently-deleted-16-undo.sql, recently-deleted-15-undo.sql, recently-deleted-14-undo.sql, recently-deleted-13-undo.sql, recently-deleted-12-undo.sql, recently-deleted-11-undo.sql, recently-deleted-10-undo.sql.
-- Puts back the functions as they were before it and the tables as they were (the history of scores deleted since goes). Safe without the file and safe twice.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
do $guard$
declare
    _f record;
    _h boolean;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('fv_private.score_audit_row()', 'f52a6421688de78830673b53ff7eb69f', 'fv_private.score_audit_row()', '0c033a3f6572c5b71b4352e777de0240')
            -- FINGERPRINTS-END
        ) as v(old_sig, old_md5, new_sig, new_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.old_sig))) is distinct from _f.old_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.new_sig))) is distinct from _f.new_md5 then
            raise exception '% is neither as the file left it nor as it was before it. Nothing was changed.', _f.new_sig;
        end if;
    end loop;
end
$guard$;

-- OLD-FUNCTIONS-BEGIN
CREATE OR REPLACE FUNCTION fv_private.score_audit_row()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if old.value is distinct from new.value or old.status is distinct from new.status then
        insert into score_audit (score_id, changed_by, old_value, new_value, old_status, new_status)
        values (new.id, (select auth.uid()), old.value, new.value, old.status, new.status);
    end if;
    return null;
end;
$function$;

-- OLD-FUNCTIONS-END
drop trigger if exists score_audit_gone on public.enrollment;
drop function if exists fv_private.score_audit_gone();
drop trigger if exists grade_audit on public.score;
create trigger grade_audit after insert or update on public.score for each row execute function fv_private.score_audit_row();
-- The history of a score no longer there (cleared, or its piece deleted for good) goes: the key to score is back.
delete from public.score_audit h where h.score_id is null or not exists (select 1 from public.score s where s.id = h.score_id);
alter table public.score_audit alter column score_id set not null;
do $key$
begin
    if not exists (select 1 from pg_constraint where conname = 'score_audit_score_id_fkey') then
        alter table public.score_audit add constraint score_audit_score_id_fkey foreign key (score_id) references public.score(id) on delete cascade;
    end if;
end
$key$;
drop trigger if exists same_teacher on public.score_audit;
create trigger same_teacher before insert or update of score_id, changed_by on public.score_audit
    for each row execute function fv_private.same_teacher('score_id:score', 'changed_by:teacher');
drop policy if exists score_audit_read on public.score_audit;
create policy score_audit_read on public.score_audit for select to public
    using ((exists (select 1 from public.score s where ((s.id = score_audit.score_id) and public.fv_owns_enrollment(s.enrollment_id)))));
drop index if exists public.score_audit_cell_idx;
alter table public.score_audit drop column if exists enrollment_id;
alter table public.score_audit drop column if exists assessment_id;
alter table public.score_audit drop column if exists course_id;
commit;
