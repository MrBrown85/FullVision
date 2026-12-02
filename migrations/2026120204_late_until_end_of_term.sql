-- 2026120204_late_until_end_of_term.sql: a fourth late-work choice, "Until End of Term" (after_due 'term').
-- NOT APPLIED. Apply only on Colin's OK.
--
-- THIS FILE CHANGES NO ROW AND DELETES NOTHING. It lets a piece, or a quiz, say that late work is taken until the
-- last day of the class's reporting term that holds its due date. Until a teacher chooses that, every piece and
-- quiz behaves exactly as it does today.
--
-- == Why ==
-- Colin, Dec 1 2026 (docs/plans/assignments-calendar-plan.md, part C). Late work is Yes, Marked Late ('keep'),
-- Until a day the teacher picks ('until', with accept_until) or No ('stop'). A teacher who wants late work to end
-- with the term has to pick that day on every piece, and pick it again when a due date or the term's dates move.
-- On Dec 1 a last day left behind by a moved due date locked his Social Studies 10 out of sending (2026120201).
-- 'term' stores no day: the day is worked out each time it is read, from the piece's due date and the class's
-- reporting terms (course.reporting_terms), so it follows both.
--
-- == The rule, in one place ==
-- public._term_last_day(terms, day): the last day (ends_on) of the reporting term whose dates hold that day. Null
-- when there is no day, the class has no terms, or no term holds it. Two terms that both hold the day (the app
-- refuses overlapping terms; the table's check does not): the one with the lowest number, as the app's
-- reportingTermOn reads them.
--   after_due 'term', a term holds the due date:  work is taken up to and including that term's last day, marked
--                                                 late after the due date; closed from the next day.
--   after_due 'term', no due date, or no term     exactly as 'keep': taken, marked late after the due date.
--   holds it:
-- "Today" is the class's own day (course.timezone), as for the other three choices.
--
-- == What it adds ==
--   public._term_last_day(jsonb, date)   the rule above. Runs for no client role (postgres only), like
--                                        public._keep_photos_day.
--
-- == What it changes that exists ==
--   assessment_after_due_check, quiz_after_due_check   each also allows 'term'. accept_until stays null with it:
--                                        the two accept_until checks (a day only with 'until') are untouched.
--   public.set_assessment_student_work   accepts after_due 'term'. Its refusal of any other word now reads
--                                        'after_due must be keep, until, stop or term' (the app shows no part of
--                                        that text).
--   public.save_quiz                     accepts after_due 'term' (accept_until null, as with keep and stop).
--   student_submit._work_window          'term': closes_on is the term's last day, open while today is on or
--                                        before it. Every student route that asks whether a piece is open, what
--                                        day it closes, or whether a send is late reads this one function.
--   student_submit._quiz_window          the same for a quiz, from the quiz's own after_due.
-- Each function is patched by exact edits, only if it is exactly as live has it (md5, read from live Dec 1).
-- Not changed: the three triggers of 2026120201. They act only on 'until' (a last day before the due date); 'term'
-- has no stored day, and the term that holds a due date never ends before it. public._assessment_work_json (and
-- list_course_submissions through it) hands after_due to the teacher's app as stored. duplicate_assessment and
-- import_json_restore do not copy the setting (a copy starts at Keep Accepting, as before). The edge function
-- student-submit names none of the values: nothing to deploy.
--
-- == What it does to existing rows ==
-- Nothing. Live, Dec 1 (read-only, local-test/late-until-term-live-precheck.sql): 209 pieces (126 keep, 79 stop,
-- 4 until), 0 quizzes, none 'term' (the check has refused it until now). 19 of 21 classes have reporting terms;
-- none has two terms that overlap. 101 pieces have a due date inside one of their class's terms, 11 have no due
-- date and 97 have a due date outside every term (the app offers the choice only on the first kind). The two
-- checks are re-validated against those rows as they are replaced.
--
-- == What the app already sends ==
-- The released app sends only keep, until and stop, with the same keys as before: nothing it sends is refused or
-- stored differently. An app that reads 'term' before it is updated: the form's row shows no choice ticked and a
-- save sends nothing for it (only changed settings are sent), so the choice is kept; its own preview of the
-- student page reads the piece as open. The student page asks the server, so students see the right answer.
--
-- == Order with the app ==
-- Apply before the app that offers the choice is released: that app's save of 'term' is refused by the server as
-- it is today ('after_due must be keep, until or stop'). Nothing to deploy with it. The app in the same pull
-- request offers the choice on the assessment form only. Its Quiz card does not offer it (four answers do not fit
-- the card's side), so no quiz is set to 'term' until a later app offers it; the server is ready for that.
--
-- == What applying it accepts ==
-- A piece or quiz set to Until End of Term closes to students the day after its term's last day, by the class's
-- clock, with no day stored: change the term's dates or the due date and the closing day moves with them, and a
-- due date moved outside every term reopens it as Yes, Marked Late. Work sent after the due date is marked late,
-- as with Until. Nothing else changes for any piece.
--
-- == What it depends on ==
-- Each function it patches or calls as live has it (the guard checks their md5s), the four checks as live has
-- them, and course.reporting_terms as 20261018 made it. Not collation, locale, time zone, search path or the
-- applying role's privileges beyond owning the two tables: dates are compared as dates, numbers as numbers, each
-- function pins its search path, grants are explicit, and the file has no backslash and no non-ASCII character.
--
-- == Locks ==
-- Access exclusive on public.assessment, then public.quiz (the order update_assessment and save_quiz take them),
-- for the moment it takes to replace two checks over a few hundred rows. A save or a student's page in flight is
-- waited for up to five seconds; past that the file stops with "lock timeout" and nothing applied: run it again.
-- One transaction: all or nothing. Safe to run twice.
--
-- == How to apply ==
-- Only on Colin's OK. Tested on a throwaway PostgreSQL 17 rebuilt from the repo and proved equal to it
-- (scripts/db-rebuild.mjs --check), under ICU en-US and under C: local-test/late_until_term.py
-- (local-test/sections/2026-12-01-late-until-term.md).
--   0. local-test/late-until-term-live-precheck.sql, read-only. Expected: only rows that start "count:".
--   1. This whole file as one migration named late_until_end_of_term.
--   2. local-test/late-until-term-live-postcheck.sql. Every row ok.
-- Undo: local-test/late-until-term-undo.sql. PART 0 alone is the stop that changes no row.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

lock table public.assessment, public.quiz in access exclusive mode;

-- == 1. The checks, before anything changes ==
do $guard$
declare
    _f   record;
    _md5 text;
    _def text;
    _me  oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if (select relowner from pg_class where oid = to_regclass('public.assessment')) is distinct from _me
       or (select relowner from pg_class where oid = to_regclass('public.quiz')) is distinct from _me then
        raise exception 'Run this as the owner of public.assessment and public.quiz (% is not). Nothing was changed.', current_user;
    end if;
    if not exists (select 1 from pg_attribute where attrelid = to_regclass('public.course') and attname = 'reporting_terms'
                      and atttypid = 'jsonb'::regtype and not attisdropped) then
        raise exception 'public.course.reporting_terms (jsonb) is not there. Nothing was changed.';
    end if;
    -- What the new function calls, as live has it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public._fv_date(text)', '0dcf865b5254cf0f9535df0fac1cb8a4')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Patched: as live has them, or as this file leaves them (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.set_assessment_student_work(uuid,jsonb,uuid)', 'c58c518c44d32262b3713753b7aaac1f', '5e0739e369e11059098be427ece2eaba'),
            ('public.save_quiz(uuid,jsonb,uuid)', '0bd413e5fa6ac1ddeaec29673c791be8', 'b171e71680cf637a0a3631dea8af73e7'),
            ('student_submit._work_window(uuid)', '904f6388c7f2b65bfb9f093f343100e4', '6925d6c8507b6db538f977460df9793a'),
            ('student_submit._quiz_window(uuid,uuid)', '2eb5a1c0652415e1cd3923b79c22b101', '10572e581a47d50642bad04d30cc1717')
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
            ('public._term_last_day(jsonb,date)', '34b133733b06360dbb295ecb19a8ae9d')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% already exists and is not as this file leaves it (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = '_term_last_day'
                  and p.oid is distinct from to_regprocedure('public._term_last_day(jsonb,date)')::oid) then
        raise exception 'a function named _term_last_day with other arguments is there. Nothing was changed.';
    end if;
    -- The four checks: as live has them, or (the two this file replaces) as it leaves them.
    for _f in
        select * from (values
            ('public.assessment', 'assessment_after_due_check',
             'CHECK ((after_due = ANY (ARRAY[''keep''::text, ''until''::text, ''stop''::text])))',
             'CHECK ((after_due = ANY (ARRAY[''keep''::text, ''until''::text, ''stop''::text, ''term''::text])))'),
            ('public.quiz', 'quiz_after_due_check',
             'CHECK ((after_due = ANY (ARRAY[''keep''::text, ''stop''::text, ''until''::text])))',
             'CHECK ((after_due = ANY (ARRAY[''keep''::text, ''stop''::text, ''until''::text, ''term''::text])))'),
            ('public.assessment', 'assessment_accept_until_check',
             'CHECK (((after_due = ''until''::text) = (accept_until IS NOT NULL)))', null),
            ('public.quiz', 'quiz_accept_until_check',
             'CHECK (((after_due = ''until''::text) = (accept_until IS NOT NULL)))', null)
        ) as v(tbl, con, before, becomes)
    loop
        _def := (select pg_get_constraintdef(c.oid) from pg_constraint c
                  where c.conrelid = to_regclass(_f.tbl) and c.conname = _f.con and c.convalidated);
        if _def is null or (_def <> _f.before and _def is distinct from _f.becomes) then
            raise exception '% on % is not as this file was written against (found %). Nothing was changed.', _f.con, _f.tbl, coalesce(_def, 'absent');
        end if;
    end loop;
end
$guard$;

-- == 2. The rule: the last day of the term that holds a day ==
create or replace function public._term_last_day(p_terms jsonb, p_on date)
 returns date
 language sql
 immutable
 set search_path to 'public', 'pg_temp'
as $function$
    -- (2026120204) The last day of the reporting term (course.reporting_terms) whose dates hold p_on. Null with
    -- no day, no terms, or no term holding it. Two terms that both hold it: the lowest number, as the app's
    -- reportingTermOn reads them. Until End of Term (after_due 'term') closes a piece on this day.
    select e.ends
      from jsonb_array_elements(case when jsonb_typeof(p_terms) = 'array' then p_terms else '[]'::jsonb end) t
     cross join lateral (select public._fv_date(t->>'starts_on') as starts, public._fv_date(t->>'ends_on') as ends) e
     where e.starts <= p_on and p_on <= e.ends
     order by case when jsonb_typeof(t->'ordinal') = 'number' then (t->>'ordinal')::numeric end nulls last, e.ends, e.starts
     limit 1;
$function$;

-- Called only inside the two windows below (SECURITY DEFINER, owned by this role). Supabase's default privileges
-- grant a new function in public to authenticated and service_role: taken back here, service_role too.
revoke all on function public._term_last_day(jsonb, date) from public, anon, authenticated, service_role;

-- == 3. The two checks also allow 'term' ==
do $checks$
begin
    if (select pg_get_constraintdef(c.oid) from pg_constraint c
         where c.conrelid = 'public.assessment'::regclass and c.conname = 'assessment_after_due_check') not like '%''term''%' then
        alter table public.assessment
            drop constraint assessment_after_due_check,
            add constraint assessment_after_due_check check (after_due in ('keep', 'until', 'stop', 'term'));
    end if;
    if (select pg_get_constraintdef(c.oid) from pg_constraint c
         where c.conrelid = 'public.quiz'::regclass and c.conname = 'quiz_after_due_check') not like '%''term''%' then
        alter table public.quiz
            drop constraint quiz_after_due_check,
            add constraint quiz_after_due_check check (after_due in ('keep', 'stop', 'until', 'term'));
    end if;
end
$checks$;

-- == 4. Four existing functions, each patched by exact edits from the body the guard checked ==
do $patch$
declare
  _edits text[][] := array[
    -- function, text to find, replacement
    array['public.set_assessment_student_work(uuid,jsonb,uuid)',
          '    if p_patch ? ''after_due'' and (jsonb_typeof(p_patch->''after_due'') <> ''string''
                                  or p_patch->>''after_due'' not in (''keep'', ''until'', ''stop'')) then
        raise exception ''after_due must be keep, until or stop'' using errcode = ''22023'';',
          '    -- 2026120204: term = until the last day of the reporting term that holds the due date, worked out when
    -- read (student_submit._work_window); no day is stored with it
    if p_patch ? ''after_due'' and (jsonb_typeof(p_patch->''after_due'') <> ''string''
                                  or p_patch->>''after_due'' not in (''keep'', ''until'', ''stop'', ''term'')) then
        raise exception ''after_due must be keep, until, stop or term'' using errcode = ''22023'';'],
    array['public.save_quiz(uuid,jsonb,uuid)',
          '    elsif jsonb_typeof(p_quiz->''after_due'') <> ''string'' or p_quiz->>''after_due'' not in (''keep'', ''stop'', ''until'') then
        _bad := ''After the due date must be keep, stop or until.'';',
          '    -- 2026120204: term = until the last day of the reporting term that holds the piece''s due date
    -- (student_submit._quiz_window); no day is stored with it
    elsif jsonb_typeof(p_quiz->''after_due'') <> ''string'' or p_quiz->>''after_due'' not in (''keep'', ''stop'', ''until'', ''term'') then
        _bad := ''After the due date must be keep, stop, until or term.'';'],
    array['student_submit._work_window(uuid)',
          '               ''closes_on'', case a.after_due when ''until'' then a.accept_until when ''stop'' then a.due_date end,
               ''open'', case a.after_due when ''until'' then d.today <= a.accept_until
                                        when ''stop'' then a.due_date is null or d.today <= a.due_date
                                        else true end,',
          '               -- 2026120204: ''term'' closes on the last day of the reporting term that holds the due date. With no
               -- due date, or no term holding it, t.ends is null and the piece is Keep Accepting.
               ''closes_on'', case a.after_due when ''until'' then a.accept_until when ''stop'' then a.due_date
                                             when ''term'' then t.ends end,
               ''open'', case a.after_due when ''until'' then d.today <= a.accept_until
                                        when ''stop'' then a.due_date is null or d.today <= a.due_date
                                        when ''term'' then t.ends is null or d.today <= t.ends
                                        else true end,'],
    array['student_submit._work_window(uuid)',
          '     cross join lateral (select (now() at time zone public._fv_timezone(c.timezone))::date as today) d
     where a.id = p_assessment_id;',
          '     cross join lateral (select (now() at time zone public._fv_timezone(c.timezone))::date as today) d
     cross join lateral (select case when a.after_due = ''term''
                                     then public._term_last_day(c.reporting_terms, a.due_date) end as ends) t
     where a.id = p_assessment_id;'],
    array['student_submit._quiz_window(uuid,uuid)',
          '               ''open'', case z.after_due when ''until'' then d.today <= z.accept_until
                                        when ''stop'' then a.due_date is null or d.today <= a.due_date
                                        else true end,
               ''closes_on'', case z.after_due when ''until'' then z.accept_until when ''stop'' then a.due_date end)',
          '               -- 2026120204: ''term'' closes on the last day of the reporting term that holds the due date. With no
               -- due date, or no term holding it, t.ends is null and the quiz stays open.
               ''open'', case z.after_due when ''until'' then d.today <= z.accept_until
                                        when ''stop'' then a.due_date is null or d.today <= a.due_date
                                        when ''term'' then t.ends is null or d.today <= t.ends
                                        else true end,
               ''closes_on'', case z.after_due when ''until'' then z.accept_until when ''stop'' then a.due_date
                                             when ''term'' then t.ends end)'],
    array['student_submit._quiz_window(uuid,uuid)',
          '     cross join lateral (select (now() at time zone public._fv_timezone(c.timezone))::date as today) d
     where a.id = p_assessment_id and a.course_id = p_course_id',
          '     cross join lateral (select (now() at time zone public._fv_timezone(c.timezone))::date as today) d
     cross join lateral (select case when z.after_due = ''term''
                                     then public._term_last_day(c.reporting_terms, a.due_date) end as ends) t
     where a.id = p_assessment_id and a.course_id = p_course_id']
  ];
  _fn   text;
  _def  text;
  _hits int;
  i     int;
begin
  for _fn in select distinct _edits[k][1] from generate_subscripts(_edits, 1) k loop
    _def := pg_get_functiondef(to_regprocedure(_fn));
    if md5(_def) = (select v.becomes from (values
        -- FINGERPRINTS-BEGIN patched
        ('public.set_assessment_student_work(uuid,jsonb,uuid)', '5e0739e369e11059098be427ece2eaba'),
        ('public.save_quiz(uuid,jsonb,uuid)', 'b171e71680cf637a0a3631dea8af73e7'),
        ('student_submit._work_window(uuid)', '6925d6c8507b6db538f977460df9793a'),
        ('student_submit._quiz_window(uuid,uuid)', '10572e581a47d50642bad04d30cc1717')
        -- FINGERPRINTS-END
        ) as v(fn, becomes) where v.fn = _fn) then
      continue;   -- a second run: already as this file leaves it
    end if;
    for i in 1 .. array_length(_edits, 1) loop
      if _edits[i][1] = _fn then
        _hits := (length(_def) - length(replace(_def, _edits[i][2], ''))) / length(_edits[i][2]);
        if _hits <> 1 then
          raise exception '% has % matches for an edit, expected 1. Nothing was changed.', _fn, _hits;
        end if;
        _def := replace(_def, _edits[i][2], _edits[i][3]);
      end if;
    end loop;
    execute _def;
  end loop;
end
$patch$;

-- == 5. Everything came out as written ==
do $lastcheck$
declare
    _f record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN check
            ('public._term_last_day(jsonb,date)', '34b133733b06360dbb295ecb19a8ae9d'),
            ('public.set_assessment_student_work(uuid,jsonb,uuid)', '5e0739e369e11059098be427ece2eaba'),
            ('public.save_quiz(uuid,jsonb,uuid)', 'b171e71680cf637a0a3631dea8af73e7'),
            ('student_submit._work_window(uuid)', '6925d6c8507b6db538f977460df9793a'),
            ('student_submit._quiz_window(uuid,uuid)', '10572e581a47d50642bad04d30cc1717')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written. Nothing was changed.', _f.fn;
        end if;
        if has_function_privilege('anon', to_regprocedure(_f.fn), 'execute') then
            raise exception '% can be called by a visitor who is not signed in. Nothing was changed.', _f.fn;
        end if;
    end loop;
    if exists (select 1 from (values ('anon'), ('authenticated'), ('service_role')) r(role)
                where has_function_privilege(r.role, 'public._term_last_day(jsonb,date)'::regprocedure, 'execute')) then
        raise exception 'public._term_last_day can be called by a client role. Nothing was changed.';
    end if;
    if (select pg_get_constraintdef(c.oid) from pg_constraint c
         where c.conrelid = 'public.assessment'::regclass and c.conname = 'assessment_after_due_check' and c.convalidated)
           is distinct from 'CHECK ((after_due = ANY (ARRAY[''keep''::text, ''until''::text, ''stop''::text, ''term''::text])))'
       or (select pg_get_constraintdef(c.oid) from pg_constraint c
            where c.conrelid = 'public.quiz'::regclass and c.conname = 'quiz_after_due_check' and c.convalidated)
           is distinct from 'CHECK ((after_due = ANY (ARRAY[''keep''::text, ''stop''::text, ''until''::text, ''term''::text])))' then
        raise exception 'the checks did not come out as written. Nothing was changed.';
    end if;
    -- The rule answers as written: the term that holds the day; the lowest number of two; null outside every term.
    if public._term_last_day('[{"ordinal": 2, "label": "T2", "starts_on": "2026-11-14", "ends_on": "2027-01-29"},
                               {"ordinal": 1, "label": "T1", "starts_on": "2026-09-08", "ends_on": "2026-11-13"}]'::jsonb,
                             date '2026-11-13') is distinct from date '2026-11-13'
       or public._term_last_day('[{"ordinal": 2, "label": "B", "starts_on": "2026-09-08", "ends_on": "2027-01-29"},
                                  {"ordinal": 1, "label": "A", "starts_on": "2026-09-08", "ends_on": "2026-11-13"}]'::jsonb,
                                date '2026-10-01') is distinct from date '2026-11-13'
       or public._term_last_day('[{"ordinal": 1, "label": "T1", "starts_on": "2026-09-08", "ends_on": "2026-11-13"}]'::jsonb,
                                date '2026-11-14') is not null
       or public._term_last_day(null, date '2026-10-01') is not null
       or public._term_last_day('[]'::jsonb, null) is not null then
        raise exception 'public._term_last_day does not answer as written. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
