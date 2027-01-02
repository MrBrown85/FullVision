-- When an account goes for good, FullVision gives up its Apple sign-in, so Apple no longer lists FullVision for them. Ran on live Jan 2 2027.
-- Safe to run twice. Undo: 004-giving-up-apple-undo.sql. IT DELETES DATA, later and by itself: it needs Colin's review.
-- What it does:
--   two new tables       fv.apple_sign_in: what Apple gives when a teacher signs in with it. fv.apple_to_end: what is still to be given back,
--                        with nothing to say whose it was. Nobody signed in can read either
--   three new functions  student_new.apple_keep, apple_batch, apple_done: for the server function apple-sign-in, and it alone
--   three more           fv.is_bare_apple, fv.apple_let_go, fv.apple_call: for the night job and the new hourly one
--   one new job          fv-apple, each hour: does nothing unless there is something to tell Apple
--   fv.clear_out         the nightly job, changed in three ways. An Apple sign-in with no account goes a day after it was last used. What Apple
--                        gave is moved to the list when its account goes. And an account whose sign-in is gone, but which the old tables
--                        still had open, now has its 30 days: before, they began again each night and it never went
-- Existing data: running it changes no row. Part 1 counts who it would reach. From then on, each night, a sign-in is deleted for good when its
-- only way in is Apple, no account was ever made with it, and it was last used over a day ago. That can't be undone; signing in with Apple
-- again makes a new one. Never one with an account, an email or Google (database/tests/apple.test.mjs, database/move/tests/account.test.mjs).
-- LOCKS: none that a teacher or student waits for. If something can't be had in 5 seconds it stops, and nothing has changed: run it again.
-- The server function can be put live before or after: until both are, what Apple gives isn't kept, and signing in works all the same.

-- ===== PART 1. LOOK ONLY. Changes nothing (the transaction may only read). =====
begin;
set transaction read only;
select 'fv.clear_out()' as what, 'before' as should,
       case md5(p.prosrc) when '0ebe90eacab4ce72dfad82e441e8c03e' then 'before' when '498065c733f311109e5031c64ce9d1f2' then 'after' else 'ANOTHER: do not run part 2' end as found
  from pg_proc p where p.oid = to_regprocedure('fv.clear_out()')
union all select 'sign-ins by Apple alone with no account: those last used over a day ago go the first night', 'LOOK', count(*)::text
  from auth.users u where exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'apple')
   and not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider <> 'apple')
   and not exists (select 1 from fv.teacher t where t.id = u.id) and not exists (select 1 from public.teacher t where t.id = u.id)
union all select 'accounts with no sign-in that the old tables have open: their 30 days begin the first night', 'LOOK', count(*)::text
  from public.teacher t where t.deleted_at is null and not exists (select 1 from auth.users u where u.id = t.id)
union all select 'the Vault has the address and secret the hourly job uses', '2', count(*)::text from vault.decrypted_secrets s
 where s.name = 'fv_photo_sweep_url' and strpos(s.decrypted_secret, '/student-submit') > 0 or s.name = 'fv_photo_sweep_secret' and s.decrypted_secret <> ''
union all select 'the night job can read how each person signs in', 'true', has_table_privilege('postgres', 'auth.identities', 'SELECT')::text;
commit;

-- ===== PART 2. CHANGE IT. Changes no row. =====
begin;
set local lock_timeout = '5s';
do $guard$ begin
    if not exists (select 1 from pg_proc p where p.oid = to_regprocedure('fv.clear_out()') and md5(p.prosrc) in ('0ebe90eacab4ce72dfad82e441e8c03e', '498065c733f311109e5031c64ce9d1f2')) then
        raise exception 'fv.clear_out is not the one expected, so nothing changed'; end if;
end $guard$;

-- What Apple asks for when a teacher who used Sign in with Apple goes: the token it gave as they signed in. It opens nothing by
-- itself: Apple takes it only with our key, which the database never has (supabase/functions/apple-sign-in).
create table if not exists fv.apple_sign_in (
    teacher_id uuid        not null,  -- their sign-in's id. No key to it, as in fv.teacher
    client     text        not null check (client in ('ca.fullvision.web', 'ca.fullvision.teacher')),  -- where they signed in: the site or the app
    token      text        not null check (length(token) between 1 and 4096),
    kept_at    timestamptz not null default now(),
    primary key (teacher_id, client)
);

-- The ones still to give back to Apple. Whose each was is gone with the account.
create table if not exists fv.apple_to_end (
    number   bigint      primary key generated always as identity,
    client   text        not null,
    token    text        not null,
    asked_at timestamptz not null default now()
);

-- Giving up an Apple sign-in, so Apple no longer lists FullVision for someone whose account has gone. Only the server of these
-- can ask Apple (supabase/functions/apple-sign-in): it keeps what Apple gave, asks what is to end, and says what Apple took.

