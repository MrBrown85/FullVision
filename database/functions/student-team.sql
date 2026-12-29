-- Work Together: a student starts a group on a piece of work and others join it with its code, where the teacher lets them.
create type fv.team_call as (error text, visit fv.visit, work fv.assessment, is_open boolean, team fv.team);

-- What each of these asks first: whose page it is, the piece, and the team the student is in on it.
create function fv.team_ask(p_session text, p_student uuid, p_work uuid, p_writes boolean) returns fv.team_call
language plpgsql set search_path = '' as $$
declare
    _ask fv.team_call;
begin
    _ask.visit := fv.visit_of(p_session, p_student, true);
    _ask.error := (_ask.visit).error;
    if _ask.error is not null then return _ask; end if;
    if p_writes then perform fv.class_lock((_ask.visit).class); end if;
    select a into _ask.work from fv.listed(_ask.visit, p_work) a;
    if (_ask.work).id is null then
        _ask.error := 'not_found';
        return _ask;
    end if;
    _ask.is_open := (fv.work_window(_ask.work, (_ask.visit).today)).is_open;
    select p.team into _ask.team from fv.team_places(p_work) p
     where p.student = p_student and not p.has_left and fv.team_state(p.team) in ('asking', 'ok');
    return _ask;
end;
$$;

create function fv.lets_group(p fv.assessment) returns boolean
language sql immutable set search_path = '' as $$
    select p.self_groups in ('yes', 'ok') and p.takes <> '{}' and p.scoring <> 'reading' and p.quiz is null
$$;

-- Why the student can't start or join one now, or null. One who has sent work alone sent it to their teacher only.
create function fv.team_refused(p fv.team_call) returns text
language sql stable set search_path = '' as $$
    select case when not fv.lets_group(p.work) then 'not_allowed' when not p.is_open then 'closed'
                when (p.team).id is not null
                     or exists (select 1 from fv.groups_on(p.work) g where (p.visit).student = any (g.members)) then 'already_in_group'
                when exists (select 1 from fv.handed_in((p.visit).student, (p.work).id)) then 'already_sent' end
$$;

create function fv.member_seen(p_student uuid, p_joined jsonb, p_started_by uuid) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object('id', s.id, 'name', btrim(fv.called(s.id) || ' ' || coalesce(p.last_name, '')), 'joined_at', p_joined,
                              'started_it', s.id is not distinct from p_started_by)
      from fv.student s join fv.person p on p.id = s.person_id where s.id = p_student and s.gone_at is null
$$;

create function fv.members_seen(p fv.team) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(x.seen order by n) filter (where x.seen is not null), '[]')
      from jsonb_array_elements(p.members) with ordinality e (m, n),
           lateral (select fv.member_seen((m->>'student')::uuid, m->'joined', p.started_by) as seen) x where m->>'left' is null
$$;

