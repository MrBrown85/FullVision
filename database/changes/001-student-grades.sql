-- What a student's page is told, so the student has the grade their teacher's screens have. Ran on live Dec 30 2026.
-- Safe to run twice. Undo: 001-student-grades-undo.sql.
-- What it does: replaces five functions that write a student's page. No table, no permission and no new function.
--   fv.page_work          with My Learning on, a returned grade brings the day undated work was first graded, or under Missing their own total
--   fv.page_learning      says which competencies are in no course
--   fv.page_competencies  a competency whose course was deleted counts as in no course, in place of being left off the page
--   fv.rubric_of          a rubric with no rows is no rubric, as on the teacher's screens
--   fv.grade_shown        a comment on something the work is no longer about doesn't hide a grade given for the whole work
--                         and a level for the whole work is sent only while the work is about no competency, as the teacher's screens count it;
--                         left out, it is sent as no grade yet, so the Mark Up, reflection and revision beside it still show
-- Existing data: no row is read into, changed or deleted. It changes only what a student's page is sent, from their next look.
-- Nothing not returned is sent, nor that there is such a grade (database/tests/student-same-grade.test.mjs).
-- LOCKS: none that a teacher or student waits for. If a function can't be had in 5 seconds it stops, and nothing has changed: run it again.

-- ===== PART 1. LOOK ONLY. Changes nothing (the transaction may only read). =====
begin;
set transaction read only;
select * from (
    select 0 as line, e.what as what, 'before' as should,
           coalesce((select case md5(p.prosrc) when e.was then 'before' when e.is_now then 'after' else 'ANOTHER: do not run part 2' end
                       from pg_proc p where p.oid = to_regprocedure(e.what)), 'NONE: do not run part 2') as found
      from (values
        ('fv.rubric_of(fv.assessment)', 'e711219a5f992b2f7f42b755227eb042', 'cd6911931c171da886fd8a1c5263f300'),
        ('fv.grade_shown(jsonb, fv.assessment)', '58600b8f0095e42916b771aba5bbe236', 'afc0efa4bdb777eafca0f68f3d9a181f'),
        ('fv.page_competencies(uuid, uuid)', '9ba24f767489a81375519f99e11a3939', 'ada6e04ca482ae19c7db2c6087827937'),
        ('fv.page_learning(uuid, fv.class, date)', '672991af4d10aa3963749211a7d24f74', '5e3b109a12cb9de7280d9cc0492a67ff'),
        ('fv.page_work(uuid, fv.assessment, fv.class)', '0688b72ac622a8a7688eb68b01bab1ec', '236771f91388fd7142e4bbe83ccfec89')
      ) e (what, was, is_now)
    union all select 1, 'returned grades on work with no date, of students who see My Learning', 'LOOK', count(*)::text
      from fv.mark_return g join fv.assessment a on a.id = g.assessment_id and a.gone_at is null and a.assigned is null and not a.is_draft and a.scoring <> 'reading'
      join fv.student s on s.id = g.student_id join fv.class c on c.id = g.class_id
     where g.returned_at is not null and coalesce(s.show_overall, c.show_overall)
       and exists (select 1 from jsonb_array_elements(g.given) t where t->>'part' in ('score', 'level'))
    union all select 2, 'classes with Each Course Counts Equally on and a competency in no course, or in one since deleted', 'LOOK', count(*)::text
      from fv.class c where c.courses_equal and exists (select 1 from fv.competency k left join fv.course o on o.id = k.course_id and o.gone_at is null
                                                         where k.class_id = c.id and k.gone_at is null and o.id is null)
    union all select 3, 'returned scores with the student''s own total, on work Missing now', 'LOOK', count(*)::text
      from fv.mark_return g join fv.assessment a on a.id = g.assessment_id and a.gone_at is null and a.scoring = 'points'
     where g.returned_at is not null and fv.status_of(g.student_id, g.assessment_id) = 'missing'
       and exists (select 1 from jsonb_array_elements(g.given) t where t->>'part' = 'score' and t->'put'->>'outOf' is not null)
    union all select 4, 'returned grades for the whole work hidden now by a comment from before: these show again (not work on a rubric with no rows, which line 6 counts)', 'LOOK', count(*)::text
      from fv.mark_return g join fv.assessment a on a.id = g.assessment_id and a.gone_at is null and a.scoring = 'levels'
     where g.returned_at is not null and fv.rubric_of(a) is null and fv.competencies_of(a.class_id, a.competencies) = '[]'
       and fv.status_of(g.student_id, g.assessment_id) is distinct from 'missing'
       and exists (select 1 from jsonb_array_elements(g.given) t where t->>'part' = 'level' and not t ?| array['criterion', 'competency'])
       and exists (select 1 from jsonb_array_elements(g.given) t where t->>'part' = 'line' and t ?| array['criterion', 'competency'])
       and not exists (select 1 from jsonb_array_elements(g.given) t where t->>'part' = 'level' and t ?| array['criterion', 'competency'])
    union all select 7, 'returned levels for the whole work that is about a competency now: these read No Grade Yet, still to do', 'LOOK', count(*)::text
      from fv.mark_return g join fv.assessment a on a.id = g.assessment_id and a.gone_at is null and a.scoring = 'levels'
     where g.returned_at is not null and fv.rubric_of(a) is null and fv.competencies_of(a.class_id, a.competencies) <> '[]'
       and fv.status_of(g.student_id, g.assessment_id) is distinct from 'missing'
       and exists (select 1 from jsonb_array_elements(g.given) t where t->>'part' = 'level' and not t ?| array['criterion', 'competency'])
       and fv.grade_tags(g.given, a) is null
    union all select 5, 'competencies whose course was deleted: these show in My Learning again', 'LOOK', count(*)::text
      from fv.competency k join fv.course o on o.id = k.course_id and o.gone_at is not null where k.gone_at is null
    union all select 6, 'work on a rubric that has no rows', 'LOOK', count(*)::text
      from fv.assessment a join fv.rubric r on r.id = a.rubric_id and r.gone_at is null
     where a.gone_at is null and a.scoring = 'levels'
       and not exists (select 1 from fv.criterion x where x.rubric_id = r.id and x.gone_at is null)) t
 order by line, what;
