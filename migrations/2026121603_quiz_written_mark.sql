-- 2026121603_quiz_written_mark.sql: what Quiz Confirm wrote is kept on the server (2026-12-16). Applied Dec 16, 2026.
-- Step 2 of the move of teacher work kept only on a device to the server (docs/status/device-only-to-server.md), its
-- migration M13. Apply after 2026121601_newer_change_wins.sql (M9): this file uses its clock, fv_private.change_time.
--
-- THIS FILE CHANGES NO EXISTING ROW, TABLE, POLICY OR FUNCTION. It adds one empty table and two functions. It works
-- out no grade and writes no score.
--
-- == What broke, and Colin's review (CLAUDE.md rule 2): which marks a later Confirm replaces ==
-- No grade math changes. What changes, once the app that uses this is released: Confirm on a quiz writes each
-- student's mark and keeps a record of each mark it wrote. A later Confirm of the same quiz replaces a mark only when
-- the cell still holds exactly what the record says Confirm wrote; anything else is the teacher's own mark and is
-- kept. The record was on the device that confirmed, so a second Confirm on another device replaced nothing. With
-- the record here, a second Confirm on any device replaces the marks the first Confirm wrote and the teacher has not
-- touched, as the first device already does. A mark the teacher set or changed by hand is still never replaced, on
-- any device. A record that is behind is safe: the cell no longer equals it, so the cell is kept.
--
-- == What it adds ==
-- 1. public.quiz_written_mark: one row for a quiz, a student and a target (a competency's id, or 'points').
--    assessment_id and enrollment_id (the row goes with the quiz and with the student), target, mark (what Confirm
--    wrote, { score, mod, ... } as the device keeps it; null once undone: the row is kept, emptied, so an older note
--    arriving late cannot bring it back), changed_at (when the change the row holds was made, by the server's clock).
--    Row security on; one policy, quiz_written_mark_via_assessment, for a signed-in teacher's own quizzes
--    (fv_owns_assessment). No trigger moves the class's version: the record is read fresh each time it is used, and it
--    must not make every other device read the class again.
-- 2. public.note_quiz_written(p_assessment_id, p_cells, p_idempotency_key, p_made_ms_ago) returns void. p_cells is a
--    list of at most 2,000 of { "enrollment_id": uuid, "target": text of 1 to 64 characters, "mark": object or null }
--    (22023 otherwise). A quiz the caller does not own is refused (42501). A cell whose student is not in the quiz's
--    class (removed on another device) is left out and the rest are saved. Each cell settles alone: the newer note
--    wins (M9's rule), and an older one writes nothing and is not an error.
-- 3. public.list_quiz_written(p_assessment_id) returns jsonb: { "<enrollment>|<target>": mark } for the cells that
--    hold a mark.
--
-- == What it does to existing rows ==
-- Nothing. The table is new and empty.
--
-- == What applying it accepts ==
-- The app in teachers' browsers today calls neither function. A teacher (authenticated) and the service role may run
-- both; a visitor (anon) and PUBLIC may not. A teacher may read and write the table's rows for their own quizzes
-- only; a visitor and the service role hold no grant on it. The student page's roles (fv_student_submit,
-- fv_teacher_cards) gain nothing: a student's try never reads or writes this table.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the four functions it relies on are live's (md5
-- of pg_get_functiondef), M9's clock among them; and a table of this name, if there is one, is this file's own (a
-- second run). Its last step checks that everything came out as written.
--
-- == What it does not depend on ==
-- Collation, locale: nothing is sorted or compared as text but md5s and a cell's target (both collate "C"). Time
-- zone: no time is turned to text. Version: the guard stops on anything but 17. Search path: the file sets its own
-- and each function keeps its own. The applying role: each grant is set from nothing. No non-ASCII character and no
-- backslash is in the file.
--
-- == Read on live before the apply (local-test/quiz-written-mark-live-precheck.sql, read-only, catalog only) ==
--   Each function relied on, by md5; that no table, function, policy or index of this file's names is there.
--       Expected: no rows.
-- There is nothing to count: the file hides and refuses nothing that exists. Not yet run on gradebook-prod.
--
-- == Locks ==
-- A new table, and a brief lock on assessment and on enrollment for its foreign keys. A 5 s lock timeout: if a long
-- save holds either, the file stops with nothing changed and is run again.
--
-- == How to apply ==
-- Only on the owner's OK (CLAUDE.md rules 1 and 2), after M9. Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-16-quiz-written-mark.md).
--   1. local-test/quiz-written-mark-live-precheck.sql, read-only. Expected: no rows.
--   2. This whole file as one migration named quiz_written_mark.
--   3. local-test/quiz-written-mark-live-postcheck.sql. Every row ok.
--   4. migrations/baseline/ and docs/schema.generated.sql in this pull request are as live will be after the apply.
-- Then the app's change may be released. Undo: local-test/quiz-written-mark-undo.sql drops the two functions and the
-- table, with its rows (each device still holds its own record). Release the app without the calls first.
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
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
            ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% has md5 %, not %: it is not the function this file was tested with (is 2026121601 applied?). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    if to_regclass('public.quiz_written_mark') is not null
       and to_regprocedure('public.list_quiz_written(uuid)') is null then
        raise exception 'public.quiz_written_mark exists and this file''s functions do not. Nothing was changed.';
    end if;
end
$guard$;

-- == 2. The table: new and empty ==
create table if not exists public.quiz_written_mark (
    assessment_id  uuid not null,
    enrollment_id  uuid not null,
    target         text not null,
    mark           jsonb,
    changed_at     timestamptz not null,
    constraint quiz_written_mark_pkey primary key (assessment_id, enrollment_id, target),
    constraint quiz_written_mark_assessment_id_fkey foreign key (assessment_id) references public.assessment(id) on delete cascade,
    constraint quiz_written_mark_enrollment_id_fkey foreign key (enrollment_id) references public.enrollment(id) on delete cascade
);
-- A student removed takes their rows with them without reading the whole table.
create index if not exists quiz_written_mark_enrollment_id_idx on public.quiz_written_mark (enrollment_id);
alter table public.quiz_written_mark enable row level security;
revoke all on table public.quiz_written_mark from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.quiz_written_mark to authenticated;

drop policy if exists quiz_written_mark_via_assessment on public.quiz_written_mark;
create policy quiz_written_mark_via_assessment on public.quiz_written_mark for all to authenticated
    using (public.fv_owns_assessment(assessment_id))
    with check (public.fv_owns_assessment(assessment_id));

-- == 3. note_quiz_written: the cells a Confirm wrote, or its Undo put back ==
CREATE OR REPLACE FUNCTION public.note_quiz_written(p_assessment_id uuid, p_cells jsonb, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _cached jsonb;
    _at     timestamptz;
    _course uuid;
    _in     jsonb := coalesce(p_cells, '[]'::jsonb);
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'note_quiz_written');
    if _cached is not null then
        return;
    end if;
    if p_assessment_id is null or not fv_owns_assessment(p_assessment_id) then
        raise exception 'not your quiz' using errcode = '42501';
    end if;
    if jsonb_typeof(_in) <> 'array' then
        raise exception 'p_cells must be a list' using errcode = '22023';
    end if;
    if jsonb_array_length(_in) > 2000 then
        raise exception 'at most 2000 cells in one note' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_array_elements(_in) as c(cell)
                where jsonb_typeof(c.cell) is distinct from 'object'
                   or jsonb_typeof(c.cell->'enrollment_id') is distinct from 'string'
                   or jsonb_typeof(c.cell->'target') is distinct from 'string'
                   or char_length(c.cell->>'target') not between 1 and 64
                   or coalesce(jsonb_typeof(c.cell->'mark'), 'null') not in ('object', 'null')) then
        raise exception 'each cell needs a student, a target of 1 to 64 characters, and a mark that is an object or null' using errcode = '22023';
    end if;
    select a.course_id into _course from assessment a where a.id = p_assessment_id;
    -- Each cell settles alone: the newer note wins. A cell named twice counts once, its last. A cell whose student
    -- is not in the quiz's class is left out. The rows are taken in one order, so two notes never wait on each other.
    -- A note at the oldest age the clock counts (180 days: a device's first send of what it held) only ever makes a
    -- row, and changes none.
    _at := fv_private.change_time(p_made_ms_ago);
    insert into quiz_written_mark (assessment_id, enrollment_id, target, mark, changed_at)
    select p_assessment_id, x.enrollment_id, x.target, x.mark, _at
      from (select distinct on (c.enrollment_id, c.target) c.enrollment_id, c.target, c.mark
              from (select (e.cell->>'enrollment_id')::uuid as enrollment_id,
                           (e.cell->>'target') collate "C" as target,
                           nullif(e.cell->'mark', 'null'::jsonb) as mark,
                           e.n
                      from jsonb_array_elements(_in) with ordinality as e(cell, n)) c
             order by c.enrollment_id, c.target, c.n desc) x
      join enrollment en on en.id = x.enrollment_id and en.course_id = _course
     order by x.enrollment_id, x.target
    on conflict (assessment_id, enrollment_id, target) do update
       set mark = excluded.mark, changed_at = excluded.changed_at
     where excluded.changed_at >= quiz_written_mark.changed_at and coalesce(p_made_ms_ago, 0) < 15552000000;
    perform fv_idem_store(p_idempotency_key, 'note_quiz_written', jsonb_build_object('assessment_id', p_assessment_id));
end; $function$;
revoke all on function public.note_quiz_written(uuid, jsonb, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.note_quiz_written(uuid, jsonb, uuid, bigint) to authenticated, service_role;

-- == 4. list_quiz_written: what Confirm wrote on one quiz, as the device keeps it ==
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
revoke all on function public.list_quiz_written(uuid) from public, anon, authenticated, service_role;
grant execute on function public.list_quiz_written(uuid) to authenticated, service_role;

-- == 5. The last check: everything as written ==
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
            ('public.note_quiz_written(uuid,jsonb,uuid,bigint)', 'fed8d58b1ac1e28ae5338ebeb9a6541a'),
            ('public.list_quiz_written(uuid)', '13cfdf585e9a343d8a6e416481bdc195')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner) x;
        if coalesce(_got, '') is distinct from 'authenticated, service_role' then
            _bad := _bad || format('grant: %s may be run by %s', _f.fn, coalesce(_got, 'its owner only'));
        end if;
    end loop;
    if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname in ('note_quiz_written', 'list_quiz_written')) <> 2 then
        _bad := _bad || 'a second function of one of the two names is in public'::text;
    end if;
    select string_agg(w, ', ' order by w collate "C") into _got
      from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type as w
              from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
             where c.oid = 'public.quiz_written_mark'::regclass and a.grantee <> c.relowner) x;
    if coalesce(_got, '') is distinct from 'authenticated=DELETE, authenticated=INSERT, authenticated=SELECT, authenticated=UPDATE' then
        _bad := _bad || format('table grants are %s', coalesce(_got, 'none'));
    end if;
    if not (select relrowsecurity from pg_class where oid = 'public.quiz_written_mark'::regclass) then
        _bad := _bad || 'row security is off'::text;
    end if;
    if (select count(*) from pg_policy where polrelid = 'public.quiz_written_mark'::regclass) <> 1
       or not exists (select 1 from pg_policy where polrelid = 'public.quiz_written_mark'::regclass
                         and polname = 'quiz_written_mark_via_assessment' and polcmd = '*'
                         and polroles = array[(select oid from pg_roles where rolname = 'authenticated')]) then
        _bad := _bad || 'the policy is not as written'::text;
    end if;
    if (select count(*) from pg_trigger where tgrelid = 'public.quiz_written_mark'::regclass and not tgisinternal) <> 0 then
        _bad := _bad || 'the table has a trigger'::text;
    end if;
    if (select count(*) from pg_attribute where attrelid = 'public.quiz_written_mark'::regclass and attnum > 0 and not attisdropped) <> 5
       or (select count(*) from pg_constraint where conrelid = 'public.quiz_written_mark'::regclass) <> 3
       or (select count(*) from pg_index where indrelid = 'public.quiz_written_mark'::regclass) <> 2 then
        _bad := _bad || 'the table''s columns, constraints or indexes are not as written'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads the new functions at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
