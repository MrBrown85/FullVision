-- 2026121004_grade_audit_by_trigger.sql: the database writes the grade audit itself (2026-12-10). NOT APPLIED.
--
-- THIS FILE CHANGES NO EXISTING ROW WHEN APPLIED. From then on every change to a score's value or status, and to a
-- term rating's audited fields, writes its audit row, whoever makes it and however.
--
-- == What broke ==
-- score_audit and term_rating_audit were written only inside seven functions (upsert_score, set_score_status,
-- clear_score, clear_row_scores, clear_column_scores, save_term_rating, save_term_attendance), through two helpers:
--   1. A teacher may insert and update score and term_rating directly (/rest/v1/score, /rest/v1/term_rating; the
--      policies check ownership only), and such a change wrote no audit row. So did import_json_restore.
--   2. The helpers, _score_audit_diff and _term_rating_audit_field, are SECURITY DEFINER and a signed-in teacher may
--      run them, so a teacher could add audit rows for changes that never happened, to their own students' grades.
--      EXECUTE could not simply be revoked: the seven callers run as the teacher (SECURITY INVOKER) and would fail.
--
-- == What it changes ==
--   Two AFTER INSERT OR UPDATE row triggers, grade_audit on score and on term_rating, write the audit rows from
--   SECURITY DEFINER functions with a fixed search path, with the helpers' rule: a row only when something changed,
--   changed_by auth.uid() (null when no teacher is signed in: a job or the SQL editor).
--     score:       when value or status changes (a new score: when it has a value or a status), one row with the
--                  old and new of both. As the helpers recorded it: a change of modifier, out of, comment or note
--                  alone writes none.
--     term_rating: one row per changed field, the eleven fields and text forms the two functions audited:
--                  narrative_html, work_habits_rating, participation_rating, social_traits (joined by commas),
--                  habits, approved_at, reporting_basis, ie_deadline, draft_meta.facts_hash, absences, lates.
--                  One difference: a new term rating with no social traits writes no row (save_term_rating wrote
--                  null -> '' for every new one).
--   The seven functions stop writing audit rows themselves, so each change still writes exactly one. Their arguments
--   and answers are unchanged. clear_row_scores and clear_column_scores count the score rows they delete with
--   get diagnostics instead of a loop that existed to audit them (the same number).
--   save_term_rating's lists (dimensions, strength and growth tags, mentioned assessments and observations) live in
--   other tables, which the term_rating trigger cannot see. They move, unchanged, into
--   fv_private.term_rating_lists(term rating, payload): SECURITY DEFINER, a signed-in teacher's own term rating
--   only (P0002 otherwise), writing each list and its audit row together, so its audit rows are always true.
--   _score_audit_diff and _term_rating_audit_field are DROPPED (nothing else calls them: no function, and nothing in
--   shared/, teacher/, teacher-mobile/, s/ or supabase/functions/). fv_private.term_rating_audit_field takes the
--   second's place for the two definer functions above; no role but its owner may run it, and neither trigger
--   function can be run except as a trigger.
--
-- == What it does to existing rows ==
-- Nothing. score_audit (about 3,500 rows) and term_rating_audit (about 3,800) keep every row.
--
-- == What applying it accepts ==
-- Every grade change is audited, including direct writes and a restore from a backup (import_json_restore: one row
-- per restored score that has a value or a status and differs, and one per differing term rating field). A deleted
-- score or term rating leaves no audit row, as before: both audit tables reference their row ON DELETE CASCADE, so
-- its audit rows go with it and no row can be written for it. rubric_score, tag_score and rubric_check_score are not
-- audited, as before.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns the tables it audits and
-- the lists' tables, and none forces row security on its owner; the two audit tables have the columns it writes;
-- each function it replaces is live's (or as this file leaves it, a second run); each function it relies on is
-- live's; each new function is absent or as this file leaves it. Its last step checks that everything came out as
-- written.
--
-- == What it does not depend on ==
-- Collation and locale: nothing is sorted; the lists' order is the one save_term_rating had. Time zone: approved_at's
-- text is written in the session's zone, as the helpers wrote it. Version: the guard stops on anything but 17.
-- Search path: the file sets its own and every function pins its own. The applying role: its ownership is checked;
-- grants are by name. Plain ASCII, no backslash-u.
--
-- == Locks ==
-- Applying takes a SHARE ROW EXCLUSIVE lock on score and term_rating for the two CREATE TRIGGERs (writes wait; a
-- 5 s lock timeout stops it instead of queueing behind a long one). A trigger inserts one audit row, which locks
-- nothing new: its foreign key reads the score or term rating row the statement already holds.
--
-- == How to apply ==
-- Only on the owner's OK (rule 1). Rehearsed on a throwaway PostgreSQL 17
-- (local-test/sections/2026-12-10-grade-audit-by-trigger.md).
--   0. local-test/grade-audit-live-precheck.sql, read-only. Expected: no row NOT OK.
--   1. This whole file as one migration named grade_audit_by_trigger.
--   2. local-test/grade-audit-live-postcheck.sql. Every row ok.
-- Undo: local-test/grade-audit-undo.sql drops the triggers and the three new functions and puts the seven functions
-- and the two helpers back byte for byte, with their grants. It deletes no row.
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
    if exists (select 1 from unnest(array['public.score', 'public.term_rating', 'public.score_audit', 'public.term_rating_audit',
                                          'public.term_rating_dimension', 'public.term_rating_strength', 'public.term_rating_growth_area',
                                          'public.term_rating_assessment', 'public.term_rating_observation']) t
                left join pg_class c on c.oid = to_regclass(t)
                where c.relowner is distinct from _me or c.relforcerowsecurity) then
        raise exception 'Run this as the owner of score, term_rating, their audit tables and term_rating''s lists, none forcing row security (% is not). Nothing was changed.', current_user;
    end if;
    select string_agg(attname || ' ' || format_type(atttypid, atttypmod), ', ' order by attnum) into _c
      from pg_attribute where attrelid = 'public.score_audit'::regclass and attnum > 0 and not attisdropped;
    if _c is distinct from 'id uuid, score_id uuid, changed_by uuid, old_value numeric, new_value numeric, old_status text, new_status text, changed_at timestamp with time zone' then
        raise exception 'score_audit is not as expected (found %). Nothing was changed.', _c;
    end if;
    select string_agg(attname || ' ' || format_type(atttypid, atttypmod), ', ' order by attnum) into _c
      from pg_attribute where attrelid = 'public.term_rating_audit'::regclass and attnum > 0 and not attisdropped;
    if _c is distinct from 'id uuid, term_rating_id uuid, changed_by uuid, field_changed text, old_value text, new_value text, changed_at timestamp with time zone' then
        raise exception 'term_rating_audit is not as expected (found %). Nothing was changed.', _c;
    end if;
    -- Relied on, as live has it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public.fv_owns_term_rating(uuid)', '000876617e013acb95c56932b42d1f02'),
            ('fv_private.same_teacher()', '81cd77e2e122e6b12562a3ff412871f0'),
            ('fv_private.same_teacher_problem(jsonb,text[])', 'c79c97b49b7d5d31b1e9e72c9f4145a1')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Replaced or dropped: as live has it, or as this file leaves it (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.clear_column_scores(uuid)', '2eef90e77ca6c84c36832bdd18bb53e5', 'bdf852d2f758a969c1100db45bf61163'),
            ('public.clear_row_scores(uuid,uuid)', '326e27cf74efda1aba93850f4b64baed', 'e1047f31e6fba6bb440391d497829901'),
            ('public.clear_score(uuid,uuid)', 'd8feb239565496f518c02803df0097a8', '7f374dfd28932a48b4356ef1a6038841'),
            ('public.set_score_status(uuid,uuid,text)', '785597b37ce5d5fdb9b9c19f97c89fca', '292ce14dcbd7f86d76e9afda6fa3af20'),
            ('public.upsert_score(uuid,uuid,numeric,smallint,numeric)', 'a2e5ab43d2362db70a03794c1e167557', '3d9a25578ed55fb6645a4a9acf905f25'),
            ('public.save_term_attendance(uuid,integer,integer,integer)', '0318d2cd0759862f20a15ea04531e127', '7d3e45e3d5294cd37d384389ad3d65de'),
            ('public.save_term_rating(uuid,integer,jsonb)', 'f76b9e4dd25e39241b1cd08a9a4eb3da', '007074d658bae37e5c732e5c9b2bae67'),
            ('public._score_audit_diff(uuid,numeric,numeric,text,text)', '2f5d1bb44e726f189f029c3e955a84ea', 'absent'),
            ('public._term_rating_audit_field(uuid,text,text,text)', '23b66de03546627aa5583ca093946147', 'absent')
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
            ('fv_private.score_audit_row()', 'f52a6421688de78830673b53ff7eb69f'),
            ('fv_private.term_rating_audit_row()', 'af9b51d88381f58c9d5be00ef1787ba6'),
            ('fv_private.term_rating_audit_field(uuid,text,text,text)', '4a3a286c24acbbe48e747afc83837429'),
            ('fv_private.term_rating_lists(uuid,jsonb)', '912ad835f768c744fae7d1723b25435d')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% already exists, and is not as this file leaves it (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_trigger where tgname = 'grade_audit' and not tgisinternal
                and tgrelid not in ('public.score'::regclass, 'public.term_rating'::regclass)) then
        raise exception 'a trigger named grade_audit is on another table. Nothing was changed.';
    end if;
end
$guard$;

-- == 1. The audit rows, written by the database ==
create or replace function fv_private.score_audit_row() returns trigger
    language plpgsql security definer set search_path = public, pg_temp
as $$
begin
    if old.value is distinct from new.value or old.status is distinct from new.status then
        insert into score_audit (score_id, changed_by, old_value, new_value, old_status, new_status)
        values (new.id, (select auth.uid()), old.value, new.value, old.status, new.status);
    end if;
    return null;
end;
$$;

create or replace function fv_private.term_rating_audit_field(p_tr_id uuid, p_field text, p_old text, p_new text) returns void
    language plpgsql set search_path = public, pg_temp
as $$
begin
    if p_old is distinct from p_new then
        insert into term_rating_audit (term_rating_id, changed_by, field_changed, old_value, new_value)
        values (p_tr_id, (select auth.uid()), p_field, p_old, p_new);
    end if;
end;
$$;

create or replace function fv_private.term_rating_audit_row() returns trigger
    language plpgsql security definer set search_path = public, pg_temp
as $$
begin
    perform fv_private.term_rating_audit_field(new.id, 'narrative_html', old.narrative_html, new.narrative_html);
    perform fv_private.term_rating_audit_field(new.id, 'work_habits_rating', old.work_habits_rating::text, new.work_habits_rating::text);
    perform fv_private.term_rating_audit_field(new.id, 'participation_rating', old.participation_rating::text, new.participation_rating::text);
    perform fv_private.term_rating_audit_field(new.id, 'social_traits', array_to_string(old.social_traits, ','),
        case when tg_op = 'INSERT' then nullif(array_to_string(new.social_traits, ','), '')
             else array_to_string(new.social_traits, ',') end);
    perform fv_private.term_rating_audit_field(new.id, 'habits', coalesce(old.habits, '{}'::jsonb)::text, new.habits::text);
    perform fv_private.term_rating_audit_field(new.id, 'approved_at', old.approved_at::text, new.approved_at::text);
    perform fv_private.term_rating_audit_field(new.id, 'reporting_basis', coalesce(old.reporting_basis, 'grade'), new.reporting_basis);
    perform fv_private.term_rating_audit_field(new.id, 'ie_deadline', old.ie_deadline::text, new.ie_deadline::text);
    perform fv_private.term_rating_audit_field(new.id, 'draft_meta.facts_hash', old.draft_meta->>'facts_hash', new.draft_meta->>'facts_hash');
    perform fv_private.term_rating_audit_field(new.id, 'absences', old.absences::text, new.absences::text);
    perform fv_private.term_rating_audit_field(new.id, 'lates', old.lates::text, new.lates::text);
    return null;
end;
$$;

create or replace trigger grade_audit after insert or update on public.score
    for each row execute function fv_private.score_audit_row();
create or replace trigger grade_audit after insert or update on public.term_rating
    for each row execute function fv_private.term_rating_audit_row();

-- == 2. save_term_rating's lists, moved whole into a definer function ==
create or replace function fv_private.term_rating_lists(p_tr_id uuid, p_payload jsonb) returns void
    language plpgsql security definer set search_path = public, pg_temp
as $$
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
$$;

-- == 3. The seven functions stop writing audit rows ==
CREATE OR REPLACE FUNCTION public.clear_column_scores(p_assessment_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _n int;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    delete from score        where assessment_id = p_assessment_id;
    get diagnostics _n = row_count;
    delete from rubric_score where assessment_id = p_assessment_id;
    delete from tag_score    where assessment_id = p_assessment_id;
    return _n;
end; $function$;

CREATE OR REPLACE FUNCTION public.clear_row_scores(p_enrollment_id uuid, p_course_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _n int;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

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

CREATE OR REPLACE FUNCTION public.clear_score(p_enrollment_id uuid, p_assessment_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _keep boolean;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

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

CREATE OR REPLACE FUNCTION public.set_score_status(p_enrollment_id uuid, p_assessment_id uuid, p_status text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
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

CREATE OR REPLACE FUNCTION public.save_term_attendance(p_enrollment_id uuid, p_term integer, p_absences integer, p_lates integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _tr_id uuid;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_term < 1 or p_term > 6 then raise exception 'term must be 1..6' using errcode = '22023'; end if;
    if (p_absences is not null and p_absences < 0) or (p_lates is not null and p_lates < 0) then
        raise exception 'attendance totals cannot be negative' using errcode = '22023';
    end if;

    insert into term_rating (enrollment_id, term, absences, lates)
    values (p_enrollment_id, p_term, p_absences, p_lates)
    on conflict (enrollment_id, term) do update
       set absences = excluded.absences, lates = excluded.lates, updated_at = now()
    returning id into _tr_id;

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

    perform fv_private.term_rating_lists(_tr_id, p_payload);

    return _tr_id;
end; $function$;

-- == 4. Who may run what ==
drop function if exists public._score_audit_diff(uuid, numeric, numeric, text, text);
drop function if exists public._term_rating_audit_field(uuid, text, text, text);
revoke all on function fv_private.score_audit_row() from public, anon, authenticated, service_role;
revoke all on function fv_private.term_rating_audit_row() from public, anon, authenticated, service_role;
revoke all on function fv_private.term_rating_audit_field(uuid, text, text, text) from public, anon, authenticated, service_role;
revoke all on function fv_private.term_rating_lists(uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function fv_private.term_rating_lists(uuid, jsonb) to authenticated;

-- == 5. Everything came out as written ==
do $lastcheck$
declare
    _f record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN check
            ('public.clear_column_scores(uuid)', 'bdf852d2f758a969c1100db45bf61163'),
            ('public.clear_row_scores(uuid,uuid)', 'e1047f31e6fba6bb440391d497829901'),
            ('public.clear_score(uuid,uuid)', '7f374dfd28932a48b4356ef1a6038841'),
            ('public.set_score_status(uuid,uuid,text)', '292ce14dcbd7f86d76e9afda6fa3af20'),
            ('public.upsert_score(uuid,uuid,numeric,smallint,numeric)', '3d9a25578ed55fb6645a4a9acf905f25'),
            ('public.save_term_attendance(uuid,integer,integer,integer)', '7d3e45e3d5294cd37d384389ad3d65de'),
            ('public.save_term_rating(uuid,integer,jsonb)', '007074d658bae37e5c732e5c9b2bae67'),
            ('public._score_audit_diff(uuid,numeric,numeric,text,text)', 'absent'),
            ('public._term_rating_audit_field(uuid,text,text,text)', 'absent'),
            ('fv_private.score_audit_row()', 'f52a6421688de78830673b53ff7eb69f'),
            ('fv_private.term_rating_audit_row()', 'af9b51d88381f58c9d5be00ef1787ba6'),
            ('fv_private.term_rating_audit_field(uuid,text,text,text)', '4a3a286c24acbbe48e747afc83837429'),
            ('fv_private.term_rating_lists(uuid,jsonb)', '912ad835f768c744fae7d1723b25435d')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written. Nothing was changed.', _f.fn;
        end if;
    end loop;
    if (select count(*) from pg_trigger t
         where t.tgname = 'grade_audit' and not t.tgisinternal and t.tgenabled = 'O' and t.tgtype = 21
           and ((t.tgrelid = 'public.score'::regclass and t.tgfoid = 'fv_private.score_audit_row()'::regprocedure)
                or (t.tgrelid = 'public.term_rating'::regclass and t.tgfoid = 'fv_private.term_rating_audit_row()'::regprocedure))) <> 2 then
        raise exception 'the two grade_audit triggers are not as written. Nothing was changed.';
    end if;
    if exists (select 1 from pg_proc p
                where p.oid in ('fv_private.score_audit_row()'::regprocedure, 'fv_private.term_rating_audit_row()'::regprocedure,
                                'fv_private.term_rating_audit_field(uuid,text,text,text)'::regprocedure)
                  and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')
                       or has_function_privilege('service_role', p.oid, 'execute')))
       or has_function_privilege('anon', 'fv_private.term_rating_lists(uuid,jsonb)', 'execute')
       or has_function_privilege('service_role', 'fv_private.term_rating_lists(uuid,jsonb)', 'execute')
       or not has_function_privilege('authenticated', 'fv_private.term_rating_lists(uuid,jsonb)', 'execute') then
        raise exception 'the grants on the audit functions are not as written. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
