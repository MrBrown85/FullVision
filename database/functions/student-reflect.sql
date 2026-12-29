-- What a student says of the feedback on a piece of work that was returned to them, and of their teacher's answer.
create function fv.some_words(p jsonb, p_name text, p_most integer) returns text
language plpgsql immutable set search_path = '' as $$
begin
    if coalesce(jsonb_typeof(p->p_name), 'null') not in ('string', 'null') or char_length(btrim(p->>p_name)) > p_most then
        raise exception 'not words' using errcode = '22023';
    end if;
    return nullif(btrim(p->>p_name), '');
end;
$$;

create function student_submit.reflect(p_session text, p_student uuid, p_work uuid, p_said jsonb, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _is_clear boolean := case p_said->>'makes_sense' when 'yes' then true when 'not_sure' then false end;
    _question text    := fv.some_words(p_said, 'question', 1000);
    _plan     text    := fv.some_words(p_said, 'plan', 1000);
    _well     text    := fv.some_words(p_said, 'went_well', 1000);
    _v        fv.visit;
    _a        fv.assessment;
    _f        fv.feedback;
    _no       jsonb;
begin
    if _is_clear is null or p_said - array['makes_sense', 'question', 'plan', 'went_well'] <> '{}'
       or not _is_clear and _question is null or _is_clear and _plan is null then
        raise exception 'not a reflection' using errcode = '22023';
    end if;
    _v := fv.visit_of(p_session, p_student, true);
    if _v.error is not null then return fv.no(_v.error); end if;
    _no := fv.card_may(_v.card, 'reflect', 30);
    if _no is not null then return _no; end if;
    perform fv.class_lock(_v.class);
    if not (select reflect from fv.class where id = _v.class) then return fv.no('reflect_off'); end if;
    select * into _a from fv.listed(_v, p_work);
    if _a.id is null then return fv.no('not_found'); end if;
    if not exists (select 1 from fv.mark_return where student_id = p_student and assessment_id = _a.id and returned_at is not null) then
        return fv.no('not_returned');
    end if;
    select * into _f from fv.feedback where student_id = p_student and assessment_id = _a.id;
    if _f.answer is not null then return fv.no('already_answered'); end if;
    insert into fv.feedback as f (id, class_id, student_id, assessment_id, makes_sense, question, plan, plan_at, went_well, sent_at, number)
    values (gen_random_uuid(), _v.class, p_student, _a.id, _is_clear, _question, _plan, case when _plan is not null then now() end, _well, now(),
            fv.class_turn(_v.class))
        on conflict (student_id, assessment_id) do update
           set makes_sense = _is_clear, question = _question, plan = _plan, went_well = _well, number = excluded.number,
               plan_at = case when f.plan is distinct from _plan then excluded.plan_at else f.plan_at end,
               sent_at = case when (f.makes_sense, f.question, f.plan, f.went_well) is distinct from (_is_clear, _question, _plan, _well)
                              then now() else f.sent_at end
    returning * into _f;
    return jsonb_build_object('ok', true, 'reflection', jsonb_build_object(
        'makes_sense', fv.sense_word(_f.makes_sense), 'question', _f.question, 'plan', _f.plan, 'went_well', _f.went_well, 'sent_at', _f.sent_at));
end;
$$;

create function student_submit.reply(p_session text, p_student uuid, p_work uuid, p_said jsonb, p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _is_clear boolean := case p_said->>'sense_now' when 'yes' then true when 'not_sure' then false end;
    _more     text    := fv.some_words(p_said, 'follow_up', 1000);
    _plan     text    := fv.some_words(p_said, 'plan', 1000);
    _v        fv.visit;
    _f        fv.feedback;
    _no       jsonb;
begin
    if _is_clear is null or p_said - array['sense_now', 'follow_up', 'plan'] <> '{}' or _is_clear and _more is not null
       or not _is_clear and _plan is not null then
        raise exception 'not a reply' using errcode = '22023';
    end if;
    _v := fv.visit_of(p_session, p_student, true);
    if _v.error is not null then return fv.no(_v.error); end if;
    _no := fv.card_may(_v.card, 'reflect', 30);
    if _no is not null then return _no; end if;
    perform fv.class_lock(_v.class);
    if not (select reflect from fv.class where id = _v.class) then return fv.no('reflect_off'); end if;
    select f.* into _f from fv.feedback f join fv.assessment a on a.id = f.assessment_id and a.gone_at is null
     where f.student_id = p_student and f.assessment_id = p_work and f.gone_at is null;
    if _f.id is null then return fv.no('not_found'); end if;
    if fv.is_taken_back(p_student, p_work) then return fv.no('not_returned'); end if;
    if _f.answer is null then return fv.no('not_answered'); end if;
    if _f.followup <> _more then return fv.no('already_asked'); end if;
    update fv.feedback
       set makes_sense_now = _is_clear, followup = coalesce(followup, _more),
           followup_at = case when followup is null and _more is not null then now() else followup_at end, plan = coalesce(_plan, plan),
           plan_at = case when _plan <> plan or plan is null and _plan is not null then now() else plan_at end, number = fv.class_turn(_v.class)
     where id = _f.id returning * into _f;
    return jsonb_build_object('ok', true, 'reflection', jsonb_build_object(
        'sense_now', fv.sense_word(_f.makes_sense_now), 'follow_up', _f.followup, 'plan', _f.plan, 'answer', _f.answer->'words',
        'follow_up_answer', _f.followup_answer->'words'));
end;
$$;

create function student_submit.answer_seen(p_session text, p_student uuid, p_works uuid[], p_address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    _v    fv.visit := fv.visit_of(p_session, p_student);
    _no   jsonb;
    _seen integer;
begin
    if _v.error is not null then return fv.no(_v.error); end if;
    _no := fv.card_may(_v.card, 'seen', 60);
    if _no is not null then return _no; end if;
    update fv.feedback
       set answer_seen_at = case when answer is not null then coalesce(answer_seen_at, now()) end,
           followup_seen_at = case when followup_answer is not null then coalesce(followup_seen_at, now()) end, number = fv.class_turn(_v.class)
     where student_id = p_student and assessment_id = any (p_works)
       and (answer is not null and answer_seen_at is null or followup_answer is not null and followup_seen_at is null);
    get diagnostics _seen = row_count;
    return jsonb_build_object('ok', true, 'seen', _seen);
end;
$$;

grant execute on function student_submit.reflect(text, uuid, uuid, jsonb, text), student_submit.reply(text, uuid, uuid, jsonb, text),
    student_submit.answer_seen(text, uuid, uuid[], text) to fv_student_submit;
