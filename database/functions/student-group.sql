-- Who a student hands a piece in with, themselves too, when a group hands in together; else only them.
create function fv.mates(p_student uuid, p fv.assessment) returns uuid[]
language sql stable set search_path = '' as $$
    select coalesce((
        select array_agg(s.id order by s.id)
          from jsonb_array_elements(p.groups) g join fv.student s on g ? s.id::text and s.class_id = p.class_id and s.gone_at is null
         where p.group_work = 'group' and p.way <> 'alone' and g ? p_student::text), array[p_student])
$$;

create function fv.is_grouped(p_student uuid, p fv.assessment) returns boolean
language sql stable set search_path = '' as $$
    select p.group_work = 'group' and p.way <> 'alone'
       and exists (select 1 from jsonb_array_elements(p.groups) g where g ? p_student::text)
$$;

-- The mates whose marked work a student sees: not one who is Missing or Excused, whose work isn't the group's.
create function fv.seen_mates(p_student uuid, p fv.assessment) returns uuid[]
language sql stable set search_path = '' as $$
    select array_agg(m) from unnest(fv.mates(p_student, p)) m where m = p_student or not fv.is_withheld(m, p.id)
$$;
