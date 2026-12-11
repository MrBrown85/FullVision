-- Undo of ../2026121004_grade_audit_by_trigger.sql. Deletes no row.
--
-- Drops the two grade_audit triggers and the four fv_private functions the file adds, and puts back, byte for byte
-- and with their grants, the seven functions it replaced and the two helpers it dropped. Saves then write their audit
-- rows from the seven functions again, as before the file; audit rows the triggers wrote in between stay.
-- Fast stop, if saves fail after the apply: grade-audit-fast-stop.sql turns the two triggers off (saves then work and
-- write no audit row until this undo runs), under a lock that never holds up a read.
-- Locks: DROP TRIGGER takes ACCESS EXCLUSIVE on score and term_rating. While it waits for one, reads of that table
-- queue behind it too, so the lock timeout is 2 s (5 s until 2026-12-10, and the fast stop had none): with a
-- transaction open on either it stops with nothing changed, and can be run again.
-- Stops with nothing changed unless each function is as the file left it, or as this undo leaves it (safe to run
-- twice). Run as the owner of the tables and functions.
begin;

set local lock_timeout = '2s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f   record;
    _md5 text;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('public.clear_column_scores(uuid)', 'bdf852d2f758a969c1100db45bf61163', '2eef90e77ca6c84c36832bdd18bb53e5'),
            ('public.clear_row_scores(uuid,uuid)', 'e1047f31e6fba6bb440391d497829901', '326e27cf74efda1aba93850f4b64baed'),
            ('public.clear_score(uuid,uuid)', '7f374dfd28932a48b4356ef1a6038841', 'd8feb239565496f518c02803df0097a8'),
            ('public.set_score_status(uuid,uuid,text)', '292ce14dcbd7f86d76e9afda6fa3af20', '785597b37ce5d5fdb9b9c19f97c89fca'),
            ('public.upsert_score(uuid,uuid,numeric,smallint,numeric)', '3d9a25578ed55fb6645a4a9acf905f25', 'a2e5ab43d2362db70a03794c1e167557'),
            ('public.save_term_attendance(uuid,integer,integer,integer)', '7d3e45e3d5294cd37d384389ad3d65de', '0318d2cd0759862f20a15ea04531e127'),
            ('public.save_term_rating(uuid,integer,jsonb)', '007074d658bae37e5c732e5c9b2bae67', 'f76b9e4dd25e39241b1cd08a9a4eb3da'),
            ('public._score_audit_diff(uuid,numeric,numeric,text,text)', 'absent', '2f5d1bb44e726f189f029c3e955a84ea'),
            ('public._term_rating_audit_field(uuid,text,text,text)', 'absent', '23b66de03546627aa5583ca093946147'),
            ('fv_private.score_audit_row()', 'f52a6421688de78830673b53ff7eb69f', 'absent'),
            ('fv_private.term_rating_audit_row()', 'af9b51d88381f58c9d5be00ef1787ba6', 'absent'),
            ('fv_private.term_rating_audit_field(uuid,text,text,text)', '4a3a286c24acbbe48e747afc83837429', 'absent'),
            ('fv_private.term_rating_lists(uuid,jsonb)', '912ad835f768c744fae7d1723b25435d', 'absent')
            -- FINGERPRINTS-END
        ) as v(fn, applied, undone)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.applied and _md5 <> _f.undone then
            raise exception '% is not as 2026121004 left it (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.applied;
        end if;
    end loop;
end
$guard$;

drop trigger if exists grade_audit on public.score;
drop trigger if exists grade_audit on public.term_rating;

