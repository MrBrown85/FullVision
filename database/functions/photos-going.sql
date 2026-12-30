-- The classes whose files from students go before long (functions/clear-out.sql, fv.photos_clear), for their owner to be told
-- while opening the class still keeps them. Each with the moment after which the next night takes them, and how many there
-- are. Named from 300 days, so a page left open for weeks has them in time; the app says so in the last 30.
create function public.photos_going() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
    return (select coalesce(jsonb_agg(jsonb_build_object('class', c.id, 'goAfter', c.opened_at + interval '1 year', 'files', f.files)), '[]')
              from fv.class_adult a
              join fv.class c on c.id = a.class_id
             cross join lateral (select count(*) as files from fv.file f
                                  where f.class_id = c.id and f.handin_id is not null and f.gone_at is null
                                    and f.arrived_at is not null and f.cleared_at is null) f
             where a.teacher_id = (select auth.uid()) and a.role = 'owner'
               and c.gone_at is null and c.opened_at < now() - interval '300 days' and f.files > 0);
end;
$$;
revoke all on function public.photos_going() from public, anon;
grant execute on function public.photos_going() to authenticated;
