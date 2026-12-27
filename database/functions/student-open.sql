-- The files a student may open, each by a link the page's server makes: their own pages and their group's, handouts, and
-- what was posted with a bulletin.
create function fv.page_files(p_students uuid[], p fv.assessment, p_student uuid) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object(
               'file_id', f.id, 'submission_id', h.id, 'version', h.version, 'page', f.page,
               'path', fv.page_name(h.class_id, h.assessment_id, h.student_id, h.id, f.id, false),
               'thumb_path', fv.page_name(h.class_id, h.assessment_id, h.student_id, h.id, f.id, true),
               'width', f.width, 'height', f.height, 'rotation', f.rotation, 'mine', h.student_id = p_student)
               order by case when cardinality(p_students) > 1 then h.created_at end, h.version, h.id, f.page), '[]')
      from fv.handin h
      join lateral (select x.*, row_number() over (order by x.position, x.id) as page from fv.file x
                     where x.handin_id = h.id and x.kind = 'page' and x.gone_at is null and x.arrived_at is not null) f on true
     where h.assessment_id = p.id and h.gone_at is null and h.student_id = any (p_students)
$$;

create function student_submit.file_links(p_session text, p_student uuid, p_work uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student);
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    return jsonb_build_object('ok', true, 'bucket', 'student-photos', 'files', coalesce((
        select jsonb_agg(f - 'mine' order by n)
          from fv.listed(_v, p_work) a, jsonb_array_elements(fv.page_files(array[p_student], a, p_student)) with ordinality x (f, n)), '[]'));
end;
$$;

create function student_submit.group_file_links(p_session text, p_student uuid, p_work uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student);
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    return jsonb_build_object('ok', true, 'bucket', 'student-photos', 'files', coalesce((
        select fv.page_files(fv.mates(p_student, a), a, p_student) from fv.listed(_v, p_work) a), '[]'));
end;
$$;

-- How much each of a student's groups has handed in.
create function student_submit.group_work(p_session text, p_student uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student);
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    return jsonb_build_object('ok', true, 'assessments', (
        select coalesce(jsonb_agg(jsonb_build_object(
                   'id', a.id, 'members', cardinality(fv.mates(p_student, a)), 'sent', w.sent > 0, 'pages', w.pages,
                   'you_sent', w.mine > 0, 'first_sent_at', w.first)
                   order by a.assigned nulls first, a.position, a.created_at, a.id), '[]')
          from fv.assessment a
         cross join lateral (
             select count(distinct h.id) as sent, count(f.id) as pages, min(h.created_at) as first,
                    count(distinct h.id) filter (where h.student_id = p_student) as mine
               from fv.handin h
               left join fv.file f on f.handin_id = h.id and f.kind = 'page' and f.gone_at is null and f.arrived_at is not null
              where h.assessment_id = a.id and h.gone_at is null and h.student_id = any (fv.mates(p_student, a))) w
         where a.class_id = _v.class and fv.is_grouped(p_student, a) and fv.is_listed(a, p_student, _v.today)));
end;
$$;

-- Handouts and links, once every file of each is stored. A handout is known by its kind, and one with nothing kept but its
-- pages is a PDF.
create function fv.handout_kind(p fv.file) returns text
language sql immutable set search_path = '' as $$
    select case when p.kind = 'link' then 'link'
                else case p.type when 'text/html' then 'html' when 'text/plain' then 'txt' when 'application/epub+zip' then 'epub'
                                 else 'pdf' end end
$$;

-- The pages of a handout, those stored, in their order.
create function fv.handout_pages(p_handout uuid) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(f.class_id || '/' || f.id order by f.position, f.id), '[]')
      from fv.file f where f.part_of = p_handout and f.gone_at is null and f.arrived_at is not null
$$;

create function fv.handouts(p_assessment uuid) returns setof fv.file
language sql stable set search_path = '' as $$
    select f.* from fv.file f
     where f.assessment_id = p_assessment and f.kind in ('handout', 'link') and f.gone_at is null
       and case fv.handout_kind(f)
               when 'link' then true
               when 'pdf' then fv.handout_pages(f.id) <> '[]' and not exists (
                   select 1 from fv.file g where g.part_of = f.id and g.gone_at is null and g.arrived_at is null)
               else f.arrived_at is not null end
$$;

create function fv.page_handouts(p_assessment uuid) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object(
               'id', f.id, 'kind', fv.handout_kind(f), 'title', f.title, 'url', f.url,
               'page_count', case when fv.handout_kind(f) = 'pdf' then jsonb_array_length(fv.handout_pages(f.id)) end)
               order by f.position, f.id), '[]')
      from fv.handouts(p_assessment) f
$$;

-- A handout on a piece of work this student has on their page. No row: there is none.
create function fv.handout_for(p_visit fv.visit, p_handout uuid) returns setof fv.file
language sql stable set search_path = '' as $$
    select f.* from fv.file h, fv.listed(p_visit, h.assessment_id) a, fv.handouts(a.id) f
     where h.id = p_handout and f.id = p_handout and f.kind = 'handout'
$$;

create function student_submit.handout_links(p_session text, p_student uuid, p_handout uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student);
    _f fv.file;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _f from fv.handout_for(_v, p_handout);
    if _f.id is null or fv.handout_kind(_f) <> 'pdf' then return fv.no('not_found'); end if;
    return jsonb_build_object(
        'ok', true, 'bucket', 'student-photos', 'resource_id', _f.id, 'assessment_id', _f.assessment_id, 'title', _f.title,
        'page_count', jsonb_array_length(fv.handout_pages(_f.id)),
        'pages', (select jsonb_agg(jsonb_build_object('page', n, 'path', _f.class_id || '/handouts/' || _f.id || '/' || n || '.jpg') order by n)
                    from generate_series(1, jsonb_array_length(fv.handout_pages(_f.id))) n));
end;
$$;

create function student_submit.handout_file(p_session text, p_student uuid, p_handout uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student);
    _f fv.file;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _f from fv.handout_for(_v, p_handout);
    if _f.id is null or fv.handout_kind(_f) = 'pdf' then return fv.no('not_found'); end if;
    return jsonb_build_object(
        'ok', true, 'bucket', 'handout-files', 'resource_id', _f.id, 'assessment_id', _f.assessment_id, 'title', _f.title,
        'kind', fv.handout_kind(_f), 'bytes', _f.bytes, 'path', _f.class_id || '/' || _f.id || '.' || fv.handout_kind(_f));
end;
$$;

-- The PDF its pages were made from, when that was kept.
create function student_submit.handout_original(p_session text, p_student uuid, p_handout uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student);
    _f fv.file;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _f from fv.handout_for(_v, p_handout);
    if _f.id is null or fv.handout_kind(_f) <> 'pdf' then return fv.no('not_found'); end if;
    if _f.arrived_at is null then return jsonb_build_object('ok', true, 'has_original', false, 'resource_id', _f.id); end if;
    return jsonb_build_object(
        'ok', true, 'has_original', true, 'bucket', 'handout-files', 'resource_id', _f.id, 'assessment_id', _f.assessment_id,
        'title', _f.title, 'bytes', _f.bytes, 'path', _f.class_id || '/' || _f.id || '.pdf');
end;
$$;

grant execute on function student_submit.file_links(text, uuid, uuid, text), student_submit.group_file_links(text, uuid, uuid, text),
    student_submit.group_work(text, uuid, text), student_submit.handout_links(text, uuid, uuid, text),
    student_submit.handout_file(text, uuid, uuid, text), student_submit.handout_original(text, uuid, uuid, text)
    to fv_student_submit;
