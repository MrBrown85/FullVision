-- Undo for 2026120204_late_until_end_of_term.sql. Not applied anywhere.
--
-- PART 0 is the stop that changes no row: set_assessment_student_work and save_quiz go back, byte for byte, to
-- refusing 'term', so no piece or quiz can be newly set to Until End of Term. Pieces and quizzes already set keep
-- closing with their term. PART 0 is a transaction of its own: to stop, run the lines from "PART 0 begins" to
-- "PART 0 ends" as they stand (begin to commit). To remove everything, run the whole file: PART 0, then the full
-- removal as a second transaction. If the removal stops, PART 0's stop stays in place.
--
-- The full removal CHANGES ROWS, so it is Colin's decision: the old checks cannot hold 'term', so every piece and
-- quiz set to it is first given the nearest setting the old rules have. One whose due date is inside a term becomes
-- Until that term's last day (the day it would have closed; from then on the day no longer follows the term or the
-- due date). One with no due date, or a due date in no term, becomes Keep Accepting (how it behaved). Then the two
-- windows go back byte for byte, the two checks go back, and the rule's function is dropped. Safe to run twice.

-- PART 0 begins
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $stop$
declare
  -- EDITS-BEGIN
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
  -- EDITS-END
  _fn   text;
  _def  text;
  _was  record;
  _hits int;
  i     int;
begin
  for _fn in select unnest(array['public.set_assessment_student_work(uuid,jsonb,uuid)', 'public.save_quiz(uuid,jsonb,uuid)']) loop
    select * into _was from (values
        -- FINGERPRINTS-BEGIN replaces
        ('public.set_assessment_student_work(uuid,jsonb,uuid)', 'c58c518c44d32262b3713753b7aaac1f', '5e0739e369e11059098be427ece2eaba'),
        ('public.save_quiz(uuid,jsonb,uuid)', '0bd413e5fa6ac1ddeaec29673c791be8', 'b171e71680cf637a0a3631dea8af73e7'),
        ('student_submit._work_window(uuid)', '904f6388c7f2b65bfb9f093f343100e4', '6925d6c8507b6db538f977460df9793a'),
        ('student_submit._quiz_window(uuid,uuid)', '2eb5a1c0652415e1cd3923b79c22b101', '10572e581a47d50642bad04d30cc1717')
        -- FINGERPRINTS-END
        ) as v(fn, before, becomes) where v.fn = _fn;
    _def := pg_get_functiondef(to_regprocedure(_fn));
    if md5(_def) = _was.before then continue; end if;   -- already as before the file
    if md5(_def) is distinct from _was.becomes then
      raise exception '% is neither as 2026120204 left it nor as it was before. Nothing was changed.', _fn;
    end if;
    for i in 1 .. array_length(_edits, 1) loop
      if _edits[i][1] = _fn then
        _hits := (length(_def) - length(replace(_def, _edits[i][3], ''))) / length(_edits[i][3]);
        if _hits <> 1 then
          raise exception '% has % matches for an edit, expected 1. Nothing was changed.', _fn, _hits;
        end if;
        _def := replace(_def, _edits[i][3], _edits[i][2]);
      end if;
    end loop;
    execute _def;
    if md5(pg_get_functiondef(to_regprocedure(_fn))) <> _was.before then
      raise exception '% did not come back as it was. Nothing was changed.', _fn;
    end if;
  end loop;
end
$stop$;

commit;
-- PART 0 ends

-- The full removal.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

lock table public.assessment, public.quiz in access exclusive mode;

-- Every piece and quiz set to Until End of Term takes the nearest old setting (the header says which).
do $rows$
begin
    if to_regprocedure('public._term_last_day(jsonb,date)') is null then return; end if;   -- a second run
    update public.quiz z
       set after_due = case when x.ends is null then 'keep' else 'until' end, accept_until = x.ends
      from public.assessment a
      join public.course c on c.id = a.course_id
     cross join lateral (select public._term_last_day(c.reporting_terms, a.due_date) as ends) x
     where a.id = z.assessment_id and z.after_due = 'term';
    update public.assessment a
       set after_due = case when public._term_last_day(c.reporting_terms, a.due_date) is null then 'keep' else 'until' end,
           accept_until = public._term_last_day(c.reporting_terms, a.due_date), updated_at = now()
      from public.course c
     where c.id = a.course_id and a.after_due = 'term';
end
$rows$;

do $unpatch$
declare
  -- EDITS-BEGIN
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
  -- EDITS-END
  _fn   text;
  _def  text;
  _was  record;
  _hits int;
  i     int;
begin
  for _fn in select distinct _edits[k][1] from generate_subscripts(_edits, 1) k loop
    select * into _was from (values
        -- FINGERPRINTS-BEGIN replaces
        ('public.set_assessment_student_work(uuid,jsonb,uuid)', 'c58c518c44d32262b3713753b7aaac1f', '5e0739e369e11059098be427ece2eaba'),
        ('public.save_quiz(uuid,jsonb,uuid)', '0bd413e5fa6ac1ddeaec29673c791be8', 'b171e71680cf637a0a3631dea8af73e7'),
        ('student_submit._work_window(uuid)', '904f6388c7f2b65bfb9f093f343100e4', '6925d6c8507b6db538f977460df9793a'),
        ('student_submit._quiz_window(uuid,uuid)', '2eb5a1c0652415e1cd3923b79c22b101', '10572e581a47d50642bad04d30cc1717')
        -- FINGERPRINTS-END
        ) as v(fn, before, becomes) where v.fn = _fn;
    _def := pg_get_functiondef(to_regprocedure(_fn));
    if md5(_def) = _was.before then continue; end if;   -- already as before the file
    if md5(_def) is distinct from _was.becomes then
      raise exception '% is neither as 2026120204 left it nor as it was before. Nothing was changed.', _fn;
    end if;
    for i in 1 .. array_length(_edits, 1) loop
      if _edits[i][1] = _fn then
        _hits := (length(_def) - length(replace(_def, _edits[i][3], ''))) / length(_edits[i][3]);
        if _hits <> 1 then
          raise exception '% has % matches for an edit, expected 1. Nothing was changed.', _fn, _hits;
        end if;
        _def := replace(_def, _edits[i][3], _edits[i][2]);
      end if;
    end loop;
    execute _def;
    if md5(pg_get_functiondef(to_regprocedure(_fn))) <> _was.before then
      raise exception '% did not come back as it was. Nothing was changed.', _fn;
    end if;
  end loop;
end
$unpatch$;

do $checks$
begin
    if (select pg_get_constraintdef(c.oid) from pg_constraint c
         where c.conrelid = 'public.assessment'::regclass and c.conname = 'assessment_after_due_check') like '%''term''%' then
        alter table public.assessment
            drop constraint assessment_after_due_check,
            add constraint assessment_after_due_check check (after_due in ('keep', 'until', 'stop'));
    end if;
    if (select pg_get_constraintdef(c.oid) from pg_constraint c
         where c.conrelid = 'public.quiz'::regclass and c.conname = 'quiz_after_due_check') like '%''term''%' then
        alter table public.quiz
            drop constraint quiz_after_due_check,
            add constraint quiz_after_due_check check (after_due in ('keep', 'stop', 'until'));
    end if;
end
$checks$;

drop function if exists public._term_last_day(jsonb, date);

commit;
