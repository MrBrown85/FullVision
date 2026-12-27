-- What every function in student_submit asks first: whose page the token is let in to, by the card it came with, which may
-- have been stopped since. p_sends: the call sends something, and a locked card sends nothing.
create function fv.visit_of(p_token text, p_student uuid, p_sends boolean default false) returns fv.visit
language plpgsql stable set search_path = '' as $$
declare
    _v   fv.visit;
    _why text;
begin
    select id into _v.session from fv.student_session where token_hash = p_token;
    if _v.session is null then
        _v.error := 'signed_out';
        return _v;
    end if;
    select x.student_id, x.card_id, s.class_id into _v.student, _v.card, _v.class
      from fv.student_session_place x join fv.student s on s.id = x.student_id
     where x.session_id = _v.session and x.student_id = p_student;
    _why := case when _v.card is null then 'not found' else fv.card_why(_v.card) end;
    if _why is not null and (_why <> 'locked' or p_sends) then
        _v.error := fv.card_error(_why);
        return _v;
    end if;
    _v.today := fv.today_in(_v.class);
    return _v;
end;
$$;

-- As the page is told it.
create function fv.card_error(p_why text) returns text
language sql immutable set search_path = '' as $$
    select case p_why when 'stopped' then 'card_stopped' when 'expired' then 'card_expired' when 'locked' then 'card_locked'
                      when 'closed' then 'closed' else 'not_found' end
$$;

create function fv.no(p_error text, p_more jsonb default '{}') returns jsonb
language sql immutable set search_path = '' as $$
    select jsonb_build_object('ok', false, 'error', p_error) || p_more
$$;

create function fv.today_in(p_class uuid) returns date
language sql stable set search_path = '' as $$
    select (now() at time zone fv.zone(c.time_zone))::date from fv.class c where c.id = p_class
$$;

-- Counts one more of these from a card, or answers why it is one too many this hour.
create function fv.card_may(p_card uuid, p_kind text, p_an_hour integer) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _count  integer;
    _oldest timestamptz;
begin
    delete from fv.card_use where at < now() - interval '1 day';
    select count(*), min(at) into _count, _oldest
      from fv.card_use where card_id = p_card and kind = p_kind and at > now() - interval '1 hour';
    if _count >= p_an_hour then
        return fv.no('too_many', jsonb_build_object('retry_after_s',
            greatest(1, ceil(extract(epoch from _oldest + interval '1 hour' - now())))::integer));
    end if;
    insert into fv.card_use (card_id, kind) values (p_card, p_kind);
    return null;
end;
$$;

-- Every write in a class takes turns on its log, and takes its next number (100-change.sql).
create function fv.class_turn(p_class uuid) returns bigint
language sql set search_path = '' as $$
    insert into fv.class_log as l (class_id, number) values (p_class, 1)
        on conflict (class_id) do update set number = l.number + 1 returning number
$$;

-- What the page calls a student, and nothing else of theirs.
create function fv.called(p_student uuid) returns text
language sql stable set search_path = '' as $$
    select coalesce(nullif(btrim(p.preferred_name), ''), p.first_name)
      from fv.student s join fv.person p on p.id = s.person_id where s.id = p_student
$$;

create function fv.status_of(p_student uuid, p_assessment uuid) returns text
language sql stable set search_path = '' as $$
    select status from fv.mark_part where student_id = p_student and assessment_id = p_assessment and part = 'status'
$$;

-- Whether a student is Missing or Excused on a piece of work.
create function fv.is_withheld(p_student uuid, p_assessment uuid) returns boolean
language sql stable set search_path = '' as $$
    select coalesce(fv.status_of(p_student, p_assessment) in ('missing', 'excused'), false)
$$;

-- Whether a piece of work is on a student's page: assigned, its day come, not deleted. One they were left out of is not,
-- unless something of theirs is on it already: a grade they were given, a Missing, work they sent, or a revision asked for.
create function fv.is_listed(p fv.assessment, p_student uuid, p_today date) returns boolean
language sql stable set search_path = '' as $$
    select not p.is_draft and p.gone_at is null and coalesce(p.assigned <= p_today, true)
       and (p_student <> all (p.left_out)
            or exists (select 1 from fv.mark_return g where g.student_id = p_student and g.assessment_id = p.id
                          and g.given is not null)
            or fv.status_of(p_student, p.id) is not distinct from 'missing'
            or exists (select 1 from fv.handin h where h.student_id = p_student and h.assessment_id = p.id and h.gone_at is null)
            or exists (select 1 from fv.try t where t.student_id = p_student and t.assessment_id = p.id
                          and t.sent_at is not null and t.gone_at is null)
            or exists (select 1 from fv.mark_part r where r.student_id = p_student and r.assessment_id = p.id
                          and r.part = 'revision' and r.put is not null))
$$;

-- That piece, for a student of the class it is on the page of. No row: it isn't.
create function fv.listed(p_visit fv.visit, p_assessment uuid) returns setof fv.assessment
language sql stable set search_path = '' as $$
    select a.* from fv.assessment a
     where a.id = p_assessment and a.class_id = p_visit.class and fv.is_listed(a, p_visit.student, p_visit.today)
$$;

-- Whether a class opened on a device is still one of its classes. A card past its last day is told so when it is opened.
create function fv.is_open_here(p_card uuid) returns boolean
language sql stable set search_path = '' as $$
    select coalesce(fv.card_why(p_card), '') in ('', 'expired', 'locked')
$$;

-- The classes opened on this device, in the order they were opened, those a page still opens for. to_do: what is Missing,
-- and what has no grade back yet.
create function fv.session_classes(p_session uuid) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object(
               'enrollment_id', s.id, 'student', jsonb_build_object('first_name', fv.called(s.id)),
               'course', jsonb_build_object('name', c.name, 'block', c.block),
               'to_do', (select count(*) from fv.assessment a
                           left join fv.mark_return g on g.assessment_id = a.id and g.student_id = s.id
                          cross join lateral (select fv.status_of(s.id, a.id) as status) m
                          where a.class_id = c.id and a.scoring <> 'reading' and fv.is_listed(a, s.id, fv.today_in(c.id))
                            and (m.status is not distinct from 'missing'
                                 or m.status is distinct from 'excused' and g.returned_at is null)))
               order by x.added_at, s.id), '[]')
      from fv.student_session_place x join fv.student s on s.id = x.student_id join fv.class c on c.id = s.class_id
     where x.session_id = p_session and fv.is_open_here(x.card_id)
$$;

create type fv.window as (closes date, is_open boolean, is_late boolean);

create function fv.term_ends(p_terms jsonb, p_day date) returns date
language sql immutable set search_path = '' as $$
    select (t->>'ends')::date from jsonb_array_elements(p_terms) t
     where p_day between (t->>'starts')::date and (t->>'ends')::date order by (t->>'number')::integer limit 1
$$;

-- When a piece stops taking work: Until End of Term is the term its due date is in, and with none it stays open.
create function fv.window_of(p_after text, p_due date, p_until date, p_class uuid, p_today date) returns fv.window
language sql stable set search_path = '' as $$
    select row (x.closes, coalesce(p_today <= x.closes, true), coalesce(p_today > p_due, false))::fv.window
      from (select case p_after when 'until' then p_until when 'stop' then p_due
                                when 'term' then (select fv.term_ends(c.terms, p_due) from fv.class c where c.id = p_class) end as closes) x
$$;

create function fv.work_window(p fv.assessment, p_today date) returns fv.window
language sql stable set search_path = '' as $$
    select fv.window_of(p.after_due, p.due, p.accept_until, p.class_id, p_today)
$$;
