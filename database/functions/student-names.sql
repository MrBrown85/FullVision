-- The page's server checks the name of every file it is given, against the layout today's buckets have. So it is given
-- names in that layout, and asks student_submit.stored_as what each is in the one bucket here, "work": <class>/<file>.
-- The layout goes when that server no longer checks it.
create function fv.page_name(p_class uuid, p_assessment uuid, p_student uuid, p_handin uuid, p_file uuid, p_is_small boolean)
returns text
language sql immutable set search_path = '' as $$
    select concat_ws('/', p_class, p_assessment, p_student, p_handin, p_file) || case when p_is_small then '-thumb.jpg' else '.jpg' end
$$;

-- What a document's name ends with, by its type.
create function fv.document_ending(p_type text) returns text
language sql immutable set search_path = '' as $$
    select x.ending from (values
        ('docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'), ('doc', 'application/msword'),
        ('pages', 'application/vnd.apple.pages'), ('ppt', 'application/vnd.ms-powerpoint'),
        ('pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'),
        ('xls', 'application/vnd.ms-excel'), ('xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
        ('key', 'application/vnd.apple.keynote'), ('numbers', 'application/vnd.apple.numbers'), ('pdf', 'application/pdf')
    ) x (ending, type) where x.type = p_type
$$;

create function fv.document_type(p_ending text) returns text
language sql immutable set search_path = '' as $$
    select x.type from (values
        ('docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'), ('doc', 'application/msword'),
        ('pages', 'application/vnd.apple.pages'), ('ppt', 'application/vnd.ms-powerpoint'),
        ('pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'),
        ('xls', 'application/vnd.ms-excel'), ('xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
        ('key', 'application/vnd.apple.keynote'), ('numbers', 'application/vnd.apple.numbers'), ('pdf', 'application/pdf')
    ) x (ending, type) where x.ending = p_ending
$$;

-- The stored name of one of those. Null: it is none.
create function fv.stored_as(p_name text) returns text
language plpgsql stable set search_path = '' as $$
declare
    _p     text[] := string_to_array(regexp_replace(p_name, '\.[a-z0-9]+$', ''), '/');
    _last  text   := _p[cardinality(_p)];
    _class text   := _p[1];
begin
    if _p[2] = 'handouts' then
        return fv.handout_pages(_p[3]::uuid)->>(_last::integer - 1);
    elsif cardinality(_p) = 3 and _last ~ '^[0-9]+$' then
        -- A file posted with a bulletin is known by its first page.
        return _class || '/' || (select x->'pages'->>(_last::integer - 1) from fv.bulletin b, jsonb_array_elements(b.files) x
                                  where b.class_id::text = _class and x->'pages'->>0 = _p[2]);
    elsif cardinality(_p) = 2 then
        -- A document is known by what it was handed in with; a handout by itself.
        return _class || '/' || coalesce(
            (select u.file_id from fv.original_upload u where u.handin_id::text = _last),
            (select f.id from fv.sending_file f where f.sending_id::text = _last and f.kind = 'original'),
            (select f.id from fv.file f where f.handin_id::text = _last and f.kind = 'original' and f.gone_at is null
              order by f.position, f.id limit 1), _last::uuid);
    end if;
    return _class || '/' || replace(_last, '-thumb', '-small');
exception when data_exception then
    return null;
end;
$$;

create function student_submit.stored_as(p_names text[]) returns jsonb
language sql stable security definer set search_path = '' as $$
    select coalesce(jsonb_object_agg(n, fv.stored_as(n)), '{}') from unnest(p_names) n
$$;
grant execute on function student_submit.stored_as(text[]) to fv_student_submit;
