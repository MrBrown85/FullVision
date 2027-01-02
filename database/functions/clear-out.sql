-- What is deleted for good, and when: what privacy.html promises under "How long it is kept". The clock runs it each night:
-- `call fv.clear_out()`. Each class is done and kept before the next is begun, so a save never waits for more than its own.
-- A class with trouble stops no other; at the end the run fails, so the clock's own record says there was some.
-- A procedure that keeps as it goes can have no search_path of its own, so every name here says its schema.
create procedure fv.clear_out()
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

-- Closed 30 days ago, and an hour: it can be kept for 30 days to the moment (stays/010-account.sql, restore_teacher), so by the time
-- anything goes nobody can be keeping it, and none of it goes alone. While today's database is there, only once the account has gone from it, which its own nightly job does half an
-- hour before this one: until then its teacher can still say Keep My Account there, and nothing of theirs may have gone.
create function fv.account_is_over(p_teacher uuid) returns boolean
language plpgsql stable set search_path = '' as $$
begin
    if to_regclass('public.teacher') is not null then
        if exists (select 1 from public.teacher where id = p_teacher) then return false; end if;
    end if;
    return coalesce((select gone_at < now() - interval '30 days 1 hour' from fv.teacher where id = p_teacher), false);
end;
$$;

-- Deleted 30 days ago, or its owner's account was. One whose owner is no longer there at all is nobody's.
create function fv.class_is_over(p_class uuid) returns boolean
language sql stable set search_path = '' as $$
    select coalesce(c.gone_at < now() - interval '30 days', false)
        or not exists (select 1 from fv.class_adult a join fv.teacher t on t.id = a.teacher_id
                        where a.class_id = c.id and a.role = 'owner' and not fv.account_is_over(t.id))
      from fv.class c where c.id = p_class
$$;

