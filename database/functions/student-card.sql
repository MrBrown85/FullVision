-- Opening a page with a card, and leaving it. The code never comes here, only its tag; the server that has the key makes it.

-- The card with this tag, or why it opens nothing: { card } or { error }.
create function fv.card_found(p_tag text, p_key text, p_address text) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _card uuid;
    _why  text;
begin
    if coalesce(p_tag, '') !~ '^[0-9a-f]{64}$' or coalesce(p_key, '') !~ '^[0-9a-f]{8}$' then
        raise exception 'malformed tag or key' using errcode = '22023';
    end if;
    insert into fv.card_key as k (key_id) values (p_key)
        on conflict (is_only) do update set key_id = excluded.key_id where k.key_id <> excluded.key_id;
    -- One scan in fifty also clears away the devices none of whose cards opens any more.
    if random() < 0.02 then
        delete from fv.student_session d where not exists (
            select 1 from fv.student_session_place x join fv.card k on k.id = x.card_id join fv.class c on c.id = k.class_id
             where x.session_id = d.id and k.stopped_at is null
               and coalesce(c.cards_work_until, k.works_until) >= current_date - 2);
    end if;
    delete from fv.card_guess where at < now() - interval '1 day';
    -- A school's students share one address, so it takes many, and counts only codes that were nobody's.
    if (select count(*) >= 300 from fv.card_guess where address = p_address and at > now() - interval '15 minutes') then
        return '{"error": "locked"}';
    end if;
    select id into _card from fv.card where code_tag = p_tag;
    if _card is null then
        insert into fv.card_guess (address) values (left(coalesce(p_address, ''), 128));
        return '{"error": "not_found"}';
    end if;
    _why := fv.card_why(_card);
    return case when _why is null then jsonb_build_object('card', _card)
                else jsonb_build_object('error', fv.card_error(_why)) end;
end;
$$;

