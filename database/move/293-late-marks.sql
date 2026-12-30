-- Marks that are late, with the clock stopped (295-late-alone.sql). An old app sends the whole row of a mark with one part of it
-- changed, and the rest as that device holds it. So what today's side last said of each part is kept, as a fingerprint, and only what
-- it says otherwise now was changed there. The newer stands where the time is a part's own. Where nobody can tell, the new side's
-- stands, and it is noted: a mark given here is never lowered, emptied or replaced on a guess.

-- What today's side last said of each part of a mark: a fingerprint, and none of its words.
create table if not exists fv_move.mark_said (
    class_id      uuid        not null references fv.class (id) on delete cascade,
    student_id    uuid        not null references fv.student (id) on delete cascade,
    assessment_id uuid        not null references fv.assessment (id) on delete cascade,
    part          text        not null,   -- which part, and the ids of what it is about
    print         jsonb,                  -- none: it is empty
    made_at       timestamptz not null,
    primary key (student_id, assessment_id, part)
);
create index if not exists mark_said_by_class on fv_move.mark_said (class_id);
create index if not exists mark_said_by_work on fv_move.mark_said (assessment_id);

create or replace function fv_move.mark_name(p fv.mark_part) returns text
language sql stable set search_path = '' as $$
    select concat_ws('/', p.part, p.criterion_id, p.competency_id, p.checkbox_id, p.period, p.try_id, p.question_id)
$$;
create or replace function fv_move.mark_print(p fv.mark_part) returns jsonb
language sql stable set search_path = '' as $$ select fv_move.print(x.put) from (select fv.mark_put(p) as put) x where x.put is not null $$;

-- Each part of each mark, as today's side has it now: what stands, what was emptied, and each Clear.
create or replace function fv_move.marks_there(p_class uuid) returns table (mark fv.mark_part, name text, print jsonb, made_at timestamptz)
language sql stable set search_path = '' as $$
    select distinct on (p.student_id, p.assessment_id, fv_move.mark_name(p)) p, fv_move.mark_name(p), fv_move.mark_print(p), p.made_at
      from (select student, work, part, about, put, made_at from fv_move.marks_now(p_class)
            union all
            select e.student, e.work, e.part, case when e.part = 'level' and e.about = '{}' then coalesce(fv_move.whole_level(e.work), '{}') else e.about end, null, e.made_at
              from fv_move.marks_emptied(p_class) e
            union all
            select m.enrollment_id, a.id, case m.part when 'all' then 'cleared_all' else 'cleared' end, '{}', 'true', m.changed_at
              from public.mark_change m join public.assessment a on a.id = m.assessment_id
             where a.course_id = p_class and m.part in ('all', 'marks')) m
     cross join lateral fv_move.part(p_class, null, jsonb_build_object('student', m.student, 'work', m.work, 'part', m.part, 'put', m.put) || m.about, m.made_at) p
     order by p.student_id, p.assessment_id, fv_move.mark_name(p), fv_move.mark_print(p) is null, p.made_at desc
$$;

-- The first look at a class since the clock stopped: what today's side said when both were last the same. If nothing was saved there
-- since, that is what it says now. Else it is what stood here then, which the clock had copied there.
create or replace function fv_move.marks_begin(p_class uuid, p_is_moved boolean) returns void
language plpgsql set search_path = '' as $$
begin
    delete from fv_move.mark_said where class_id = p_class;
    insert into fv_move.mark_said (class_id, student_id, assessment_id, part, print, made_at)
    with line as (
        select l.*, fv_move.mark_name(row(l.*)::fv.mark_part) as name, fv_move.mark_print(row(l.*)::fv.mark_part) as print
          from fv.mark_line l join fv.change c on c.id = l.change_id and not c.is_withdrawn
         where l.class_id = p_class and c.number <= (select greatest(w.sent, 1) from fv_move.watch w where w.class_id = p_class)),
    stood as (select distinct on (student_id, assessment_id, name) * from line order by student_id, assessment_id, name, made_at desc, change_id desc)
    select p_class, s.student_id, s.assessment_id, s.name,
           case when not exists (select 1 from stood c where (c.student_id, c.assessment_id) = (s.student_id, s.assessment_id) and c.part in ('cleared', 'cleared_all')
                                    and c.is_on and fv.mark_clears(c.part, s.part) and (c.made_at, c.change_id) > (s.made_at, s.change_id)) then s.print end, s.made_at
      -- Taking either of these off leaves no sign of when.
      from stood s where p_is_moved or s.part in ('writeOn', 'revision');
    if p_is_moved then return; end if;
    insert into fv_move.mark_said (class_id, student_id, assessment_id, part, print, made_at)
    select p_class, (t.mark).student_id, (t.mark).assessment_id, t.name, t.print, t.made_at from pg_temp.there t
        on conflict (student_id, assessment_id, part) do update set print = excluded.print, made_at = excluded.made_at;
