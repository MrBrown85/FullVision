-- A returned grade stays with the student when its work is given a rubric. NOT RUN YET: only on Colin's yes.
-- Safe to run twice. Undo: 002-returned-on-a-rubric-undo.sql.
-- What it does: adds one function and calls it from one line of another. No table and no permission.
--   fv.mark_return_follow  after a save that gives work a rubric (or its Undo), puts a returned level in the student's copy under the
--                          rubric's rows too, only where it says what they already have on one of the row's competencies
--   fv.land_change         calls it, before anything else is given
-- Existing data: running it changes no row. Grades that left a student's page this way before stay as they are until returned again:
-- part 1 counts them. From then on, a save that gives work a rubric changes two columns (given, number) of that work's returned grades.
-- Nothing not returned is given or taken away: only a level that save itself put on a row, and that still stands, is followed
-- (database/tests/assessments.test.mjs). The day returned stays.
-- Run it before the app that goes with it is released: until it is, that app shows such a grade as Returned, then as a Draft once saved.
-- LOCKS: none that a teacher or student waits for. If a function can't be had in 5 seconds it stops, and nothing has changed: run it again.

-- ===== PART 1. LOOK ONLY. Changes nothing (the transaction may only read). =====
begin;
set transaction read only;
select 'fv.land_change' as what, 'before' as should,
       coalesce((select case md5(p.prosrc) when '2560cdd0cc7612b03cf580c158b39c85' then 'before' when '6ce79e900b3c7f9215b3489198bd852c' then 'after'
                        else 'ANOTHER: do not run part 2' end
                   from pg_proc p where p.oid = to_regprocedure('fv.land_change(uuid, uuid, jsonb, boolean)')), 'NONE: do not run part 2') as found
union all select 'returned grades with levels on competencies and none on the rubric''s rows, whose work has a rubric now', 'LOOK', count(*)::text
  from fv.mark_return g join fv.assessment a on a.id = g.assessment_id and a.gone_at is null
 where g.returned_at is not null and fv.rubric_of(a) is not null and fv.grade_rows(g.given, fv.rubric_of(a)) is null
   and exists (select 1 from jsonb_array_elements(g.given) t where t->>'part' = 'level' and t ? 'competency');
commit;

-- ===== PART 2. CHANGE IT. Changes no row. =====
begin;
set local lock_timeout = '5s';
do $guard$ begin
    if not exists (select 1 from pg_proc p where p.oid = to_regprocedure('fv.land_change(uuid, uuid, jsonb, boolean)')
                      and md5(p.prosrc) in ('2560cdd0cc7612b03cf580c158b39c85', '6ce79e900b3c7f9215b3489198bd852c')) then
        raise exception 'fv.land_change is not the one expected, so nothing changed'; end if;
    if to_regprocedure('fv.mark_return_follow(fv.change)') is not null and not exists (
        select 1 from pg_proc p where p.oid = to_regprocedure('fv.mark_return_follow(fv.change)') and md5(p.prosrc) = '8038e600f3f8699d13e5be51d423a31e') then
        raise exception 'another fv.mark_return_follow is there, so nothing changed'; end if;
end $guard$;

-- Work given a rubric: the levels on its competencies go on the rubric's rows (layer/assessments.ts), and what a student was
-- given goes there with them, or it would leave their page. Nothing is returned, and nothing they have is changed. A row is only
-- added where they have none, with what they already have on the first of its competencies that has a level, as the save itself
-- carries it, and only while it stands because this change (or the one it redoes) wrote it. An Undo takes it off again once the
-- row is off the work. Anything else that differs leaves the whole mark as it was. So it is the same grade, returned the same
-- day, and not Updated.
create or replace function fv.mark_return_follow(p_change fv.change) returns void
language sql set search_path = '' as $$
    with recursive undone(id, undoes) as (
        select p_change.id, p_change.undoes
        union all select c.id, c.undoes from fv.change c join undone u on c.id = u.undoes where c.class_id = p_change.class_id
    ), touched as (
        select m.student_id, m.assessment_id, a.rubric_id, jsonb_object_agg(m.part || m.criterion_id, true) as rows
          from fv.mark_part m join fv.assessment a on a.id = m.assessment_id
         where m.class_id = p_change.class_id and m.number = p_change.number and m.criterion_id is not null
           and m.change_id in (select id from undone)
           and exists (select 1 from fv.field_line l join undone u on u.id = l.change_id
                        where l.thing = 'assessment' and l.field = 'rubric' and l.id = m.assessment_id)
         group by m.student_id, m.assessment_id, a.rubric_id
    ), now as (
        select t.*, fv.mark_copy(t.student_id, t.assessment_id) as copy from touched t
    )
    update fv.mark_return g set given = n.copy, number = p_change.number
      from now n
     where g.student_id = n.student_id and g.assessment_id = n.assessment_id and n.copy is distinct from g.given
       and g.given is not null and n.copy is not null
       and not exists (
           select 1 from ((select t, true from jsonb_array_elements(n.copy) t
                           except select t, true from jsonb_array_elements(g.given) t)
                          union all
                          (select t, false from jsonb_array_elements(g.given) t
                           except select t, false from jsonb_array_elements(n.copy) t)) d(t, is_new)
            where not coalesce(n.rows ? ((t->>'part') || (t->>'criterion')), false)
               or not case when is_new then
                      not exists (select 1 from jsonb_array_elements(g.given) had
                                   where had->>'part' = t->>'part' and had->>'criterion' = t->>'criterion')
                      and exists (select 1 from fv.criterion r, jsonb_array_elements(g.given) had
                                   where r.rubric_id = n.rubric_id and r.gone_at is null
                                     and coalesce(r.copy_of, r.id)::text = t->>'criterion'
                                     and had->>'part' = t->>'part' and had->'put' = t->'put'
                                     and had->>'competency' = (
                                         select x.id::text from unnest(r.competencies) with ordinality x(id, place)
                                          where exists (select 1 from jsonb_array_elements(g.given) l
                                                         where l->>'part' = 'level' and l->>'competency' = x.id::text)
                                          order by x.place limit 1))
                      else p_change.undoes is not null
                      and exists (select 1 from jsonb_array_elements(g.given) had
                                   where had->>'part' = t->>'part' and had->'put' = t->'put' and had ? 'competency')
                      and not exists (select 1 from fv.criterion r
                                       where r.rubric_id = n.rubric_id and r.gone_at is null
                                         and coalesce(r.copy_of, r.id)::text = t->>'criterion') end)