-- The student's group on the piece: a team that stands, one the teacher made, or a team the teacher said No to since.
create function fv.team_seen(p_session text, p_student uuid, p_work uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _ask    fv.team_call := fv.team_ask(p_session, p_student, p_work, false);
    _team   fv.team     := _ask.team;
    _state  text        := 'none';
    _theirs uuid[];
    _is_in  boolean     := exists (select 1 from fv.handed_in(p_student, p_work));
begin
    if _ask.error is not null then return fv.no(_ask.error); end if;
    if _team.id is null then
        select g.members into _theirs from fv.groups_on(_ask.work) g where p_student = any (g.members);
        select (p.team).* into _team from fv.team_places(p_work) p
         where p.student = p_student and _theirs is null and fv.team_state(p.team) = 'no';
    end if;
    _state := case when _theirs is not null then 'ok' when _team.id is not null then fv.team_state(_team) else 'none' end;
    return jsonb_build_object('ok', true, 'team', jsonb_build_object(
        'state', _state, 'code', case when _state in ('asking', 'ok') then _team.code end,
        'members', case when _theirs is not null
                        then (select jsonb_agg(fv.member_seen(s, null, null) order by n) from unnest(_theirs) with ordinality u (s, n))
                        when _team.id is not null then fv.members_seen(_team) else '[]' end,
        'can_start', _state in ('none', 'no') and fv.lets_group(_ask.work) and _ask.is_open and not _is_in,
        'needs_ok', (_ask.work).self_groups = 'ok', 'max', (_ask.work).self_group_max,
        'by_teacher', _theirs is not null, 'already_sent', _is_in));
end;
$$;

create function student_submit.team(p_session text, p_student uuid, p_work uuid, p_address text) returns jsonb
language sql security definer set search_path = '' as $$ select fv.team_seen(p_session, p_student, p_work) $$;

create function student_submit.team_start(p_session text, p_student uuid, p_work uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _letters constant text := 'BCDFGHJKMNPQRSTVWXYZ';
    _ask  fv.team_call := fv.team_ask(p_session, p_student, p_work, true);
    _why  text        := coalesce(_ask.error, fv.team_refused(_ask));
    _code text;
begin
    if _why is not null then return fv.no(_why); end if;
    loop
        select string_agg(substr(_letters, 1 + floor(random() * 20)::integer, 1), '') into _code from generate_series(1, 4);
        exit when not exists (select 1 from fv.team t where t.assessment_id = p_work and t.code = _code);
    end loop;
    insert into fv.team (id, class_id, assessment_id, code, started_by, members, needs_ok, number)
    values (gen_random_uuid(), (_ask.visit).class, p_work, _code, p_student,
            jsonb_build_array(jsonb_build_object('student', p_student, 'joined', clock_timestamp())),
            (_ask.work).self_groups = 'ok', fv.class_turn((_ask.visit).class));
    return fv.team_seen(p_session, p_student, p_work);
end;
$$;

-- Every try counts, right or wrong: ten an hour from a card.
create function student_submit.team_join(p_session text, p_student uuid, p_work uuid, p_code text, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _ask  fv.team_call := fv.team_ask(p_session, p_student, p_work, true);
    _why  text;
    _team fv.team;
begin
    if _ask.error is not null then return fv.no(_ask.error); end if;
    if fv.card_may((_ask.visit).card, 'team', 10) is not null then return fv.no('too_many_tries'); end if;
    _why := fv.team_refused(_ask);
    if _why is not null then return fv.no(_why); end if;
    select * into _team from fv.team t
     where t.assessment_id = p_work and t.code = upper(btrim(p_code)) and t.gone_at is null and fv.team_state(t) in ('asking', 'ok');
    if _team.id is null then return fv.no('wrong_code'); end if;
    if (select cardinality(t.members) from fv.teams_standing(p_work) t where t.team = _team.id) >= (_ask.work).self_group_max then
        return fv.no('full');
    end if;
    update fv.team
       set members = members || jsonb_build_object('student', p_student, 'joined', clock_timestamp()),
           needs_ok = needs_ok or (_ask.work).self_groups = 'ok',
           asked_at = case when (_ask.work).self_groups = 'ok' then clock_timestamp() else asked_at end,
           number = fv.class_turn(class_id)
     where id = _team.id;
    return fv.team_seen(p_session, p_student, p_work);
end;
$$;

-- Takes a student out of the team they are in. Who did it is kept for the teacher.
create function fv.team_out(p_session text, p_student uuid, p_work uuid, p_who uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _ask fv.team_call := fv.team_ask(p_session, p_student, p_work, true);
begin
    if _ask.error is not null then return fv.no(_ask.error); end if;
    if not exists (select 1 from fv.team_places(p_work) p
                    where p.student = p_who and not p.has_left and (p.team).id = (_ask.team).id) then
        return fv.no('not_in_group');
    end if;
    -- Once the piece closes groups stay as they are, and a graded student stays where they were.
    if not _ask.is_open then return fv.no('closed'); end if;
    if fv.is_begun(p_who, p_work) then return fv.no('graded'); end if;
    update fv.team
       set members = (select jsonb_agg(case when m->>'student' = p_who::text and m->>'left' is null
                                            then m || jsonb_build_object('left', clock_timestamp(), 'by', nullif(p_student, p_who))
                                            else m end order by n) from jsonb_array_elements(members) with ordinality x (m, n)),
           number = fv.class_turn(class_id)
     where id = (_ask.team).id;
    return fv.team_seen(p_session, p_student, p_work);
end;
$$;

create function student_submit.team_leave(p_session text, p_student uuid, p_work uuid, p_address text) returns jsonb
language sql security definer set search_path = '' as $$ select fv.team_out(p_session, p_student, p_work, p_student) $$;

create function student_submit.team_remove(p_session text, p_student uuid, p_work uuid, p_who uuid, p_address text) returns jsonb
language sql security definer set search_path = '' as $$
    -- Taking oneself out is to leave.
    select fv.team_out(p_session, p_student, p_work, nullif(p_who, p_student))
$$;

grant execute on function student_submit.team(text, uuid, uuid, text), student_submit.team_start(text, uuid, uuid, text),
    student_submit.team_join(text, uuid, uuid, text, text), student_submit.team_leave(text, uuid, uuid, text),
    student_submit.team_remove(text, uuid, uuid, uuid, text) to fv_student_submit;