create function fv.plain_number(p text) returns text
language sql immutable set search_path = '' as $$
    select nullif(upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')), '')
$$;

-- A birthday, a school number or the card's own password: what is on file to ask for. Null: nothing is.
create function fv.card_asks(p_card uuid) returns text
language sql stable set search_path = '' as $$
    select case when p.born is not null or fv.plain_number(p.school_number) is not null then 'identity'
                when k.password_tag is not null then 'password' end
      from fv.card k join fv.student s on s.id = k.student_id join fv.person p on p.id = s.person_id where k.id = p_card
$$;

create function student_submit.card(p_tag text, p_key text, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _found jsonb := fv.card_found(p_tag, p_key, p_address);
    _card  uuid  := (_found->>'card')::uuid;
    _asks  text  := fv.card_asks(_card);
begin
    if _card is null or _asks is null then return fv.no(coalesce(_found->>'error', 'reprint')); end if;
    return (select jsonb_build_object(
                'ok', true, 'kind', 'card', 'student', jsonb_build_object('first_name', fv.called(k.student_id)),
                'course', jsonb_build_object('name', c.name, 'block', c.block),
                'check', _asks, 'also_password', _asks = 'identity' and k.password_tag is not null)
              from fv.card k join fv.class c on c.id = k.class_id where k.id = _card);
end;
$$;

-- "Is This You?" Five wrong answers in a row lock the card, and fifteen inside 7 days. A right one starts this device's
-- session anew, and whoever was signed in on it is out; only Add Another Card (p_add) joins the one it has.
create function student_submit.verify_card(p_tag text, p_key text, p_birthday text, p_number text, p_password text,
                                           p_session text, p_address text, p_add boolean, p_new_session_hash text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _found   jsonb;
    _k       fv.card;
    _person  fv.person;
    _born    date;
    _session uuid;
    _is_new  boolean;
begin
    if coalesce(p_password, repeat('0', 64)) !~ '^[0-9a-f]{64}$' or coalesce(p_new_session_hash, '') !~ '^[0-9a-f]{64}$' then
        raise exception 'malformed tag' using errcode = '22023';
    end if;
    _found := fv.card_found(p_tag, p_key, p_address);
    if _found ? 'error' then return fv.no(_found->>'error'); end if;
    select * into _k from fv.card where id = (_found->>'card')::uuid for update;
    if _k.locked_at is not null or _k.stopped_at is not null then return fv.no(fv.card_error(fv.card_why(_k.id))); end if;
    if fv.card_asks(_k.id) is null then return fv.no('reprint'); end if;
    select p.* into _person from fv.student s join fv.person p on p.id = s.person_id where s.id = _k.student_id;
    _born := case when pg_input_is_valid(btrim(p_birthday), 'date') then btrim(p_birthday)::date end;
    if not coalesce(_born = _person.born, false)
       and not coalesce(fv.plain_number(p_number) = fv.plain_number(_person.school_number), false)
       and not coalesce(p_password = _k.password_tag, false) then
        return fv.card_wrong(_k.id);
    end if;

    select id into _session from fv.student_session where token_hash = p_session;
    if _session is not null and not coalesce(p_add, false) then
        delete from fv.student_session where id = _session;
        _session := null;
    end if;
    _is_new := _session is null;
    if _is_new then
        insert into fv.student_session (id, token_hash) values (gen_random_uuid(), p_new_session_hash) returning id into _session;
    end if;
    insert into fv.student_session_place (session_id, student_id, card_id) values (_session, _k.student_id, _k.id)
        on conflict (session_id, student_id) do update set card_id = excluded.card_id;
    update fv.card set opened_at = now(), wrong_tries = 0 where id = _k.id;
    return jsonb_build_object('ok', true, 'new_session', _is_new, 'expires_at', null, 'enrollment_id', _k.student_id,
                              'classes', fv.session_classes(_session));
end;
$$;

create function fv.card_wrong(p_card uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _left integer;
begin
    update fv.card
       set wrong_tries = wrong_tries + 1,
           wrong_times = array(select t from unnest(wrong_times) t where t > clock_timestamp() - interval '7 days') || clock_timestamp()
     where id = p_card returning least(5 - wrong_tries, 15 - cardinality(wrong_times)) into _left;
    if _left > 0 then return fv.no('wrong_identity', jsonb_build_object('tries_left', _left)); end if;
    update fv.card set locked_at = now() where id = p_card;
    return fv.no('card_locked');
end;
$$;

create function student_submit.done(p_session text, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
    delete from fv.student_session where token_hash = p_session;
    return '{"ok": true}';
end;
$$;

-- For the cards' server: fv.cards_make, as it asks for it and is answered. A request sent twice finds each student's card
-- changed, and makes none.
create function student_submit.issue_cards(p_teacher uuid, p_class uuid, p_items jsonb, p_key text, p_request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _made jsonb;
begin
    _made := fv.cards_make(p_teacher, p_class, (
        select coalesce(jsonb_agg(jsonb_build_object(
                   'student', i->'enrollment_id', 'replaces', i->'replaces', 'candidates', (
                       select jsonb_agg(jsonb_build_object('code', c->'code_hmac', 'password', c->'pw_hmac') order by n)
                         from jsonb_array_elements(i->'candidates') with ordinality x (c, n)))), '[]')
          from jsonb_array_elements(p_items) i), p_key);
    return jsonb_build_object('replayed', false, 'results', (
        select coalesce(jsonb_agg(jsonb_build_object(
                   'enrollment_id', m->'student', 'result', case m->>'is' when 'gone' then 'not_found' else m->>'is' end)
                   || case when m->>'is' = 'made' then jsonb_build_object(
                          'card_id', m->'card', 'seq', m->'seq', 'candidate', m->'candidate', 'has_password', m->'hasPassword',
                          'works_until', coalesce((select cards_work_until from fv.class where id = p_class),
                                                  (select works_until from fv.card where id = (m->>'card')::uuid))) else '{}' end
                   order by i.n), '[]')
          from jsonb_array_elements(p_items) with ordinality i (e, n)
          join jsonb_array_elements(_made) m on m->>'student' = lower(i.e->>'enrollment_id')));
end;
$$;

grant execute on function student_submit.card(text, text, text), student_submit.done(text, text),
    student_submit.verify_card(text, text, text, text, text, text, text, boolean, text) to fv_student_submit;
grant execute on function student_submit.issue_cards(uuid, uuid, jsonb, text, uuid) to fv_teacher_cards;
