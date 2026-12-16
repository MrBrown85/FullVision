-- The fast stop for ../2026121601_newer_change_wins.sql (2026-12-16). Not applied anywhere but a throwaway database.
--
-- Puts the six save functions back word for word as 2026121501 left them (with their idempotency key, without
-- p_made_ms_ago), with their grants: a teacher (authenticated) and the service role, never a visitor or PUBLIC. From
-- then on the six settle by arrival again, and a cleared self-assessment is deleted again.
-- It touches nothing else and deletes nothing: the new columns, the two triggers, the two read functions, the two
-- helper functions and the marker table stay (the old functions ignore them; the trigger goes on stamping changed_at,
-- which nothing then reads but the two read functions' dates). ../2026121601 applies again after it.
--
-- What it does to the app: the released app that sends no age works as before. The app that sends p_made_ms_ago is
-- answered "no such function" once per page load and sends the same save again without it (shared/offline-queue.js),
-- so no save is lost and none waits on the failed list.
--
-- It stops with nothing changed unless: the server is PostgreSQL 17; each of the six is 2026121601's function (or, on
-- a second run or a database that never had it, 2026121501's) and the only one of its name in public; the running
-- role owns it. Its last step checks all six. On a database without 2026121601 it changes nothing.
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
        raise exception 'This stop was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('upsert_goal', 'public.upsert_goal(uuid,uuid,text,uuid)', 'c4c2f407c50c816c0d6fd874ba6a3503', 'public.upsert_goal(uuid,uuid,text,uuid,bigint)', '8c759b287f497a5f2f9e9f8a5d0902a3'),
            ('upsert_reflection', 'public.upsert_reflection(uuid,uuid,text,integer,uuid)', 'c019fde1b7c57cee556427063bf1e031', 'public.upsert_reflection(uuid,uuid,text,integer,uuid,bigint)', '8502251a9dbc9e481890e663d4829497'),
            ('upsert_core_self_assessment', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid)', 'eb04b16bc2a1abe99bc67c8eda63d4c8', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid,bigint)', '2a528561e865d005792e34ed494a901f'),
            ('save_report_config', 'public.save_report_config(uuid,jsonb,text,uuid)', '64e06df136b44696455ff215eb8714bb', 'public.save_report_config(uuid,jsonb,text,uuid,bigint)', '27c2ef059301c165bdc9b76d9ee54978'),
            ('save_term_rating', 'public.save_term_rating(uuid,integer,jsonb,uuid)', '93c4268142993cc02faa11f6e74b2e70', 'public.save_term_rating(uuid,integer,jsonb,uuid,bigint)', '6103f82f40c57356834190978a27368d'),
            ('save_term_attendance', 'public.save_term_attendance(uuid,integer,integer,integer,uuid)', '30fce7ae2f0bcfb3d2ef0726e44f8924', 'public.save_term_attendance(uuid,integer,integer,integer,uuid,bigint)', 'b3f92db876159c22ebeb7675e37e1e58')
            -- FINGERPRINTS-END
        ) as v(name, old_sig, before, new_sig, file)
    loop
        _old := md5(pg_get_functiondef(to_regprocedure(_f.old_sig)));
        _new := md5(pg_get_functiondef(to_regprocedure(_f.new_sig)));
        if (select count(*) from pg_proc where proname = _f.name and pronamespace = 'public'::regnamespace) <> 1 then
            raise exception '% is not one function in public. Nothing was changed.', _f.name;
        end if;
        if _new is not null and _new <> _f.file then
            raise exception '% is not as 2026121601 left it (found %, expected %): something changed it since. Nothing was changed.', _f.new_sig, _new, _f.file;
        end if;
        if _old is not null and _old <> _f.before then
            raise exception '% is not the function from before 2026121601 (found %). Nothing was changed.', _f.old_sig, _old;
        end if;
        if (select proowner from pg_proc where proname = _f.name and pronamespace = 'public'::regnamespace) is distinct from _me then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.name, current_user;
        end if;
    end loop;
