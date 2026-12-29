-- What a student types for a piece of work: {"v": 1, "blocks": [...]}, paragraphs and headings {t, c}, lists {t, items} and
-- tables {t, rows}. A line is a list of runs: {x: its text, b, i, u, sup, sub: true, h: a highlight, a: a link}.
create function fv.is_run(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
    select jsonb_typeof(p) = 'object' and jsonb_typeof(p->'x') = 'string' and char_length(p->>'x') between 1 and 60000
       and p->>'x' !~ '[[:cntrl:]]' and p - array['x', 'b', 'i', 'u', 'a', 'h', 'sup', 'sub'] = '{}' and not (p ?& array['sup', 'sub'])
       and coalesce(p->'b', 'true') = 'true' and coalesce(p->'i', 'true') = 'true' and coalesce(p->'u', 'true') = 'true'
       and coalesce(p->'sup', 'true') = 'true' and coalesce(p->'sub', 'true') = 'true'
       and coalesce(p->'h', '"y"') in ('"y"', '"g"', '"b"', '"p"')
       and (not p ? 'a' or jsonb_typeof(p->'a') = 'string' and char_length(p->>'a') <= 2000
                           and p->>'a' ~ '^(https?://|mailto:)[^[:space:][:cntrl:]]+$')
$$;

create function fv.line_words(p_runs jsonb) returns text
language plpgsql immutable set search_path = '' as $$
begin
    if jsonb_typeof(p_runs) is distinct from 'array' or jsonb_array_length(p_runs) > 2000
       or exists (select 1 from jsonb_array_elements(p_runs) r where fv.is_run(r) is not true) then
        raise exception 'not a line of writing' using errcode = '22023';
    end if;
    return (select coalesce(string_agg(r->>'x', '' order by n), '') from jsonb_array_elements(p_runs) with ordinality x (r, n));
end;
$$;

-- The lines of one block: a paragraph is one, a list one for each item, a table one for each row with tabs between cells.
create function fv.block_lines(p jsonb) returns text[]
language plpgsql immutable set search_path = '' as $$
declare
    _kind  text := case when jsonb_typeof(p) = 'object' then p->>'t' end;
    _lines text[];
begin
    if _kind in ('p', 'h1', 'h2') and p - array['t', 'c'] = '{}' then return array[fv.line_words(p->'c')]; end if;
    if _kind in ('ul', 'ol') and p - array['t', 'items'] = '{}' and jsonb_typeof(p->'items') = 'array'
       and jsonb_array_length(p->'items') between 1 and 1000
       and not exists (select 1 from jsonb_array_elements(p->'items') i
                        where jsonb_typeof(i) <> 'object' or i - array['c', 'lvl'] <> '{}'
                           or coalesce(i->'lvl', '0') not in ('0', '1', '2', '3')) then
        select array_agg(fv.line_words(i->'c') order by n) into _lines from jsonb_array_elements(p->'items') with ordinality x (i, n);
        return _lines;
    end if;
    if _kind = 'table' and p - array['t', 'rows'] = '{}' and jsonb_typeof(p->'rows') = 'array'
       and jsonb_array_length(p->'rows') between 1 and 100
       and not exists (select 1 from jsonb_array_elements(p->'rows') r
                        where jsonb_typeof(r) <> 'array' or jsonb_array_length(r) not between 1 and 20
                           or jsonb_array_length(r) <> jsonb_array_length(p->'rows'->0)
                           or exists (select 1 from jsonb_array_elements(r) c where jsonb_typeof(c) <> 'object' or c - 'c' <> '{}')) then
        select array_agg((select string_agg(fv.line_words(c->'c'), chr(9) order by m)
                            from jsonb_array_elements(r) with ordinality y (c, m)) order by n)
          into _lines from jsonb_array_elements(p->'rows') with ordinality x (r, n);
        return _lines;
    end if;
    raise exception 'not a block of writing' using errcode = '22023';
end;
$$;

-- Its plain words, which its length and a teacher's comments are counted in. Raises when it isn't writing.
create function fv.writing_words(p_body jsonb) returns text
language plpgsql immutable set search_path = '' as $$
begin
    if jsonb_typeof(p_body) is distinct from 'object' or p_body - array['v', 'blocks'] <> '{}'
       or p_body->'v' is distinct from '1' or jsonb_typeof(p_body->'blocks') is distinct from 'array'
       or jsonb_array_length(p_body->'blocks') > 5000 then
        raise exception 'not writing' using errcode = '22023';
    end if;
    return (select coalesce(string_agg(l, chr(10) order by n, m), '')
              from jsonb_array_elements(p_body->'blocks') with ordinality x (b, n),
                   unnest(fv.block_lines(b)) with ordinality y (l, m));
end;
$$;

create function fv.draft_seen(p fv.draft) returns jsonb
language sql immutable set search_path = '' as $$
    select case when p.rev is not null
                then jsonb_build_object('body', p.body, 'rev', p.rev, 'chars', p.chars, 'saved_at', p.saved_at) end
$$;

-- The draft, everything sent, the newest first, and the comments a Return gave on each.
create function student_submit.writing(p_session text, p_student uuid, p_work uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student);
    _a fv.assessment;
    _d fv.draft;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _a from fv.listed(_v, p_work);
    if _a.id is null then return fv.no('not_found'); end if;
    select * into _d from fv.draft where student_id = p_student and assessment_id = _a.id;
    return jsonb_build_object('ok', true, 'draft', fv.draft_seen(_d), 'sent', (
        select coalesce(jsonb_agg(jsonb_build_object(
                   'submission_id', h.id, 'version', h.version, 'sent_at', h.created_at, 'body', h.writing,
                   'chars', char_length(fv.writing_words(h.writing)), 'comments', case when fv.sees_marks(p_student, _a) then (
                       select coalesce(jsonb_agg(jsonb_build_object('start', m.given->'start', 'end', m.given->'end', 'text', m.given->'text')
                                                 order by (m.given->>'start')::integer, m.id), '[]')
                         from fv.markup m where m.handin_id = h.id and m.file_id is null and m.given ? 'start') else '[]' end)
                   order by h.version desc), '[]')
          from fv.handin h
         where h.student_id = p_student and h.assessment_id = _a.id and h.gone_at is null and h.writing is not null));
end;
$$;

-- Saves the draft over the one the page last had (p_rev; 0: it had none). A save sent twice is answered as saved; anything
-- saved since from elsewhere is answered with what is there, and nothing is lost. No body deletes it.
create function student_submit.writing_save(p_session text, p_student uuid, p_work uuid, p_body jsonb, p_rev integer, p_address text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _chars integer := case when p_body is not null then char_length(fv.writing_words(p_body)) end;
    _v     fv.visit := fv.visit_of(p_session, p_student, true);
    _a     fv.assessment;
    _d     fv.draft;
    _no    jsonb;
begin
    if p_rev is null or p_rev < 0 then raise exception 'a rev is 0 or more' using errcode = '22023'; end if;
    if _v.error is not null then return fv.no(_v.error); end if;
    if not (select send_work from fv.class where id = _v.class) then return fv.no('send_off'); end if;
    select * into _a from fv.listed(_v, p_work);
    if _a.id is null then return fv.no('not_found'); end if;
    if _a.takes = '{}' then return fv.no('not_taking_work'); end if;
    if _chars > 60000 or octet_length(p_body::text) > 600000 then
        return fv.no('too_long', jsonb_build_object('chars', _chars, 'max', 60000));
    end if;
    _no := fv.card_may(_v.card, 'writing', 900);
    if _no is not null then return _no; end if;

    if p_rev = 0 and p_body is not null then
        insert into fv.draft (student_id, assessment_id, class_id, body, chars)
        values (p_student, _a.id, _v.class, p_body, _chars) on conflict do nothing returning * into _d;
        if found then return fv.draft_saved(_d, false); end if;
    end if;
    select * into _d from fv.draft where student_id = p_student and assessment_id = _a.id for update;
    if coalesce(_d.rev, 0) <> p_rev then
        if _d.rev = p_rev + 1 and _d.body = p_body then return fv.draft_saved(_d, true); end if;
        return fv.no('changed', jsonb_build_object('draft', fv.draft_seen(_d)));
    end if;
    if p_body is null then
        delete from fv.draft where student_id = p_student and assessment_id = _a.id;
        return '{"ok": true, "replayed": false, "rev": 0, "deleted": true}';
    end if;
    update fv.draft set body = p_body, chars = _chars, rev = rev + 1, saved_at = now()
     where student_id = p_student and assessment_id = _a.id returning * into _d;
    return fv.draft_saved(_d, false);
end;
$$;

create function fv.draft_saved(p fv.draft, p_again boolean) returns jsonb
language sql immutable set search_path = '' as $$
    select jsonb_build_object('ok', true, 'replayed', p_again, 'rev', p.rev, 'chars', p.chars, 'saved_at', p.saved_at)
$$;

-- Writing a teacher unsubmits, or the student does, is the student's draft again, unless they have begun another.
create function fv.writing_back() returns trigger
language plpgsql set search_path = '' as $$
begin
    if current_setting('fv.is_replacing', true) is distinct from 'on' then
        insert into fv.draft (student_id, assessment_id, class_id, body, chars)
        values (old.student_id, old.assessment_id, old.class_id, old.writing, char_length(fv.writing_words(old.writing)))
            on conflict do nothing;
    end if;
    return null;
end;
$$;
create trigger writing_back after update on fv.handin for each row
    when (old.gone_at is null and new.gone_at is not null and old.by_student and old.writing is not null)
    execute function fv.writing_back();

grant execute on function student_submit.writing(text, uuid, uuid, text),
    student_submit.writing_save(text, uuid, uuid, jsonb, integer, text) to fv_student_submit;
