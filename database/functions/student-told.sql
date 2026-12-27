-- The page's Bulletins and Forms, from what a student may read of them (functions/student-reads.sql).

-- A file posted with a bulletin is known to the page by its first page.
create function fv.papers_seen(p_files jsonb) returns jsonb
language sql immutable set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object('id', x->'pages'->0, 'kind', x->'kind', 'title', x->'name',
                                                 'page_count', jsonb_array_length(x->'pages'), 'position', n) order by n), '[]')
      from jsonb_array_elements(p_files) with ordinality y (x, n)
$$;

create function student_submit.bulletins(p_session text, p_student uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v    fv.visit := fv.visit_of(p_session, p_student);
    _all  jsonb;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    _all := fv.student_bulletins(p_student);
    return jsonb_build_object(
        'ok', true,
        -- The newest 100, oldest first.
        'bulletins', (select coalesce(jsonb_agg(jsonb_build_object(
                                 'id', b->'id', 'kind', b->'kind', 'body', b->'words', 'link_url', b->'link', 'link_title', b->'linkTitle',
                                 'pinned', b->'isPinned', 'pinned_until', b->'pinnedUntil',
                                 'assessment_id', (select a.id from fv.listed(_v, (b->>'work')::uuid) a),
                                 'reactions_on', b->'reactionsOn', 'posted_at', b->'postedAt', 'edited_at', b->'editedAt',
                                 'files', fv.papers_seen(b->'files'), 'seen_at', b->'seenAt', 'reaction', b->'reaction') order by n), '[]')
                        from jsonb_array_elements(_all) with ordinality x (b, n) where n > jsonb_array_length(_all) - 100),
        -- For each class on this device, how many this student hasn't seen there.
        'new', (select coalesce(jsonb_agg(jsonb_build_object('enrollment_id', x.student_id, 'count', (
                                    select count(*) from jsonb_array_elements(fv.student_bulletins(x.student_id)) b where b->>'seenAt' is null))
                                    order by x.added_at, x.student_id), '[]')
                  from fv.student_session_place x where x.session_id = _v.session and fv.is_open_here(x.card_id)));
end;
$$;

-- Which of these a student may see: posted, in their class.
create function fv.bulletins_seen(p_student uuid, p_ids uuid[]) returns uuid[]
language sql stable set search_path = '' as $$
    select coalesce(array_agg((b->>'id')::uuid), '{}') from jsonb_array_elements(fv.student_bulletins(p_student)) b where (b->>'id')::uuid = any (p_ids)
$$;

create function student_submit.bulletin_seen(p_session text, p_student uuid, p_ids uuid[], p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v    fv.visit := fv.visit_of(p_session, p_student);
    _no   jsonb;
    _seen integer;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    if cardinality(p_ids) > 100 then return fv.no('bad_request'); end if;
    _no := fv.card_may(_v.card, 'bulletin', 120);
    if _no is not null then return _no; end if;
    -- The first time stands.
    insert into fv.bulletin_reader (class_id, bulletin_id, student_id, seen_at)
    select _v.class, b, p_student, clock_timestamp() from unnest(fv.bulletins_seen(p_student, p_ids)) b order by b on conflict do nothing;
    get diagnostics _seen = row_count;
    return jsonb_build_object('ok', true, 'seen', _seen);
end;
$$;

create function student_submit.bulletin_react(p_session text, p_student uuid, p_bulletin uuid, p_word text, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v    fv.visit := fv.visit_of(p_session, p_student);
    -- got_it and done: from a page not yet updated.
    _word text     := case when p_word in ('got_it', 'done') then 'thumbs_up' else p_word end;
    _no   jsonb;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    if _word not in ('heart', 'thumbs_up', 'thumbs_down', 'haha', 'emphasize', 'question') then return fv.no('bad_request'); end if;
    if fv.bulletins_seen(p_student, array[p_bulletin]) = '{}' then return fv.no('not_found'); end if;
    if not (select reactions_on from fv.bulletin where id = p_bulletin) then return fv.no('reactions_off'); end if;
    _no := fv.card_may(_v.card, 'bulletin', 120);
    if _no is not null then return _no; end if;
    insert into fv.bulletin_reader (class_id, bulletin_id, student_id, seen_at, reaction)
    values (_v.class, p_bulletin, p_student, clock_timestamp(), _word)
        on conflict (bulletin_id, student_id) do update set reaction = excluded.reaction;
    return jsonb_build_object('ok', true, 'reaction', _word);
end;
$$;

create function student_submit.bulletin_file_links(p_session text, p_student uuid, p_file uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student);
    _b jsonb;
    _x jsonb;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select b, x into _b, _x from jsonb_array_elements(fv.student_bulletins(p_student)) b, jsonb_array_elements(b->'files') x
     where x->'pages'->>0 = p_file::text;
    if _x is null then return fv.no('not_found'); end if;
    return jsonb_build_object(
        'ok', true, 'bucket', 'bulletin-files', 'file_id', p_file, 'bulletin_id', _b->'id', 'kind', _x->'kind', 'title', _x->'name',
        'page_count', jsonb_array_length(_x->'pages'),
        'pages', (select jsonb_agg(jsonb_build_object('page', n, 'path', _v.class || '/' || p_file || '/' || n || '.jpg') order by n)
                    from generate_series(1, jsonb_array_length(_x->'pages')) n));
end;
$$;

-- Why a form can't be answered today, or null. closed, or not_open_yet.
create function fv.form_closed(p fv.form, p_today date) returns text
language sql immutable set search_path = '' as $$
    select case when not p.is_on or p_today > p.closes then 'closed' when p_today < p.opens then 'not_open_yet' end
$$;

-- Those on now, those to come, and those they sent.
create function student_submit.forms(p_session text, p_student uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student);
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    return jsonb_build_object('ok', true, 'v', 1, 'questionnaires', (
        select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'description', x.about, 'minutes', null, 'state', x.state,
                                                     'opens_on', x.opens, 'closes_on', x.closes, 'sent_at', x.sent_at)
                                  order by x.opens nulls first, x.created_at, x.id), '[]')
          from (select f.*, r.sent_at, case when r.id is not null then 'sent' else case fv.form_closed(f, _v.today)
                           when 'closed' then null when 'not_open_yet' then 'not_open_yet' else 'open' end end as state
                  from fv.form f left join fv.reply r on r.form_id = f.id and r.student_id = p_student and r.gone_at is null
                 where f.class_id = _v.class and f.gone_at is null and f.parent_id is null and f.kind <> 'goal_checkin') x
         where x.state is not null));