end
$guard$;

drop function if exists public.upsert_goal(uuid, uuid, text, uuid, bigint);
CREATE OR REPLACE FUNCTION public.upsert_goal(p_enrollment_id uuid, p_section_id uuid, p_body text, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _cached jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'upsert_goal');
    if _cached is not null then
        return (_cached->>'id')::uuid;
    end if;
    insert into goal (enrollment_id, section_id, body)
    values (p_enrollment_id, p_section_id, p_body)
    on conflict (enrollment_id, section_id) do update
       set body = excluded.body, updated_at = now()
    returning id into _id;
    perform fv_idem_store(p_idempotency_key, 'upsert_goal', jsonb_build_object('id', _id));
    return _id;
end; $function$;
revoke all on function public.upsert_goal(uuid, uuid, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.upsert_goal(uuid, uuid, text, uuid) to authenticated, service_role;

drop function if exists public.upsert_reflection(uuid, uuid, text, integer, uuid, bigint);
CREATE OR REPLACE FUNCTION public.upsert_reflection(p_enrollment_id uuid, p_section_id uuid, p_body text, p_confidence integer DEFAULT NULL::integer, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _cached jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'upsert_reflection');
    if _cached is not null then
        return (_cached->>'id')::uuid;
    end if;
    if p_confidence is not null and (p_confidence < 1 or p_confidence > 5) then
        raise exception 'confidence must be 1..5' using errcode = '22023';
    end if;
    insert into reflection (enrollment_id, section_id, body, confidence)
    values (p_enrollment_id, p_section_id, p_body, p_confidence)
    on conflict (enrollment_id, section_id) do update
       set body = excluded.body, confidence = excluded.confidence, updated_at = now()
    returning id into _id;
    perform fv_idem_store(p_idempotency_key, 'upsert_reflection', jsonb_build_object('id', _id));
    return _id;
end; $function$;
revoke all on function public.upsert_reflection(uuid, uuid, text, integer, uuid) from public, anon, authenticated, service_role;
grant execute on function public.upsert_reflection(uuid, uuid, text, integer, uuid) to authenticated, service_role;

drop function if exists public.upsert_core_self_assessment(uuid, text, text, integer, text, text, uuid, bigint);
CREATE OR REPLACE FUNCTION public.upsert_core_self_assessment(p_enrollment_id uuid, p_core_id text, p_term_key text, p_level integer, p_body text, p_goal text, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _id uuid; _cached jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'upsert_core_self_assessment');
    if _cached is not null then
        return (_cached->>'id')::uuid;
    end if;
    if p_level is not null and (p_level < 1 or p_level > 4) then
        raise exception 'level must be 1..4' using errcode = '22023';
    end if;
    -- Nothing left to keep: the self-assessment goes.
    if p_level is null and coalesce(btrim(p_body), '') = '' and coalesce(btrim(p_goal), '') = '' then
        delete from core_self_assessment
         where enrollment_id = p_enrollment_id
           and core_id = p_core_id
           and term_key = coalesce(p_term_key, '');
        perform fv_idem_store(p_idempotency_key, 'upsert_core_self_assessment', jsonb_build_object('id', null::uuid));
        return null;
    end if;
    insert into core_self_assessment (enrollment_id, core_id, term_key, level, body, goal)
    values (p_enrollment_id, p_core_id, coalesce(p_term_key, ''), p_level,
            nullif(btrim(p_body), ''), nullif(btrim(p_goal), ''))
    on conflict (enrollment_id, core_id, term_key) do update
       set level = excluded.level, body = excluded.body, goal = excluded.goal, updated_at = now()
    returning id into _id;
    perform fv_idem_store(p_idempotency_key, 'upsert_core_self_assessment', jsonb_build_object('id', _id));
    return _id;
end; $function$;
revoke all on function public.upsert_core_self_assessment(uuid, text, text, integer, text, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.upsert_core_self_assessment(uuid, text, text, integer, text, text, uuid) to authenticated, service_role;

drop function if exists public.save_report_config(uuid, jsonb, text, uuid, bigint);
CREATE OR REPLACE FUNCTION public.save_report_config(p_course_id uuid, p_blocks_config jsonb, p_preset text DEFAULT NULL::text, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _preset text; _cached jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    _cached := fv_idem_check(p_idempotency_key, 'save_report_config');
    if _cached is not null then
        return;
    end if;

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

    perform fv_idem_store(p_idempotency_key, 'save_report_config', jsonb_build_object('course_id', p_course_id));
end; $function$;
revoke all on function public.save_report_config(uuid, jsonb, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.save_report_config(uuid, jsonb, text, uuid) to authenticated, service_role;

drop function if exists public.save_term_rating(uuid, integer, jsonb, uuid, bigint);
CREATE OR REPLACE FUNCTION public.save_term_rating(p_enrollment_id uuid, p_term integer, p_payload jsonb, p_idempotency_key uuid DEFAULT NULL::uuid)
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

    perform fv_idem_store(p_idempotency_key, 'save_term_rating', jsonb_build_object('id', _tr_id));
    return _tr_id;
end; $function$;
revoke all on function public.save_term_rating(uuid, integer, jsonb, uuid) from public, anon, authenticated, service_role;
grant execute on function public.save_term_rating(uuid, integer, jsonb, uuid) to authenticated, service_role;

drop function if exists public.save_term_attendance(uuid, integer, integer, integer, uuid, bigint);
CREATE OR REPLACE FUNCTION public.save_term_attendance(p_enrollment_id uuid, p_term integer, p_absences integer, p_lates integer, p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _tr_id uuid; _cached jsonb;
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

    insert into term_rating (enrollment_id, term, absences, lates)
    values (p_enrollment_id, p_term, p_absences, p_lates)
    on conflict (enrollment_id, term) do update
       set absences = excluded.absences, lates = excluded.lates, updated_at = now()
    returning id into _tr_id;

    perform fv_idem_store(p_idempotency_key, 'save_term_attendance', jsonb_build_object('id', _tr_id));
    return _tr_id;
end; $function$;
revoke all on function public.save_term_attendance(uuid, integer, integer, integer, uuid) from public, anon, authenticated, service_role;
grant execute on function public.save_term_attendance(uuid, integer, integer, integer, uuid) to authenticated, service_role;

do $final$
declare
    _f    record;
    _md5  text;
    _got  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo-after
            ('public.upsert_goal(uuid,uuid,text,uuid)', 'c4c2f407c50c816c0d6fd874ba6a3503', 'public.upsert_goal(uuid,uuid,text,uuid,bigint)'),
            ('public.upsert_reflection(uuid,uuid,text,integer,uuid)', 'c019fde1b7c57cee556427063bf1e031', 'public.upsert_reflection(uuid,uuid,text,integer,uuid,bigint)'),
            ('public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid)', 'eb04b16bc2a1abe99bc67c8eda63d4c8', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid,bigint)'),
            ('public.save_report_config(uuid,jsonb,text,uuid)', '64e06df136b44696455ff215eb8714bb', 'public.save_report_config(uuid,jsonb,text,uuid,bigint)'),
            ('public.save_term_rating(uuid,integer,jsonb,uuid)', '93c4268142993cc02faa11f6e74b2e70', 'public.save_term_rating(uuid,integer,jsonb,uuid,bigint)'),
            ('public.save_term_attendance(uuid,integer,integer,integer,uuid)', '30fce7ae2f0bcfb3d2ef0726e44f8924', 'public.save_term_attendance(uuid,integer,integer,integer,uuid,bigint)')
            -- FINGERPRINTS-END
        ) as v(fn, before, new_sig)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.before);
        end if;
        if _f.new_sig <> '' and to_regprocedure(_f.new_sig) is not null then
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
        raise exception 'Not as before 2026121601 (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

notify pgrst, 'reload schema';

commit;