$$;

create or replace function fv.land_change(p_class uuid, p_device uuid, p_sent jsonb, p_may_edit boolean) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _c      fv.change;
    _edit   jsonb;
    _passed jsonb := '[]';
    _why    text;
    _held   boolean := fv.class_holds(p_class);
    _rule   text;
begin
    select * into _c from fv.change where id = (p_sent->>'id')::uuid;
    if found then
        if _c.class_id <> p_class or _c.made_by <> (select auth.uid()) then
            raise exception 'not your change' using errcode = '42501';
        end if;
        return _c.outcome;
    end if;

    -- The server's clock less the change's age, but after everything this device did to this class before it.
    update fv.device_class set last_made_at = greatest(last_made_at + interval '1 microsecond', clock_timestamp()
               - least(greatest(coalesce((p_sent->>'age')::numeric, 0), 0), 15552000000) * interval '1 millisecond')
     where device_id = p_device and class_id = p_class returning last_made_at into _c.made_at;
    _c.id        := (p_sent->>'id')::uuid;
    _c.class_id  := p_class;
    _c.device_id := p_device;
    _c.made_by   := (select auth.uid());
    _c.undoes    := (p_sent->>'undoes')::uuid;
    _c.is_withdrawn := false;
    _c.landed_at := clock_timestamp();
    _c.outcome   := jsonb_build_object('id', _c.id, 'is', 'done', 'passedOver', _passed);
    begin
        if not p_may_edit then raise exception 'not allowed' using errcode = '22023'; end if;
        update fv.class_log set number = number + 1 where class_id = p_class returning number into _c.number;
        insert into fv.change select _c.*;
        set constraints fv.already_in deferred;
        if _c.undoes is not null then perform fv.mark_undo(_c); end if;
        _passed := fv.things_land(_c, coalesce(p_sent->'edits', '[]'));
        set constraints fv.already_in immediate;
        perform fv.files_fit(_c);
        for _edit in select * from jsonb_array_elements(coalesce(p_sent->'edits', '[]')) e where not e ? 'thing' loop
            _why := case when _edit->>'part' = 'return' then fv.mark_return_press(_c, _edit)
                         else fv.mark_land(_c, _edit) end;
            if _why is not null then
                _passed := _passed || (_edit - 'put' || jsonb_build_object('why', _why));
            end if;
        end loop;
        if _held and not fv.class_holds(p_class) then perform fv.mark_return_all(_c); end if;
        perform fv.mark_return_follow(_c);
        perform fv.mark_return_on_save(_c);
        perform fv.mark_return_note(_c);
        if _passed <> '[]' then
            _c.outcome := _c.outcome || jsonb_build_object('passedOver', _passed);
            update fv.change set outcome = _c.outcome, kept_body = p_sent where id = _c.id;
        end if;
    exception when integrity_constraint_violation or data_exception or sqlstate 'FV001' then
        get stacked diagnostics _rule = constraint_name;
        _c.number    := null;
        _c.kept_body := p_sent;
        _c.outcome   := jsonb_build_object('id', _c.id, 'is', 'refused',
                                           'why', case when not p_may_edit then 'not allowed'
                                                       when _rule = 'already_in' then 'already in'
                                                       when sqlstate = 'FV001' then sqlerrm else 'not possible' end);
        insert into fv.change select _c.*;
    end;
    return _c.outcome;
end;
$$;
commit;

-- Then run part 1 again: its first line says 'after'.
