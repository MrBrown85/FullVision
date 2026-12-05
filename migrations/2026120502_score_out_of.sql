-- A student's own total on a points score (2026-12-05). NOT APPLIED.
-- Slice G2 of the Quiz Answers Board build (docs/plans/quiz-board-build-plan.md), after G1 (2026120501). Colin's
-- call, Dec 5: docs/decisions/2026-12-05-quiz-grading-math.md.
--
-- == What broke, and why this file ==
-- A points piece has one total for every student: assessment.max_points. When a quiz question does not count for
-- one student (Doesn't Count, 2026120501), or is dropped for everyone, that student's score is out of fewer points.
-- Colin, Dec 5: "teachers would expect that student's score to be out of whatever was taken off. that student, yes,
-- has a different total than the rest of the class." The app had nowhere to keep 8 out of 9 on a 10-point piece:
-- the first build scaled it back to 8.889 out of 10. This file gives one student's score its own total.
--
-- == What it adds ==
--   public.score.out_of   numeric, null or more than 0 and at most 100000. Null: the piece's total
--                         (assessment.max_points), as every score is today. A number: this student's own total on
--                         this points piece. Read by the app's grade math (shared/calc.js) only on points work.
--
-- == What it changes that exists ==
--   public.upsert_score   gains p_out_of numeric default null, the last argument: the score's own total. Null KEEPS
--                         the total the row has (a caller that does not know about it, the released app or
--                         upsert_tag_score's three-argument call, never changes it); 0 clears it, back to the
--                         piece's total; a number over 0 and at most 100000 sets it. Below 0 or over 100000 is
--                         refused (bad_out_of, 22023). Given with a null value (a cleared score) the total is
--                         cleared too: no score, no total. The old four-argument function is dropped and the
--                         five-argument one takes its place, so a call that names four arguments or fewer runs it
--                         with p_out_of null.
--                         Still no idempotency key: it overwrites by student and piece (CLAUDE.md rule 7's list).
-- Each patched in place behind its live md5 (migrations/baseline), one exact edit at a time:
--   public.get_class_bundle     score_rows gain out_of as an eighth element (a client that reads seven is unaffected).
--   public.get_gradebook        each cell's score object gains out_of.
--   public.import_json_restore  a backup's score rows bring their out_of back (a number over 0 and at most 100000;
--                               anything else, or none, is null).
-- Not changed: get_assessment_detail (it sends the score row whole, to_jsonb, so out_of comes with it); every
-- student_submit function (they name the fields they send; out_of reaches no student until G7 builds it).
--
-- == What it does to existing rows ==
-- Nothing. Every score gets out_of null: the piece's total, as now. No grade changes.
--
-- == What applying it accepts ==
-- The app in teachers' browsers today calls upsert_score with three or four named arguments: it runs as before,
-- and its write leaves the score's own total as it is (null keeps it); it can neither set nor clear one. A browser
-- on the old app shows a score with its own total out of the piece's total until it loads the new app, and a score
-- it types over keeps that total. The new app sends p_out_of with a student's own total (a quiz's Confirm, and a
-- later hand edit that holds one) and 0 where it means the piece's total again (Undo of a Confirm that set one).
-- A change to out_of alone (the same points, a new total) is not written to the score audit: score_audit has
-- columns for the value and the status only, and a column or a second audit table is a bigger change than this
-- file makes; it does not mark a returned grade changed either (_grade_copy reads value, modifier and comment, as
-- before).
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns score and the patched
-- functions; every function it relies on or patches is the one it was tested against (md5 of pg_get_functiondef,
-- public on the search path) or, on a second run, as this file leaves it; upsert_score is the live four-argument
-- one or this file's five-argument one and no other; score has live's columns or live's and out_of. Its last step
-- checks everything came out as written.
--
-- == What it does not depend on ==
-- Collation, locale, time zone: nothing is sorted, printed or parsed. Version: the guard stops on anything but 17.
-- Search path: the file sets its own and each function pins its own. The applying role: its ownership is checked;
-- grants are set by name. No backslash and no non-ASCII character is in the file.
--
-- == Locks ==
-- score, access exclusive, held to commit, for a moment: a column with no default and a check every row passes
-- (null). A save in flight is waited for up to five seconds; past that the file stops with "lock timeout" and
-- nothing is applied: run it again.
--
-- == How to apply ==
-- Only on the owner's OK, after 2026120501. Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-05-score-out-of.md).
--   0. local-test/score-out-of-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/score-out-of-live-precheck.sql, read-only. Expected: only the count rows.
--   2. This whole file as one migration named score_out_of.
--   3. local-test/score-out-of-live-postcheck.sql. Every row ok.
--   4. migrations/baseline/, docs/schema.generated.sql, schema.sql and types/database.d.ts in this pull request
--      are as live will be after the apply; CI's checks job compares them with live.
-- Undo: local-test/score-out-of-undo.sql. PART 0 alone is the stop that deletes nothing (the three readers and
-- upsert_score go back byte for byte; the column and what Confirm saved stay, unread); the whole file is the full
-- removal, which refuses while any score has its own total.
-- After PART 0 the old four-argument upsert_score never touches out_of: a score typed over keeps its total, unread.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f    record;
    _md5  text;
    _c    text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if (select relowner from pg_class where oid = to_regclass('public.score')) is distinct from _me
       or (select proowner from pg_proc where oid = to_regprocedure('public.get_class_bundle(uuid,bigint)')) is distinct from _me
       or (select proowner from pg_proc where oid = to_regprocedure('public.get_gradebook(uuid)')) is distinct from _me
       or (select proowner from pg_proc where oid = to_regprocedure('public.import_json_restore(jsonb,uuid)')) is distinct from _me then
        raise exception 'Run this as the owner of score and the functions it patches (% is not). Nothing was changed.', current_user;
    end if;
    -- What calls upsert_score or sends the score row, as live has them.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text)', '3a878c46479fef1f84c18ffc0802e0cf'),
            ('public._score_audit_diff(uuid,numeric,numeric,text,text)', '2f5d1bb44e726f189f029c3e955a84ea'),
            ('public.get_assessment_detail(uuid)', '55d1f49f14d78a713eebadfd20417afa')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- The three patched in place: as live has them, or as this file leaves them (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.get_class_bundle(uuid,bigint)', 'a9019163176142907924904d9d6f6f93', '9f9e33b40a8761d6573f8c785bf58831'),
            ('public.get_gradebook(uuid)', '0ca28a1e62ef28fd30e9312e61346041', '7c685561e2564210b3737d241e16d754'),
            ('public.import_json_restore(jsonb,uuid)', 'f1f5a633681fc08bf509c9ed4bc7472a', '5d3591e474fc32ad82af4258b87b6932')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    -- upsert_score: live's four-argument one (first run) or this file's five-argument one (a second run), never both,
    -- and no other function of that name.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN upsert
            ('public.upsert_score(uuid,uuid,numeric,smallint)', '4422dd90a27fea0e5f50ec2425d07bf3'),
            ('public.upsert_score(uuid,uuid,numeric,smallint,numeric)', 'a2e5ab43d2362db70a03794c1e167557')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    if (select count(*) from pg_proc where proname = 'upsert_score') <> 1
       or to_regprocedure('public.upsert_score(uuid,uuid,numeric,smallint)') is null
          and to_regprocedure('public.upsert_score(uuid,uuid,numeric,smallint,numeric)') is null then
        raise exception 'upsert_score is not one function with four arguments, or this file''s five. Nothing was changed.';
    end if;
    if to_regprocedure('public.upsert_score(uuid,uuid,numeric,smallint)') is not null
       and (select proowner from pg_proc where oid = to_regprocedure('public.upsert_score(uuid,uuid,numeric,smallint)')) is distinct from _me then
        raise exception 'Run this as the owner of upsert_score (% is not). Nothing was changed.', current_user;
    end if;
    -- The table: live's columns, or live's and this file's (a second run).
    select string_agg(attname || ' ' || format_type(atttypid, atttypmod) || case when attnotnull then ' not null' else '' end, ', ' order by attnum)
      into _c from pg_attribute where attrelid = to_regclass('public.score') and attnum > 0 and not attisdropped;
    if _c is distinct from 'id uuid not null, enrollment_id uuid not null, assessment_id uuid not null, value numeric, status text, comment text, scored_at timestamp with time zone not null, updated_at timestamp with time zone not null, modifier smallint not null, report_note text, course_id uuid'
       and _c is distinct from 'id uuid not null, enrollment_id uuid not null, assessment_id uuid not null, value numeric, status text, comment text, scored_at timestamp with time zone not null, updated_at timestamp with time zone not null, modifier smallint not null, report_note text, course_id uuid, out_of numeric' then
        raise exception 'public.score does not have the columns this file was written against (found %). Nothing was changed.', coalesce(_c, 'none: missing');
    end if;
end
$guard$;

-- == 1. The column ==
alter table public.score add column if not exists out_of numeric;
do $checks$
begin
    if not exists (select 1 from pg_constraint where conrelid = 'public.score'::regclass and conname = 'score_out_of_range') then
        alter table public.score add constraint score_out_of_range check (out_of > 0 and out_of <= 100000);
    end if;
end
$checks$;
comment on column public.score.out_of is
    'A student''s own total on a points piece (2026120502): null is the piece''s total (assessment.max_points); a number is this student''s, when a quiz question does not count for them. Written by upsert_score''s p_out_of.';

-- == 2. upsert_score, with the score's own total ==
drop function if exists public.upsert_score(uuid, uuid, numeric, smallint);
create or replace function public.upsert_score(p_enrollment_id uuid, p_assessment_id uuid, p_value numeric,
                                               p_modifier smallint default null, p_out_of numeric default null)
 returns uuid
 language plpgsql
 set search_path to 'public'
as $function$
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
revoke all on function public.upsert_score(uuid, uuid, numeric, smallint, numeric) from public, anon;
grant execute on function public.upsert_score(uuid, uuid, numeric, smallint, numeric) to authenticated, service_role;

-- == 3. The readers and the restore: one exact edit per anchor to the live definition ==
-- Each anchor must match once, or the file stops and nothing is changed. A function already as this file leaves it
-- (a second run) is left alone.
do $patch$
declare
    _p      record;
    _def    text;
    _hits   int;
    i       int;
begin
    for _p in
        select * from (values
            ('public.get_class_bundle(uuid,bigint)', array[
                array['jsonb_build_array(enr.ix, asm.ix, s.value, s.status, s.comment, s.modifier, s.report_note)',
                      'jsonb_build_array(enr.ix, asm.ix, s.value, s.status, s.comment, s.modifier, s.report_note, s.out_of)'],
                array['-- [student, assessment, value, status, comment, modifier, report_note]',
                      '-- [student, assessment, value, status, comment, modifier, report_note, out_of]']]),
            ('public.get_gradebook(uuid)', array[
                array['''status'', sc.status,', '''status'', sc.status, ''out_of'', sc.out_of,']]),
            ('public.import_json_restore(jsonb,uuid)', array[
                array['modifier, report_note)', 'modifier, report_note, out_of)'],
                array['nullif(r->>''report_note'','''')',
                      'nullif(r->>''report_note'',''''),' || chr(10)
                      || '             case when jsonb_typeof(r->''out_of'') = ''number'' and (r->>''out_of'')::numeric > 0'
                      || ' and (r->>''out_of'')::numeric <= 100000 then (r->>''out_of'')::numeric end'],
                array['modifier=excluded.modifier, report_note=excluded.report_note, updated_at=now();',
                      'modifier=excluded.modifier, report_note=excluded.report_note, out_of=excluded.out_of, updated_at=now();']])
        ) as v(fn, edits)
    loop
        _def := pg_get_functiondef(to_regprocedure(_p.fn));
        if position('out_of' in _def) > 0 then
            continue;  -- as this file leaves it (the guard checked its md5)
        end if;
        for i in 1 .. array_length(_p.edits, 1) loop
            _hits := (length(_def) - length(replace(_def, _p.edits[i][1], ''))) / length(_p.edits[i][1]);
            if _hits <> 1 then
                raise exception '% has % matches for "%", expected 1. Nothing was changed.', _p.fn, _hits, _p.edits[i][1];
            end if;
            _def := replace(_def, _p.edits[i][1], _p.edits[i][2]);
        end loop;
        execute _def;
    end loop;
end
$patch$;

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
            ('public.get_class_bundle(uuid,bigint)', '9f9e33b40a8761d6573f8c785bf58831'),
            ('public.get_gradebook(uuid)', '7c685561e2564210b3737d241e16d754'),
            ('public.import_json_restore(jsonb,uuid)', '5d3591e474fc32ad82af4258b87b6932'),
            ('public.upsert_score(uuid,uuid,numeric,smallint,numeric)', 'a2e5ab43d2362db70a03794c1e167557')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
    end loop;
    if to_regprocedure('public.upsert_score(uuid,uuid,numeric,smallint)') is not null
       or (select count(*) from pg_proc where proname = 'upsert_score') <> 1 then
        _bad := _bad || 'upsert_score is not the one five-argument function'::text;
    end if;
    -- upsert_score: run by a teacher and the service role, as before; never by anon.
    select string_agg(w, ', ' order by w collate "C") into _got
      from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
              from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
             where p.oid = to_regprocedure('public.upsert_score(uuid,uuid,numeric,smallint,numeric)') and a.grantee <> p.proowner) x;
    if _got is distinct from 'authenticated, service_role' then
        _bad := _bad || format('grant: upsert_score may be run by %s, not authenticated, service_role', coalesce(_got, 'its owner only'));
    end if;
    if not has_function_privilege('authenticated', 'public.get_class_bundle(uuid,bigint)', 'execute')
       or not has_function_privilege('authenticated', 'public.get_gradebook(uuid)', 'execute')
       or not has_function_privilege('authenticated', 'public.import_json_restore(jsonb,uuid)', 'execute')
       or has_function_privilege('anon', 'public.get_class_bundle(uuid,bigint)', 'execute')
       or has_function_privilege('anon', 'public.get_gradebook(uuid)', 'execute')
       or has_function_privilege('anon', 'public.import_json_restore(jsonb,uuid)', 'execute') then
        _bad := _bad || 'grant: a patched function is not run by whom it was'::text;
    end if;
    if not exists (select 1 from pg_constraint where conrelid = 'public.score'::regclass and conname = 'score_out_of_range') then
        _bad := _bad || 'the check score_out_of_range is missing'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads the new argument at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