commit;

-- ===== PART 2. CHANGE IT. Changes no row. =====
begin;
set local lock_timeout = '5s';
do $guard$ declare _odd text; begin
    select string_agg(e.what, ', ') into _odd from (values
        ('fv.rubric_of(fv.assessment)', 'e711219a5f992b2f7f42b755227eb042', 'cd6911931c171da886fd8a1c5263f300'),
        ('fv.grade_shown(jsonb, fv.assessment)', '58600b8f0095e42916b771aba5bbe236', 'afc0efa4bdb777eafca0f68f3d9a181f'),
        ('fv.page_competencies(uuid, uuid)', '9ba24f767489a81375519f99e11a3939', 'ada6e04ca482ae19c7db2c6087827937'),
        ('fv.page_learning(uuid, fv.class, date)', '672991af4d10aa3963749211a7d24f74', '5e3b109a12cb9de7280d9cc0492a67ff'),
        ('fv.page_work(uuid, fv.assessment, fv.class)', '0688b72ac622a8a7688eb68b01bab1ec', '236771f91388fd7142e4bbe83ccfec89')
    ) e (what, was, is_now) left join pg_proc p on p.oid = to_regprocedure(e.what)
     where p.oid is null or md5(p.prosrc) not in (e.was, e.is_now);
    if _odd is not null then raise exception 'not the ones expected, so nothing changed: %', _odd; end if;
    if to_regprocedure('fv.mark_first_day(uuid, uuid)') is null or to_regprocedure('fv.status_of(uuid, uuid)') is null then
        raise exception 'a function these ask is not there: nothing changed'; end if;
end $guard$;

create or replace function fv.rubric_of(p fv.assessment) returns uuid
language sql stable set search_path = '' as $$
    select r.id from fv.rubric r where r.id = p.rubric_id and p.scoring = 'levels' and r.gone_at is null
       and exists (select 1 from fv.criterion c where c.rubric_id = r.id and c.gone_at is null)
$$;

create or replace function fv.grade_shown(p_given jsonb, p fv.assessment) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
    _rubric uuid  := fv.rubric_of(p);
    _tags   jsonb := coalesce(case when _rubric is null and p.scoring = 'levels' then fv.grade_tags(p_given, p) end, '{}');
    _rows   jsonb := coalesce(case when _rubric is not null then fv.grade_rows(p_given, _rubric) end, '{}');
    _ticks  jsonb := case when _rubric is not null then fv.grade_ticks(p_given, _rubric) else '[]' end;
    _score  jsonb;
    _whole  jsonb;
    _words  text;
    _value  numeric;
