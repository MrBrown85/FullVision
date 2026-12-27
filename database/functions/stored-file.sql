-- After a change that put files in: raises when a hand-in has more pages than it can, or the class more than it may keep.
create function fv.files_fit(p_change fv.change) returns void
language plpgsql stable set search_path = '' as $$
begin
    if not exists (select 1 from fv.file where class_id = p_change.class_id and number = p_change.number) then
        return;
    end if;
    if exists (select 1 from fv.file f where f.class_id = p_change.class_id and f.kind = 'page' and f.gone_at is null
                  and f.handin_id in (select t.handin_id from fv.file t
                                       where t.class_id = p_change.class_id and t.number = p_change.number)
                group by f.handin_id having count(*) > 30) then
        raise exception 'too many pages' using errcode = 'FV001';
    end if;
    if (select count(*) > 10000 or sum(f.bytes) > 5368709120 from fv.file f
         where f.class_id = p_change.class_id and f.gone_at is null) then
        raise exception 'class full' using errcode = 'FV001';
    end if;
end;
$$;

-- The file a name in the bucket is for: <class>/<id>, or <class>/<id>-small. No row: the name is for none.
create function fv.file_named(p_name text) returns setof fv.file
language sql stable set search_path = '' as $$
    select f.* from fv.file f
     where p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}(-small)?$'
       and f.class_id::text = split_part(p_name, '/', 1) and f.id::text = left(split_part(p_name, '/', 2), 36)
$$;

-- Whether the person calling may put a file up by this name: its row is there first, and once it has come it stays as it is.
create function public.may_put_file(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (select 1 from fv.file_named(p_name) f where f.arrived_at is null and fv.may(f.class_id, 'edit'))
$$;
create function public.may_read_file(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (select 1 from fv.file_named(p_name) f where fv.may(f.class_id, 'view'))
$$;
revoke all on function public.may_put_file(text), public.may_read_file(text) from public, anon;
grant execute on function public.may_put_file(text), public.may_read_file(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit) values ('work', 'work', false, 104857600);
create policy work_put on storage.objects for insert to authenticated
    with check (bucket_id = 'work' and (select public.may_put_file(name)));
create policy work_put_again on storage.objects for update to authenticated
    using (bucket_id = 'work' and (select public.may_put_file(name)))
    with check (bucket_id = 'work' and (select public.may_put_file(name)));
create policy work_read on storage.objects for select to authenticated
    using (bucket_id = 'work' and (select public.may_read_file(name)));

-- Which of these the server has whole. Only then may a device let its own copy go.
create function public.files_arrived(p_class uuid, p_files uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _number bigint;
begin
    if not fv.may(p_class, 'edit') then raise exception 'not your class' using errcode = '42501'; end if;
    update fv.class_log set number = number + 1 where class_id = p_class returning number into _number;
    update fv.file f set arrived_at = clock_timestamp(), number = _number
     where f.class_id = p_class and f.id = any (p_files) and f.arrived_at is null
       and fv.file_is_stored(p_class || '/' || f.id, f.bytes)
       and (f.small_bytes is null or fv.file_is_stored(p_class || '/' || f.id || '-small', f.small_bytes));
    return (select coalesce(jsonb_agg(f.id), '[]') from fv.file f
             where f.class_id = p_class and f.id = any (p_files) and f.arrived_at is not null);
end;
$$;
revoke all on function public.files_arrived(uuid, uuid[]) from public, anon;
grant execute on function public.files_arrived(uuid, uuid[]) to authenticated;

create function fv.file_is_stored(p_name text, p_bytes bigint) returns boolean
language sql stable set search_path = '' as $$
    select exists (select 1 from storage.objects o
                    where o.bucket_id = 'work' and o.name = p_name and (o.metadata->>'size')::bigint = p_bytes)
$$;

-- A stored file's size and type. No row: it isn't there.
create function fv.stored_file(p_name text) returns table (size bigint, type text)
language sql stable set search_path = '' as $$
    select (o.metadata->>'size')::bigint, o.metadata->>'mimetype' from storage.objects o where o.bucket_id = 'work' and o.name = p_name
$$;
