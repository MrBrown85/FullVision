-- Which students have seen each of these bulletins, when, and the reaction each left. It doesn't come with the class: one
-- class's grows by a row for every student and bulletin.
create function public.bulletin_readers(p_class uuid, p_bulletins uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
    if not fv.may(p_class, 'view') then raise exception 'not your class' using errcode = '42501'; end if;
    return (select coalesce(jsonb_object_agg(b.bulletin_id, b.readers), '{}')
              from (select r.bulletin_id, jsonb_object_agg(r.student_id, jsonb_build_object(
                               'seenAt', r.seen_at, 'reaction', r.reaction)) as readers
                      from fv.bulletin_reader r
                     where r.class_id = p_class and r.bulletin_id = any (p_bulletins) group by r.bulletin_id) b);
end;
$$;
revoke all on function public.bulletin_readers(uuid, uuid[]) from public, anon;
grant execute on function public.bulletin_readers(uuid, uuid[]) to authenticated;
