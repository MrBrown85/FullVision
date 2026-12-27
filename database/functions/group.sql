-- Groups, the teacher's and those students made.
create type fv.grouped as (team uuid, members uuid[], is_together boolean);

-- ended: everyone has left. asking: it waits for the teacher.
create function fv.team_state(p fv.team) returns text
language sql stable set search_path = '' as $$
    select case when not exists (select 1 from jsonb_array_elements(p.members) m where m->>'left' is null) then 'ended'
                when (p.answer->>'of')::timestamptz = p.asked_at then p.answer->>'said'
                when p.needs_ok then 'asking' else 'ok' end
$$;

-- The last team each student joined on a piece of work, whether or not they are still in it.
create function fv.team_places(p_assessment uuid) returns table (team fv.team, student uuid, has_left boolean, joined timestamptz)
language sql stable set search_path = '' as $$
    select distinct on (m->>'student') t, (m->>'student')::uuid, m->>'left' is not null, (m->>'joined')::timestamptz
      from fv.team t, jsonb_array_elements(t.members) m
     where t.assessment_id = p_assessment and t.gone_at is null order by m->>'student', (m->>'joined')::timestamptz desc
$$;

-- Those in a team that stands, in the order they joined. One who was withdrawn counts for nothing.
create function fv.teams_standing(p_assessment uuid) returns setof fv.grouped
language sql stable set search_path = '' as $$
    select (p.team).id, array_agg(p.student order by p.joined), true
      from fv.team_places(p_assessment) p join fv.student s on s.id = p.student and s.gone_at is null
     where not p.has_left and fv.team_state(p.team) in ('asking', 'ok') group by (p.team).id, (p.team).created_at
     order by (p.team).created_at, (p.team).id
$$;

-- The groups on a piece of work: the teacher's, less anyone now in a team of two or more, and then those teams, who always
-- hand in together.
create function fv.groups_on(p fv.assessment) returns setof fv.grouped
language sql stable set search_path = '' as $$
    with teams as (select * from fv.teams_standing(p.id) t where cardinality(t.members) > 1)
    select null::uuid, g.members, p.group_work = 'group'
      from jsonb_array_elements(case when p.way <> 'alone' then p.groups end) with ordinality x (list, n),
           lateral (select array_agg(s.id order by k) as members
                      from jsonb_array_elements_text(x.list) with ordinality m (id, k)
                      join fv.student s on s.id::text = m.id and s.class_id = p.class_id and s.gone_at is null
                     where not exists (select 1 from teams t where s.id = any (t.members))) g
     where g.members is not null
    union all
    select * from teams
$$;