end;
$$;

create function fv.form_part(p fv.form) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
               'id', p.id, 'kind', p.kind, 'title', p.title, 'theme', p.about, 'closes_on', p.closes, 'grade', null,
               'questions', (select coalesce(jsonb_agg(jsonb_build_object(
                                        'id', a.id, 'prompt', a.words, 'prompt_translations', a.translations, 'kind', a.kind,
                                        'options', a.options, 'core_ids', a.cores, 'teacher_only', a.is_private) order by a.position, a.id), '[]')
                               from fv.ask a where a.form_id = p.id and a.gone_at is null))
$$;

-- A form, and the Goal Check-Ins that ride on it, as they can be answered today. Or why it can't be.
create function fv.form_parts(p_visit fv.visit, p_form uuid) returns table (error text, opens date, parts uuid[])
language plpgsql stable set search_path = '' as $$
declare
    _f fv.form;
begin
    select * into _f from fv.form f
     where f.id = p_form and f.class_id = p_visit.class and f.gone_at is null and f.parent_id is null and f.kind <> 'goal_checkin';
    error := case when _f.id is null then 'not_found'
                  when exists (select 1 from fv.reply r where r.form_id = _f.id and r.student_id = p_visit.student) then 'already_sent'
                  else fv.form_closed(_f, p_visit.today) end;
    opens := _f.opens;
    parts := array[_f.id] || array(select g.id from fv.form g where g.parent_id = _f.id and g.kind = 'goal_checkin' and g.gone_at is null
                                   and fv.form_closed(g, p_visit.today) is null order by g.created_at, g.id);
    return next;
end;
$$;

create function student_submit.form(p_session text, p_student uuid, p_form uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student, true);
    _p record;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _p from fv.form_parts(_v, p_form);
    if _p.error is not null then return fv.no(_p.error, jsonb_build_object('opens_on', _p.opens)); end if;
    return jsonb_build_object(
        'ok', true, 'parts', (select jsonb_agg(fv.form_part(f) order by x.n) from unnest(_p.parts) with ordinality x (id, n) join fv.form f on f.id = x.id),
        -- A Goal Check-In asks about the last goal they gave.
        'context', coalesce(case when cardinality(_p.parts) > 1 then (
            select jsonb_build_object('course_goal', jsonb_build_object('text', r.answers->a.id::text->>'text', 'at', r.sent_at))
              from fv.reply r join fv.ask a on a.class_id = r.class_id and a.repeated = 'better_at'
             where r.student_id = p_student and r.gone_at is null and btrim(r.answers->a.id::text->>'text') <> ''
             order by r.sent_at desc limit 1) end, '{}'));
end;
$$;

grant execute on function student_submit.bulletins(text, uuid, text), student_submit.bulletin_seen(text, uuid, uuid[], text),
    student_submit.bulletin_react(text, uuid, uuid, text, text), student_submit.bulletin_file_links(text, uuid, uuid, text),
    student_submit.forms(text, uuid, text), student_submit.form(text, uuid, uuid, text) to fv_student_submit;