CREATE OR REPLACE FUNCTION public._score_audit_diff(p_score_id uuid, p_old_value numeric, p_new_value numeric, p_old_status text, p_new_status text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if not exists (select 1 from score s
                   where s.id = p_score_id and fv_owns_enrollment(s.enrollment_id)) then
        return;
    end if;
    if p_old_value is distinct from p_new_value
       or p_old_status is distinct from p_new_status then
        insert into score_audit (score_id, changed_by,
                                 old_value, new_value, old_status, new_status)
        values (p_score_id, (select auth.uid()),
                p_old_value, p_new_value, p_old_status, p_new_status);
    end if;
end; $function$;

CREATE OR REPLACE FUNCTION public._term_rating_audit_field(p_tr_id uuid, p_field text, p_old text, p_new text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
    if not fv_owns_term_rating(p_tr_id) then
        return;
    end if;
    if p_old is distinct from p_new then
        insert into term_rating_audit (term_rating_id, changed_by, field_changed, old_value, new_value)
        values (p_tr_id, (select auth.uid()), p_field, p_old, p_new);
    end if;
end; $function$;

CREATE OR REPLACE FUNCTION public.clear_column_scores(p_assessment_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _n int := 0; _s record;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    for _s in select id, value, status from score where assessment_id = p_assessment_id
    loop
        perform _score_audit_diff(_s.id, _s.value, null, _s.status, null);
        _n := _n + 1;
    end loop;

    delete from score        where assessment_id = p_assessment_id;
    delete from rubric_score where assessment_id = p_assessment_id;
    delete from tag_score    where assessment_id = p_assessment_id;
    return _n;
end; $function$;

CREATE OR REPLACE FUNCTION public.clear_row_scores(p_enrollment_id uuid, p_course_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _n int := 0; _s record;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    for _s in select s.id, s.value, s.status from score s
              join assessment a on a.id = s.assessment_id
              where s.enrollment_id = p_enrollment_id and a.course_id = p_course_id
    loop
        perform _score_audit_diff(_s.id, _s.value, null, _s.status, null);
        _n := _n + 1;
    end loop;

    delete from score
     where enrollment_id = p_enrollment_id
       and assessment_id in (select id from assessment where course_id = p_course_id);
    delete from rubric_score
     where enrollment_id = p_enrollment_id
       and assessment_id in (select id from assessment where course_id = p_course_id);
    delete from tag_score
     where enrollment_id = p_enrollment_id
       and assessment_id in (select id from assessment where course_id = p_course_id);
    return _n;
end; $function$;

CREATE OR REPLACE FUNCTION public.clear_score(p_enrollment_id uuid, p_assessment_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _old_v numeric; _old_s text; _keep boolean;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    select id, value, status,
           status is not null
           or nullif(btrim(comment), '') is not null
           or report_note is not null
      into _id, _old_v, _old_s, _keep
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
       for update;

    if _id is not null then
        perform _score_audit_diff(_id, _old_v, null, _old_s, _old_s);
        if _keep then
            update score set value = null, modifier = 0, updated_at = now() where id = _id;
        else
            delete from score where id = _id;
        end if;
    end if;
    delete from rubric_score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    delete from tag_score    where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
end; $function$;

CREATE OR REPLACE FUNCTION public.set_score_status(p_enrollment_id uuid, p_assessment_id uuid, p_status text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _old_v numeric; _old_s text;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_status is not null and p_status not in ('NS','EXC','LATE') then
        raise exception 'invalid status %', p_status using errcode = '22023';
    end if;

    select id, value, status into _id, _old_v, _old_s
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;

    if _id is null then
        insert into score (enrollment_id, assessment_id, status)
        values (p_enrollment_id, p_assessment_id, p_status)
        returning id into _id;
        perform _score_audit_diff(_id, null, null, null, p_status);
    else
        update score set status = p_status, updated_at = now() where id = _id;
        perform _score_audit_diff(_id, _old_v, _old_v, _old_s, p_status);
    end if;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.upsert_score(p_enrollment_id uuid, p_assessment_id uuid, p_value numeric, p_modifier smallint DEFAULT NULL::smallint, p_out_of numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _id uuid; _old_v numeric; _old_s text; _old_m smallint; _old_o numeric;
    _m smallint := coalesce(p_modifier, 0);
    _o numeric;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_out_of is not null and not (p_out_of >= 0 and p_out_of <= 100000) then
        raise exception 'bad_out_of' using errcode = '22023',
            detail = 'A score''s own total is more than 0 and at most 100000; 0 clears it; null keeps the one the score has.';
    end if;
    -- A new row: its total is the one given (0 and a cleared score have none).
    _o := case when p_value is null or p_out_of = 0 then null else p_out_of end;

    insert into score (enrollment_id, assessment_id, value, modifier, out_of)
    values (p_enrollment_id, p_assessment_id, p_value, _m, _o)
    on conflict (enrollment_id, assessment_id) do nothing
    returning id into _id;

    if _id is not null then
        perform _score_audit_diff(_id, null, p_value, null, null);
        return _id;
    end if;

    select id, value, status, modifier, out_of into _id, _old_v, _old_s, _old_m, _old_o
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
       for update;

    -- Null keeps the row's total; 0 and a cleared score clear it; a number sets it.
    _o := case when p_value is null or p_out_of = 0 then null when p_out_of is null then _old_o else p_out_of end;

    if _old_v is distinct from p_value or _old_m is distinct from _m or _old_o is distinct from _o then
        update score set value = p_value, modifier = _m, out_of = _o, scored_at = now(), updated_at = now()
         where id = _id;
        if _old_v is distinct from p_value then
            perform _score_audit_diff(_id, _old_v, p_value, _old_s, _old_s);
        end if;
    end if;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.save_term_attendance(p_enrollment_id uuid, p_term integer, p_absences integer, p_lates integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _tr_id uuid; _old term_rating%rowtype;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_term < 1 or p_term > 6 then raise exception 'term must be 1..6' using errcode = '22023'; end if;
    if (p_absences is not null and p_absences < 0) or (p_lates is not null and p_lates < 0) then
        raise exception 'attendance totals cannot be negative' using errcode = '22023';
    end if;

    select * into _old from term_rating where enrollment_id = p_enrollment_id and term = p_term;

    insert into term_rating (enrollment_id, term, absences, lates)
    values (p_enrollment_id, p_term, p_absences, p_lates)
    on conflict (enrollment_id, term) do update
       set absences = excluded.absences, lates = excluded.lates, updated_at = now()
    returning id into _tr_id;

    perform _term_rating_audit_field(_tr_id, 'absences', _old.absences::text, p_absences::text);
    perform _term_rating_audit_field(_tr_id, 'lates', _old.lates::text, p_lates::text);
    return _tr_id;
end; $function$;

CREATE OR REPLACE FUNCTION public.save_term_rating(p_enrollment_id uuid, p_term integer, p_payload jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _tr_id uuid; _old term_rating%rowtype;
    _new_nar text; _new_wh int; _new_pr int; _new_st text[];
    _new_habits jsonb; _new_approved timestamptz;
    _new_basis text; _new_deadline date; _new_meta jsonb;
    _elem jsonb; _u uuid;
    _old_dim_map jsonb; _new_dim_map jsonb := '{}';
    _sec_id uuid; _rating int;
    _kv record;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_term < 1 or p_term > 6 then raise exception 'term must be 1..6' using errcode = '22023'; end if;

    if p_payload ? 'work_habits_rating' then
        _new_wh := nullif(p_payload->>'work_habits_rating','')::int;
        if _new_wh is not null and (_new_wh < 1 or _new_wh > 4) then
            raise exception 'work_habits_rating must be 1..4' using errcode = '22023';
        end if;
    end if;
    if p_payload ? 'participation_rating' then
        _new_pr := nullif(p_payload->>'participation_rating','')::int;
        if _new_pr is not null and (_new_pr < 1 or _new_pr > 4) then
            raise exception 'participation_rating must be 1..4' using errcode = '22023';
        end if;
    end if;
    if p_payload ? 'habits' then
        if jsonb_typeof(p_payload->'habits') is distinct from 'object' then
            raise exception 'habits must be an object' using errcode = '22023';
        end if;
        for _kv in select key as k, value as v from jsonb_each(p_payload->'habits') loop
            if _kv.k not in ('completes', 'ready', 'others', 'part', 'feedback', 'devices') then
                raise exception 'unknown habit %', _kv.k using errcode = '22023';
            end if;
            if jsonb_typeof(_kv.v) is distinct from 'number' or (_kv.v #>> '{}') !~ '^[1-5]$' then
                raise exception 'habit % must be 1..5', _kv.k using errcode = '22023';
            end if;
        end loop;
    end if;
    if p_payload ? 'approved' and jsonb_typeof(p_payload->'approved') is distinct from 'boolean' then
        raise exception 'approved must be true or false' using errcode = '22023';
    end if;
    if p_payload ? 'reporting_basis'
       and coalesce(p_payload->>'reporting_basis', '') not in ('grade', 'ie', 'language_goals', 'iep_goals') then
        raise exception 'reporting_basis must be grade, ie, language_goals or iep_goals' using errcode = '22023';
    end if;
    if p_payload ? 'ie_deadline' and jsonb_typeof(p_payload->'ie_deadline') <> 'null'
       and coalesce(p_payload->>'ie_deadline', '') !~ '^\d{4}-\d{2}-\d{2}$' then
        raise exception 'ie_deadline must be a date (YYYY-MM-DD) or null' using errcode = '22023';
    end if;
    if p_payload ? 'draft_meta' and jsonb_typeof(p_payload->'draft_meta') <> 'null' then
        if jsonb_typeof(p_payload->'draft_meta') <> 'object' then
            raise exception 'draft_meta must be an object or null' using errcode = '22023';
        end if;
        if octet_length((p_payload->'draft_meta')::text) > 65536 then
            raise exception 'draft_meta is over 64 KB' using errcode = '22023';
        end if;
        if coalesce(jsonb_typeof(p_payload->'draft_meta'->'sentences'), 'array') <> 'array'
           or coalesce(jsonb_typeof(p_payload->'draft_meta'->'slots'), 'object') <> 'object'
           or coalesce(jsonb_typeof(p_payload->'draft_meta'->'class_sentences'), 'object') <> 'object'
           or coalesce(jsonb_typeof(p_payload->'draft_meta'->'facts_hash'), 'string') <> 'string' then
            raise exception 'draft_meta: sentences must be an array, slots and class_sentences objects, facts_hash a string'
                using errcode = '22023';
        end if;
    end if;

    select * into _old from term_rating where enrollment_id = p_enrollment_id and term = p_term;

    _new_nar := case when p_payload ? 'narrative_html' then p_payload->>'narrative_html' else _old.narrative_html end;
    _new_wh  := case when p_payload ? 'work_habits_rating'
                    then nullif(p_payload->>'work_habits_rating','')::int else _old.work_habits_rating end;
    _new_pr  := case when p_payload ? 'participation_rating'
                    then nullif(p_payload->>'participation_rating','')::int else _old.participation_rating end;
    if p_payload ? 'social_traits' and jsonb_typeof(p_payload->'social_traits') = 'array' then
        select array_agg(v #>> '{}') into _new_st from jsonb_array_elements(p_payload->'social_traits') v;
        _new_st := coalesce(_new_st, '{}');
    else
        _new_st := coalesce(_old.social_traits, '{}');
    end if;
    _new_habits := case when p_payload ? 'habits' then p_payload->'habits' else coalesce(_old.habits, '{}'::jsonb) end;
    _new_approved := case
        when p_payload ? 'approved' and (p_payload->>'approved')::boolean then
            case when _new_nar is distinct from _old.narrative_html then now()
                 else coalesce(_old.approved_at, now()) end
        when p_payload ? 'approved' then null
        when _new_nar is distinct from _old.narrative_html then null
        else _old.approved_at
    end;
    _new_basis := case when p_payload ? 'reporting_basis' then p_payload->>'reporting_basis'
                       else coalesce(_old.reporting_basis, 'grade') end;
    _new_deadline := case when p_payload ? 'ie_deadline' then (p_payload->>'ie_deadline')::date
                          else _old.ie_deadline end;
    _new_meta := case when p_payload ? 'draft_meta' then nullif(p_payload->'draft_meta', 'null'::jsonb)
                      else _old.draft_meta end;
    if _new_basis = 'ie' and _new_deadline is null then
        raise exception 'an IE needs a deadline (ie_deadline)' using errcode = '22023';
    end if;

    insert into term_rating (enrollment_id, term, narrative_html,
                             work_habits_rating, participation_rating, social_traits,
                             habits, approved_at, reporting_basis, ie_deadline, draft_meta)
    values (p_enrollment_id, p_term, _new_nar, _new_wh, _new_pr, _new_st, _new_habits, _new_approved,
            _new_basis, _new_deadline, _new_meta)
    on conflict (enrollment_id, term) do update
       set narrative_html       = excluded.narrative_html,
           work_habits_rating   = excluded.work_habits_rating,
           participation_rating = excluded.participation_rating,
           social_traits        = excluded.social_traits,
           habits               = excluded.habits,
           approved_at          = excluded.approved_at,
           reporting_basis      = excluded.reporting_basis,
           ie_deadline          = excluded.ie_deadline,
           draft_meta           = excluded.draft_meta,
           updated_at           = now()
    returning id into _tr_id;

    perform _term_rating_audit_field(_tr_id, 'narrative_html', _old.narrative_html, _new_nar);
    perform _term_rating_audit_field(_tr_id, 'work_habits_rating', _old.work_habits_rating::text, _new_wh::text);
    perform _term_rating_audit_field(_tr_id, 'participation_rating', _old.participation_rating::text, _new_pr::text);
    perform _term_rating_audit_field(_tr_id, 'social_traits',
        array_to_string(_old.social_traits, ','),
        array_to_string(_new_st, ','));
    perform _term_rating_audit_field(_tr_id, 'habits', coalesce(_old.habits, '{}'::jsonb)::text, _new_habits::text);
    perform _term_rating_audit_field(_tr_id, 'approved_at', _old.approved_at::text, _new_approved::text);
    perform _term_rating_audit_field(_tr_id, 'reporting_basis', coalesce(_old.reporting_basis, 'grade'), _new_basis);
    perform _term_rating_audit_field(_tr_id, 'ie_deadline', _old.ie_deadline::text, _new_deadline::text);
    perform _term_rating_audit_field(_tr_id, 'draft_meta.facts_hash',
        _old.draft_meta->>'facts_hash', _new_meta->>'facts_hash');

    if p_payload ? 'dimensions' and jsonb_typeof(p_payload->'dimensions') = 'array' then
        select jsonb_object_agg(section_id::text, rating::text)
          into _old_dim_map
          from term_rating_dimension where term_rating_id = _tr_id;
        _old_dim_map := coalesce(_old_dim_map, '{}'::jsonb);

        delete from term_rating_dimension where term_rating_id = _tr_id;

        for _elem in select * from jsonb_array_elements(p_payload->'dimensions') loop
            _sec_id := (_elem->>'section_id')::uuid;
            _rating := (_elem->>'rating')::int;
            if _rating < 1 or _rating > 4 then
                raise exception 'dimension rating must be 1..4' using errcode = '22023';
            end if;
            insert into term_rating_dimension (term_rating_id, section_id, rating)
            values (_tr_id, _sec_id, _rating);
            _new_dim_map := _new_dim_map || jsonb_build_object(_sec_id::text, _rating::text);
        end loop;

        -- Audit changes/adds/removes
        for _kv in select key as k, value as v from jsonb_each_text(_new_dim_map) loop
            perform _term_rating_audit_field(_tr_id,
                'dimension:' || _kv.k,
                _old_dim_map->>_kv.k,
                _kv.v);
        end loop;
        for _kv in select key as k, value as v from jsonb_each_text(_old_dim_map) where not (_new_dim_map ? key) loop
            perform _term_rating_audit_field(_tr_id,
                'dimension:' || _kv.k,
                _kv.v, null);
        end loop;
    end if;

    if p_payload ? 'strength_tags' and jsonb_typeof(p_payload->'strength_tags') = 'array' then
        perform _term_rating_audit_field(_tr_id, 'strength_tags',
            (select string_agg(tag_id::text, ',' order by tag_id) from term_rating_strength where term_rating_id = _tr_id),
            (select string_agg((v #>> '{}')::text, ',' order by (v #>> '{}'))
               from jsonb_array_elements(p_payload->'strength_tags') v));
        delete from term_rating_strength where term_rating_id = _tr_id;
        for _u in select (v #>> '{}')::uuid from jsonb_array_elements(p_payload->'strength_tags') v loop
            insert into term_rating_strength (term_rating_id, tag_id) values (_tr_id, _u) on conflict do nothing;
        end loop;
    end if;

    if p_payload ? 'growth_tags' and jsonb_typeof(p_payload->'growth_tags') = 'array' then
        perform _term_rating_audit_field(_tr_id, 'growth_tags',
            (select string_agg(tag_id::text, ',' order by tag_id) from term_rating_growth_area where term_rating_id = _tr_id),
            (select string_agg((v #>> '{}')::text, ',' order by (v #>> '{}'))
               from jsonb_array_elements(p_payload->'growth_tags') v));
        delete from term_rating_growth_area where term_rating_id = _tr_id;
        for _u in select (v #>> '{}')::uuid from jsonb_array_elements(p_payload->'growth_tags') v loop
            insert into term_rating_growth_area (term_rating_id, tag_id) values (_tr_id, _u) on conflict do nothing;
        end loop;
    end if;

    if p_payload ? 'mention_assessments' and jsonb_typeof(p_payload->'mention_assessments') = 'array' then
        perform _term_rating_audit_field(_tr_id, 'mention_assessments',
            (select string_agg(assessment_id::text, ',' order by assessment_id) from term_rating_assessment where term_rating_id = _tr_id),
            (select string_agg((v #>> '{}')::text, ',' order by (v #>> '{}'))
               from jsonb_array_elements(p_payload->'mention_assessments') v));
        delete from term_rating_assessment where term_rating_id = _tr_id;
        for _u in select (v #>> '{}')::uuid from jsonb_array_elements(p_payload->'mention_assessments') v loop
            insert into term_rating_assessment (term_rating_id, assessment_id) values (_tr_id, _u) on conflict do nothing;
        end loop;
    end if;

    if p_payload ? 'mention_observations' and jsonb_typeof(p_payload->'mention_observations') = 'array' then
        perform _term_rating_audit_field(_tr_id, 'mention_observations',
            (select string_agg(observation_id::text, ',' order by observation_id) from term_rating_observation where term_rating_id = _tr_id),
            (select string_agg((v #>> '{}')::text, ',' order by (v #>> '{}'))
               from jsonb_array_elements(p_payload->'mention_observations') v));
        delete from term_rating_observation where term_rating_id = _tr_id;
        for _u in select (v #>> '{}')::uuid from jsonb_array_elements(p_payload->'mention_observations') v loop
            insert into term_rating_observation (term_rating_id, observation_id) values (_tr_id, _u) on conflict do nothing;
        end loop;
    end if;

    return _tr_id;
end; $function$;


revoke all on function public._score_audit_diff(uuid, numeric, numeric, text, text) from public;
grant execute on function public._score_audit_diff(uuid, numeric, numeric, text, text) to authenticated, service_role;
revoke all on function public._term_rating_audit_field(uuid, text, text, text) from public;
grant execute on function public._term_rating_audit_field(uuid, text, text, text) to authenticated, service_role;

drop function if exists fv_private.term_rating_lists(uuid, jsonb);
drop function if exists fv_private.term_rating_audit_row();
drop function if exists fv_private.score_audit_row();
drop function if exists fv_private.term_rating_audit_field(uuid, text, text, text);

commit;