end;
$$;

-- What was changed there, part by part (pg_temp.there against fv_move.mark_said), when, and why it is left and noted. No why: it is
-- brought. p_same: when both sides were last the same.
create or replace function fv_move.late_parts(p_class uuid, p_same timestamptz) returns table (mark fv.mark_part, name text, at timestamptz, why text)
language plpgsql set search_path = '' as $$
begin
    return query
    with here as materialized (
        select m as mark, m.student_id, m.assessment_id, m.part, m.made_at, fv_move.mark_name(m) as name, fv_move.mark_print(m) as print,
               not coalesce(c.outcome ? 'moved', true) as is_typed,
               m.number > coalesce((select w.sent from fv_move.watch w where w.class_id = p_class), 0)
                   and exists (select 1 from fv.change n where n.class_id = p_class and n.number = m.number and not n.outcome ? 'moved') as is_since
          from fv.mark_part m left join fv.change c on c.id = m.change_id where m.class_id = p_class),
    there as materialized (
        select t.mark, (t.mark).student_id, (t.mark).assessment_id, (t.mark).part, (t.mark).criterion_id, (t.mark).competency_id, t.name, t.print, t.made_at,
               coalesce((t.mark).criterion_id, (t.mark).competency_id) is not null as is_row,
               -- Each of these has a time of its own in public.mark_change. The rest only say when they arrived, if that.
               (t.mark).part in ('score', 'level', 'status', 'comment', 'tick', 'line', 'beyond', 'own') as is_timed, b.print as said, b.made_at as said_at
          from pg_temp.there t left join fv_move.mark_said b on (b.student_id, b.assessment_id, b.part) = ((t.mark).student_id, (t.mark).assessment_id, t.name)),
    changed as (
        select t.*, h.print as print_here, h.made_at as here_at, coalesce(h.is_since, false) as is_since, coalesce(h.is_typed, false) as is_typed,
               count(*) over (partition by t.student_id, t.assessment_id, t.criterion_id, t.competency_id) as in_row
          from there t left join here h on (h.student_id, h.assessment_id, h.name) = (t.student_id, t.assessment_id, t.name)
         where t.part not in ('cleared', 'cleared_all') and t.print is distinct from t.said
           -- What was deleted there with its competency or its row looks emptied at the moment it was made. A Clear is later than the mark.
           and (t.print is not null or h.made_at is null or t.made_at > h.made_at)
           -- With them gone there, today's side falls back on a level of the whole piece. Here they still stand, and so does what they have.
           and not (t.part = 'level' and t.criterion_id is null
                    and not exists (select 1 from public.tag_score g where (g.enrollment_id, g.assessment_id, g.tag_id) = (t.student_id, t.assessment_id, t.competency_id))
                    and exists (select 1 from fv.assessment a where a.id = t.assessment_id and (a.rubric_id is not null or exists (
                        select 1 from unnest(a.competencies) c join fv_move.agreed g on (g.class_id, g.thing, g.id) = (p_class, 'competency', c)
                         where not exists (select 1 from public.tag x where x.id = c))))))
    -- One with no time of its own is dated just after what it replaces: what was typed here since, on a device still offline, is newer.
    select c.mark, c.name, case when c.is_timed and c.made_at is distinct from c.here_at then c.made_at
                                else greatest(case when not c.is_timed then p_same end, c.here_at) + interval '1 microsecond' end,
           case when c.is_timed and c.made_at < c.here_at then null   -- the older of the two: for the mark's history
                when c.is_since and (not c.is_timed or c.print is null) then 'changed here since'
                -- More than one part of the row is new, with one time for them all: an old app sends the words with the level it held.
                when c.is_since and c.is_row and c.in_row > 1 then 'changed here since'
                when c.print_here is not null and (c.is_typed or c.print is null) and c.is_row and c.in_row > 1 then 'may not have been meant' end
      from changed c where c.print is distinct from c.print_here
    union all
    -- Saved there again as it was, after it was changed here.
    select t.mark, t.name, t.made_at, 'changed here since' from there t join here h on (h.student_id, h.assessment_id, h.name) = (t.student_id, t.assessment_id, t.name)
     where t.is_timed and t.print = t.said and t.made_at > t.said_at and h.is_since and h.print is distinct from t.print and t.made_at > h.made_at
    union all
    select t.mark, t.name, t.made_at, case when exists (select 1 from here h where (h.student_id, h.assessment_id) = (t.student_id, t.assessment_id) and h.is_since
                                                           and h.print is not null and h.made_at < t.made_at and fv.mark_clears(t.part, h.part)) then 'changed here since' end
      from there t where t.part in ('cleared', 'cleared_all') and (t.said_at is null or t.made_at > t.said_at)
    union all
    -- There no more, and nothing says when: it stays here.
    select h.mark, h.name, h.made_at, 'taken off there' from here h
      join fv_move.mark_said b on (b.student_id, b.assessment_id, b.part) = (h.student_id, h.assessment_id, h.name) and b.print is not null
     where h.print is not null and h.part not in ('cleared', 'cleared_all')
       and not exists (select 1 from there t where (t.student_id, t.assessment_id) = (h.student_id, h.assessment_id)
                          and (t.name = h.name or t.part in ('cleared', 'cleared_all') and t.made_at >= b.made_at and fv.mark_clears(t.part, h.part)))
       -- Where the student, the work, or the row itself was deleted there, that is noted, once.
       and exists (select 1 from public.assessment a where a.id = h.assessment_id) and exists (select 1 from public.enrollment e where e.id = h.student_id)
       and ((h.mark).criterion_id is null or exists (select 1 from public.criterion c where c.id = (h.mark).criterion_id))
       and ((h.mark).competency_id is null or exists (select 1 from public.tag c where c.id = (h.mark).competency_id))
       and ((h.mark).checkbox_id is null or exists (select 1 from public.criterion_check c where c.id = (h.mark).checkbox_id));
