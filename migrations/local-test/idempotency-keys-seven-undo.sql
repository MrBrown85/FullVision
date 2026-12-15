-- Undo of ../2026121501_idempotency_keys_seven.sql (2026-12-15). Not applied anywhere but a throwaway database.
--
-- Puts the seven functions back word for word as live had them before the file (their texts below are live's, from
-- migrations/baseline/30-functions.sql before 2026121501), with live's grants: a teacher (authenticated) and the
-- service role, never a visitor or PUBLIC (set from nothing, as the file sets them). It drops the seven keyed functions the file made. It deletes nothing: no
-- table, column or row is touched; the rows fv_idempotency holds for these seven stay, and nothing reads them once the
-- keyed functions are gone.
--
-- What it does to the app: the released app that sends no key works as it did before the file. An app that sends
-- p_idempotency_key to these seven (the change that waits on the file) has each such save refused ("function does
-- not exist") and kept on the outbox's failed list, so release an app without the key before running this.
--
-- It stops with nothing changed unless: the server is PostgreSQL 17; each of the seven is the file's keyed function
-- (or, on a second run or a database that never had the file, live's own) and the only one of its name in public; the
-- running role owns it. Its last step checks all seven are live's again, the keyed ones gone, and who may run each.
-- On a database without the file it changes nothing; a second run changes nothing.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f    record;
    _old  text;
    _new  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This undo was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('save_term_rating', 'public.save_term_rating(uuid,integer,jsonb)', '007074d658bae37e5c732e5c9b2bae67', 'public.save_term_rating(uuid,integer,jsonb,uuid)', '93c4268142993cc02faa11f6e74b2e70'),
            ('save_report_config', 'public.save_report_config(uuid,jsonb,text)', '76935688bbcb3d03bb6161a7beb8b02a', 'public.save_report_config(uuid,jsonb,text,uuid)', '64e06df136b44696455ff215eb8714bb'),
            ('update_course', 'public.update_course(uuid,jsonb)', '3d391cf6046f55d0079dcf8b6bb590b1', 'public.update_course(uuid,jsonb,uuid)', 'd3395f642adf6bab91793182b5f099d9'),
            ('upsert_goal', 'public.upsert_goal(uuid,uuid,text)', 'b7f9c91b2de19909b69ac248a8b6ee9c', 'public.upsert_goal(uuid,uuid,text,uuid)', 'c4c2f407c50c816c0d6fd874ba6a3503'),
            ('upsert_core_self_assessment', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text)', 'e47429ffb5f8423810a384f493565a46', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid)', 'eb04b16bc2a1abe99bc67c8eda63d4c8'),
            ('upsert_reflection', 'public.upsert_reflection(uuid,uuid,text,integer)', 'af5edcf362c45bb2c2a26f7c712546a4', 'public.upsert_reflection(uuid,uuid,text,integer,uuid)', 'c019fde1b7c57cee556427063bf1e031'),
            ('save_term_attendance', 'public.save_term_attendance(uuid,integer,integer,integer)', '7d3e45e3d5294cd37d384389ad3d65de', 'public.save_term_attendance(uuid,integer,integer,integer,uuid)', '30fce7ae2f0bcfb3d2ef0726e44f8924')
            -- FINGERPRINTS-END
        ) as v(name, old_sig, live, new_sig, file)
    loop
        _old := md5(pg_get_functiondef(to_regprocedure(_f.old_sig)));
        _new := md5(pg_get_functiondef(to_regprocedure(_f.new_sig)));
        if (select count(*) from pg_proc where proname = _f.name and pronamespace = 'public'::regnamespace) <> 1 then
            raise exception '% is not one function in public. Nothing was changed.', _f.name;
        end if;
        if _new is not null and _new <> _f.file then
            raise exception '% is not as 2026121501 left it (found %, expected %): something changed it since. Nothing was changed.', _f.new_sig, _new, _f.file;
        end if;
        if _old is not null and _old <> _f.live then
            raise exception '% is not live''s function from before 2026121501 (found %). Nothing was changed.', _f.old_sig, _old;
        end if;
        if (select proowner from pg_proc where proname = _f.name and pronamespace = 'public'::regnamespace) is distinct from _me then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.name, current_user;
        end if;
    end loop;
end
$guard$;

