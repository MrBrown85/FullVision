-- What the new tables have no place for, and nobody has today: found, it stops the move, so it is never lost unseen.
create or replace function fv_move.stops(p_class uuid) returns table (what text, found bigint)
language sql stable set search_path = '' as $$
    select * from (values
        ('headings with no competency', (select count(*) from public.section s where s.course_id = p_class and not exists (select 1 from public.tag t where t.section_id = s.id)
                                            and (s.removed_at is null or exists (select 1 from public.goal g where g.section_id = s.id)
                                                 or exists (select 1 from public.reflection r where r.section_id = s.id)
                                                 or exists (select 1 from public.section_override o where o.section_id = s.id)))),
        ('observations of no student', (select count(*) from public.observation o where o.course_id = p_class and o.follow_up_of is null
                                           and not exists (select 1 from public.observation_student x where x.observation_id = o.id))),
        ('observations on several competencies', (select count(*) from public.observation o where o.course_id = p_class
                                                     and (select count(*) from public.observation_tag g where g.observation_id = o.id) > 1)),
        ('reports with strengths, areas to grow or ratings', (select count(*) from public.term_rating r join public.enrollment e on e.id = r.enrollment_id
            where e.course_id = p_class and (exists (select 1 from public.term_rating_strength x where x.term_rating_id = r.id)
                or exists (select 1 from public.term_rating_growth_area x where x.term_rating_id = r.id)
                or exists (select 1 from public.term_rating_dimension x where x.term_rating_id = r.id)))),
        ('reports about several pieces', (select count(*) from public.term_rating r join public.enrollment e on e.id = r.enrollment_id
            where e.course_id = p_class and (select count(*) from public.term_rating_assessment x where x.term_rating_id = r.id) > 1)),
        ('answers with two notes', (select count(*) from public.quiz_answer q join public.assessment a on a.id = q.assessment_id
            join public.quiz_review v on v.attempt_id = q.attempt_id and v.question_id = q.question_id
            where a.course_id = p_class and q.note is not null and v.note is not null)),
        ('groups whose grade was set aside', (select count(*) from public.assessment a where a.course_id = p_class and a.collab_config ? 'groupGradeAside')),
        ('observations with a level', (select count(*) from public.observation o where o.course_id = p_class and o.level is not null)),
        ('marks kept from a photo since removed', (select count(*) from public.markup_kept k where k.course_id = p_class)),
        ('notes to self beside a student''s question', (select count(*) from public.feedback_reflection f where f.course_id = p_class
                                                           and num_nonnulls(f.note, f.follow_up_note) > 0)),
        ('comments with HTML in them', (select count(*) from public.term_rating r join public.enrollment e on e.id = r.enrollment_id
                                         where e.course_id = p_class and r.narrative_html ~ '<[a-zA-Z/]|&[a-zA-Z#0-9]+;')),
        ('forms of a kind no screen makes', (select count(*) from public.questionnaire q where q.course_id = p_class
                                               and q.kind = 'curricular_self_assessment')),
        ('work with a factor of 0, which today counts as 1', (select count(*) from public.assessment a where a.course_id = p_class and a.weight = 0)),
        ('marks with no word of whether they were returned', (select count(*) from public.assessment a join public.enrollment e on e.course_id = a.course_id
            where a.course_id = p_class and a.score_mode <> 'dibels' and public._grade_copy(e.id, a.id) is not null
              and not exists (select 1 from public.grade_return g where g.enrollment_id = e.id and g.assessment_id = a.id))),
        -- They would come back with it.
        ('things deleted for good and still here', (select count(*) from fv_move.forgotten f where f.class_id = p_class and f.thing <> 'class' and f.done_at is null)),
        ('students whose id is of another kind', (select count(*) from public.enrollment e where e.course_id = p_class and substr(e.id::text, 15, 1) <> '4'))
    ) x (what, found) where found > 0
$$;

-- One class, whole. All of it lands, or none.
create or replace function fv_move.move(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _teacher uuid := (select teacher_id from public.course where id = p_class);
    _stops   text := (select string_agg(s.found || ' ' || s.what, '; ') from fv_move.stops(p_class) s);
    _missing bigint;
begin
    if _teacher is null then raise exception 'no such class'; end if;
    if _stops is not null then raise exception 'not moved: %', _stops; end if;
    select count(*) into _missing from fv_move.to_copy(p_class) c
     where not exists (select 1 from fv_move.stored s where (s.bucket, s.path) = (c.bucket, c.path) and s.sha256 is not distinct from coalesce(c.sha256, s.sha256));
    if _missing > 0 then raise exception '% of the class''s stored files are not copied, or not as they were', _missing; end if;
    perform fv_move.teacher(_teacher);
    perform fv_move.own(_teacher);
    perform fv_move.choices(_teacher);
    perform fv_move.class(p_class);
    perform fv_move.map(p_class);
    perform fv_move.rubrics(p_class);
    perform fv_move.students(p_class);
    perform fv_move.cards(p_class);
    perform fv_move.work(p_class);
    perform fv_move.notes(p_class);
    perform fv_move.forms(p_class);
    perform fv_move.bulletins(p_class);
    perform fv_move.quizzes(p_class);
    perform fv_move.marks(p_class);
    perform fv_move.returns(p_class);
    perform fv_move.handins(p_class);
    perform fv_move.markups(p_class);
    perform fv_move.under_way(p_class);
    perform fv_move.reports(p_class);
    -- Their own things may have been in use here since another of their classes moved.
    if not exists (select 1 from fv_move.agreed where class_id = _teacher) then perform fv_move.agree(_teacher, true); end if;
    perform fv_move.agree(p_class, true);
end;
$$;

-- Takes a moved class out of the new tables again, to move it afresh. Today's are never touched.
create or replace function fv_move.take_out(p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    -- That job would take a class that is out for a deleted one, and delete the stored files it still needs (280-forget.sql).
    if exists (select 1 from cron.job where jobname = 'fv-forget') then
        raise exception 'not taken out: the job fv-forget is there, and would delete this class''s stored files';
    end if;
    delete from fv.class where id = p_class and id <> all (select id from fv.teacher);
    delete from fv_move.forgotten where thing = 'class' and id = p_class;
end;
$$;
