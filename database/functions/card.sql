-- The day a class's course ends, for its cards: its last term's end, or with none ahead the next June 30.
create function fv.course_ends(p_class uuid) returns date
language sql stable set search_path = '' as $$
    select coalesce(
        (select max((t->>'ends')::date) from jsonb_array_elements(coalesce(c.terms, '[]')) t
         having max((t->>'ends')::date) >= d.today),
        make_date(extract(year from d.today + interval '184 days')::integer, 6, 30))
      from fv.class c, lateral (select (now() at time zone fv.zone(c.time_zone))::date as today) d
     where c.id = p_class
$$;

-- Makes a card for each student asked for, stopping the one it replaces. For the function that prints cards alone, over
-- the database's own login: it draws the codes, and sends their tags. Two for each student, in case one is taken.
--   p_items: [{ student, replaces, candidates: [{ code, password }, …] }]
-- Answers, for each: made (with which candidate), changed (the live card is not the one it was to replace), or gone.
create function fv.cards_make(p_teacher uuid, p_class uuid, p_items jsonb, p_key text) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _item     jsonb;
    _student  uuid;
    _live     uuid;
    _card     fv.card;
    _pick     integer;
    _password boolean;
    _all      jsonb := '[]';
begin
    if not exists (select 1 from fv.class_adult a where a.class_id = p_class and a.teacher_id = p_teacher
                      and a.role in ('owner', 'edit')) then
        raise exception 'not your class' using errcode = '42501';
    end if;
    insert into fv.card_key (key_id) values (p_key) on conflict (is_only) do update set key_id = excluded.key_id;
    -- In the order of their ids, so two requests never wait on each other.
    for _item in select i from jsonb_array_elements(p_items) i order by i->>'student' loop
        _student := (_item->>'student')::uuid;
        perform 1 from fv.student where id = _student and class_id = p_class and gone_at is null for update;
        if not found then
            _all := _all || jsonb_build_object('student', _student, 'is', 'gone');
            continue;
        end if;
        select id into _live from fv.card where student_id = _student and stopped_at is null;
        if _live is distinct from (_item->>'replaces')::uuid then
            _all := _all || jsonb_build_object('student', _student, 'is', 'changed');
            continue;
        end if;
        select n - 1 into strict _pick from jsonb_array_elements(_item->'candidates') with ordinality x (c, n)
         where not exists (select 1 from fv.card k where k.code_tag = c->>'code') order by n limit 1;
        -- Only a student with nothing else to be asked for gets a password.
        select p.born is null and coalesce(btrim(p.school_number), '') = '' into _password
          from fv.student s join fv.person p on p.id = s.person_id where s.id = _student;
        update fv.card set stopped_at = now() where id = _live;
        insert into fv.card (id, class_id, student_id, seq, code_tag, password_tag, key_id, works_until)
        select gen_random_uuid(), p_class, _student,
               (select coalesce(max(k.seq), 0) + 1 from fv.card k where k.student_id = _student),
               _item->'candidates'->_pick->>'code',
               case when _password then _item->'candidates'->_pick->>'password' end, p_key, fv.course_ends(p_class)
        returning * into _card;
        _all := _all || jsonb_build_object('student', _student, 'is', 'made', 'card', _card.id, 'seq', _card.seq,
                                           'candidate', _pick, 'hasPassword', _password);
    end loop;
    return _all;
end;
$$;

-- Why a card opens no page, or null: it does. Asked on every scan and by every page already open, so a card that is
-- stopped closes them too.
create function fv.card_why(p_card uuid) returns text
language sql stable set search_path = '' as $$
    select case
               when k.stopped_at is not null then 'stopped'
               when c.gone_at is not null or s.gone_at is not null then 'not found'
               -- Its teacher closed their account: nobody would see what a student hands in. Kept after all, it opens again.
               when exists (select 1 from fv.class_adult a join fv.teacher t on t.id = a.teacher_id
                             where a.class_id = c.id and a.role = 'owner' and t.gone_at is not null) then 'not found'
               when not c.student_page or s.page_paused then 'closed'
               when (now() at time zone fv.zone(c.time_zone))::date > coalesce(c.cards_work_until, k.works_until) then 'expired'
               when k.locked_at is not null then 'locked' end
      from fv.card k join fv.student s on s.id = k.student_id join fv.class c on c.id = k.class_id
     where k.id = p_card
$$;

-- Whose page a card opens, from its code's tag: { card, student }, or { why } it opens none. Who is holding it is asked
-- after this.
create function fv.card_opens(p_tag text) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce((
        select case when w.why is null then jsonb_build_object('card', k.id, 'student', k.student_id)
                    else jsonb_build_object('why', w.why) end
          from fv.card k, lateral (select fv.card_why(k.id) as why) w where k.code_tag = p_tag), '{"why": "not found"}')
$$;

-- The live cards of a class, for its adults. Never a tag.
create function public.class_cards(p_class uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
    if not fv.may(p_class, 'edit') then raise exception 'not your class' using errcode = '42501'; end if;
    return (select coalesce(jsonb_agg(jsonb_build_object(
                       'id', k.id, 'student', k.student_id, 'seq', k.seq, 'madeAt', k.made_at, 'printedAt', k.printed_at,
                       'openedAt', k.opened_at, 'lockedAt', k.locked_at, 'wrongTries', k.wrong_tries,
                       'wrongThisWeek', (select count(*) from unnest(k.wrong_times) t where t > now() - interval '7 days'),
                       'worksUntil', coalesce(c.cards_work_until, k.works_until),
                       'needsNew', k.key_id is distinct from (select key_id from fv.card_key))
                       order by s.position, s.id), '[]')
              from fv.card k join fv.student s on s.id = k.student_id join fv.class c on c.id = k.class_id
             where k.class_id = p_class and k.stopped_at is null and s.gone_at is null);
end;
$$;
revoke all on function public.class_cards(uuid) from public, anon;
grant execute on function public.class_cards(uuid) to authenticated;

create function public.cards_were_printed(p_class uuid, p_cards uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
    if not fv.may(p_class, 'edit') then raise exception 'not your class' using errcode = '42501'; end if;
    update fv.card set printed_at = now() where class_id = p_class and id = any (p_cards) and stopped_at is null;
end;
$$;
revoke all on function public.cards_were_printed(uuid, uuid[]) from public, anon;
grant execute on function public.cards_were_printed(uuid, uuid[]) to authenticated;

create function public.unlock_cards(p_class uuid, p_cards uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
    if not fv.may(p_class, 'edit') then raise exception 'not your class' using errcode = '42501'; end if;
    update fv.card set locked_at = null, wrong_tries = 0, wrong_times = '{}'
     where class_id = p_class and id = any (p_cards);
end;
$$;
revoke all on function public.unlock_cards(uuid, uuid[]) from public, anon;
grant execute on function public.unlock_cards(uuid, uuid[]) to authenticated;
