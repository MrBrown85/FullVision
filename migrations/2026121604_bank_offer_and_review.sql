-- 2026121604_bank_offer_and_review.sql: Suggested for Your Bank is kept on the server (2026-12-16). Applied Dec 16, 2026.
-- Step 2 of the move of teacher work kept only on a device to the server (docs/status/device-only-to-server.md), its
-- migration M14. Apply after 2026121601_newer_change_wins.sql (M9): this file uses its clock, fv_private.change_time.
--
-- THIS FILE CHANGES NO EXISTING ROW, TABLE, POLICY OR FUNCTION, AND NO GRADE. It adds two empty tables and four
-- functions. One file for the two tables, because neither is any use without the other.
--
-- == What broke, and why this file ==
-- When a comment is approved, its sentences are noted as suggestions for the teacher's own comment bank. When the
-- class's last comment is approved, the Suggested for Your Bank sheet offers them; the teacher answers Keep or Skip to
-- each, or chooses Later or Done. The offered sentences (with each student's name), the answers and the sheet's
-- status were kept on the device. So on another device nothing was offered for comments approved elsewhere, a sheet
-- answered on the laptop was offered again whole on the PC, and Done on one did not stop the offer on the other.
-- (A kept sentence itself is saved to the teacher's bank already.)
--
-- == What it adds ==
-- 1. public.bank_offer: one row for a student and a report. enrollment_id (the row goes with the student), term_key
--    (the report's id as the app has it, 1 to 64 characters), student_name (for "From Gabriel Wong's comment"),
--    items (the suggestions as the device keeps them; a list of at most 60), items_changed_at (when the approval that
--    gave them was made; -infinity on a row an answer made before its offer arrived), answers
--    ({ "<item number>": { "a": "kept" or "skipped", "at": time } }; an object), updated_at. Row security on; one
--    policy, bank_offer_via_enrollment, for a signed-in teacher's own students (fv_owns_enrollment).
-- 2. public.bank_review: one row for a class and a report. course_id (the row goes with the class), term_key, status
--    ('later', 'done' or null), done (once true it stays true, as on the device), changed_at. Row security on; one
--    policy, bank_review_via_course (fv_owns_course).
--    Neither table has a trigger that moves the class's version: the sheet reads fresh when the Term Questionnaire
--    opens, and an offer noted at each approval must not make other devices read the class thirty times.
-- 3. public.set_bank_offer(p_enrollment_id, p_term_key, p_student_name, p_items, p_idempotency_key, p_made_ms_ago):
--    one student's sentences. The newer approval's sentences win (M9's rule); the answers are left as they are.
-- 4. public.set_bank_answer(p_enrollment_id, p_term_key, p_item, p_answer, p_idempotency_key, p_made_ms_ago): Keep
--    or Skip on one sentence (item 0 to 59, answer 'kept' or 'skipped'), written under the row's lock by its own
--    time, so answers to different sentences from two devices all stand and the newer answer to the same sentence
--    wins. It makes the offer's row, with no sentences, if the answer arrives first.
-- 5. public.set_bank_review_status(p_course_id, p_term_key, p_status, p_idempotency_key, p_made_ms_ago): Later or
--    Done. The newer status wins, except that Done is never undone, whichever arrives first.
--    Each of the three refuses a student or class the caller does not own (42501) and a value out of shape (22023),
--    and an older change than the one held writes nothing and is not an error.
-- 6. public.list_bank_review(p_course_id, p_term_key) returns jsonb, the shape the device keeps:
--    { "by": { "<enrollment>": { "name", "items" } }, "decided": { "<enrollment>:<item>": "kept" or "skipped" },
--      "status", "done" }. A row an answer made, still waiting for its offer, is not in "by".
--
-- == What it does to existing rows ==
-- Nothing. Both tables are new and empty.
--
-- == What applying it accepts ==
-- The app in teachers' browsers today calls none of the four. A teacher (authenticated) and the service role may run
-- them; a visitor (anon) and PUBLIC may not. A teacher may read and write the tables' rows for their own classes
-- only; a visitor and the service role hold no grant on either. The student page's roles (fv_student_submit,
-- fv_teacher_cards) gain nothing. A student's name is kept in bank_offer, in Canada with the rest, and goes when the
-- student or the class does.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the five functions it relies on are live's (md5
-- of pg_get_functiondef), M9's clock among them; and a table of these names, if there is one, is this file's own (a
-- second run). Its last step checks that everything came out as written.
--
-- == What it does not depend on ==
-- Collation, locale: nothing is sorted or compared as text but md5s (collate "C"). Time zone: an answer's time is
-- kept as UTC text written with to_char(... at time zone 'UTC') and read back with its Z. Version: the guard stops on
-- anything but 17. Search path: the file sets its own and each function keeps its own. The applying role: each grant
-- is set from nothing. No non-ASCII character and no backslash is in the file.
--
-- == Read on live before the apply (local-test/bank-offer-and-review-live-precheck.sql, read-only, catalog only) ==
--   Each function relied on, by md5; that no table, function or policy of this file's names is there.
--       Expected: no rows.
-- There is nothing to count: the file hides and refuses nothing that exists. Not yet run on gradebook-prod.
--
-- == Locks ==
-- Two new tables, and a brief lock on enrollment and on course for their foreign keys. A 5 s lock timeout: if a long
-- save holds either, the file stops with nothing changed and is run again.
--
-- == How to apply ==
-- Only on the owner's OK (CLAUDE.md rule 1), after M9. Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-16-bank-offer-and-review.md).
--   1. local-test/bank-offer-and-review-live-precheck.sql, read-only. Expected: no rows.
--   2. This whole file as one migration named bank_offer_and_review.
--   3. local-test/bank-offer-and-review-live-postcheck.sql. Every row ok.
--   4. migrations/baseline/ and docs/schema.generated.sql in this pull request are as live will be after the apply.
-- Then the app's change may be released. Undo: local-test/bank-offer-and-review-undo.sql drops the four functions
-- and the two tables, with their rows (each device still holds its own copy). Release the app without the calls
-- first.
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
            ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
            ('public.fv_owns_enrollment(uuid)', '728526648388367393162be706f7f9ea'),
            ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% has md5 %, not %: it is not the function this file was tested with (is 2026121601 applied?). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    if (to_regclass('public.bank_offer') is not null or to_regclass('public.bank_review') is not null)
       and to_regprocedure('public.list_bank_review(uuid,text)') is null then
        raise exception 'public.bank_offer or public.bank_review exists and this file''s functions do not. Nothing was changed.';
    end if;
end
$guard$;

-- == 2. The tables: new and empty ==
create table if not exists public.bank_offer (
    enrollment_id     uuid not null,
    term_key          text not null,
    student_name      text not null default '',
    items             jsonb not null default '[]'::jsonb,
    items_changed_at  timestamptz not null,
    answers           jsonb not null default '{}'::jsonb,
    updated_at        timestamptz not null default now(),
    constraint bank_offer_pkey primary key (enrollment_id, term_key),
    constraint bank_offer_enrollment_id_fkey foreign key (enrollment_id) references public.enrollment(id) on delete cascade,
    constraint bank_offer_term_key_length check (char_length(term_key) >= 1 and char_length(term_key) <= 64),
    constraint bank_offer_items_list check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 60),
    constraint bank_offer_answers_object check (jsonb_typeof(answers) = 'object')
);
create table if not exists public.bank_review (
    course_id   uuid not null,
    term_key    text not null,
    status      text,
    done        boolean not null default false,
    changed_at  timestamptz not null,
    constraint bank_review_pkey primary key (course_id, term_key),
    constraint bank_review_course_id_fkey foreign key (course_id) references public.course(id) on delete cascade,
    constraint bank_review_term_key_length check (char_length(term_key) >= 1 and char_length(term_key) <= 64),
    constraint bank_review_status_known check (status = 'later' or status = 'done')
);
alter table public.bank_offer enable row level security;
alter table public.bank_review enable row level security;
revoke all on table public.bank_offer from public, anon, authenticated, service_role;
revoke all on table public.bank_review from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.bank_offer to authenticated;
grant select, insert, update, delete on table public.bank_review to authenticated;

drop policy if exists bank_offer_via_enrollment on public.bank_offer;
create policy bank_offer_via_enrollment on public.bank_offer for all to authenticated
    using (public.fv_owns_enrollment(enrollment_id))
    with check (public.fv_owns_enrollment(enrollment_id));
drop policy if exists bank_review_via_course on public.bank_review;
create policy bank_review_via_course on public.bank_review for all to authenticated
    using (public.fv_owns_course(course_id))
    with check (public.fv_owns_course(course_id));

-- == 3. set_bank_offer: one student's sentences for one report ==
CREATE OR REPLACE FUNCTION public.set_bank_offer(p_enrollment_id uuid, p_term_key text, p_student_name text, p_items jsonb, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _cached jsonb;
    _at     timestamptz;
    _items  jsonb := coalesce(p_items, '[]'::jsonb);
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'set_bank_offer');
    if _cached is not null then
        return;
    end if;
    if p_enrollment_id is null or not fv_owns_enrollment(p_enrollment_id) then
        raise exception 'not your student' using errcode = '42501';
    end if;
    if p_term_key is null or char_length(p_term_key) not between 1 and 64 then
        raise exception 'a report id of 1 to 64 characters is required' using errcode = '22023';
    end if;
    if jsonb_typeof(_items) <> 'array' then
        raise exception 'p_items must be a list' using errcode = '22023';
    end if;
    if jsonb_array_length(_items) > 60 then
        raise exception 'at most 60 suggestions for one comment' using errcode = '22023';
    end if;
    -- The newer approval's sentences win. The answers stay as they are, as on the device. An offer at the oldest age
    -- the clock counts (180 days: a device's first send of what it held) only ever makes a row or fills one that an
    -- answer made, and changes no sentences already there.
    _at := fv_private.change_time(p_made_ms_ago);
    insert into bank_offer (enrollment_id, term_key, student_name, items, items_changed_at)
    values (p_enrollment_id, p_term_key, coalesce(p_student_name, ''), _items, _at)
    on conflict (enrollment_id, term_key) do update
       set student_name = excluded.student_name, items = excluded.items,
           items_changed_at = excluded.items_changed_at, updated_at = now()
     where _at >= bank_offer.items_changed_at
       and (coalesce(p_made_ms_ago, 0) < 15552000000 or bank_offer.items_changed_at = '-infinity'::timestamptz);
    perform fv_idem_store(p_idempotency_key, 'set_bank_offer', jsonb_build_object('enrollment_id', p_enrollment_id));
end; $function$;
revoke all on function public.set_bank_offer(uuid, text, text, jsonb, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.set_bank_offer(uuid, text, text, jsonb, uuid, bigint) to authenticated, service_role;

-- == 4. set_bank_answer: Keep or Skip on one sentence ==
CREATE OR REPLACE FUNCTION public.set_bank_answer(p_enrollment_id uuid, p_term_key text, p_item integer, p_answer text, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _cached jsonb;
    _at     timestamptz;
    _one    jsonb;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'set_bank_answer');
    if _cached is not null then
        return;
    end if;
    if p_enrollment_id is null or not fv_owns_enrollment(p_enrollment_id) then
        raise exception 'not your student' using errcode = '42501';
    end if;
    if p_term_key is null or char_length(p_term_key) not between 1 and 64 then
        raise exception 'a report id of 1 to 64 characters is required' using errcode = '22023';
    end if;
    if p_item is null or p_item < 0 or p_item > 59 or p_answer is null or p_answer not in ('kept', 'skipped') then
        raise exception 'an item from 0 to 59 and an answer of kept or skipped are required' using errcode = '22023';
    end if;
    -- One answer, by its own time, under the row's lock (the insert or the update holds it): answers to other
    -- sentences are kept whichever device sent them. With no row yet the answer makes one with no sentences, older
    -- than any offer, so the offer still lands when it arrives.
    _at := fv_private.change_time(p_made_ms_ago);
    _one := jsonb_build_object(p_item::text, jsonb_build_object(
                'a', p_answer, 'at', to_char(_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')));
    insert into bank_offer (enrollment_id, term_key, items_changed_at, answers)
    values (p_enrollment_id, p_term_key, '-infinity'::timestamptz, _one)
    on conflict (enrollment_id, term_key) do update
       set answers = bank_offer.answers || excluded.answers, updated_at = now()
     where _at >= coalesce((bank_offer.answers -> (p_item::text) ->> 'at')::timestamptz, '-infinity'::timestamptz);
    perform fv_idem_store(p_idempotency_key, 'set_bank_answer', jsonb_build_object('enrollment_id', p_enrollment_id));
end; $function$;
revoke all on function public.set_bank_answer(uuid, text, integer, text, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.set_bank_answer(uuid, text, integer, text, uuid, bigint) to authenticated, service_role;

-- == 5. set_bank_review_status: Later or Done for a class's report ==
CREATE OR REPLACE FUNCTION public.set_bank_review_status(p_course_id uuid, p_term_key text, p_status text, p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _cached jsonb;
    _at     timestamptz;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'set_bank_review_status');
    if _cached is not null then
        return;
    end if;
    if p_course_id is null or not fv_owns_course(p_course_id) then
        raise exception 'not your class' using errcode = '42501';
    end if;
    if p_term_key is null or char_length(p_term_key) not between 1 and 64 then
        raise exception 'a report id of 1 to 64 characters is required' using errcode = '22023';
    end if;
    if p_status is not null and p_status not in ('later', 'done') then
        raise exception 'a status of later or done, or none' using errcode = '22023';
    end if;
    -- The newer status wins. Done is never undone: an older Done arriving late still sets it, and a newer Later
    -- leaves it set.
    _at := fv_private.change_time(p_made_ms_ago);
    insert into bank_review (course_id, term_key, status, done, changed_at)
    values (p_course_id, p_term_key, p_status, coalesce(p_status = 'done', false), _at)
    on conflict (course_id, term_key) do update
       set status = case when _at >= bank_review.changed_at then excluded.status else bank_review.status end,
           done = bank_review.done or excluded.done,
           changed_at = greatest(bank_review.changed_at, _at)
     where _at >= bank_review.changed_at or (excluded.done and not bank_review.done);
    perform fv_idem_store(p_idempotency_key, 'set_bank_review_status', jsonb_build_object('course_id', p_course_id));
end; $function$;
revoke all on function public.set_bank_review_status(uuid, text, text, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.set_bank_review_status(uuid, text, text, uuid, bigint) to authenticated, service_role;

-- == 6. list_bank_review: a class's sheet for one report, as the device keeps it ==
CREATE OR REPLACE FUNCTION public.list_bank_review(p_course_id uuid, p_term_key text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    -- Row security gives another teacher nothing. A row an answer made before its offer arrived (items_changed_at
    -- -infinity) is not in "by": the device then still notes that student's sentences itself.
    with mine as (
        select o.enrollment_id, o.student_name, o.items, o.items_changed_at, o.answers
          from bank_offer o
          join enrollment e on e.id = o.enrollment_id
         where e.course_id = p_course_id and o.term_key = p_term_key
    )
    select jsonb_build_object(
        'by', coalesce((select jsonb_object_agg(m.enrollment_id::text,
                                   jsonb_build_object('name', m.student_name, 'items', m.items))
                          from mine m where m.items_changed_at > '-infinity'::timestamptz), '{}'::jsonb),
        'decided', coalesce((select jsonb_object_agg(m.enrollment_id::text || ':' || a.key, a.value -> 'a')
                               from mine m, jsonb_each(m.answers) a), '{}'::jsonb),
        'status', (select r.status from bank_review r where r.course_id = p_course_id and r.term_key = p_term_key),
        'done', coalesce((select r.done from bank_review r where r.course_id = p_course_id and r.term_key = p_term_key), false));
$function$;
revoke all on function public.list_bank_review(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.list_bank_review(uuid, text) to authenticated, service_role;

-- == 7. The last check: everything as written ==
do $final$
declare
    _f    record;
    _t    record;
    _md5  text;
    _got  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('public.set_bank_offer(uuid,text,text,jsonb,uuid,bigint)', 'cda8402c00ffa7f83d0bfccd37f9df23'),
            ('public.set_bank_answer(uuid,text,integer,text,uuid,bigint)', 'fa1aa9627f67381d650728e055cd7894'),
            ('public.set_bank_review_status(uuid,text,text,uuid,bigint)', 'd31ea7b43b92787d197b4ed2c96f6ee2'),
            ('public.list_bank_review(uuid,text)', '829c280ec9f48bbf973abcf05f5d98d7')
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
         where n.nspname = 'public'
           and p.proname in ('set_bank_offer', 'set_bank_answer', 'set_bank_review_status', 'list_bank_review')) <> 4 then
        _bad := _bad || 'a second function of one of the four names is in public'::text;
    end if;
    for _t in
        select * from (values
            ('public.bank_offer', 'bank_offer_via_enrollment', 7, 5),
            ('public.bank_review', 'bank_review_via_course', 5, 4)
        ) as v(tbl, policy, cols, cons)
    loop
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end || '=' || a.privilege_type as w
                  from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
                 where c.oid = _t.tbl::regclass and a.grantee <> c.relowner) x;
        if coalesce(_got, '') is distinct from 'authenticated=DELETE, authenticated=INSERT, authenticated=SELECT, authenticated=UPDATE' then
            _bad := _bad || format('%s: table grants are %s', _t.tbl, coalesce(_got, 'none'));
        end if;
        if not (select relrowsecurity from pg_class where oid = _t.tbl::regclass) then
            _bad := _bad || format('%s: row security is off', _t.tbl);
        end if;
        if (select count(*) from pg_policy where polrelid = _t.tbl::regclass) <> 1
           or not exists (select 1 from pg_policy where polrelid = _t.tbl::regclass and polname = _t.policy and polcmd = '*'
                             and polroles = array[(select oid from pg_roles where rolname = 'authenticated')]) then
            _bad := _bad || format('%s: the policy is not as written', _t.tbl);
        end if;
        if (select count(*) from pg_trigger where tgrelid = _t.tbl::regclass and not tgisinternal) <> 0 then
            _bad := _bad || format('%s has a trigger', _t.tbl);
        end if;
        if (select count(*) from pg_attribute where attrelid = _t.tbl::regclass and attnum > 0 and not attisdropped) <> _t.cols
           or (select count(*) from pg_constraint where conrelid = _t.tbl::regclass) <> _t.cons then
            _bad := _bad || format('%s: the columns or constraints are not as written', _t.tbl);
        end if;
    end loop;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads the new functions at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
