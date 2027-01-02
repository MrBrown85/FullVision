-- Giving up an Apple sign-in, so Apple no longer lists FullVision for someone whose account has gone. Only the server of these
-- can ask Apple (supabase/functions/apple-sign-in): it keeps what Apple gave, asks what is to end, and says what Apple took.

-- The newest from each place is the one kept.
create function student_submit.apple_keep(p_teacher uuid, p_client text, p_token text) returns void
language sql security definer set search_path = '' as $$
    insert into fv.apple_sign_in as a (teacher_id, client, token)
    select u.id, p_client, p_token from auth.users u where u.id = p_teacher
        on conflict (teacher_id, client) do update set token = excluded.token, kept_at = now()
$$;

-- What Apple hasn't taken in 30 days it won't, and it is let go.
create function student_submit.apple_batch(p_most integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
    delete from fv.apple_to_end where asked_at < now() - interval '30 days';
    return (select coalesce(jsonb_agg(jsonb_build_object('number', e.number, 'client', e.client, 'token', e.token) order by e.number), '[]')
              from (select * from fv.apple_to_end order by number limit greatest(p_most, 0)) e);
end;
$$;

create function student_submit.apple_done(p_numbers bigint[]) returns void
language sql security definer set search_path = '' as $$
    delete from fv.apple_to_end where number = any (p_numbers)
$$;
grant execute on function student_submit.apple_keep(uuid, text, text), student_submit.apple_batch(integer), student_submit.apple_done(bigint[])
    to fv_teacher_cards;

-- Someone who came by Apple, was asked whether to make an account, and didn't: a sign-in and nothing more, a day on.
create function fv.is_bare_apple(p_person uuid) returns boolean
language plpgsql stable set search_path = '' as $$
begin
    if exists (select 1 from fv.teacher where id = p_person) or exists (select 1 from fv.class_adult where teacher_id = p_person) then return false; end if;
    if to_regclass('public.teacher') is not null then
        if exists (select 1 from public.teacher where id = p_person) then return false; end if;
    end if;
    return exists (select 1 from auth.users u where u.id = p_person and u.last_sign_in_at < now() - interval '1 day')
       and exists (select 1 from auth.identities i where i.user_id = p_person and i.provider = 'apple')
       and not exists (select 1 from auth.identities i where i.user_id = p_person and i.provider <> 'apple');
end;
$$;

-- Nobody is left to sign in with it, so Apple is to be told.
create function fv.apple_let_go() returns void
language sql set search_path = '' as $$
    with gone as (
        delete from fv.apple_sign_in a
         where not exists (select 1 from fv.teacher t where t.id = a.teacher_id)
           and not exists (select 1 from auth.users u where u.id = a.teacher_id) returning client, token)
    insert into fv.apple_to_end (client, token) select client, token from gone
$$;

-- The clock runs this each hour: with something to tell Apple, it calls that server, with the address and the secret of fv.removal_call.
create function fv.apple_call() returns bigint
language plpgsql set search_path = '' as $$
declare
    _url    text;
    _secret text;
begin
    if not exists (select 1 from fv.apple_to_end) then return null; end if;
    select replace(s.decrypted_secret, '/student-submit', '/apple-sign-in') into _url from vault.decrypted_secrets s where s.name = 'fv_photo_sweep_url';
    select s.decrypted_secret into _secret from vault.decrypted_secrets s where s.name = 'fv_photo_sweep_secret';
    if _secret is null or strpos(coalesce(_url, ''), '/apple-sign-in') = 0 then raise exception 'the Vault has no address or no secret for the server that tells Apple'; end if;
    return net.http_post(url := _url, body := jsonb_build_object('route', 'end', 'secret', _secret),
                         params := '{}'::jsonb, headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 30000);
end;
$$;
