-- Asked at every sign-in: a new teacher's row, their name, and the place that holds what is their own
-- (tables/077-teacher-own.sql).
create function public.me(p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
    _me uuid := (select auth.uid());
begin
    if _me is null then raise exception 'not signed in' using errcode = '42501'; end if;
    insert into fv.teacher as t (id, name) values (_me, coalesce(p_name, ''))
        on conflict (id) do update set name = excluded.name where excluded.name not in ('', t.name);
    insert into fv.class (id, name) values (_me, 'Mine') on conflict do nothing;
    if found then insert into fv.class_adult (class_id, teacher_id, role) values (_me, _me, 'owner'); end if;
end;
$$;
revoke all on function public.me(text) from public, anon;
grant execute on function public.me(text) to authenticated;

-- How many observations began with each of a teacher's own starters, in all their classes.
create function public.starter_uses() returns jsonb
language sql stable security definer set search_path = '' as $$
    select coalesce(jsonb_object_agg(u.starter, u.uses), '{}')
      from (select o.starter, count(*) as uses from fv.observation o
              join fv.class_adult a on a.class_id = o.class_id and a.teacher_id = (select auth.uid())
              join fv.starter s on s.id = o.starter and s.class_id = a.teacher_id
             where o.gone_at is null group by o.starter) u
$$;
revoke all on function public.starter_uses() from public, anon;
grant execute on function public.starter_uses() to authenticated;
