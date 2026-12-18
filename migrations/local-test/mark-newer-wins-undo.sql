-- Undo of ../2026121801_mark_newer_wins.sql: the nine mark saves as they were before it, and the helpers and
-- mark_change dropped. It deletes only mark_change's rows (when each part of a mark was changed) and the rule's start
-- (fv_newer_wins_marker 'marks'), never a mark.
-- Only while the released app sends no age (p_made_ms_ago): the old functions do not take it, and a save naming it
-- would be refused as "no such function" (the app then stops sending it, shared/change-age.ts, ChangeAge.refused).
-- Safe to run twice; without the file applied it changes nothing (the functions are put back as they are).
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
drop function if exists public.upsert_score(uuid, uuid, numeric, smallint, numeric, bigint);
CREATE OR REPLACE FUNCTION public.upsert_score(p_enrollment_id uuid, p_assessment_id uuid, p_value numeric, p_modifier smallint DEFAULT NULL::smallint, p_out_of numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _id uuid; _old_v numeric; _old_m smallint; _old_o numeric;
    _m smallint := coalesce(p_modifier, 0);
    _o numeric;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any score row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);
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
        return _id;
    end if;

    select id, value, modifier, out_of into _id, _old_v, _old_m, _old_o
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
       for update;

    -- Null keeps the row's total; 0 and a cleared score clear it; a number sets it.
    _o := case when p_value is null or p_out_of = 0 then null when p_out_of is null then _old_o else p_out_of end;

    if _old_v is distinct from p_value or _old_m is distinct from _m or _old_o is distinct from _o then
        update score set value = p_value, modifier = _m, out_of = _o, scored_at = now(), updated_at = now()
         where id = _id;
    end if;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.upsert_section(p_id uuid, p_subject_id uuid, p_name text, p_color text DEFAULT NULL::text, p_competency_group_id uuid DEFAULT NULL::uuid, p_display_order integer DEFAULT NULL::integer, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _course_id uuid; _cached jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    select course_id into _course_id from subject where id = p_subject_id;
    if _course_id is null then raise exception 'subject not found' using errcode = 'P0002'; end if;
    if p_id is null then
        _cached := fv_idem_check(p_idempotency_key, 'upsert_section');
        if _cached is not null then return (_cached->>'id')::uuid; end if;
        insert into section (course_id, subject_id, competency_group_id, name, color, display_order)
        values (_course_id, p_subject_id, p_competency_group_id, p_name, p_color,
                coalesce(p_display_order,
                         (select coalesce(max(display_order)+1, 0) from section where subject_id = p_subject_id)))
        returning id into _id;
        perform fv_idem_store(p_idempotency_key, 'upsert_section', jsonb_build_object('id', _id));
    else
        update section set
            subject_id = p_subject_id, course_id = _course_id,
            competency_group_id = p_competency_group_id,
            name = p_name, color = p_color,
            display_order = coalesce(p_display_order, display_order),
            updated_at = now()
         where id = p_id returning id into _id;
        if _id is null then raise exception 'section not found' using errcode = 'P0002'; end if;
    end if;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.upsert_section_override(p_enrollment_id uuid, p_section_id uuid, p_level integer, p_reason text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_level < 1 or p_level > 4 then
        raise exception 'level must be 1..4' using errcode = '22023';
    end if;
    insert into section_override (enrollment_id, section_id, level, reason)
    values (p_enrollment_id, p_section_id, p_level, p_reason)
    on conflict (enrollment_id, section_id) do update
       set level = excluded.level, reason = excluded.reason, updated_at = now()
    returning id into _id;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.upsert_subject(p_id uuid, p_course_id uuid, p_name text, p_color text DEFAULT NULL::text, p_display_order integer DEFAULT NULL::integer, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _cached jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_id is null then
        _cached := fv_idem_check(p_idempotency_key, 'upsert_subject');
        if _cached is not null then return (_cached->>'id')::uuid; end if;
        insert into subject (course_id, name, color, display_order)
        values (p_course_id, p_name, p_color,
                coalesce(p_display_order,
                         (select coalesce(max(display_order)+1, 0) from subject where course_id = p_course_id)))
        returning id into _id;
        perform fv_idem_store(p_idempotency_key, 'upsert_subject', jsonb_build_object('id', _id));
    else
        update subject set name = p_name, color = p_color,
            display_order = coalesce(p_display_order, display_order),
            updated_at = now()
         where id = p_id returning id into _id;
        if _id is null then raise exception 'subject not found' using errcode = 'P0002'; end if;
    end if;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.upsert_tag(p_id uuid, p_section_id uuid, p_label text, p_code text DEFAULT NULL::text, p_i_can_text text DEFAULT NULL::text, p_display_order integer DEFAULT NULL::integer, p_idempotency_key uuid DEFAULT NULL::uuid, p_i_can_statements text[] DEFAULT NULL::text[], p_source_text text DEFAULT NULL::text, p_bank_id text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _cached jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_id is null then
        _cached := fv_idem_check(p_idempotency_key, 'upsert_tag');
        if _cached is not null then return (_cached->>'id')::uuid; end if;
        insert into tag (section_id, code, label, i_can_text, i_can_statements, source_text, bank_id, display_order)
        values (p_section_id, p_code, p_label, p_i_can_text, coalesce(p_i_can_statements, '{}'), p_source_text, p_bank_id,
                coalesce(p_display_order,
                         (select coalesce(max(display_order)+1, 0) from tag where section_id = p_section_id)))
        returning id into _id;
        perform fv_idem_store(p_idempotency_key, 'upsert_tag', jsonb_build_object('id', _id));
    else
        update tag set
            section_id = p_section_id, code = p_code, label = p_label,
            i_can_text = p_i_can_text,
            i_can_statements = coalesce(p_i_can_statements, i_can_statements),
            source_text = coalesce(p_source_text, source_text),
            bank_id = coalesce(p_bank_id, bank_id),
            display_order = coalesce(p_display_order, display_order),
            updated_at = now()
         where id = p_id returning id into _id;
        if _id is null then raise exception 'tag not found' using errcode = 'P0002'; end if;
    end if;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.upsert_tag_score(p_enrollment_id uuid, p_assessment_id uuid, p_tag_id uuid, p_value integer, p_modifier smallint DEFAULT 0, p_comment text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _rubric uuid; _mode text; _note text;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, the competency, then the class, before any mark or score row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id, p_tag_id);

    select rubric_id, score_mode into _rubric, _mode from assessment where id = p_assessment_id;
    if _rubric is not null then
        raise exception 'tag_score is not used for rubric assessments' using errcode = '22023';
    end if;

    if _mode in ('points', 'complete') then
        delete from tag_score
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and tag_id = p_tag_id;
        return upsert_score(p_enrollment_id, p_assessment_id, p_value);
    end if;

    if p_value is null or p_value = 0 then
        -- No level: keep the row only for its comment.
        if p_comment is null then
            select comment into _note from tag_score
             where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and tag_id = p_tag_id;
        else
            _note := nullif(p_comment, '');
        end if;
        if _note is null then
            delete from tag_score
             where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and tag_id = p_tag_id;
            return null;
        end if;
        insert into tag_score (enrollment_id, assessment_id, tag_id, value, modifier, comment)
        values (p_enrollment_id, p_assessment_id, p_tag_id, null, 0, _note)
        on conflict (enrollment_id, assessment_id, tag_id) do update
           set value = null, modifier = 0, comment = _note, updated_at = now()
        returning id into _id;
        return _id;
    end if;

    insert into tag_score (enrollment_id, assessment_id, tag_id, value, modifier, comment)
    values (p_enrollment_id, p_assessment_id, p_tag_id, p_value, coalesce(p_modifier, 0), nullif(p_comment, ''))
    on conflict (enrollment_id, assessment_id, tag_id) do update
       set value = excluded.value,
           modifier = excluded.modifier,
           comment = case when p_comment is null then tag_score.comment else nullif(p_comment, '') end,
           updated_at = now()
    returning id into _id;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.withdraw_student(p_enrollment_id uuid, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _cached jsonb;
    _at     timestamptz;
    _result jsonb;
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    _cached := fv_idem_check(p_idempotency_key, 'withdraw_student');
    if _cached is not null then
        return _cached;
    end if;

    if not fv_owns_enrollment(p_enrollment_id) then
        raise exception 'enrollment not found' using errcode = 'P0002';
    end if;

    update enrollment
       set withdrawn_at = coalesce(withdrawn_at, now()),
           updated_at = now()
     where id = p_enrollment_id
    returning withdrawn_at into _at;

    if not found then
        raise exception 'enrollment not found' using errcode = 'P0002';
    end if;

    _result := jsonb_build_object('enrollment_id', p_enrollment_id, 'withdrawn_at', _at);
    perform fv_idem_store(p_idempotency_key, 'withdraw_student', _result);
    return _result;
end;
$function$;
revoke all on function public.upsert_score(uuid, uuid, numeric, smallint, numeric) from public, anon, authenticated, service_role;
grant execute on function public.upsert_score(uuid, uuid, numeric, smallint, numeric) to authenticated, service_role;

drop function if exists public.upsert_tag_score(uuid, uuid, uuid, integer, smallint, text, bigint);
CREATE OR REPLACE FUNCTION public.upsert_tag_score(p_enrollment_id uuid, p_assessment_id uuid, p_tag_id uuid, p_value integer, p_modifier smallint DEFAULT 0, p_comment text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _rubric uuid; _mode text; _note text;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, the competency, then the class, before any mark or score row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id, p_tag_id);

    select rubric_id, score_mode into _rubric, _mode from assessment where id = p_assessment_id;
    if _rubric is not null then
        raise exception 'tag_score is not used for rubric assessments' using errcode = '22023';
    end if;

    if _mode in ('points', 'complete') then
        delete from tag_score
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and tag_id = p_tag_id;
        return upsert_score(p_enrollment_id, p_assessment_id, p_value);
    end if;

    if p_value is null or p_value = 0 then
        -- No level: keep the row only for its comment.
        if p_comment is null then
            select comment into _note from tag_score
             where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and tag_id = p_tag_id;
        else
            _note := nullif(p_comment, '');
        end if;
        if _note is null then
            delete from tag_score
             where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and tag_id = p_tag_id;
            return null;
        end if;
        insert into tag_score (enrollment_id, assessment_id, tag_id, value, modifier, comment)
        values (p_enrollment_id, p_assessment_id, p_tag_id, null, 0, _note)
        on conflict (enrollment_id, assessment_id, tag_id) do update
           set value = null, modifier = 0, comment = _note, updated_at = now()
        returning id into _id;
        return _id;
    end if;

    insert into tag_score (enrollment_id, assessment_id, tag_id, value, modifier, comment)
    values (p_enrollment_id, p_assessment_id, p_tag_id, p_value, coalesce(p_modifier, 0), nullif(p_comment, ''))
    on conflict (enrollment_id, assessment_id, tag_id) do update
       set value = excluded.value,
           modifier = excluded.modifier,
           comment = case when p_comment is null then tag_score.comment else nullif(p_comment, '') end,
           updated_at = now()
    returning id into _id;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.withdraw_student(p_enrollment_id uuid, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _cached jsonb;
    _at     timestamptz;
    _result jsonb;
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    _cached := fv_idem_check(p_idempotency_key, 'withdraw_student');
    if _cached is not null then
        return _cached;
    end if;

    if not fv_owns_enrollment(p_enrollment_id) then
        raise exception 'enrollment not found' using errcode = 'P0002';
    end if;

    update enrollment
       set withdrawn_at = coalesce(withdrawn_at, now()),
           updated_at = now()
     where id = p_enrollment_id
    returning withdrawn_at into _at;

    if not found then
        raise exception 'enrollment not found' using errcode = 'P0002';
    end if;

    _result := jsonb_build_object('enrollment_id', p_enrollment_id, 'withdrawn_at', _at);
    perform fv_idem_store(p_idempotency_key, 'withdraw_student', _result);
    return _result;
end;
$function$;
revoke all on function public.upsert_tag_score(uuid, uuid, uuid, integer, smallint, text) from public, anon, authenticated, service_role;
grant execute on function public.upsert_tag_score(uuid, uuid, uuid, integer, smallint, text) to authenticated, service_role;

drop function if exists public.upsert_rubric_score(uuid, uuid, uuid, integer, smallint, text, text, text, bigint);
CREATE OR REPLACE FUNCTION public.upsert_rubric_score(p_enrollment_id uuid, p_assessment_id uuid, p_criterion_id uuid, p_value integer, p_modifier smallint DEFAULT 0, p_comment text DEFAULT NULL::text, p_beyond text DEFAULT NULL::text, p_own_comment text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _note text; _beyond text; _own text;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any mark row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);

    if p_value is null or p_value = 0 then
        -- No level: keep the row only for its notes.
        select comment, beyond, own_comment into _note, _beyond, _own from rubric_score
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and criterion_id = p_criterion_id;
        if p_comment is not null then _note := nullif(p_comment, ''); end if;
        if p_beyond is not null then _beyond := nullif(p_beyond, ''); end if;
        if p_own_comment is not null then _own := nullif(p_own_comment, ''); end if;
        if _note is null and _beyond is null and _own is null then
            delete from rubric_score
             where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and criterion_id = p_criterion_id;
            return null;
        end if;
        insert into rubric_score (enrollment_id, assessment_id, criterion_id, value, modifier, comment, beyond, own_comment)
        values (p_enrollment_id, p_assessment_id, p_criterion_id, null, 0, _note, _beyond, _own)
        on conflict (enrollment_id, assessment_id, criterion_id) do update
           set value = null, modifier = 0, comment = _note, beyond = _beyond, own_comment = _own, updated_at = now()
        returning id into _id;
        return _id;
    end if;

    insert into rubric_score (enrollment_id, assessment_id, criterion_id, value, modifier, comment, beyond, own_comment)
    values (p_enrollment_id, p_assessment_id, p_criterion_id, p_value, coalesce(p_modifier, 0),
            nullif(p_comment, ''), nullif(p_beyond, ''), nullif(p_own_comment, ''))
    on conflict (enrollment_id, assessment_id, criterion_id) do update
       set value = excluded.value,
           modifier = excluded.modifier,
           comment = case when p_comment is null then rubric_score.comment else nullif(p_comment, '') end,
           beyond = case when p_beyond is null then rubric_score.beyond else nullif(p_beyond, '') end,
           own_comment = case when p_own_comment is null then rubric_score.own_comment else nullif(p_own_comment, '') end,
           updated_at = now()
    returning id into _id;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.upsert_score(p_enrollment_id uuid, p_assessment_id uuid, p_value numeric, p_modifier smallint DEFAULT NULL::smallint, p_out_of numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _id uuid; _old_v numeric; _old_m smallint; _old_o numeric;
    _m smallint := coalesce(p_modifier, 0);
    _o numeric;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any score row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);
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
        return _id;
    end if;

    select id, value, modifier, out_of into _id, _old_v, _old_m, _old_o
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
       for update;

    -- Null keeps the row's total; 0 and a cleared score clear it; a number sets it.
    _o := case when p_value is null or p_out_of = 0 then null when p_out_of is null then _old_o else p_out_of end;

    if _old_v is distinct from p_value or _old_m is distinct from _m or _old_o is distinct from _o then
        update score set value = p_value, modifier = _m, out_of = _o, scored_at = now(), updated_at = now()
         where id = _id;
    end if;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.upsert_section(p_id uuid, p_subject_id uuid, p_name text, p_color text DEFAULT NULL::text, p_competency_group_id uuid DEFAULT NULL::uuid, p_display_order integer DEFAULT NULL::integer, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _course_id uuid; _cached jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    select course_id into _course_id from subject where id = p_subject_id;
    if _course_id is null then raise exception 'subject not found' using errcode = 'P0002'; end if;
    if p_id is null then
        _cached := fv_idem_check(p_idempotency_key, 'upsert_section');
        if _cached is not null then return (_cached->>'id')::uuid; end if;
        insert into section (course_id, subject_id, competency_group_id, name, color, display_order)
        values (_course_id, p_subject_id, p_competency_group_id, p_name, p_color,
                coalesce(p_display_order,
                         (select coalesce(max(display_order)+1, 0) from section where subject_id = p_subject_id)))
        returning id into _id;
        perform fv_idem_store(p_idempotency_key, 'upsert_section', jsonb_build_object('id', _id));
    else
        update section set
            subject_id = p_subject_id, course_id = _course_id,
            competency_group_id = p_competency_group_id,
            name = p_name, color = p_color,
            display_order = coalesce(p_display_order, display_order),
            updated_at = now()
         where id = p_id returning id into _id;
        if _id is null then raise exception 'section not found' using errcode = 'P0002'; end if;
    end if;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.upsert_section_override(p_enrollment_id uuid, p_section_id uuid, p_level integer, p_reason text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_level < 1 or p_level > 4 then
        raise exception 'level must be 1..4' using errcode = '22023';
    end if;
    insert into section_override (enrollment_id, section_id, level, reason)
    values (p_enrollment_id, p_section_id, p_level, p_reason)
    on conflict (enrollment_id, section_id) do update
       set level = excluded.level, reason = excluded.reason, updated_at = now()
    returning id into _id;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.upsert_subject(p_id uuid, p_course_id uuid, p_name text, p_color text DEFAULT NULL::text, p_display_order integer DEFAULT NULL::integer, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _cached jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_id is null then
        _cached := fv_idem_check(p_idempotency_key, 'upsert_subject');
        if _cached is not null then return (_cached->>'id')::uuid; end if;
        insert into subject (course_id, name, color, display_order)
        values (p_course_id, p_name, p_color,
                coalesce(p_display_order,
                         (select coalesce(max(display_order)+1, 0) from subject where course_id = p_course_id)))
        returning id into _id;
        perform fv_idem_store(p_idempotency_key, 'upsert_subject', jsonb_build_object('id', _id));
    else
        update subject set name = p_name, color = p_color,
            display_order = coalesce(p_display_order, display_order),
            updated_at = now()
         where id = p_id returning id into _id;
        if _id is null then raise exception 'subject not found' using errcode = 'P0002'; end if;
    end if;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.upsert_tag(p_id uuid, p_section_id uuid, p_label text, p_code text DEFAULT NULL::text, p_i_can_text text DEFAULT NULL::text, p_display_order integer DEFAULT NULL::integer, p_idempotency_key uuid DEFAULT NULL::uuid, p_i_can_statements text[] DEFAULT NULL::text[], p_source_text text DEFAULT NULL::text, p_bank_id text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _cached jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_id is null then
        _cached := fv_idem_check(p_idempotency_key, 'upsert_tag');
        if _cached is not null then return (_cached->>'id')::uuid; end if;
        insert into tag (section_id, code, label, i_can_text, i_can_statements, source_text, bank_id, display_order)
        values (p_section_id, p_code, p_label, p_i_can_text, coalesce(p_i_can_statements, '{}'), p_source_text, p_bank_id,
                coalesce(p_display_order,
                         (select coalesce(max(display_order)+1, 0) from tag where section_id = p_section_id)))
        returning id into _id;
        perform fv_idem_store(p_idempotency_key, 'upsert_tag', jsonb_build_object('id', _id));
    else
        update tag set
            section_id = p_section_id, code = p_code, label = p_label,
            i_can_text = p_i_can_text,
            i_can_statements = coalesce(p_i_can_statements, i_can_statements),
            source_text = coalesce(p_source_text, source_text),
            bank_id = coalesce(p_bank_id, bank_id),
            display_order = coalesce(p_display_order, display_order),
            updated_at = now()
         where id = p_id returning id into _id;
        if _id is null then raise exception 'tag not found' using errcode = 'P0002'; end if;
    end if;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.upsert_tag_score(p_enrollment_id uuid, p_assessment_id uuid, p_tag_id uuid, p_value integer, p_modifier smallint DEFAULT 0, p_comment text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _rubric uuid; _mode text; _note text;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, the competency, then the class, before any mark or score row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id, p_tag_id);

    select rubric_id, score_mode into _rubric, _mode from assessment where id = p_assessment_id;
    if _rubric is not null then
        raise exception 'tag_score is not used for rubric assessments' using errcode = '22023';
    end if;

    if _mode in ('points', 'complete') then
        delete from tag_score
         where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and tag_id = p_tag_id;
        return upsert_score(p_enrollment_id, p_assessment_id, p_value);
    end if;

    if p_value is null or p_value = 0 then
        -- No level: keep the row only for its comment.
        if p_comment is null then
            select comment into _note from tag_score
             where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and tag_id = p_tag_id;
        else
            _note := nullif(p_comment, '');
        end if;
        if _note is null then
            delete from tag_score
             where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and tag_id = p_tag_id;
            return null;
        end if;
        insert into tag_score (enrollment_id, assessment_id, tag_id, value, modifier, comment)
        values (p_enrollment_id, p_assessment_id, p_tag_id, null, 0, _note)
        on conflict (enrollment_id, assessment_id, tag_id) do update
           set value = null, modifier = 0, comment = _note, updated_at = now()
        returning id into _id;
        return _id;
    end if;

    insert into tag_score (enrollment_id, assessment_id, tag_id, value, modifier, comment)
    values (p_enrollment_id, p_assessment_id, p_tag_id, p_value, coalesce(p_modifier, 0), nullif(p_comment, ''))
    on conflict (enrollment_id, assessment_id, tag_id) do update
       set value = excluded.value,
           modifier = excluded.modifier,
           comment = case when p_comment is null then tag_score.comment else nullif(p_comment, '') end,
           updated_at = now()
    returning id into _id;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.withdraw_student(p_enrollment_id uuid, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _cached jsonb;
    _at     timestamptz;
    _result jsonb;
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    _cached := fv_idem_check(p_idempotency_key, 'withdraw_student');
    if _cached is not null then
        return _cached;
    end if;

    if not fv_owns_enrollment(p_enrollment_id) then
        raise exception 'enrollment not found' using errcode = 'P0002';
    end if;

    update enrollment
       set withdrawn_at = coalesce(withdrawn_at, now()),
           updated_at = now()
     where id = p_enrollment_id
    returning withdrawn_at into _at;

    if not found then
        raise exception 'enrollment not found' using errcode = 'P0002';
    end if;

    _result := jsonb_build_object('enrollment_id', p_enrollment_id, 'withdrawn_at', _at);
    perform fv_idem_store(p_idempotency_key, 'withdraw_student', _result);
    return _result;
end;
$function$;
revoke all on function public.upsert_rubric_score(uuid, uuid, uuid, integer, smallint, text, text, text) from public, anon, authenticated, service_role;
grant execute on function public.upsert_rubric_score(uuid, uuid, uuid, integer, smallint, text, text, text) to authenticated, service_role;

drop function if exists public.clear_score(uuid, uuid, bigint);
CREATE OR REPLACE FUNCTION public.clear_score(p_enrollment_id uuid, p_assessment_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _keep boolean;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any score or mark row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);

    select id,
           status is not null
           or nullif(btrim(comment), '') is not null
           or report_note is not null
      into _id, _keep
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
       for update;

    if _id is not null then
        if _keep then
            update score set value = null, modifier = 0, updated_at = now() where id = _id;
        else
            delete from score where id = _id;
        end if;
    end if;
    delete from rubric_score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    delete from tag_score    where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
end; $function$;

CREATE OR REPLACE FUNCTION public.clear_section_override(p_enrollment_id uuid, p_section_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    delete from section_override where enrollment_id = p_enrollment_id and section_id = p_section_id;
end; $function$;

CREATE OR REPLACE FUNCTION public.close_quiz_fixes(p_assessment_id uuid, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _cached jsonb;
    _at     timestamptz;
    _on     text;
    _out    jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'close_quiz_fixes');
    if _cached is not null then
        return _cached;
    end if;
    if not fv_owns_assessment(p_assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;
    -- The piece, then its quiz for update, as save_quiz takes them: a Send Fixes in flight (it holds the quiz for key
    -- share) finishes first, and one that starts after waits, then finds fixing ended. No class lock: no grade moves.
    perform 1 from assessment where id = p_assessment_id for key share;
    select z.fixes_closed_at, z.corrections into _at, _on from quiz z where z.assessment_id = p_assessment_id for update;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    if _on is null then
        raise exception 'corrections_off' using errcode = '22023', detail = 'Corrections is off on this quiz.';
    end if;
    -- Once ended it stays ended, even if Corrections is turned off and on again: a student may already have seen the
    -- right answers. The same call again answers when it was.
    if _at is null then
        update quiz set fixes_closed_at = now() where assessment_id = p_assessment_id returning fixes_closed_at into _at;
    end if;
    _out := jsonb_build_object('fixes_closed_at', _at);
    perform fv_idem_store(p_idempotency_key, 'close_quiz_fixes', _out);
    return _out;
end;
$function$;
revoke all on function public.clear_score(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.clear_score(uuid, uuid) to authenticated, service_role;

drop function if exists public.set_score_status(uuid, uuid, text, bigint);
CREATE OR REPLACE FUNCTION public.set_score_status(p_enrollment_id uuid, p_assessment_id uuid, p_status text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any score row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);
    if p_status is not null and p_status not in ('NS','EXC','LATE') then
        raise exception 'invalid status %', p_status using errcode = '22023';
    end if;

    select id into _id
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;

    if _id is null then
        insert into score (enrollment_id, assessment_id, status)
        values (p_enrollment_id, p_assessment_id, p_status)
        returning id into _id;
    else
        update score set status = p_status, updated_at = now() where id = _id;
    end if;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.set_student_note(p_enrollment_id uuid, p_body text, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _cached jsonb;
    _at     timestamptz;
    _held   timestamptz;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    _cached := fv_idem_check(p_idempotency_key, 'set_student_note');
    if _cached is not null then
        return;
    end if;

    if not fv_owns_enrollment(p_enrollment_id) then
        raise exception 'student not found or not owned' using errcode = 'P0002';
    end if;

    _at := fv_private.change_time(p_made_ms_ago);
    -- One save of a student's note at a time: the lock is held to the end of the transaction.
    perform pg_advisory_xact_lock(hashtext('note:' || p_enrollment_id::text), 0);

    -- When the note the student has was changed: this function's own record, or, for a note last written by
    -- upsert_note (which keeps no record), the newest row's created_at. Neither: there is nothing to be older than.
    select greatest((select changed_at from note_state where enrollment_id = p_enrollment_id),
                    (select max(created_at) from note where enrollment_id = p_enrollment_id))
      into _held;

    if _held is null or _at >= _held then
        delete from note where enrollment_id = p_enrollment_id;
        if btrim(coalesce(p_body, '')) <> '' then
            insert into note (enrollment_id, body, created_at) values (p_enrollment_id, p_body, _at);
        end if;
        insert into note_state (enrollment_id, changed_at) values (p_enrollment_id, _at)
        on conflict (enrollment_id) do update set changed_at = excluded.changed_at;
    end if;

    perform fv_idem_store(p_idempotency_key, 'set_student_note', jsonb_build_object('ok', true));
end; $function$;

CREATE OR REPLACE FUNCTION public.set_student_page_options(p_course_id uuid, p_enrollment_ids uuid[], p_show_overall_grade text, p_paused boolean, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _cached  jsonb;
    _ids     uuid[];
    _skipped jsonb;
    _out     jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_course(p_course_id) then
        raise exception 'course not found' using errcode = 'P0002';
    end if;
    _cached := fv_idem_check(p_idempotency_key, 'set_student_page_options');
    if _cached is not null then return _cached; end if;
    if p_show_overall_grade is null and p_paused is null then
        raise exception 'nothing to change' using errcode = '22023';
    end if;
    if p_show_overall_grade not in ('class', 'show', 'hide') then
        raise exception 'show_overall_grade must be class, show or hide' using errcode = '22023';
    end if;
    if coalesce(cardinality(p_enrollment_ids), 0) = 0 then
        raise exception 'no students given' using errcode = '22023';
    end if;
    if cardinality(p_enrollment_ids) > 500 then
        raise exception 'at most 500 students at a time' using errcode = '22023';
    end if;
    if array_position(p_enrollment_ids, null) is not null then
        raise exception 'a student id is missing' using errcode = '22023';
    end if;
    -- The students of this class who are not withdrawn. Any other id (withdrawn, gone, another class's or
    -- another teacher's) is skipped: nothing changes for it, and it comes back in skipped as it was sent,
    -- with nothing said about why.
    _ids := array(select e.id from enrollment e
                   where e.id = any (p_enrollment_ids) and e.course_id = p_course_id and e.withdrawn_at is null);
    _skipped := coalesce((select jsonb_agg(x.id order by x.n)
                            from (select u.id, min(u.n) as n from unnest(p_enrollment_ids) with ordinality u(id, n)
                                   where u.id <> all (_ids) group by u.id) x), '[]'::jsonb);
    if cardinality(_ids) = 0 then
        raise exception 'no student of this class given' using errcode = 'P0002';
    end if;
    -- Only the rows that change are written (a pause keeps the time it began).
    update enrollment e
       set show_overall_grade = case p_show_overall_grade when 'class' then null when 'show' then true
                                                          when 'hide' then false else e.show_overall_grade end,
           page_paused_at = case when p_paused then coalesce(e.page_paused_at, now())
                                 when not p_paused then null else e.page_paused_at end,
           updated_at = now()
     where e.id = any (_ids) and e.course_id = p_course_id and e.withdrawn_at is null
       and (e.show_overall_grade is distinct from case p_show_overall_grade when 'class' then null when 'show' then true
                                                                            when 'hide' then false else e.show_overall_grade end
            or e.page_paused_at is distinct from case when p_paused then coalesce(e.page_paused_at, now())
                                                      when not p_paused then null else e.page_paused_at end);
    _out := jsonb_build_object('ok', true, 'options', coalesce((
        select jsonb_agg(jsonb_build_object(
                   'enrollment_id', e.id,
                   'show_overall_grade', case e.show_overall_grade when true then 'show' when false then 'hide' else 'class' end,
                   'paused_at', e.page_paused_at) order by e.roster_position, e.id)
          from enrollment e where e.id = any (_ids)), '[]'::jsonb),
        'skipped', _skipped);
    perform fv_idem_store(p_idempotency_key, 'set_student_page_options', _out);
    return _out;
end;
$function$;
revoke all on function public.set_score_status(uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.set_score_status(uuid, uuid, text) to authenticated, service_role;

drop function if exists public.save_score_comment(uuid, uuid, text, bigint);
CREATE OR REPLACE FUNCTION public.save_score_comment(p_enrollment_id uuid, p_assessment_id uuid, p_comment text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    select id into _id from score
     where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;

    if _id is null then
        insert into score (enrollment_id, assessment_id, comment)
        values (p_enrollment_id, p_assessment_id, p_comment)
        returning id into _id;
    else
        update score set comment = p_comment, updated_at = now() where id = _id;
    end if;
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.save_score_report_note(p_enrollment_id uuid, p_assessment_id uuid, p_note text, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _note text; _cached jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'save_score_report_note');
    if _cached is not null then
        return (_cached->>'id')::uuid;
    end if;
    _note := nullif(btrim(p_note), '');
    if char_length(_note) > 300 then
        raise exception 'report note must be 300 characters or fewer' using errcode = '22023';
    end if;
    -- E3: a regrade of a returned grade is open (a draft): the note the
    -- returned grade went out with is kept beside it before this change, so
    -- reports print that one until the regrade is returned.
    perform fv_private.report_note_hold(p_enrollment_id, p_assessment_id);
    select id into _id from score
     where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    if _id is null then
        insert into score (enrollment_id, assessment_id, report_note)
        values (p_enrollment_id, p_assessment_id, _note)
        returning id into _id;
    else
        update score set report_note = _note, updated_at = now() where id = _id;
    end if;
    perform fv_idem_store(p_idempotency_key, 'save_score_report_note', jsonb_build_object('id', _id));
    return _id;
end; $function$;

CREATE OR REPLACE FUNCTION public.save_teacher_preferences(p_patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _uid uuid := (select auth.uid());
begin
    if _uid is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    insert into teacher_preference (teacher_id,
        active_course_id, view_mode, mobile_view_mode, mobile_sort_mode, card_widget_config, dashboard_prefs)
    values (_uid,
        nullif(p_patch->>'active_course_id','')::uuid,
        nullif(p_patch->>'view_mode',''),
        nullif(p_patch->>'mobile_view_mode',''),
        nullif(p_patch->>'mobile_sort_mode',''),
        case when p_patch ? 'card_widget_config' then p_patch->'card_widget_config' else null end,
        case when p_patch ? 'dashboard_prefs' then p_patch->'dashboard_prefs' else null end)
    on conflict (teacher_id) do update set
        active_course_id   = case when p_patch ? 'active_course_id'
                                  then nullif(p_patch->>'active_course_id','')::uuid
                                  else teacher_preference.active_course_id end,
        view_mode          = case when p_patch ? 'view_mode'
                                  then nullif(p_patch->>'view_mode','')
                                  else teacher_preference.view_mode end,
        mobile_view_mode   = case when p_patch ? 'mobile_view_mode'
                                  then nullif(p_patch->>'mobile_view_mode','')
                                  else teacher_preference.mobile_view_mode end,
        mobile_sort_mode   = case when p_patch ? 'mobile_sort_mode'
                                  then nullif(p_patch->>'mobile_sort_mode','')
                                  else teacher_preference.mobile_sort_mode end,
        card_widget_config = case when p_patch ? 'card_widget_config'
                                  then p_patch->'card_widget_config'
                                  else teacher_preference.card_widget_config end,
        dashboard_prefs    = case when p_patch ? 'dashboard_prefs'
                                  then p_patch->'dashboard_prefs'
                                  else teacher_preference.dashboard_prefs end;
end; $function$;

CREATE OR REPLACE FUNCTION public.save_term_attendance(p_enrollment_id uuid, p_term integer, p_absences integer, p_lates integer, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _tr_id uuid; _cached jsonb; _old term_rating%rowtype; _at timestamptz; _held timestamptz;
        _floor timestamptz; _set jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'save_term_attendance');
    if _cached is not null then
        return (_cached->>'id')::uuid;
    end if;
    if p_term < 1 or p_term > 6 then raise exception 'term must be 1..6' using errcode = '22023'; end if;
    if (p_absences is not null and p_absences < 0) or (p_lates is not null and p_lates < 0) then
        raise exception 'attendance totals cannot be negative' using errcode = '22023';
    end if;

    -- The two totals are one group of the rating (attendance): the newer pair wins. The same lock, then the row, as
    -- save_term_rating takes them.
    _at := fv_private.change_time(p_made_ms_ago);
    perform pg_advisory_xact_lock(hashtext('term_rating:' || p_enrollment_id::text), p_term);
    select * into _old from term_rating where enrollment_id = p_enrollment_id and term = p_term for update;
    -- The row's floor, as save_term_rating reads and keeps it (field_changed._floor).
    _floor := case when _old.id is null then null
                   else coalesce((_old.field_changed->>'_floor')::timestamptz,
                                 least(_old.updated_at, fv_private.newer_wins_since())) end;
    _held := coalesce((_old.field_changed->>'attendance')::timestamptz, _floor);
    if _held is not null and _at < _held then
        perform fv_idem_store(p_idempotency_key, 'save_term_attendance', jsonb_build_object('id', _old.id));
        return _old.id;
    end if;

    _set := jsonb_build_object('attendance', to_char(_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
    if _old.id is not null and not (_old.field_changed ? '_floor') then
        _set := _set || jsonb_build_object('_floor', to_char(_floor at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
    end if;
    insert into term_rating (enrollment_id, term, absences, lates, field_changed)
    values (p_enrollment_id, p_term, p_absences, p_lates, _set)
    on conflict (enrollment_id, term) do update
       set absences = excluded.absences, lates = excluded.lates,
           field_changed = term_rating.field_changed || excluded.field_changed, updated_at = now()
    returning id into _tr_id;

    perform fv_idem_store(p_idempotency_key, 'save_term_attendance', jsonb_build_object('id', _tr_id));
    return _tr_id;
end; $function$;

CREATE OR REPLACE FUNCTION public.save_term_rating(p_enrollment_id uuid, p_term integer, p_payload jsonb, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _tr_id uuid; _old term_rating%rowtype;
    _new_nar text; _new_wh int; _new_pr int; _new_st text[];
    _new_habits jsonb; _new_approved timestamptz;
    _new_basis text; _new_deadline date; _new_meta jsonb;
    _kv record;
    _cached jsonb;
    _at timestamptz; _floor timestamptz; _held timestamptz;
    _p jsonb := p_payload; _set jsonb := '{}'::jsonb; _dropped boolean := false; _g record;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    _cached := fv_idem_check(p_idempotency_key, 'save_term_rating');
    if _cached is not null then
        return (_cached->>'id')::uuid;
    end if;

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

    -- The newer change wins, group by group. Two saves of one rating run one after the other: one lock per student
    -- and term (a first save has no row to lock yet), then the row itself.
    _at := fv_private.change_time(p_made_ms_ago);
    perform pg_advisory_xact_lock(hashtext('term_rating:' || p_enrollment_id::text), p_term);
    select * into _old from term_rating where enrollment_id = p_enrollment_id and term = p_term for update;
    -- A group with no time of its own is no newer than the row's floor: when the row was last written before this file
    -- (least(updated_at, newer_wins_since())). The first write after the file keeps it in field_changed._floor, since
    -- that write moves updated_at. A rating with no row yet holds nothing: everything in its first save applies.
    _floor := case when _old.id is null then null
                   else coalesce((_old.field_changed->>'_floor')::timestamptz,
                                 least(_old.updated_at, fv_private.newer_wins_since())) end;
    for _g in
        select * from (values
            ('comment', array['narrative_html', 'approved', 'draft_meta']),
            ('basis', array['reporting_basis', 'ie_deadline']),
            ('habits', array['habits']),
            ('work_habits_rating', array['work_habits_rating']),
            ('participation_rating', array['participation_rating']),
            ('social_traits', array['social_traits']),
            ('dimensions', array['dimensions']),
            ('strength_tags', array['strength_tags']),
            ('growth_tags', array['growth_tags']),
            ('mention_assessments', array['mention_assessments']),
            ('mention_observations', array['mention_observations'])
        ) as v(name, keys)
    loop
        if not (_p ?| _g.keys) then continue; end if;
        _held := coalesce((_old.field_changed->>_g.name)::timestamptz, _floor);
        if _held is not null and _at < _held then
            _p := _p - _g.keys;
            _dropped := true;
        else
            _set := _set || jsonb_build_object(_g.name, to_char(_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
        end if;
    end loop;
    -- Every group it carried was older than the one held: nothing is written, and the row's id is the answer.
    if _dropped and _set = '{}'::jsonb then
        perform fv_idem_store(p_idempotency_key, 'save_term_rating', jsonb_build_object('id', _old.id));
        return _old.id;
    end if;

    if _old.id is not null and not (_old.field_changed ? '_floor') then
        _set := _set || jsonb_build_object('_floor', to_char(_floor at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
    end if;

    _new_nar := case when _p ? 'narrative_html' then _p->>'narrative_html' else _old.narrative_html end;
    _new_wh  := case when _p ? 'work_habits_rating'
                    then nullif(_p->>'work_habits_rating','')::int else _old.work_habits_rating end;
    _new_pr  := case when _p ? 'participation_rating'
                    then nullif(_p->>'participation_rating','')::int else _old.participation_rating end;
    if _p ? 'social_traits' and jsonb_typeof(_p->'social_traits') = 'array' then
        select array_agg(v #>> '{}') into _new_st from jsonb_array_elements(_p->'social_traits') v;
        _new_st := coalesce(_new_st, '{}');
    else
        _new_st := coalesce(_old.social_traits, '{}');
    end if;
    _new_habits := case when _p ? 'habits' then _p->'habits' else coalesce(_old.habits, '{}'::jsonb) end;
    _new_approved := case
        when _p ? 'approved' and (_p->>'approved')::boolean then
            case when _new_nar is distinct from _old.narrative_html then now()
                 else coalesce(_old.approved_at, now()) end
        when _p ? 'approved' then null
        when _new_nar is distinct from _old.narrative_html then null
        else _old.approved_at
    end;
    _new_basis := case when _p ? 'reporting_basis' then _p->>'reporting_basis'
                       else coalesce(_old.reporting_basis, 'grade') end;
    _new_deadline := case when _p ? 'ie_deadline' then (_p->>'ie_deadline')::date
                          else _old.ie_deadline end;
    _new_meta := case when _p ? 'draft_meta' then nullif(_p->'draft_meta', 'null'::jsonb)
                      else _old.draft_meta end;
    if _new_basis = 'ie' and _new_deadline is null and _new_approved is not null then
        raise exception 'an IE needs a deadline (ie_deadline)' using errcode = '22023';
    end if;

    insert into term_rating (enrollment_id, term, narrative_html,
                             work_habits_rating, participation_rating, social_traits,
                             habits, approved_at, reporting_basis, ie_deadline, draft_meta, field_changed)
    values (p_enrollment_id, p_term, _new_nar, _new_wh, _new_pr, _new_st, _new_habits, _new_approved,
            _new_basis, _new_deadline, _new_meta, _set)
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
           field_changed        = term_rating.field_changed || excluded.field_changed,
           updated_at           = now()
    returning id into _tr_id;

    perform fv_private.term_rating_lists(_tr_id, _p);

    perform fv_idem_store(p_idempotency_key, 'save_term_rating', jsonb_build_object('id', _tr_id));
    return _tr_id;
end; $function$;

CREATE OR REPLACE FUNCTION public.save_writing_comments(p_submission_id uuid, p_comments jsonb, p_base_rev integer DEFAULT NULL::integer, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- The teacher's comments pinned to a submission's writing, the whole list replaced, as save_markup replaces
-- a page's marks: a stale p_base_rev is "changed" with nothing saved; a used key replays; in a class that
-- returns at once they are given now, as marks are.
declare
    _cached jsonb;
    _course uuid;
    _s      submission%rowtype;
    _chars  int;
    _list   jsonb;
    _c      writing_comments%rowtype;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_base_rev is not null and p_base_rev < 0 then
        raise exception 'base_rev must be 0 or more' using errcode = '22023';
    end if;
    select s.course_id into _course from submission s where s.id = p_submission_id and fv_owns_course(s.course_id);
    if _course is not null then
        perform _grade_return_lock_first(_course);
    end if;
    -- Asked under the lock (when there is a class to lock).
    _cached := fv_idem_check(p_idempotency_key, 'save_writing_comments');
    if _cached is not null then return _cached; end if;
    -- Only writing handed in, in a class the teacher owns. Read again under the lock: it may have been
    -- unsent while this call waited.
    select s.* into _s from submission s
     where s.id = p_submission_id and s.course_id = _course and s.state = 'sent';
    select w.chars into _chars from submission_writing w where w.submission_id = _s.id;
    if _s.id is null or _chars is null then
        raise exception 'writing not found' using errcode = 'P0002';
    end if;
    _list := public._writing_comment_list(p_comments, _chars);
    select * into _c from writing_comments where submission_id = p_submission_id for update;
    if p_base_rev is not null and coalesce(_c.working_rev, 0) <> p_base_rev then
        -- Not remembered: the screen reads what is there and decides.
        return jsonb_build_object('result', 'changed', 'submission_id', p_submission_id, 'rev', coalesce(_c.working_rev, 0),
                                  'comments', coalesce(_c.working->'comments', '[]'::jsonb));
    end if;
    insert into writing_comments (submission_id, working, working_rev, working_at)
    values (p_submission_id, jsonb_build_object('comments', _list), 1, clock_timestamp())
    on conflict (submission_id) do update
       set working = excluded.working, working_rev = writing_comments.working_rev + 1, working_at = excluded.working_at;
    if not _grade_return_holds(_s.enrollment_id) then
        perform _markup_give(_s.enrollment_id, _s.assessment_id);
    end if;
    select jsonb_build_object('result', 'saved', 'submission_id', p_submission_id, 'rev', c.working_rev, 'given_rev', c.given_rev,
                              'waiting', c.given_rev is distinct from c.working_rev
                                         and not (c.given is null and jsonb_array_length(coalesce(c.working->'comments', '[]'::jsonb)) = 0)
                                         and a.students_see_markup)
      into _cached
      from writing_comments c join assessment a on a.id = _s.assessment_id where c.submission_id = p_submission_id;
    perform fv_idem_store(p_idempotency_key, 'save_writing_comments', _cached);
    return _cached;
end;
$function$;
revoke all on function public.save_score_comment(uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.save_score_comment(uuid, uuid, text) to authenticated, service_role;

drop function if exists public.set_rubric_check(uuid, uuid, uuid, boolean, bigint);
CREATE OR REPLACE FUNCTION public.set_rubric_check(p_enrollment_id uuid, p_assessment_id uuid, p_check_id uuid, p_on boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any mark row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);

    -- The check must sit in the rubric the assessment uses. Row security on
    -- the joined tables keeps this to the teacher's own classes.
    if not exists (
        select 1
          from criterion_check ck
          join criterion c on c.id = ck.criterion_id
          join assessment a on a.rubric_id = c.rubric_id
         where ck.id = p_check_id and a.id = p_assessment_id
    ) then
        raise exception 'check % is not in the rubric of assessment %', p_check_id, p_assessment_id
            using errcode = '22023';
    end if;

    if coalesce(p_on, false) then
        insert into rubric_check_score (enrollment_id, assessment_id, check_id)
        values (p_enrollment_id, p_assessment_id, p_check_id)
        on conflict do nothing;
        return true;
    end if;

    delete from rubric_check_score
     where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id and check_id = p_check_id;
    return false;
end;
$function$;
revoke all on function public.set_rubric_check(uuid, uuid, uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_rubric_check(uuid, uuid, uuid, boolean) to authenticated, service_role;

drop function if exists public.clear_row_scores(uuid, uuid, bigint);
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
revoke all on function public.clear_row_scores(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.clear_row_scores(uuid, uuid) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.clear_score(p_enrollment_id uuid, p_assessment_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _keep boolean;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any score or mark row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);

    select id,
           status is not null
           or nullif(btrim(comment), '') is not null
           or report_note is not null
      into _id, _keep
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
       for update;

    if _id is not null then
        if _keep then
            update score set value = null, modifier = 0, updated_at = now() where id = _id;
        else
            delete from score where id = _id;
        end if;
    end if;
    delete from rubric_score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    delete from tag_score    where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
end; $function$;

CREATE OR REPLACE FUNCTION public.clear_section_override(p_enrollment_id uuid, p_section_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    delete from section_override where enrollment_id = p_enrollment_id and section_id = p_section_id;
end; $function$;

CREATE OR REPLACE FUNCTION public.close_quiz_fixes(p_assessment_id uuid, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _cached jsonb;
    _at     timestamptz;
    _on     text;
    _out    jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'close_quiz_fixes');
    if _cached is not null then
        return _cached;
    end if;
    if not fv_owns_assessment(p_assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;
    -- The piece, then its quiz for update, as save_quiz takes them: a Send Fixes in flight (it holds the quiz for key
    -- share) finishes first, and one that starts after waits, then finds fixing ended. No class lock: no grade moves.
    perform 1 from assessment where id = p_assessment_id for key share;
    select z.fixes_closed_at, z.corrections into _at, _on from quiz z where z.assessment_id = p_assessment_id for update;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    if _on is null then
        raise exception 'corrections_off' using errcode = '22023', detail = 'Corrections is off on this quiz.';
    end if;
    -- Once ended it stays ended, even if Corrections is turned off and on again: a student may already have seen the
    -- right answers. The same call again answers when it was.
    if _at is null then
        update quiz set fixes_closed_at = now() where assessment_id = p_assessment_id returning fixes_closed_at into _at;
    end if;
    _out := jsonb_build_object('fixes_closed_at', _at);
    perform fv_idem_store(p_idempotency_key, 'close_quiz_fixes', _out);
    return _out;
end;
$function$;

drop function if exists public.clear_column_scores(uuid, bigint);
CREATE OR REPLACE FUNCTION public.clear_column_scores(p_assessment_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _n int;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The class before any score or mark row: the one order every writer of marks follows (2026121101).
    perform fv_private.class_lock_first(array(select course_id from assessment where id = p_assessment_id));

    delete from score        where assessment_id = p_assessment_id;
    get diagnostics _n = row_count;
    delete from rubric_score where assessment_id = p_assessment_id;
    delete from tag_score    where assessment_id = p_assessment_id;
    return _n;
end; $function$;
revoke all on function public.clear_column_scores(uuid) from public, anon, authenticated, service_role;
grant execute on function public.clear_column_scores(uuid) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.clear_data()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _uid uuid := (select auth.uid());
    _c_count int;
    _s_count int;
begin
    if _uid is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    delete from course where teacher_id = _uid;
    get diagnostics _c_count = row_count;

    delete from student where teacher_id = _uid;
    get diagnostics _s_count = row_count;

    update teacher_preference set active_course_id = null where teacher_id = _uid;

    return jsonb_build_object('courses', _c_count, 'students', _s_count);
end; $function$;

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

CREATE OR REPLACE FUNCTION public.clear_score(p_enrollment_id uuid, p_assessment_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _keep boolean;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    -- The piece, the student, then the class, before any score or mark row: the one order every writer of marks
    -- follows (2026121101). Locks nothing for anything that is not this teacher's own.
    perform fv_private.mark_lock_first(p_enrollment_id, p_assessment_id);

    select id,
           status is not null
           or nullif(btrim(comment), '') is not null
           or report_note is not null
      into _id, _keep
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
       for update;

    if _id is not null then
        if _keep then
            update score set value = null, modifier = 0, updated_at = now() where id = _id;
        else
            delete from score where id = _id;
        end if;
    end if;
    delete from rubric_score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
    delete from tag_score    where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;
end; $function$;

CREATE OR REPLACE FUNCTION public.clear_section_override(p_enrollment_id uuid, p_section_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    delete from section_override where enrollment_id = p_enrollment_id and section_id = p_section_id;
end; $function$;

CREATE OR REPLACE FUNCTION public.close_quiz_fixes(p_assessment_id uuid, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    _cached jsonb;
    _at     timestamptz;
    _on     text;
    _out    jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'close_quiz_fixes');
    if _cached is not null then
        return _cached;
    end if;
    if not fv_owns_assessment(p_assessment_id) then raise exception 'not found' using errcode = 'P0002'; end if;
    -- The piece, then its quiz for update, as save_quiz takes them: a Send Fixes in flight (it holds the quiz for key
    -- share) finishes first, and one that starts after waits, then finds fixing ended. No class lock: no grade moves.
    perform 1 from assessment where id = p_assessment_id for key share;
    select z.fixes_closed_at, z.corrections into _at, _on from quiz z where z.assessment_id = p_assessment_id for update;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    if _on is null then
        raise exception 'corrections_off' using errcode = '22023', detail = 'Corrections is off on this quiz.';
    end if;
    -- Once ended it stays ended, even if Corrections is turned off and on again: a student may already have seen the
    -- right answers. The same call again answers when it was.
    if _at is null then
        update quiz set fixes_closed_at = now() where assessment_id = p_assessment_id returning fixes_closed_at into _at;
    end if;
    _out := jsonb_build_object('fixes_closed_at', _at);
    perform fv_idem_store(p_idempotency_key, 'close_quiz_fixes', _out);
    return _out;
end;
$function$;

drop function if exists fv_private.mark_held(uuid, uuid, text, timestamptz);
drop function if exists fv_private.mark_stamp(uuid, uuid, text, timestamptz);
drop function if exists fv_private.mark_freeze_score(uuid, uuid, timestamptz);
drop function if exists fv_private.mark_clear_all(uuid[], uuid[], timestamptz);
drop function if exists fv_private.mark_rule_since();
delete from public.fv_newer_wins_marker where name = 'marks';
drop table if exists public.mark_change;

notify pgrst, 'reload schema';
commit;
