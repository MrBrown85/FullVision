-- Who a student hands a piece in with, themselves too, when a group hands in together; else only them.
create function fv.mates(p_student uuid, p fv.assessment) returns uuid[]
language sql stable set search_path = '' as $$
    select coalesce((select array(select unnest(g.members) order by 1) from fv.groups_on(p) g
                      where g.is_together and p_student = any (g.members) limit 1), array[p_student])
$$;

create function fv.is_grouped(p_student uuid, p fv.assessment) returns boolean
language sql stable set search_path = '' as $$
    select exists (select 1 from fv.groups_on(p) g where g.is_together and p_student = any (g.members))
$$;

-- The mates whose marked work a student sees: not one who is Missing or Excused, whose work isn't the group's.
create function fv.seen_mates(p_student uuid, p fv.assessment) returns uuid[]
language sql stable set search_path = '' as $$
    select array_agg(m) from unnest(fv.mates(p_student, p)) m where m = p_student or not fv.is_withheld(m, p.id)
$$;