-- A class for good, and every student who is in no other.
create function fv.class_forget(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _people uuid[];
begin
    perform 1 from fv.class_log where class_id = p_class for update;
    perform 1 from fv.class where id = p_class for update;
    -- Put back while this waited.
    if not fv.class_is_over(p_class) then return; end if;
    _people := array(select person_id from fv.student where class_id = p_class);
    -- A row can't go while another is said to be copied from it, whichever goes first.
    update fv.checkbox set copy_of = null where class_id = p_class and copy_of is not null;
    update fv.criterion set copy_of = null where class_id = p_class and copy_of is not null;
    delete from fv.class where id = p_class;
    delete from fv.person p where p.id = any (_people) and not exists (select 1 from fv.student s where s.person_id = p.id);
end;
$$;

-- What is due in a class that stays.
create function fv.class_clear(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _thing text;
    _some  uuid[];
    _gone  uuid[];
    _tells boolean;
begin
    perform 1 from fv.class_log where class_id = p_class for update;
    perform fv.sends_expired(p_class);
    delete from fv.take t where t.class_id = p_class and not exists (select 1 from fv.takes_of(t.student_id) k where k.id = t.id);

    -- Deleted work and rubrics have 30 days in Recently Deleted.
    _gone := fv.work_forget(p_class, array(select id from fv.assessment where class_id = p_class and gone_at < now() - interval '30 days'));
    _gone := _gone || fv.rubrics_forget(p_class, array(
        select r.id from fv.rubric r where r.class_id = p_class and r.gone_at < now() - interval '30 days' and not fv.rubric_is_needed(r.id)
           and not exists (select 1 from fv.assessment a where a.rubric_id = r.id)));
    -- Anything else a teacher or a student takes out can be put back only by Undo, which has a day.
    foreach _thing in array array['bulletin', 'form', 'handin', 'file', 'markup', 'observation', 'followup', 'recording_part'] loop
        execute format('with gone as (delete from fv.%I where class_id = $1 and gone_at < now() - interval ''1 day'' %s returning id)
                        select coalesce(array_agg(id), ''{}'') from gone', _thing,
                       -- A student has it still, until the next Return.
                       case when _thing = 'markup' then 'and given is null' end) into _some using p_class;
        _gone := _gone || _some;
    end loop;
    _tells := fv.photos_clear(p_class);
    perform fv.history_clear(p_class);
    if _gone <> '{}' or _tells then perform fv.gone_tell(p_class, _gone); end if;
end;
$$;

-- Work for good, with every mark on it, what was handed in, and what was noticed about it. Answers with what went.
create function fv.work_forget(p_class uuid, p_work uuid[]) returns uuid[]
language plpgsql set search_path = '' as $$
declare
    _gone uuid[];
begin
    with gone as (delete from fv.observation where class_id = p_class and assessment_id = any (p_work) returning id)
    select coalesce(array_agg(id), '{}') into _gone from gone;
    delete from fv.assessment where class_id = p_class and id = any (p_work);
    delete from fv.mark_line where class_id = p_class and assessment_id = any (p_work);
    return p_work || _gone;
end;
$$;

-- A rubric for good, with every mark on its rows. Answers with what went.
create function fv.rubrics_forget(p_class uuid, p_rubrics uuid[]) returns uuid[]
language plpgsql set search_path = '' as $$
declare
    _rows uuid[] := array(select id from fv.criterion where class_id = p_class and rubric_id = any (p_rubrics));
begin
    delete from fv.rubric where class_id = p_class and id = any (p_rubrics);
    delete from fv.mark_line where class_id = p_class and criterion_id = any (_rows);
    return p_rubrics || _rows;
end;
$$;

-- Deleted work is on it, and would come back without it; or a copy's marks are kept under its rows.
create function fv.rubric_is_needed(p_rubric uuid) returns boolean
language sql stable set search_path = '' as $$
    select exists (select 1 from fv.assessment a where a.rubric_id = p_rubric and a.gone_at is not null)
        or exists (select 1 from fv.criterion c join fv.criterion o on o.id = c.copy_of
                    where o.rubric_id = p_rubric and c.rubric_id <> p_rubric)
$$;

-- Delete Forever, on work or a rubric in Recently Deleted. There is no Undo. Answers what was passed over, and why.
create function fv.thing_forget(p_change fv.change, p_thing text, p_id uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _was jsonb := fv.thing_row(p_change.class_id, p_thing, p_id);
    _why text  := case when _was is null then 'gone' when _was->>'gone_at' is null then 'not deleted'
                       when p_thing = 'rubric' and fv.rubric_is_needed(p_id) then 'needed' end;
begin
    if _why is not null then return jsonb_build_array(jsonb_build_object('thing', p_thing, 'id', p_id, 'part', 'forever', 'why', _why)); end if;
    perform fv.gone_tell(p_change.class_id, case when p_thing = 'rubric' then fv.rubrics_forget(p_change.class_id, array[p_id])
                                                 else fv.work_forget(p_change.class_id, array[p_id]) end);
    return '[]';
end;
$$;

-- After something went for good: the history of it, and what was kept of changes that named it. Nothing is left to tell a
-- device of, so every device takes the class again.
create function fv.gone_tell(p_class uuid, p_gone uuid[]) returns void
language plpgsql set search_path = '' as $$
begin
    if p_gone <> '{}' then
        perform fv.lines_forget(p_class);
        update fv.change set kept_body = null
         where class_id = p_class and exists (select 1 from unnest(p_gone) i where strpos(kept_body::text, i::text) > 0);
    end if;
    update fv.class_log set number = number + 1, whole_after = number + 1 where class_id = p_class;
end;
$$;

-- What students handed in, once the class is a year unopened. The rows stay, with the marks and comments on them.
create function fv.photos_clear(p_class uuid) returns boolean
language plpgsql set search_path = '' as $$
declare
    _files uuid[];
begin
    if (select opened_at >= now() - interval '1 year' from fv.class where id = p_class) then return false; end if;
    with cleared as (
        update fv.file set cleared_at = now(), arrived_at = null
         where class_id = p_class and handin_id is not null and cleared_at is null returning coalesce(stored_as, id) as id)
    select coalesce(array_agg(distinct id), '{}') into _files from cleared;
    delete from fv.recording_part where class_id = p_class;
    delete from fv.take where class_id = p_class;
    insert into fv.file_to_remove (file_id, class_id)
    select f, p_class from unnest(_files) f where not fv.file_is_used(f) on conflict do nothing;
    return _files <> '{}';
end;
$$;

-- The history of whatever is no longer there.
create function fv.lines_forget(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _thing text;
begin
    for _thing in select distinct thing from fv.field_line where class_id = p_class loop
        execute format('delete from fv.field_line l where l.class_id = $1 and l.thing = $2
                           and not exists (select 1 from fv.%I t where t.id = l.id)', _thing) using p_class, _thing;
    end loop;
end;
$$;

-- What something was is history from when it changed, and that is kept 2 years. So a line goes 2 years after another took
-- its place: what stands never does, and what Undo would go back to is still there.
create function fv.history_clear(p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    delete from fv.mark_line l using fv.mark_line n join fv.change c on c.id = n.change_id and not c.is_withdrawn
     where l.class_id = p_class and n.student_id = l.student_id and n.assessment_id = l.assessment_id
       and n.made_at < now() - interval '2 years' and (n.made_at, n.change_id) > (l.made_at, l.change_id)
       and (n.part in ('cleared', 'cleared_all') and n.is_on and fv.mark_clears(n.part, l.part)
            or n.part = l.part and (n.criterion_id, n.competency_id, n.checkbox_id, n.period, n.try_id, n.question_id)
               is not distinct from (l.criterion_id, l.competency_id, l.checkbox_id, l.period, l.try_id, l.question_id));
    -- A Clear, once it has nothing left to cover and is not what stands.
    delete from fv.mark_line l
     where l.class_id = p_class and l.part in ('cleared', 'cleared_all') and l.made_at < now() - interval '2 years'
       and not exists (select 1 from fv.mark_line o where o.student_id = l.student_id and o.assessment_id = l.assessment_id
                          and o.made_at <= l.made_at and fv.mark_clears(l.part, o.part))
       and not exists (select 1 from fv.mark_part m where m.student_id = l.student_id and m.assessment_id = l.assessment_id
                          and m.change_id = l.change_id);
    delete from fv.field_line l using fv.field_line n join fv.change c on c.id = n.change_id and not c.is_withdrawn
     where l.class_id = p_class and n.thing = l.thing and n.id = l.id and n.field = l.field
       and n.made_at < now() - interval '2 years'
       and (n.made_at > l.made_at or n.made_at = l.made_at and n.change_id > l.change_id);
    delete from fv.change c
     where c.class_id = p_class and greatest(c.made_at, c.landed_at) < now() - interval '2 years'
       and (c.is_withdrawn or not exists (select 1 from fv.mark_line l where l.change_id = c.id)
                              and not exists (select 1 from fv.field_line l where l.change_id = c.id));
end;
$$;