begin
    select t->'put' into _score from jsonb_array_elements(p_given) t where t->>'part' = 'score';
    select t->>'put' into _words from jsonb_array_elements(p_given) t where t->>'part' = 'comment';
    -- One level for the whole work counts only while it is about no competency the class still has, and no row or competency
    -- from before has a level.
    select t->'put' into _whole from jsonb_array_elements(p_given) t
     where t->>'part' = 'level' and not t ?| array['criterion', 'competency'] and _rubric is null and p.scoring = 'levels'
       and fv.competencies_of(p.class_id, p.competencies) = '[]'
       and not exists (select 1 from jsonb_array_elements(p_given) o
                        where o->>'part' = 'level' and o ?| array['criterion', 'competency']);
    _value := case p.scoring when 'points' then (_score->>'points')::numeric
                             -- Given in points before the work was changed: above 0 is Complete.
                             when 'complete' then coalesce((_score->>'complete')::boolean, (_score->>'points')::numeric > 0)::integer
                             else (_whole->>'level')::numeric end;
    -- A level for the whole work left out because the work is about a competency now is sent as no grade yet, so what came back
    -- beside it still shows.
    if _value is null and _words is null and _tags = '{}' and _rows = '{}' and _ticks = '[]'
       and not (_rubric is null and p.scoring = 'levels' and fv.competencies_of(p.class_id, p.competencies) <> '[]'
                and exists (select 1 from jsonb_array_elements(p_given) t
                             where t->>'part' = 'level' and not t ?| array['criterion', 'competency'])) then return null; end if;
    return jsonb_build_object('v', 1, 'value', _value, 'modifier', coalesce((_whole->>'sign')::integer, 0), 'comment', _words,
                              'tags', _tags, 'criteria', _rows, 'checks', _ticks)
        || case when p.scoring = 'points' and _value is not null and _score->>'outOf' is not null
                then jsonb_build_object('out_of', (_score->>'outOf')::numeric) else '{}' end;
end;
$$;

create or replace function fv.page_competencies(p_class uuid, p_course uuid) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object(
               'id', c.id, 'name', coalesce(c.heading, c.name), 'display_order', c.position, 'competency_group_id', f.id,
               'tags', jsonb_build_array(jsonb_build_object(
                   'id', c.id, 'code', c.code, 'label', c.name, 'i_can_text', c.words, 'i_can_statements', c.i_can,
                   'bank_id', c.bank_id, 'display_order', 0))) order by c.position, coalesce(c.heading, c.name)), '[]')
      from fv.competency c left join fv.folder f on f.id = c.folder_id and f.gone_at is null
      left join fv.course k on k.id = c.course_id and k.gone_at is null
     where c.class_id = p_class and k.id is not distinct from p_course and c.gone_at is null
$$;