end;
$$;

-- What today's side says of the class's marks (pg_temp.there), and what is late in it (pg_temp.late_mark).
create or replace function fv_move.marks_look(p_class uuid, p_is_first boolean, p_is_moved boolean, p_same timestamptz) returns void
language plpgsql set search_path = '' as $$
begin
    drop table if exists pg_temp.there, pg_temp.late_mark;
    create temp table there on commit drop as select t.* from fv_move.marks_there(p_class) t
     where exists (select 1 from fv.student s where s.id = (t.mark).student_id) and exists (select 1 from fv.assessment a where a.id = (t.mark).assessment_id);
    if p_is_first then perform fv_move.marks_begin(p_class, p_is_moved or exists (select 1 from pg_temp.there t where t.made_at > p_same)); end if;
    create temp table late_mark on commit drop as select * from fv_move.late_parts(p_class, p_same);
end;
$$;

-- Brings what is brought. Answers with how many.
create or replace function fv_move.marks_land(p_class uuid) returns integer
language plpgsql set search_path = '' as $$
declare
    _late  record;
    _p     fv.mark_part;
    _count integer := 0;
begin
    for _late in select l.mark, l.at from pg_temp.late_mark l where l.why is null order by l.at loop
        _p := _late.mark;
        _p.made_at := _late.at;
        _p.change_id := fv_move.change_of(p_class);
        _p.number := fv_move.turn(p_class);
        insert into fv.mark_line select _p.*;
        perform fv.mark_restand(_p);
        _count := _count + 1;
    end loop;
    return _count;
