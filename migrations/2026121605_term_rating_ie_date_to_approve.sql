-- 2026121605_term_rating_ie_date_to_approve.sql: an IE saves without its deadline; approving it still needs one
-- (2026-12-16). Applied Dec 16, 2026. Step 1b of the move of teacher work kept only on a device to the server
-- (docs/status/device-only-to-server.md), its migration M10. Colin's call, Dec 15: IE saves without a date; the date
-- is still needed to approve.
--
-- THIS FILE REWRITES NO EXISTING ROW AND CHANGES NO GRADE. It loosens one check on term_rating and changes one line
-- of save_term_rating. It needs the owner's review all the same (CLAUDE.md rule 2): with the app's change, a report
-- preview and the gradebook's badge show IE in place of the letter grade from the moment IE is chosen, on every
-- device, before its deadline is picked.
--
-- == What broke, and why this file ==
-- A teacher who chooses IE (In Progress / Incomplete) for a student must also pick the date by which it becomes a
-- grade. Until the date was picked the server refused the choice twice (the check term_rating_ie_needs_deadline and
-- save_term_rating's own line), so the app kept "IE, waiting for a date" on the one device and sent nothing: the
-- choice was on no other device and was lost with that browser's storage.
--
-- == What it changes ==
-- 1. The check term_rating_ie_needs_deadline (reporting_basis <> 'ie' or ie_deadline is not null) is replaced by
--    term_rating_ie_date_to_approve (reporting_basis <> 'ie' or ie_deadline is not null or approved_at is null):
--    an IE may be saved with no deadline while its comment is not approved. An approved IE with no deadline is
--    refused, as before, whatever writes the row.
-- 2. save_term_rating, one line: "if _new_basis = 'ie' and _new_deadline is null" gains "and _new_approved is not
--    null". It raises the same error (22023, an IE needs a deadline) only when the row it is about to write is
--    approved. Nothing else in the function changes; its arguments, owner, search path and grants are as
--    2026121601 left them.
--
-- == What it does to existing rows ==
-- Nothing. Every existing row passes the new check because it passed the stricter one; the table is read once to
-- prove it.
--
-- == What applying it accepts ==
-- The app in teachers' browsers today never sends an IE without its date, so nothing it sends is answered
-- differently. Once the newer app is out, a device still on the older app has no stop on Approve: if a newer device
-- saved an IE with no date and the older device approves that student's comment, this file refuses the save and that
-- device's sync dot is red until its tab reloads onto the new app (the approval is not kept). Choosing IE with no
-- date for a comment that is already approved is refused unless the same save takes the approval off, which the
-- newer app's save does.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; save_term_rating is 2026121601's function
-- (md5 of pg_get_functiondef, public on the search path) or, on a second run, this file's, and the only function of
-- its name in public; the functions it calls are live's; the running role owns the function and the table; a
-- teacher and the service role may run it, and no one else; term_rating holds exactly one of the two checks, worded
-- as written here. Its last step checks that everything came out as written.
--
-- == What it does not depend on ==
-- Collation, locale: nothing is sorted or compared as text but md5s and two constraint definitions. Time zone:
-- nothing here reads a time. Version: the guard stops on anything but 17. Search path: the file sets its own and
-- the function keeps its own. The applying role: ownership is checked, and the function's grants are set from
-- nothing. No non-ASCII character and no backslash-u is in the file; the only backslashes are in save_term_rating's
-- date pattern, as live has it, and the last check compares the function's md5.
--
-- == Read on live before the apply (local-test/ie-date-to-approve-live-precheck.sql, read-only) ==
--   select count(*) from term_rating where reporting_basis = 'ie' and ie_deadline is null;
--       IE rows with no deadline. Expected 0: the old check refuses them.
--   select count(*) from term_rating;
--       the rows the new check reads once (320 on Dec 16).
-- Not yet read on gradebook-prod.
--
-- == Locks ==
-- Replacing the check takes term_rating's lock for the time it takes to read the table once (a few hundred rows:
-- an instant). A 5 s lock timeout: if a long save holds the table, the file stops with nothing changed and is run
-- again.
--
-- == How to apply ==
-- Only on the owner's OK (CLAUDE.md rule 1), and after 2026121601 (it patches that file's save_term_rating). Tested
-- on a throwaway PostgreSQL 17, ICU en-US and C (local-test/sections/2026-12-16-ie-date-to-approve.md).
--   0. local-test/ie-date-to-approve-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/ie-date-to-approve-live-precheck.sql, read-only. Expected: no rows.
--   2. This whole file as one migration named term_rating_ie_date_to_approve.
--   3. local-test/ie-date-to-approve-live-postcheck.sql. Every row ok.
--   4. migrations/baseline/ and docs/schema.generated.sql in this pull request are as live will be after the apply.
-- Then the app's change may be released. Before this file, the newer app's IE with no date is refused (the sync dot
-- turns red and the choice is not kept), so the file goes first.
-- Undo: local-test/ie-date-to-approve-undo.sql puts save_term_rating back as 2026121601 left it, and the old check
-- back once no row is an IE with no deadline (it rewrites no row: while there are such rows the looser check stays).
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
    _got  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    -- Called by save_term_rating, as live has them.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('fv_private.term_rating_lists(uuid,jsonb)', '912ad835f768c744fae7d1723b25435d'),
            ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2'),
            ('fv_private.newer_wins_since()', '09ecb1d0ec3c788bf2003344ba626e87')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- save_term_rating: 2026121601's (first run) or this file's (a second run), and the only one of its name.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.save_term_rating(uuid,integer,jsonb,uuid,bigint)', '20b0f9f312c2465a6e143a220ba8fae4', 'c4411f6e6fd4b461ee3678324fbfc9a6')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 not in (_f.before, _f.becomes) then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
        if (select count(*) from pg_proc where proname = 'save_term_rating' and pronamespace = 'public'::regnamespace) <> 1 then
            raise exception 'save_term_rating is not one function in public. Nothing was changed.';
        end if;
        if (select proowner from pg_proc where oid = to_regprocedure(_f.fn)) is distinct from _me then
            raise exception 'Run this as the owner of save_term_rating (% is not). Nothing was changed.', current_user;
        end if;
        -- Who may run it now: a teacher and the service role only.
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner) x;
        if _got is distinct from 'authenticated, service_role' then
            raise exception 'save_term_rating may be run by %, not authenticated, service_role as tested. Nothing was changed.', coalesce(_got, 'its owner only');
        end if;
    end loop;
    if (select relowner from pg_class where oid = 'public.term_rating'::regclass) is distinct from _me then
        raise exception 'Run this as the owner of term_rating (% is not). Nothing was changed.', current_user;
    end if;
    -- The check: the old one (first run) or the new one (a second run), never both, each worded as written here.
    select string_agg(conname || ' ' || pg_get_constraintdef(oid), '; ' order by conname collate "C") into _got
      from pg_constraint
     where conrelid = 'public.term_rating'::regclass
       and conname in ('term_rating_ie_needs_deadline', 'term_rating_ie_date_to_approve');
    if _got is null or _got not in (
        'term_rating_ie_needs_deadline CHECK (((reporting_basis <> ''ie''::text) OR (ie_deadline IS NOT NULL)))',
        'term_rating_ie_date_to_approve CHECK (((reporting_basis <> ''ie''::text) OR (ie_deadline IS NOT NULL) OR (approved_at IS NULL)))') then
        raise exception 'term_rating''s IE check is not as this migration was written against (found %). Nothing was changed.', coalesce(_got, 'none');
    end if;
