-- The undo for ../2026121605_term_rating_ie_date_to_approve.sql (2026-12-16). Not applied anywhere but a throwaway
-- database.
--
-- 1. Puts save_term_rating back word for word as 2026121601 left it, with its grants: a teacher (authenticated) and
--    the service role, never a visitor or PUBLIC. From then on an IE with no deadline is refused again (22023).
-- 2. Puts the old check back (term_rating_ie_needs_deadline) and takes the new one off, ONLY when no row is an IE
--    with no deadline. While there are such rows it leaves the looser check in place: they are teachers' saved
--    choices, and this file rewrites and deletes no row. Run it again once none is left (each such student's
--    deadline picked, or the student set back to Letter Grade) and it finishes the removal.
-- Its last line says which of the two it did. Step 1 alone is the fast stop.
--
-- What it does to the app: the released app that never sends an IE without its date works as before. The app that
-- does is refused that one save: it is tried once more, refused again and dropped (shared/offline-queue.js), the
-- sync dot shows it, and the next class load shows the student as the server has them.
--
-- It stops with nothing changed unless: the server is PostgreSQL 17; save_term_rating is 2026121605's function (or,
-- on a second run or a database that never had it, 2026121601's) and the only one of its name in public; the running
-- role owns it and the table; term_rating holds exactly one of the two checks, worded as the files write them. On a
-- database without 2026121605 it changes nothing. ../2026121605 applies again after it.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f    record;
    _md5  text;
    _got  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This undo was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('public.save_term_rating(uuid,integer,jsonb,uuid,bigint)', 'c4411f6e6fd4b461ee3678324fbfc9a6', '20b0f9f312c2465a6e143a220ba8fae4')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 not in (_f.before, _f.becomes) then
            raise exception '% is neither 2026121605''s nor 2026121601''s (found %). Nothing was changed.', _f.fn, _md5;
        end if;
        if (select count(*) from pg_proc where proname = 'save_term_rating' and pronamespace = 'public'::regnamespace) <> 1 then
            raise exception 'save_term_rating is not one function in public. Nothing was changed.';
        end if;
        if (select proowner from pg_proc where oid = to_regprocedure(_f.fn)) is distinct from _me then
            raise exception 'Run this as the owner of save_term_rating (% is not). Nothing was changed.', current_user;
        end if;
    end loop;
    if (select relowner from pg_class where oid = 'public.term_rating'::regclass) is distinct from _me then
        raise exception 'Run this as the owner of term_rating (% is not). Nothing was changed.', current_user;
    end if;
    select string_agg(conname || ' ' || pg_get_constraintdef(oid), '; ' order by conname collate "C") into _got
      from pg_constraint
     where conrelid = 'public.term_rating'::regclass
       and conname in ('term_rating_ie_needs_deadline', 'term_rating_ie_date_to_approve');
    if _got is null or _got not in (
        'term_rating_ie_needs_deadline CHECK (((reporting_basis <> ''ie''::text) OR (ie_deadline IS NOT NULL)))',
        'term_rating_ie_date_to_approve CHECK (((reporting_basis <> ''ie''::text) OR (ie_deadline IS NOT NULL) OR (approved_at IS NULL)))') then
        raise exception 'term_rating''s IE check is not as either file writes it (found %). Nothing was changed.', coalesce(_got, 'none');
    end if;
end
$guard$;

-- == 1. save_term_rating, as 2026121601 left it ==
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
    if _new_basis = 'ie' and _new_deadline is null then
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
revoke all on function public.save_term_rating(uuid, integer, jsonb, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.save_term_rating(uuid, integer, jsonb, uuid, bigint) to authenticated, service_role;

-- == 2. The old check, once every row passes it ==
do $check$
begin
    if exists (select 1 from public.term_rating where reporting_basis = 'ie' and ie_deadline is null) then
        return;
    end if;
    if not exists (select 1 from pg_constraint
                    where conrelid = 'public.term_rating'::regclass and conname = 'term_rating_ie_needs_deadline') then
        alter table public.term_rating
          add constraint term_rating_ie_needs_deadline
          check (reporting_basis <> 'ie' or ie_deadline is not null);
    end if;
    alter table public.term_rating drop constraint if exists term_rating_ie_date_to_approve;
end
$check$;

do $final$
declare
    _f    record;
    _md5  text;
    _got  text;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo-after
            ('public.save_term_rating(uuid,integer,jsonb,uuid,bigint)', '20b0f9f312c2465a6e143a220ba8fae4')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            raise exception '% has md5 %, not 2026121601''s %. Nothing was changed.', _f.fn, _md5, _f.becomes;
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner) x;
        if _got is distinct from 'authenticated, service_role' then
            raise exception 'save_term_rating may be run by %, not authenticated, service_role. Nothing was changed.', coalesce(_got, 'its owner only');
        end if;
    end loop;
    select string_agg(conname || ' ' || pg_get_constraintdef(oid), '; ' order by conname collate "C") into _got
      from pg_constraint
     where conrelid = 'public.term_rating'::regclass
       and conname in ('term_rating_ie_needs_deadline', 'term_rating_ie_date_to_approve');
    if _got is distinct from 'term_rating_ie_needs_deadline CHECK (((reporting_basis <> ''ie''::text) OR (ie_deadline IS NOT NULL)))'
       and not (_got = 'term_rating_ie_date_to_approve CHECK (((reporting_basis <> ''ie''::text) OR (ie_deadline IS NOT NULL) OR (approved_at IS NULL)))'
                and exists (select 1 from public.term_rating where reporting_basis = 'ie' and ie_deadline is null)) then
        raise exception 'term_rating''s IE check came out as %. Nothing was changed.', coalesce(_got, 'none');
    end if;
end
$final$;

notify pgrst, 'reload schema';

commit;

-- What it did: the old check is back, or the looser one stays with the number of rows that need it.
select case when exists (select 1 from pg_constraint where conrelid = 'public.term_rating'::regclass
                                                       and conname = 'term_rating_ie_needs_deadline')
            then 'the old check is back: the removal is complete'
            else 'the looser check stays: ' || (select count(*) from public.term_rating
                                                 where reporting_basis = 'ie' and ie_deadline is null)
                 || ' rows are an IE with no deadline. Run this again when none is left.' end as result;
