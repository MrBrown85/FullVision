-- An answer to one question of a form, as it is kept: { num, text, json }, whichever it has. Null: nothing was answered.
-- Raises on one that isn't an answer to it. The rules are today's (student_submit._clean_answer).
create function fv.answer_clean(p_kind text, p_options jsonb, p_core_ids text[], p_value jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
    _t      text;
    _arr    jsonb := '[]'::jsonb;
    _e      jsonb;
    _k      text;
    _n      int;
    _levels jsonb := '{}'::jsonb;
    _why    jsonb;
    _whys   jsonb := '{}'::jsonb;
    _v      numeric;
    _list   jsonb;
    _cols   jsonb;
begin
    if p_value is null or p_value = 'null'::jsonb then return null; end if;
    if p_kind = 'text' then
        if jsonb_typeof(p_value) <> 'string' then raise exception 'not an answer' using errcode = '22023'; end if;
        _t := btrim(p_value #>> '{}');
        if _t = '' then return null; end if;
        if char_length(_t) > 2000 then raise exception 'not an answer' using errcode = '22023'; end if;
        return jsonb_build_object('text', _t);
    elsif p_kind = 'short_set' then
        if jsonb_typeof(p_value) <> 'array'
           or jsonb_array_length(p_value) > greatest(jsonb_array_length(coalesce(p_options->'labels', '[]')), 1) then
            raise exception 'not an answer' using errcode = '22023';
        end if;
        for _e in select * from jsonb_array_elements(p_value) loop
            if jsonb_typeof(_e) <> 'string' or char_length(_e #>> '{}') > 300 then raise exception 'not an answer' using errcode = '22023'; end if;
            _arr := _arr || to_jsonb(btrim(_e #>> '{}'));
        end loop;
        if not exists (select 1 from jsonb_array_elements_text(_arr) v where v <> '') then return null; end if;
        return jsonb_build_object('json', _arr,
               'text', (select string_agg(v, ' · ') from jsonb_array_elements_text(_arr) v where v <> ''));
    elsif p_kind = 'choice' then
        if jsonb_typeof(p_value) = 'string' then p_value := jsonb_build_array(p_value); end if;
        if jsonb_typeof(p_value) <> 'array' then raise exception 'not an answer' using errcode = '22023'; end if;
        for _e in select * from jsonb_array_elements(p_value) loop
            if jsonb_typeof(_e) <> 'string' then raise exception 'not an answer' using errcode = '22023'; end if;
            _t := btrim(_e #>> '{}');
            continue when _t = '' or _arr ? _t;
            if not (coalesce(p_options->'choices', '[]') ? _t)
               and (coalesce(p_options->>'other', '') <> 'true' or char_length(_t) > 60) then
                raise exception 'not an answer' using errcode = '22023';
            end if;
            _arr := _arr || to_jsonb(_t);
        end loop;
        if jsonb_array_length(_arr) = 0 then return null; end if;
        if jsonb_array_length(_arr) > 20
           or ((p_options->>'multiple') = 'false' and jsonb_array_length(_arr) > 1) then
            raise exception 'not an answer' using errcode = '22023';
        end if;
        return jsonb_build_object('json', _arr,
               'text', (select string_agg(v, ', ') from jsonb_array_elements_text(_arr) v));
    elsif p_kind = 'scale4' then
        if jsonb_typeof(p_value) <> 'object' then raise exception 'not an answer' using errcode = '22023'; end if;
        _why := coalesce(p_value->'why', 'null'::jsonb);
        if jsonb_typeof(_why) = 'string' then
            _t := nullif(btrim(_why #>> '{}'), '');
            if char_length(coalesce(_t, '')) > 2000 then raise exception 'not an answer' using errcode = '22023'; end if;
        elsif jsonb_typeof(_why) = 'object' and cardinality(p_core_ids) > 0 then
            for _k, _e in select * from jsonb_each(_why) loop
                if not (_k = any(p_core_ids)) or jsonb_typeof(_e) <> 'string' or char_length(_e #>> '{}') > 1000 then
                    raise exception 'not an answer' using errcode = '22023';
                end if;
                if btrim(_e #>> '{}') <> '' then
                    _whys := _whys || jsonb_build_object(_k, btrim(_e #>> '{}'));
                end if;
            end loop;
        elsif _why <> 'null'::jsonb then
            raise exception 'not an answer' using errcode = '22023';
        end if;
        if cardinality(p_core_ids) > 0 then
            if jsonb_typeof(coalesce(p_value->'levels', '{}')) <> 'object' then raise exception 'not an answer' using errcode = '22023'; end if;
            for _k, _e in select * from jsonb_each(coalesce(p_value->'levels', '{}')) loop
                if not (_k = any(p_core_ids)) or jsonb_typeof(_e) <> 'number'
                   or (_e #>> '{}')::numeric not in (1, 2, 3, 4) then
                    raise exception 'not an answer' using errcode = '22023';
                end if;
                _levels := _levels || jsonb_build_object(_k, (_e #>> '{}')::int);
            end loop;
            if _levels = '{}'::jsonb and _t is null and _whys = '{}'::jsonb then return null; end if;
            return jsonb_build_object(
                'json', jsonb_build_object('levels', _levels)
                        || case when _whys <> '{}'::jsonb then jsonb_build_object('why', _whys)
                                when _t is not null then jsonb_build_object('why', _t)
                                else '{}'::jsonb end,
                'text', coalesce(_t, (select string_agg(v, ' · ') from jsonb_each_text(_whys) w(k, v))));
        end if;
        if p_value ? 'level' then
            if jsonb_typeof(p_value->'level') <> 'number' or (p_value->>'level')::numeric not in (1, 2, 3, 4) then
                raise exception 'not an answer' using errcode = '22023';
            end if;
            _n := (p_value->>'level')::int;
        end if;
        if _n is null and _t is null then return null; end if;
        return jsonb_build_object('num', _n, 'text', _t);
    elsif p_kind = 'goal_status' then
        if jsonb_typeof(p_value) <> 'string' then raise exception 'not an answer' using errcode = '22023'; end if;
        _t := p_value #>> '{}';
        select i into _n from jsonb_array_elements_text(coalesce(p_options->'choices', '[]')) with ordinality c(v, i)
         where v = _t;
        if _n is null then raise exception 'not an answer' using errcode = '22023'; end if;
        return jsonb_build_object('num', _n, 'text', _t);
    elsif p_kind = 'core_pick' then
        if jsonb_typeof(p_value) <> 'string' then raise exception 'not an answer' using errcode = '22023'; end if;
        _t := p_value #>> '{}';
        if not (_t = any(case when cardinality(p_core_ids) > 0 then p_core_ids
                              else array['COM', 'COL', 'CT', 'CRT', 'PPI', 'PAR', 'SAR'] end)) then
            raise exception 'not an answer' using errcode = '22023';
        end if;
        return jsonb_build_object('text', _t);
    elsif p_kind = 'rating' then
        if jsonb_typeof(p_value) <> 'number' then raise exception 'not an answer' using errcode = '22023'; end if;
        _n := 5;
        if jsonb_typeof(p_options->'levels') = 'number' then
            _v := (p_options->>'levels')::numeric;
            if _v = trunc(_v) and _v between 2 and 10 then _n := _v::int; end if;
        end if;
        _v := (p_value #>> '{}')::numeric;
        if _v <> trunc(_v) or _v < 1 or _v > _n then raise exception 'not an answer' using errcode = '22023'; end if;
        return jsonb_build_object('num', _v::int);
    elsif p_kind = 'date' then
        if jsonb_typeof(p_value) <> 'string' then raise exception 'not an answer' using errcode = '22023'; end if;
        _t := btrim(p_value #>> '{}');
        if _t = '' then return null; end if;
        if _t !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'not an answer' using errcode = '22023'; end if;
        perform make_date(substr(_t, 1, 4)::int, substr(_t, 6, 2)::int, substr(_t, 9, 2)::int);
        return jsonb_build_object('text', _t);
    elsif p_kind = 'ranking' then
        _list := coalesce(p_options->'choices', '[]'::jsonb);
        if jsonb_typeof(p_value) <> 'array' or jsonb_typeof(_list) <> 'array' then raise exception 'not an answer' using errcode = '22023'; end if;
        if jsonb_array_length(p_value) = 0 then return null; end if;
        for _e in select * from jsonb_array_elements(p_value) loop
            if jsonb_typeof(_e) <> 'string' then raise exception 'not an answer' using errcode = '22023'; end if;
            _t := _e #>> '{}';
            if _arr ? _t or not (_list ? _t) then raise exception 'not an answer' using errcode = '22023'; end if;
            _arr := _arr || to_jsonb(_t);
        end loop;
        if jsonb_array_length(_arr) <> (select count(distinct v) from jsonb_array_elements_text(_list) v) then
            raise exception 'not an answer' using errcode = '22023';
        end if;
        _t := (select string_agg(i || '. ' || v, ' · ' order by i)
                 from jsonb_array_elements_text(_arr) with ordinality x(v, i));
        if char_length(_t) > 5000 then raise exception 'not an answer' using errcode = '22023'; end if;
        return jsonb_build_object('json', _arr, 'text', _t);
    elsif p_kind = 'likert' then
        _list := coalesce(p_options->'statements', '[]'::jsonb);
        _cols := coalesce(p_options->'choices', '[]'::jsonb);
        if jsonb_typeof(p_value) <> 'object' or jsonb_typeof(_list) <> 'array' or jsonb_typeof(_cols) <> 'array' then
            raise exception 'not an answer' using errcode = '22023';
        end if;
        for _k, _e in select * from jsonb_each(p_value) loop
            if jsonb_typeof(_e) <> 'string' or not (_list ? _k) or not (_cols ? (_e #>> '{}')) then
                raise exception 'not an answer' using errcode = '22023';
            end if;
            _levels := _levels || jsonb_build_object(_k, _e #>> '{}');
        end loop;
        if _levels = '{}'::jsonb then return null; end if;
        _t := (select string_agg(s || ': ' || (_levels->>s), ' · ' order by i)
                 from (select s, min(i) as i from jsonb_array_elements_text(_list) with ordinality x(s, i)
                        where _levels ? s group by s) y);
        if char_length(_t) > 5000 then raise exception 'not an answer' using errcode = '22023'; end if;
        return jsonb_build_object('json', _levels, 'text', _t);
    end if;
    raise exception 'not an answer' using errcode = '22023';
end;
$$;

-- The id of what there is one of for each of these, as a device works it out (layer/slot.ts): FNV-1a in 128 bits.
create function fv.slot_id(p_about jsonb) returns uuid
language plpgsql immutable set search_path = '' as $$
declare
    _hash numeric := 144066263297769815596495629667062367629;
    _low  integer;
    _byte integer;
    _hex  text := '';
begin
    foreach _byte in array array(select get_byte(convert_to(replace(p_about::text, ', ', ','), 'UTF8'), n)
                                   from generate_series(0, octet_length(replace(p_about::text, ', ', ',')) - 1) n) loop
        _low := mod(_hash, 256);
        _hash := mod((_hash - _low + (_low # _byte)) * 309485009821345068724781371, 340282366920938463463374607431768211456);
    end loop;
    for _n in 1..32 loop
        _hex := substr('0123456789abcdef', mod(_hash, 16)::integer + 1, 1) || _hex;
        _hash := div(_hash, 16);
    end loop;
    return (overlay(overlay(_hex placing '8' from 13 for 1) placing '8' from 17 for 1))::uuid;
end;
$$;

-- What a student said of each Core Competency goes with their self-assessment for the form's term, beside any goal there.
create function fv.cores_said(p_visit fv.visit, p_change fv.change, p_term integer, p_said jsonb) returns void
language plpgsql set search_path = '' as $$
declare
    _id  uuid := fv.slot_id(jsonb_build_array('self', p_visit.student, p_term));
    _was jsonb;
begin
    select to_jsonb(s) into _was from fv.selfassessment s where s.id = _id;
    perform fv.things_land(p_change, jsonb_build_array(
            fv.put_edit('selfassessment', _id, 'here', 'true'), fv.put_edit('selfassessment', _id, 'student', to_jsonb(p_visit.student)),
            fv.put_edit('selfassessment', _id, 'term', to_jsonb(p_term)))
        || (select jsonb_agg(fv.put_edit('selfassessment', _id, k, jsonb_build_object(
                       'step', v, 'goal', coalesce(_was->lower(k)->>'goal', ''), 'at', p_change.made_at,
                       'words', coalesce(case jsonb_typeof(p_said->'why') when 'object' then p_said->'why'->>k else p_said->>'why' end,
                                         _was->lower(k)->>'words', ''))))
              from jsonb_each(p_said->'levels') x (k, v)));
end;
$$;

-- Each question's answer, by its form: { "<form>": { "<question>": answer } }. Or { bad: the question }.
create function fv.answers_by_form(p_forms uuid[], p_answers jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
    _id    text;
    _value jsonb;
    _ask   fv.ask;
    _clean jsonb;
    _all   jsonb := '{}';
begin
    for _id, _value in select * from jsonb_each(p_answers) loop
        if not pg_input_is_valid(_id, 'uuid') then return '{"bad": null}'; end if;
        select * into _ask from fv.ask a
         where a.id = _id::uuid and a.gone_at is null and a.form_id = any (p_forms);
        if _ask.id is null then return jsonb_build_object('bad', _id); end if;
        begin
            _clean := fv.answer_clean(_ask.kind, _ask.options, _ask.cores, _value);
        exception when others then
            return jsonb_build_object('bad', _id);
        end;
        if _clean is not null then
            _all := _all || jsonb_build_object(_ask.form_id, coalesce(_all->_ask.form_id::text, '{}') || jsonb_build_object(_id, _clean));
        end if;
    end loop;
    return _all;
end;
$$;

-- A form is answered once, with the Goal Check-Ins that ride on it.
create function student_submit.answer(p_session text, p_student uuid, p_form uuid, p_answers jsonb, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v     fv.visit := fv.visit_of(p_session, p_student, true);
    _p     record;
    _c     fv.change;
    _all   jsonb;
    _said  jsonb;
    _no    jsonb;
    _class fv.class;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    _no := fv.card_may(_v.card, 'answer', 10);
    if _no is not null then return _no; end if;
    perform fv.class_lock(_v.class);
    select * into _p from fv.form_parts(_v, p_form);
    if _p.error is not null then return fv.no(_p.error); end if;
    if jsonb_typeof(p_answers) is distinct from 'object' or octet_length(p_answers::text) > 100000
       or (select count(*) from jsonb_object_keys(p_answers)) > 80 then
        return fv.no('invalid');
    end if;
    _all := fv.answers_by_form(_p.parts, p_answers);
    if _all ? 'bad' then return fv.no('invalid', jsonb_strip_nulls(jsonb_build_object('question_id', _all->'bad'))); end if;
    if _all = '{}' then return fv.no('empty'); end if;
    _c := fv.student_change(_v);
    insert into fv.reply (id, class_id, form_id, student_id, answers, sent_at, number)
    select gen_random_uuid(), _v.class, k::uuid, p_student, a, _c.made_at, _c.number from jsonb_each(_all) x (k, a);
    select * into _class from fv.class where id = _v.class;
    for _said in select a.value->'json' from jsonb_each(_all) f, jsonb_each(f.value) a join fv.ask q on q.id = a.key::uuid
                  where q.kind = 'scale4' and a.value->'json'->'levels' <> '{}' loop
        perform fv.cores_said(_v, _c, case when jsonb_array_length(_class.terms) > 0 then coalesce((select report from fv.form where id = p_form), 0) else 0 end, _said);
    end loop;
    return jsonb_build_object('ok', true, 'submitted_at', _c.made_at);
end;
$$;
grant execute on function student_submit.answer(text, uuid, uuid, jsonb, text) to fv_student_submit;
