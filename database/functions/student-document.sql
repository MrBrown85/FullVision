-- A document sent as it is, with no pages: Word before 2007, Pages, PowerPoint, Excel, Keynote or Numbers. And the Word file
-- that writing came from, which goes up after the writing is in. The page's server reads each before it counts.
create function student_submit.file_start(p_session text, p_student uuid, p_work uuid, p_kind text, p_ending text, p_bytes bigint,
                                          p_note text, p_plan text, p_request uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _r  jsonb;
    _id uuid;
begin
    if coalesce(p_kind, '') not in ('new', 'replace') or p_bytes is null or p_bytes not between 1 and 20971520
       or coalesce(p_ending, '') not in ('doc', 'pages', 'pptx', 'ppt', 'xlsx', 'xls', 'key', 'numbers') then
        raise exception 'not a document' using errcode = '22023';
    end if;
    _r := fv.send_start(p_session, p_student, p_work, row (p_kind, '[]'::jsonb, p_note, p_plan, p_request, null, p_ending, p_bytes)::fv.start);
    if _r->>'ok' <> 'true' then return _r; end if;
    _id := (_r->>'submission_id')::uuid;
    if _r->>'state' = 'sent' then return jsonb_build_object('ok', true, 'replayed', true, 'submission_id', _id, 'state', 'sent'); end if;
    -- The same request was a send of something else.
    if not exists (select 1 from fv.sending_file where sending_id = _id and kind = 'original' and fv.document_ending(type) = p_ending) then
        return fv.no('not_found');
    end if;
    return _r - array['version', 'files', 'bucket']
        || jsonb_build_object('bucket', 'work-originals', 'path', (select class_id from fv.sending where id = _id) || '/' || _id || '.' || p_ending);
end;
$$;

create function student_submit.file_where(p_session text, p_student uuid, p_sending uuid, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v  fv.visit := fv.visit_of(p_session, p_student, true);
    _f  fv.sending_file;
    _no jsonb;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select f.* into _f from fv.sending s join fv.sending_file f on f.sending_id = s.id and f.kind = 'original' and f.sha256 is null
     where s.id = p_sending and s.student_id = p_student and s.started_at >= now() - interval '2 hours';
    if _f.id is null then return fv.no('not_found'); end if;
    _no := fv.card_may(_v.card, 'finish', 20);
    if _no is not null then return _no; end if;
    return jsonb_build_object('ok', true, 'bucket', 'work-originals', 'kind', fv.document_ending(_f.type),
                              'path', _f.class_id || '/' || p_sending || '.' || fv.document_ending(_f.type));
end;
$$;

-- p_sha256: the fingerprint of what the server read, or null when it isn't a document it takes.
create function student_submit.file_finish(p_session text, p_student uuid, p_sending uuid, p_bytes bigint, p_sha256 text, p_address text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student, true);
    _s fv.sending;
    _f fv.sending_file;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    perform fv.class_lock(_v.class);
    select * into _s from fv.sending where id = p_sending and student_id = p_student;
    select * into _f from fv.sending_file where sending_id = _s.id and kind = 'original';
    if _s.id is not null and _f.id is null then return fv.no('not_found'); end if;
    if _f.sha256 is null and _s.started_at >= now() - interval '2 hours' then
        if p_sha256 is null or p_bytes > _f.bytes then
            delete from fv.sending where id = _s.id;
            return fv.no('not_kept');
        end if;
        update fv.sending_file set bytes = p_bytes, sha256 = p_sha256 where id = _f.id;
    end if;
    return fv.send_finish(p_session, p_student, p_sending, '[]', false) - 'version';
end;
$$;

-- This student's own writing, sent in the last two hours. No row: there is none.
create function fv.just_written(p_student uuid, p_handin uuid) returns setof fv.handin
language sql stable set search_path = '' as $$
    select h.* from fv.handin h where h.id = p_handin and h.student_id = p_student and h.by_student and h.gone_at is null
       and h.writing is not null and h.created_at > now() - interval '2 hours'
$$;

create function student_submit.original_start(p_session text, p_student uuid, p_handin uuid, p_bytes bigint, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v  fv.visit := fv.visit_of(p_session, p_student, true);
    _h  fv.handin;
    _no jsonb;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    select * into _h from fv.just_written(p_student, p_handin);
    if _h.id is null then return fv.no('not_found'); end if;
    _no := fv.card_may(_v.card, 'writing', 900);
    if _no is not null then return _no; end if;
    if p_bytes is null or p_bytes not between 1 and 20971520 then raise exception 'not a document' using errcode = '22023'; end if;
    perform fv.class_lock(_v.class);
    if exists (select 1 from fv.file where handin_id = _h.id and kind = 'original' and gone_at is null) then return fv.no('has_original'); end if;
    delete from fv.original_upload where handin_id = _h.id;
    insert into fv.original_upload (handin_id, class_id, file_id, bytes) values (_h.id, _h.class_id, gen_random_uuid(), p_bytes);
    return jsonb_build_object('ok', true, 'bucket', 'work-originals', 'path', _h.class_id || '/' || _h.id || '.docx',
                              'finish_by', now() + interval '2 hours');
end;
$$;

create function student_submit.original_where(p_session text, p_student uuid, p_handin uuid, p_address text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student, true);
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    if not exists (select 1 from fv.just_written(p_student, p_handin)) then return fv.no('not_found'); end if;
    return coalesce((select jsonb_build_object('ok', true, 'bucket', 'work-originals', 'path', u.class_id || '/' || u.handin_id || '.docx')
                       from fv.original_upload u where u.handin_id = p_handin), fv.no('gone'));
end;
$$;

create function student_submit.original_finish(p_session text, p_student uuid, p_handin uuid, p_bytes bigint, p_sha256 text, p_address text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v fv.visit := fv.visit_of(p_session, p_student, true);
    _u fv.original_upload;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    if not exists (select 1 from fv.just_written(p_student, p_handin)) then return fv.no('not_found'); end if;
    perform fv.class_lock(_v.class);
    select * into _u from fv.original_upload where handin_id = p_handin and started_at >= now() - interval '2 hours';
    if p_sha256 is null then
        delete from fv.original_upload where handin_id = p_handin;
        return fv.no('not_word');
    end if;
    if _u.handin_id is null then
        return coalesce((select jsonb_build_object('ok', true, 'bytes', f.bytes) from fv.file f
                          where f.handin_id = p_handin and f.kind = 'original' and f.gone_at is null limit 1), fv.no('gone'));
    end if;
    insert into fv.file (id, class_id, handin_id, kind, type, bytes, sha256, by_student, arrived_at, number)
    values (_u.file_id, _u.class_id, _u.handin_id, 'original', fv.document_type('docx'), p_bytes, p_sha256, true, clock_timestamp(),
            fv.class_turn(_u.class_id));
    delete from fv.original_upload where handin_id = p_handin;
    return jsonb_build_object('ok', true, 'bytes', p_bytes);
end;
$$;

grant execute on function student_submit.file_start(text, uuid, uuid, text, text, bigint, text, text, uuid, text),
    student_submit.file_where(text, uuid, uuid, text), student_submit.file_finish(text, uuid, uuid, bigint, text, text),
    student_submit.original_start(text, uuid, uuid, bigint, text), student_submit.original_where(text, uuid, uuid, text),
    student_submit.original_finish(text, uuid, uuid, bigint, text, text) to fv_student_submit;