-- The newest from each place is the one kept.
create or replace function student_new.apple_keep(p_teacher uuid, p_client text, p_token text) returns void
language sql security definer set search_path = '' as $$
    insert into fv.apple_sign_in as a (teacher_id, client, token)
    select u.id, p_client, p_token from auth.users u where u.id = p_teacher
        on conflict (teacher_id, client) do update set token = excluded.token, kept_at = now()
$$;

-- What Apple hasn't taken in 30 days it won't, and it is let go.
create or replace function student_new.apple_batch(p_most integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
    delete from fv.apple_to_end where asked_at < now() - interval '30 days';
    return (select coalesce(jsonb_agg(jsonb_build_object('number', e.number, 'client', e.client, 'token', e.token) order by e.number), '[]')
              from (select * from fv.apple_to_end order by number limit greatest(p_most, 0)) e);
end;
$$;

create or replace function student_new.apple_done(p_numbers bigint[]) returns void
language sql security definer set search_path = '' as $$
    delete from fv.apple_to_end where number = any (p_numbers)
$$;
grant execute on function student_new.apple_keep(uuid, text, text), student_new.apple_batch(integer), student_new.apple_done(bigint[])
    to fv_teacher_cards;

-- Someone who came by Apple, was asked whether to make an account, and didn't: a sign-in and nothing more, a day on.
create or replace function fv.is_bare_apple(p_person uuid) returns boolean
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
create or replace function fv.apple_let_go() returns void
language sql set search_path = '' as $$
    with gone as (
        delete from fv.apple_sign_in a
         where not exists (select 1 from fv.teacher t where t.id = a.teacher_id)
           and not exists (select 1 from auth.users u where u.id = a.teacher_id) returning client, token)
    insert into fv.apple_to_end (client, token) select client, token from gone
$$;

-- The clock runs this each hour: with something to tell Apple, it calls that server, with the address and the secret of fv.removal_call.
create or replace function fv.apple_call() returns bigint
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

create or replace procedure fv.clear_out()
language plpgsql as $$
declare
    _c     record;
    _t     record;
    _wrong text;
begin
    -- While today's database is there, an account is closed and kept after all on that side (README.md, "Accounts").
    if to_regclass('public.teacher') is not null then
        -- Its sign-in gone and nothing closed there: it would be opened here again each night, and never go.
        update public.teacher t set deleted_at = now() where t.deleted_at is null and not exists (select 1 from auth.users u where u.id = t.id);
        update fv.teacher n set gone_at = t.deleted_at from public.teacher t where t.id = n.id and t.deleted_at is distinct from n.gone_at;
        -- One closed there before it was ever known here, so that its sign-in goes too.
        insert into fv.teacher (id, gone_at) select id, deleted_at from public.teacher where deleted_at is not null on conflict (id) do nothing;
    end if;
    -- One whose sign-in was deleted is closed from the night after.
    update fv.teacher t set gone_at = now() where t.gone_at is null and not exists (select 1 from auth.users u where u.id = t.id);
    commit;
    delete from fv.card_guess where at < now() - interval '1 day';
    delete from fv.card_use where at < now() - interval '1 day';
    commit;
    for _c in select id from fv.class order by id loop
        begin
            if fv.class_is_over(_c.id) then perform fv.class_forget(_c.id);
            else perform fv.class_clear(_c.id); end if;
        exception when others then
            _wrong := concat_ws(', ', _wrong, _c.id || ' ' || sqlstate);
        end;
        commit;
    end loop;
    -- Then the account, and with it the sign-in: the email, the name and the password. One kept after all meanwhile stays.
    for _t in select id from fv.teacher t where fv.account_is_over(t.id)
                 and not exists (select 1 from fv.class_adult a where a.teacher_id = t.id and a.role = 'owner') order by id loop
        begin
            delete from fv.teacher where id = _t.id and gone_at < now() - interval '30 days 1 hour';
            if found then delete from auth.users where id = _t.id; end if;
        exception when others then
            _wrong := concat_ws(', ', _wrong, _t.id || ' ' || sqlstate);
        end;
        commit;
    end loop;
    for _t in select u.id from auth.users u where fv.is_bare_apple(u.id) order by u.id loop
        begin
            delete from auth.users where id = _t.id and fv.is_bare_apple(id);
        exception when others then
            _wrong := concat_ws(', ', _wrong, _t.id || ' ' || sqlstate);
        end;
        commit;
    end loop;
    perform fv.apple_let_go();
    commit;
    if _wrong is not null then raise exception 'not cleared out: %', _wrong; end if;
end;
$$;

select cron.schedule('fv-apple', '23 * * * *', 'select fv.apple_call()');
commit;
-- Then run part 1 again: its first line says 'after'.
