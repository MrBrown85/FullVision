-- Undoes 003-closing-an-account.sql: the six functions as they were. Run only on Colin's yes. Safe to run twice.
-- Changes no row. Cards of a closed account open again until its classes go, and sign-ins stay. A sign-in already deleted does not come back.
begin;
set local lock_timeout = '5s';
do $guard$ declare _f record; begin
    for _f in select * from (values
             ('fv.card_why(uuid)', '46a9780fc152bb6ab267ac357693dd3a', '48480de8e92d6cae1e2f837a389df42a'),
             ('fv.clear_out()', '969b3f11a2afe00bf57e169f51c3c1bb', '0ebe90eacab4ce72dfad82e441e8c03e'),
             ('fv.account_is_over(uuid)', 'cb86fae405b26c1c69430d7d2b098804', '2a406fffea0463558a582670ebc9623c'),
             ('public.bootstrap_teacher(text, text)', '217e6c0a73625c8b4ee430b5f6fbf2e8', 'd3a7ab042464a60e7a64140ca5789629'),
             ('public.soft_delete_teacher()', '77de301ccee7dbb8a623ec993a456bf3', '5737841cf31b156b2ddbf8b19f3295ef'),
             ('public.restore_teacher()', '88c2b16b0f10aa0e98a71543d74131ac', 'c5f9d26a4eea39685debb9ad8091f1f6')) x (name, before, after) loop
        if not exists (select 1 from pg_proc p where p.oid = to_regprocedure(_f.name) and md5(p.prosrc) in (_f.before, _f.after)) then
            raise exception '% is not the one expected, so nothing changed', _f.name; end if;
    end loop;
end $guard$;

create or replace function fv.card_why(p_card uuid) returns text
language sql stable set search_path = '' as $$
    select case
               when k.stopped_at is not null then 'stopped'
               when c.gone_at is not null or s.gone_at is not null then 'not found'
               when not c.student_page or s.page_paused then 'closed'
               when (now() at time zone fv.zone(c.time_zone))::date > coalesce(c.cards_work_until, k.works_until) then 'expired'
               when k.locked_at is not null then 'locked' end
      from fv.card k join fv.student s on s.id = k.student_id join fv.class c on c.id = k.class_id
     where k.id = p_card
$$;

create or replace procedure fv.clear_out()
language plpgsql as $$
declare
    _c     record;
    _wrong text;
begin
    -- While today's database is there, an account is closed and kept after all on that side (README.md, "Accounts").
    if to_regclass('public.teacher') is not null then
        update fv.teacher n set gone_at = t.deleted_at from public.teacher t where t.id = n.id and t.deleted_at is distinct from n.gone_at;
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
    delete from fv.teacher t where fv.account_is_over(t.id)
       and not exists (select 1 from fv.class_adult a where a.teacher_id = t.id and a.role = 'owner');
    commit;
    if _wrong is not null then raise exception 'not cleared out: %', _wrong; end if;
end;
$$;

create or replace function fv.account_is_over(p_teacher uuid) returns boolean
language plpgsql stable set search_path = '' as $$
begin
    if to_regclass('public.teacher') is not null then
        if exists (select 1 from public.teacher where id = p_teacher) then return false; end if;
    end if;
    return coalesce((select gone_at < now() - interval '30 days' from fv.teacher where id = p_teacher), false);
end;
$$;

-- Its comment has a line drawn with a character that is not plain text: ~ here, made by chr().
do $undo$ begin execute replace($f$CREATE OR REPLACE FUNCTION public.bootstrap_teacher(p_email text, p_display_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _uid        uuid := (select auth.uid());
    _email      text := coalesce(nullif(btrim(coalesce((select auth.jwt()) ->> 'email', '')), ''), p_email);
    _teacher    teacher%rowtype;
    _prefs      teacher_preference%rowtype;
begin
    if _uid is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    -- Load existing teacher (including soft-deleted, within grace window).
    select * into _teacher from teacher where id = _uid;

    if not found then
        -- ~~ First verified sign-in ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
        -- A teacher row left by a deleted sign-in account may still hold
        -- this email; free it first (20261108_teacher_outlives_sign_in).
        perform _fv_release_orphan_teacher_email();

        -- Another tab may be making this same row right now; whichever
        -- commits second does nothing and reads the first one's row.
        insert into teacher (id, email, display_name)
        values (_uid, _email, p_display_name)
        on conflict (id) do nothing;

        select * into _teacher from teacher where id = _uid;
    end if;

    -- Also covers a partial bootstrap from an earlier failed transaction.
    insert into teacher_preference (teacher_id)
    values (_uid)
    on conflict (teacher_id) do nothing;

    select * into _prefs from teacher_preference where teacher_id = _uid;

    return jsonb_build_object(
        'id',           _teacher.id,
        'email',        _teacher.email,
        'display_name', _teacher.display_name,
        'created_at',   _teacher.created_at,
        'deleted_at',   _teacher.deleted_at,
        'preferences',  jsonb_build_object(
            'active_course_id',   _prefs.active_course_id,
            'view_mode',          _prefs.view_mode,
            'mobile_view_mode',   _prefs.mobile_view_mode,
            'mobile_sort_mode',   _prefs.mobile_sort_mode,
            'card_widget_config', _prefs.card_widget_config,
            'dashboard_prefs',    _prefs.dashboard_prefs
        )
    );
end;
$function$$f$, '~', chr(9472)); end $undo$;

CREATE OR REPLACE FUNCTION public.soft_delete_teacher()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _uid uuid := (select auth.uid());
begin
    if _uid is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    update teacher
       set deleted_at = now()
     where id = _uid;

    if not found then
        raise exception 'teacher not found' using errcode = 'P0002';
    end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.restore_teacher()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _uid uuid := (select auth.uid());
begin
    if _uid is null then
        raise exception 'not authenticated' using errcode = 'PT401';
    end if;

    update teacher
       set deleted_at = null
     where id = _uid
       and deleted_at is not null;

    if not found then
        raise exception 'no pending deletion found for this teacher' using errcode = 'P0002';
    end if;
end;
$function$;

revoke all on function public.bootstrap_teacher(text, text), public.soft_delete_teacher(), public.restore_teacher() from public, anon;
grant execute on function public.bootstrap_teacher(text, text), public.soft_delete_teacher(), public.restore_teacher() to authenticated, service_role;
commit;
