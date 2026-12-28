-- Taking files out of storage. Only the page's server can (supabase/functions/student-submit/send-routes.ts): it asks what is to go, takes it
-- away, and says so, and is believed only of what storage no longer has.

-- Whether anything still opens it. A row whose photo was taken away after a year doesn't.
create function fv.file_is_used(p_file uuid) returns boolean
language sql stable set search_path = '' as $$
    select exists (select 1 from fv.file where (id = p_file or stored_as = p_file) and cleared_at is null)
        or exists (select 1 from fv.recording_part where coalesce(plays, id) = p_file)
$$;

-- What is in storage for each file on the list that nothing uses.
create function fv.stored_to_remove() returns table (number bigint, bucket text, path text)
language sql stable set search_path = '' as $$
    select q.number, o.bucket_id, o.name from fv.file_to_remove q
      join storage.objects o on o.bucket_id = 'work'
       and o.name in (q.class_id || '/' || q.file_id, q.class_id || '/' || q.file_id || '-small')
     where q.folder is null and not fv.file_is_used(q.file_id)
    union all
    select q.number, o.bucket_id, o.name from fv.file_to_remove q
      join storage.objects o on o.bucket_id = 'student-takes' and starts_with(o.name, q.folder)
     where q.folder is not null
$$;

create function student_submit.removal_batch(p_most integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _items jsonb;
    _count bigint;
begin
    -- Off the list once no link given out before can put it back: two hours. A take's stays 30 days, so a device that
    -- still has some of it can't begin it again (functions/student-take.sql).
    delete from fv.file_to_remove q
     where fv.file_is_used(q.file_id) and q.folder is null
        or q.asked_at < now() - case when q.folder is null then interval '3 hours' else interval '30 days' end
           and not exists (select 1 from fv.stored_to_remove() s where s.number = q.number);
    select count(*) into _count from fv.stored_to_remove();
    select coalesce(jsonb_agg(jsonb_build_object('id', s.number, 'bucket', s.bucket, 'path', s.path)), '[]') into _items
      from (select * from fv.stored_to_remove() order by number, path limit greatest(p_most, 0)) s;
    return jsonb_build_object('ok', true, 'items', _items, 'left', _count - jsonb_array_length(_items));
end;
$$;

create function student_submit.removal_done(p_ids bigint[]) returns jsonb
language sql stable security definer set search_path = '' as $$
    select jsonb_build_object('ok', true, 'gone', count(*) filter (where not x.is_there), 'still_there', count(*) filter (where x.is_there))
      from (select i in (select s.number from fv.stored_to_remove() s) as is_there from (select distinct unnest(p_ids) as i) d) x
$$;
grant execute on function student_submit.removal_batch(integer), student_submit.removal_done(bigint[]) to fv_student_submit;

-- The clock runs this every ten minutes: with something to take away, it calls the page's server, as today's
-- public.photo_removal_call does, with the same two secrets from the Vault.
create function fv.removal_call() returns bigint
language plpgsql set search_path = '' as $$
declare
    _url    text;
    _secret text;
begin
    if not exists (select 1 from fv.stored_to_remove()) then return null; end if;
    select s.decrypted_secret into _url from vault.decrypted_secrets s where s.name = 'fv_photo_sweep_url';
    select s.decrypted_secret into _secret from vault.decrypted_secrets s where s.name = 'fv_photo_sweep_secret';
    if _url is null or _secret is null then raise exception 'the Vault has no address or no secret for the page''s server'; end if;
    return net.http_post(url := _url, body := jsonb_build_object('route', 'scheduled-sweep', 'secret', _secret),
                         params := '{}'::jsonb, headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 10000);
end;
$$;