-- == 1. save_term_rating, as live had it ==
drop function if exists public.save_term_rating(uuid, integer, jsonb, uuid);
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
revoke all on function public.save_term_rating(uuid, integer, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.save_term_rating(uuid, integer, jsonb) to authenticated, service_role;

-- == 2. save_report_config, as live had it ==
drop function if exists public.save_report_config(uuid, jsonb, text, uuid);
CREATE OR REPLACE FUNCTION public.save_report_config(p_course_id uuid, p_blocks_config jsonb, p_preset text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _preset text;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _preset := coalesce(p_preset, 'custom');
    if _preset not in ('brief','standard','detailed','custom') then
        raise exception 'invalid preset %', _preset using errcode = '22023';
    end if;

    insert into report_config (course_id, preset, blocks_config)
    values (p_course_id, _preset, p_blocks_config)
    on conflict (course_id) do update
       set preset = excluded.preset,
           blocks_config = excluded.blocks_config,
           updated_at = now();
end; $function$;
revoke all on function public.save_report_config(uuid, jsonb, text) from public, anon, authenticated, service_role;
grant execute on function public.save_report_config(uuid, jsonb, text) to authenticated, service_role;

-- == 3. update_course, as live had it ==
drop function if exists public.update_course(uuid, jsonb, uuid);
CREATE OR REPLACE FUNCTION public.update_course(p_course_id uuid, p_patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
    if (select auth.uid()) is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    update course set
        name             = coalesce(p_patch->>'name',             name),
        grade_level      = coalesce(p_patch->>'grade_level',      grade_level),
        description      = case when p_patch ? 'description'
                                then p_patch->>'description'
                                else description end,
        color            = case when p_patch ? 'color'
                                then p_patch->>'color'
                                else color end,
        block            = case when p_patch ? 'block'
                                then nullif(btrim(p_patch->>'block'), '')
                                else block end,
        grading_system   = coalesce(p_patch->>'grading_system',   grading_system),
        calc_method      = coalesce(p_patch->>'calc_method',      calc_method),
        decay_weight     = case when p_patch ? 'decay_weight'
                                then (p_patch->>'decay_weight')::numeric
                                else decay_weight end,
        timezone         = coalesce(p_patch->>'timezone',         timezone),
        late_work_policy = case when p_patch ? 'late_work_policy'
                                then p_patch->>'late_work_policy'
                                else late_work_policy end,
        grading_scale    = case when p_patch ? 'grading_scale'
                                then nullif(p_patch->'grading_scale', 'null'::jsonb)
                                else grading_scale end,
        category_weights = case when p_patch ? 'category_weights'
                                then nullif(p_patch->'category_weights', 'null'::jsonb)
                                else category_weights end,
        round_percent    = case when p_patch ? 'round_percent'
                                then (p_patch->>'round_percent')::boolean
                                else round_percent end,
        reporting_terms  = case when p_patch ? 'reporting_terms'
                                then nullif(p_patch->'reporting_terms', 'null'::jsonb)
                                else reporting_terms end,
        recent_score_limit = case when p_patch ? 'recent_score_limit'
                                then (p_patch->>'recent_score_limit')::smallint
                                else recent_score_limit end,
        level_order      = coalesce(p_patch->>'level_order',      level_order),
        folders_count_as_one = case when p_patch ? 'folders_count_as_one'
                                then coalesce((p_patch->>'folders_count_as_one')::boolean, true)
                                else folders_count_as_one end,
        courses_count_equally = case when p_patch ? 'courses_count_equally'
                                then coalesce((p_patch->>'courses_count_equally')::boolean, false)
                                else courses_count_equally end,
        student_page_enabled = case when p_patch ? 'student_page_enabled'
                                then coalesce((p_patch->>'student_page_enabled')::boolean, false)
                                else student_page_enabled end,
        return_grades    = case when p_patch ? 'return_grades'
                                then nullif(p_patch->>'return_grades', '')
                                else return_grades end,
        curriculum_tags  = case when p_patch ? 'curriculum_tags'
                                then case when jsonb_typeof(p_patch->'curriculum_tags') = 'array'
                                          then array(select jsonb_array_elements_text(p_patch->'curriculum_tags'))
                                          else null end
                                else curriculum_tags end,
        updated_at       = now()
    where id = p_course_id;

    if not found then
        raise exception 'course not found' using errcode = 'P0002';
    end if;
end;
$function$;
revoke all on function public.update_course(uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.update_course(uuid, jsonb) to authenticated, service_role;

-- == 4. upsert_goal, as live had it ==
drop function if exists public.upsert_goal(uuid, uuid, text, uuid);
CREATE OR REPLACE FUNCTION public.upsert_goal(p_enrollment_id uuid, p_section_id uuid, p_body text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    insert into goal (enrollment_id, section_id, body)
    values (p_enrollment_id, p_section_id, p_body)
    on conflict (enrollment_id, section_id) do update
       set body = excluded.body, updated_at = now()
    returning id into _id;
    return _id;
end; $function$;
revoke all on function public.upsert_goal(uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.upsert_goal(uuid, uuid, text) to authenticated, service_role;

-- == 5. upsert_core_self_assessment, as live had it ==
drop function if exists public.upsert_core_self_assessment(uuid, text, text, integer, text, text, uuid);
CREATE OR REPLACE FUNCTION public.upsert_core_self_assessment(p_enrollment_id uuid, p_core_id text, p_term_key text, p_level integer, p_body text, p_goal text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_level is not null and (p_level < 1 or p_level > 4) then
        raise exception 'level must be 1..4' using errcode = '22023';
    end if;
    -- Nothing left to keep: the self-assessment goes.
    if p_level is null and coalesce(btrim(p_body), '') = '' and coalesce(btrim(p_goal), '') = '' then
        delete from core_self_assessment
         where enrollment_id = p_enrollment_id
           and core_id = p_core_id
           and term_key = coalesce(p_term_key, '');
        return null;
    end if;
    insert into core_self_assessment (enrollment_id, core_id, term_key, level, body, goal)
    values (p_enrollment_id, p_core_id, coalesce(p_term_key, ''), p_level,
            nullif(btrim(p_body), ''), nullif(btrim(p_goal), ''))
    on conflict (enrollment_id, core_id, term_key) do update
       set level = excluded.level, body = excluded.body, goal = excluded.goal, updated_at = now()
    returning id into _id;
    return _id;
end; $function$;
revoke all on function public.upsert_core_self_assessment(uuid, text, text, integer, text, text) from public, anon, authenticated, service_role;
grant execute on function public.upsert_core_self_assessment(uuid, text, text, integer, text, text) to authenticated, service_role;

-- == 6. upsert_reflection, as live had it ==
drop function if exists public.upsert_reflection(uuid, uuid, text, integer, uuid);
CREATE OR REPLACE FUNCTION public.upsert_reflection(p_enrollment_id uuid, p_section_id uuid, p_body text, p_confidence integer DEFAULT NULL::integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if p_confidence is not null and (p_confidence < 1 or p_confidence > 5) then
        raise exception 'confidence must be 1..5' using errcode = '22023';
    end if;
    insert into reflection (enrollment_id, section_id, body, confidence)
    values (p_enrollment_id, p_section_id, p_body, p_confidence)
    on conflict (enrollment_id, section_id) do update
       set body = excluded.body, confidence = excluded.confidence, updated_at = now()
    returning id into _id;
    return _id;
end; $function$;
revoke all on function public.upsert_reflection(uuid, uuid, text, integer) from public, anon, authenticated, service_role;
grant execute on function public.upsert_reflection(uuid, uuid, text, integer) to authenticated, service_role;

-- == 7. save_term_attendance, as live had it ==
drop function if exists public.save_term_attendance(uuid, integer, integer, integer, uuid);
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
revoke all on function public.save_term_attendance(uuid, integer, integer, integer) from public, anon, authenticated, service_role;
grant execute on function public.save_term_attendance(uuid, integer, integer, integer) to authenticated, service_role;

-- == The last check: live's seven, and only those ==
do $final$
declare
    _f    record;
    _md5  text;
    _got  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo-live
            ('public.save_term_rating(uuid,integer,jsonb)', '007074d658bae37e5c732e5c9b2bae67', 'public.save_term_rating(uuid,integer,jsonb,uuid)'),
            ('public.save_report_config(uuid,jsonb,text)', '76935688bbcb3d03bb6161a7beb8b02a', 'public.save_report_config(uuid,jsonb,text,uuid)'),
            ('public.update_course(uuid,jsonb)', '3d391cf6046f55d0079dcf8b6bb590b1', 'public.update_course(uuid,jsonb,uuid)'),
            ('public.upsert_goal(uuid,uuid,text)', 'b7f9c91b2de19909b69ac248a8b6ee9c', 'public.upsert_goal(uuid,uuid,text,uuid)'),
            ('public.upsert_core_self_assessment(uuid,text,text,integer,text,text)', 'e47429ffb5f8423810a384f493565a46', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid)'),
            ('public.upsert_reflection(uuid,uuid,text,integer)', 'af5edcf362c45bb2c2a26f7c712546a4', 'public.upsert_reflection(uuid,uuid,text,integer,uuid)'),
            ('public.save_term_attendance(uuid,integer,integer,integer)', '7d3e45e3d5294cd37d384389ad3d65de', 'public.save_term_attendance(uuid,integer,integer,integer,uuid)')
            -- FINGERPRINTS-END
        ) as v(fn, live, new_sig)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.live then
            _bad := _bad || format('%s has md5 %s, not live''s %s', _f.fn, _md5, _f.live);
        end if;
        if to_regprocedure(_f.new_sig) is not null then
            _bad := _bad || format('%s is still there', _f.new_sig);
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner) x;
        if _got is distinct from 'authenticated, service_role' then
            _bad := _bad || format('grant: %s may be run by %s, not authenticated, service_role', _f.fn, coalesce(_got, 'its owner only'));
        end if;
    end loop;
    if cardinality(_bad) > 0 then
        raise exception 'Not as live had them (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

notify pgrst, 'reload schema';

commit;
