-- The pages of these, by their ids. They are too big to come with the class, so a copy's are asked for when it is opened.
create function public.printed_pages(p_class uuid, p_printed uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
    if not fv.may(p_class, 'view') then raise exception 'not your class' using errcode = '42501'; end if;
    return (select coalesce(jsonb_object_agg(p.id, p.pages), '{}') from fv.printed p
             where p.class_id = p_class and p.id = any (p_printed) and p.pages is not null);
end;
$$;
revoke all on function public.printed_pages(uuid, uuid[]) from public, anon;
grant execute on function public.printed_pages(uuid, uuid[]) to authenticated;