create or replace function fv.page_learning(p_student uuid, p_class fv.class, p_today date) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'course', jsonb_build_object(
            'grading_system', p_class.grading_style, 'calc_method', p_class.method, 'decay_weight', p_class.decay,
            'recent_score_limit', p_class.recent_limit, 'grading_scale', p_class.scale, 'category_weights', p_class.type_weights,
            'round_percent', p_class.round_percent, 'level_order', p_class.level_order, 'timezone', p_class.time_zone,
            'reporting_terms', (select jsonb_agg(jsonb_build_object('ordinal', t->'number', 'name', t->'name',
                                                                    'starts_on', t->'starts', 'ends_on', t->'ends') order by n)
                                  from jsonb_array_elements(p_class.terms) with ordinality x (t, n)),
            'folders_count_as_one', p_class.folders_as_one, 'courses_count_equally', p_class.courses_equal,
            'grade_level', p_class.grade_level),
        'rubric_tags', (select coalesce(jsonb_object_agg(r.id, w.tags), '{}') from fv.rubric r
                         cross join lateral (select fv.competencies_of(p_class.id, r.competencies) as tags) w
                         where r.class_id = p_class.id and w.tags <> '[]' and exists (
                             select 1 from fv.assessment a where a.class_id = p_class.id and fv.rubric_of(a) = r.id
                                and fv.is_listed(a, p_student, p_today))),
        'categories', (select coalesce(jsonb_agg(jsonb_build_object(
                                  'id', k.id, 'name', k.name, 'weight', k.weight, 'display_order', k.position,
                                  'calc_mode', k.counting) order by k.position, k.id), '[]')
                         from fv.category k where k.class_id = p_class.id and k.gone_at is null),
        'section_overrides', (select coalesce(jsonb_object_agg(o.competency_id, jsonb_build_object(
                                         'level', o.level->'level', 'date', o.level->'at')), '{}')
                                from fv.progress o where o.student_id = p_student and o.gone_at is null and o.level is not null),
        'competency_groups', (select coalesce(jsonb_agg(jsonb_build_object(
                                         'id', f.id, 'name', f.name, 'color', f.colour, 'display_order', f.position,
                                         'counts_as_one', f.is_one) order by f.position, f.name), '[]')
                                from fv.folder f where f.class_id = p_class.id and f.gone_at is null),
        'subjects', (select coalesce(jsonb_agg(jsonb_build_object(
                                'id', c.id, 'name', c.name, 'display_order', c.position,
                                'sections', fv.page_competencies(p_class.id, c.id)) order by c.position, c.name), '[]')
                       from fv.course c where c.class_id = p_class.id and c.gone_at is null)
                    || case when fv.page_competencies(p_class.id, null) = '[]' then '[]' else jsonb_build_array(jsonb_build_object(
                           'id', p_class.id, 'name', p_class.name, 'display_order', 999, 'no_course', true,
                           'sections', fv.page_competencies(p_class.id, null))) end)
$$;

create or replace function fv.page_work(p_student uuid, p fv.assessment, p_class fv.class) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
               'id', p.id, 'title', p.title, 'date', p.assigned, 'due_date', p.due, 'score_mode', case p.scoring
                   when 'levels' then 'proficiency' when 'reading' then 'dibels' else p.scoring end,
               'max_points', p.max_points, 'weight', p.factor, 'students_see_factored', p.shows_factored,
               'quiz_dropped_points', (select sum(q.points) from fv.question q
                                        where q.assessment_id = p.id and q.gone_at is null and q.for_everyone = 'dropped'),
               'rubric_id', fv.rubric_of(p), 'created_at', p.created_at,
               'tag_ids', fv.competencies_of(p.class_id, p.competencies), 'description', nullif(p.description, ''),
               'module_name', (select u.name from fv.unit u where u.id = p.unit_id and u.gone_at is null),
               'category_name', k.name,
               -- What its type counts for in the grade, only where a percent would be true.
               'category_percent', case when p.scoring = 'reading' then null when k.weight = 0 then 0
                   when p_class.grading_style in ('letter', 'both') and 100 = (
                       select sum(w.weight) from fv.category w where w.class_id = p.class_id and w.gone_at is null) then k.weight end,
               'core_competencies', fv.core_named(p.core), 'resources', fv.page_handouts(p.id))
           || case when p_class.show_overall then jsonb_build_object('category_id', k.id) || (
                  select coalesce(jsonb_strip_nulls(jsonb_build_object(
                             'first_graded_on', case when s.status is distinct from 'missing' and exists (
                                                         select 1 from jsonb_array_elements(g.given) t where t->>'part' in ('score', 'level'))
                                                     then fv.mark_first_day(p_student, p.id) end,
                             'missing_out_of', case when s.status = 'missing' and p.scoring = 'points' then (
                                                        select (t->'put'->>'outOf')::numeric from jsonb_array_elements(g.given) t
                                                         where t->>'part' = 'score' limit 1) end)), '{}')
                    from (select fv.status_of(p_student, p.id) as status) s
                    left join fv.mark_return g on g.student_id = p_student and g.assessment_id = p.id
                                              and g.returned_at is not null and p.scoring <> 'reading')
                  else '{}' end
           || fv.grade_given(p_student, p) || coalesce(fv.rows_alone(p_student, p), '{}')
      from (select 1) one left join fv.category k on k.id = p.category_id and k.gone_at is null
$$;
commit;

-- Then run part 1 again: its first five lines say 'after'.
