-- Raises unless this person may be put in this place. They must be the class's owner's, and either the owner is asking,
-- or the one asking already sees them in a class, or this change made them. A place never passes to someone else: its
-- marks are the first person's.
create function fv.person_check(p_change fv.change, p_person uuid, p_was uuid) returns void
language plpgsql stable set search_path = '' as $$
declare
    _owner uuid := fv.class_owner(p_change.class_id);
begin
    if p_was <> p_person or not exists (
        select 1 from fv.person p where p.id = p_person and p.teacher_id = _owner
           and (_owner = p_change.made_by
                or exists (select 1 from fv.student s where s.person_id = p.id and fv.may(s.class_id, 'view'))
                or exists (select 1 from fv.field_line l where l.change_id = p_change.id and l.id = p.id))) then
        raise exception 'not a person this class can have' using errcode = '22023';
    end if;
end;
$$;

-- A person changed: every class they are in takes a number, so a device open on any of them hears of it. Two changes that
-- each want the other's class can meet here; the database then stops one, and its device sends it again.
create function fv.person_tell(p_change fv.change, p_person uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _class  uuid;
    _number bigint;
begin
    update fv.student set number = p_change.number where person_id = p_person and class_id = p_change.class_id;
    for _class in select distinct class_id from fv.student
                   where person_id = p_person and class_id <> p_change.class_id order by class_id loop
        insert into fv.class_log (class_id, number) values (_class, 1)
            on conflict (class_id) do update set number = fv.class_log.number + 1 returning number into _number;
        update fv.student set number = _number where person_id = p_person and class_id = _class;
    end loop;
end;
$$;

-- Delete Permanently: DELETES a withdrawn student from this class for good, with their marks, their work and the marks on
-- it, the parts of recordings they made, their place in groups students made, their reports and what was printed of them, what was noted of them, their goals
-- and what they sent back, the history of it all, their cards, and what was kept of changes that named them. SQL can't
-- delete a stored file, so the names of theirs are left in fv.file_to_remove. The person goes with their last class. There
-- is no Undo. Answers what was passed over: a student who is not there, or is not withdrawn.
create function fv.student_forget(p_change fv.change, p_id uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
    _s    fv.student;
    _ids  uuid[];
    _work uuid[];
begin
    select * into _s from fv.student where id = p_id and class_id = p_change.class_id;
    if _s.gone_at is null then
        return jsonb_build_array(jsonb_build_object('thing', 'student', 'id', p_id, 'part', 'forever',
                                                    'why', case when _s.id is null then 'gone' else 'not withdrawn' end));
    end if;
    _ids := array[_s.id, _s.person_id];
    _work := array(select id from fv.handin where student_id = _s.id);
    _work := _work || array(select id from fv.file where handin_id = any (_work) or class_id = _s.class_id and audio->>'by' = _s.id::text)
                   || array(select id from fv.markup where handin_id = any (_work))
                   || array(select id from fv.try where student_id = _s.id)
                   || array(select id from fv.report where student_id = _s.id)
                   || array(select id from fv.printed where student_id = _s.id)
                   || array(select id from fv.observation where student_id = _s.id)
                   || array(select f.id from fv.followup f join fv.observation o on o.id = f.observation_id
                             where o.student_id = _s.id)
                   || array(select id from fv.progress where student_id = _s.id)
                   || array(select id from fv.selfassessment where student_id = _s.id)
                   || array(select id from fv.reply where student_id = _s.id)
                   || array(select id from fv.feedback where student_id = _s.id)
                   || array(select id from fv.reminder where student_id = _s.id)
                   || array(select id from fv.sticker where student_id = _s.id);
    insert into fv.file_to_remove (class_id, file_id) select class_id, id from fv.file where id = any (_work) and kind <> 'audio';
    perform fv.sound_forget(_s.id, _s.class_id);
    delete from fv.mark_line where student_id = _s.id;
    perform fv.team_forget(_s.id, _s.class_id);
    delete from fv.student where id = _s.id;
    delete from fv.field_line where id = _s.id or id = any (_work);
    if not exists (select 1 from fv.student where person_id = _s.person_id) then
        delete from fv.person where id = _s.person_id;
        delete from fv.field_line where id = _s.person_id;
    end if;
    update fv.change set kept_body = null
     where class_id = _s.class_id
       and exists (select 1 from unnest(_ids || _work) i where strpos(kept_body::text, i::text) > 0);
    -- Nothing is left to tell a device of, so every device takes the class again.
    update fv.class_log set number = number + 1, whole_after = number + 1 where class_id = _s.class_id;
    return '[]';
end;
$$;

-- Takes a student out of every group students made, as if they had never been in it. One with nobody else ever in it goes.
create function fv.team_forget(p_student uuid, p_class uuid) returns void
language sql set search_path = '' as $$
    update fv.team t
       set started_by = nullif(started_by, p_student),
           members = (select coalesce(jsonb_agg(case when m->>'by' = p_student::text then m - 'by' else m end order by n), '[]')
                        from jsonb_array_elements(t.members) with ordinality x (m, n) where m->>'student' <> p_student::text)
     where t.class_id = p_class and strpos(t.members::text, p_student::text) > 0;
    delete from fv.field_line l using fv.team t where l.thing = 'team' and l.id = t.id and t.class_id = p_class and t.members = '[]';
    delete from fv.team where class_id = p_class and members = '[]';
$$;

-- Takes a student out of every recording: the parts they made, wherever they were sent, and their name on others'. The parts
-- themselves go with the student, and each file nobody plays any more is listed (fv.upload_dropped).
create function fv.sound_forget(p_student uuid, p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    delete from fv.file f using fv.handin h
     where h.id = f.handin_id and f.class_id = p_class and f.kind = 'audio' and (h.student_id = p_student or f.audio->>'by' = p_student::text);
    update fv.file set audio = jsonb_set(audio, '{speakers}', (audio->'speakers') - p_student::text)
     where class_id = p_class and kind = 'audio' and audio->'speakers' ? p_student::text;
    update fv.recording_part set speakers = coalesce(nullif(array_remove(speakers, p_student), '{}'), array[student_id])
     where class_id = p_class and p_student = any (speakers);
    update fv.handin set recording = recording - 'by' where class_id = p_class and recording->>'by' = p_student::text;
    update fv.handin set link = link - 'by' where class_id = p_class and link->>'by' = p_student::text;
end;
$$;