end;
$$;

-- What today's side says now is not news again, and what was left is noted. A note is over once that part was brought, or both sides say the same.
create or replace function fv_move.marks_said(p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    delete from fv_move.mark_said b where b.class_id = p_class
       and not exists (select 1 from pg_temp.there t where ((t.mark).student_id, (t.mark).assessment_id, t.name) = (b.student_id, b.assessment_id, b.part));
    insert into fv_move.mark_said as b (class_id, student_id, assessment_id, part, print, made_at)
    select p_class, (t.mark).student_id, (t.mark).assessment_id, t.name, t.print, t.made_at from pg_temp.there t
        on conflict (student_id, assessment_id, part) do update set print = excluded.print, made_at = excluded.made_at
     where (b.print, b.made_at) is distinct from (excluded.print, excluded.made_at);
    update fv_move.left_there l set done_at = now() where l.class_id = p_class and l.thing = 'mark' and l.done_at is null and (
        exists (select 1 from pg_temp.late_mark m where m.why is null and (m.mark).student_id = l.id and (m.mark).assessment_id || '/' || m.name = l.part)
        or exists (select 1 from pg_temp.there t join fv.mark_part h on (h.student_id, h.assessment_id, h.part) = ((t.mark).student_id, (t.mark).assessment_id, (t.mark).part)
                    where h.student_id = l.id and h.assessment_id || '/' || t.name = l.part and fv_move.mark_name(h) = t.name and h.part not in ('cleared', 'cleared_all')
                      and fv_move.mark_print(h) is not distinct from t.print));
    insert into fv_move.left_there as l (class_id, thing, id, part, why)
    select p_class, 'mark', (m.mark).student_id, (m.mark).assessment_id || '/' || m.name, m.why from pg_temp.late_mark m where m.why is not null
        on conflict (class_id, thing, id, part, why) do update set noted_at = now(), done_at = null;
end;
$$;

-- What was returned there: each part a student is given, as today's side has it, in the shape and order fv.mark_copy makes one.
create or replace function fv_move.copy_there(p_student uuid, p_work uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
begin
    return (select jsonb_agg(jsonb_build_object('part', (t.mark).part, 'put', fv.mark_put(t.mark)) || fv.mark_about(t.mark)
                             order by (t.mark).part, (t.mark).criterion_id, (t.mark).competency_id, (t.mark).checkbox_id, (t.mark).question_id)
              from pg_temp.there t left join pg_temp.there q on q.name = 'quiz' and ((q.mark).student_id, (q.mark).assessment_id) = (p_student, p_work)
             where ((t.mark).student_id, (t.mark).assessment_id) = (p_student, p_work) and t.print is not null and fv.mark_is_given((t.mark).part)
               and ((t.mark).part <> 'remark' or (q.mark).put->>'try' = (t.mark).try_id::text and (t.mark).put->>'onlyMe' = 'false'));
end;
$$;

-- A Return or Take Back pressed there, unless one was pressed here after it. A student is given what they were given there: not what
-- was typed since, on either side, nor a mark that stands here and that whoever pressed it never saw.
create or replace function fv_move.returns_alone(p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    perform fv_move.returns(p_class);
    if not fv.class_holds(p_class) then return; end if;
    update fv.mark_return g set given = fv_move.copy_there(g.student_id, g.assessment_id), returned_at = r.returned_at
      from public.grade_return r
     where (r.enrollment_id, r.assessment_id) = (g.student_id, g.assessment_id) and r.returned_at is not null and not r.is_draft
       and g.class_id = p_class and g.change_id = fv_move.change_of(p_class);
end;
$$;
