-- Undoes 004-giving-up-apple.sql: the night job as it was, and the rest gone. Run only on Colin's yes. Safe to run twice.
-- IT DELETES what Apple gave for each teacher who signed in with it since. Nobody's sign-in or account is touched, but Apple goes on listing
-- FullVision for those whose accounts go later, until they take it off themselves. Sign-ins already deleted do not come back.
begin;
set local lock_timeout = '5s';
do $guard$ begin
    if not exists (select 1 from pg_proc p where p.oid = to_regprocedure('fv.clear_out()') and md5(p.prosrc) in ('0ebe90eacab4ce72dfad82e441e8c03e', '498065c733f311109e5031c64ce9d1f2')) then
        raise exception 'fv.clear_out is not the one expected, so nothing changed'; end if;
end $guard$;

create or replace procedure fv.clear_out()
language plpgsql as $$
declare
    _c     record;
    _t     record;
    _wrong text;
begin
    -- While today's database is there, an account is closed and kept after all on that side (README.md, "Accounts").
    if to_regclass('public.teacher') is not null then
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
    if _wrong is not null then raise exception 'not cleared out: %', _wrong; end if;
end;
$$;

do $job$ begin perform cron.unschedule(jobname) from cron.job where jobname = 'fv-apple'; end $job$;
drop function if exists fv.apple_call(), fv.apple_let_go(), fv.is_bare_apple(uuid),
    student_new.apple_keep(uuid, text, text), student_new.apple_batch(integer), student_new.apple_done(bigint[]);
drop table if exists fv.apple_sign_in, fv.apple_to_end;
commit;