end
$guard$;

-- == 2. The check: an IE with no deadline may be saved while its comment is not approved ==
-- The new check goes on before the old one comes off, so no moment has neither. Each step is skipped on a second run.
do $check$
begin
    if not exists (select 1 from pg_constraint
                    where conrelid = 'public.term_rating'::regclass and conname = 'term_rating_ie_date_to_approve') then
        alter table public.term_rating
          add constraint term_rating_ie_date_to_approve
          check (reporting_basis <> 'ie' or ie_deadline is not null or approved_at is null);
    end if;
    alter table public.term_rating drop constraint if exists term_rating_ie_needs_deadline;
end
$check$;

-- == 3. save_term_rating: an IE needs its deadline only when the row is approved (one line) ==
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
revoke all on function public.save_term_rating(uuid, integer, jsonb, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.save_term_rating(uuid, integer, jsonb, uuid, bigint) to authenticated, service_role;

-- == 4. The last check: everything as written ==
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
            ('public.save_term_rating(uuid,integer,jsonb,uuid,bigint)', 'c4411f6e6fd4b461ee3678324fbfc9a6', 'authenticated, service_role')
            -- FINGERPRINTS-END
        ) as v(fn, becomes, may)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner) x;
        if coalesce(_got, '') is distinct from _f.may then
            _bad := _bad || format('grant: %s may be run by %s, not %s', _f.fn, coalesce(_got, 'its owner only'), _f.may);
        end if;
    end loop;
    select string_agg(conname || ' ' || pg_get_constraintdef(oid), '; ' order by conname collate "C") into _got
      from pg_constraint
     where conrelid = 'public.term_rating'::regclass
       and conname in ('term_rating_ie_needs_deadline', 'term_rating_ie_date_to_approve');
    if _got is distinct from 'term_rating_ie_date_to_approve CHECK (((reporting_basis <> ''ie''::text) OR (ie_deadline IS NOT NULL) OR (approved_at IS NULL)))' then
        _bad := _bad || format('the IE check is %s', coalesce(_got, 'missing'));
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads its schema again (the function's arguments are unchanged; this costs nothing).
notify pgrst, 'reload schema';

commit;
