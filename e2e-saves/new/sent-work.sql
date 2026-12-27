-- For the save tests only, as todays-names.sql is: what students send, under today's table names. A test writes some of it
-- straight in, since only a student's own page can send it, so these take it too, as the new database would hold it.
create function saves.did(p_class uuid, p_student uuid) returns fv.change
language sql set search_path = '' as $$
  select fv.student_change((null, gen_random_uuid(), null, p_class, coalesce(p_student, p_class), null)::fv.visit)
$$;

-- On a rubric, of its rows' competencies.
create function saves.assessment_in() returns trigger language plpgsql set search_path = '' as $$
begin
  new.id := gen_random_uuid();
  insert into fv.assessment (id, class_id, title, rubric_id, assigned, scoring, takes, competencies, number)
  select new.id, new.course_id, new.title, new.rubric_id, new.date_assigned, 'levels',
         case when new.takes_recording then array['recording'] else '{}' end,
         array(select distinct c from fv.criterion r, unnest(r.competencies) c where r.rubric_id = new.rubric_id),
         (saves.did(new.course_id, null)).number;
  return new;
end $$;
create trigger put_in instead of insert on public.assessment for each row execute function saves.assessment_in();

-- Work is in once every file of it is.
create view public.submission as
  select h.id, h.class_id as course_id, h.assessment_id, h.student_id as enrollment_id, h.version, h.on_paper,
         case when h.by_student then 'student' else 'teacher' end as sent_by, h.created_at as sent_at, h.created_at,
         case when exists (select 1 from fv.file f where f.handin_id = h.id and f.gone_at is null and f.arrived_at is null)
              then 'draft' else 'sent' end as state
    from fv.handin h where h.gone_at is null;
create function saves.submission_in() returns trigger language plpgsql set search_path = '' as $$
begin
  new.id := gen_random_uuid();
  new.version := coalesce(new.version, 1);
  insert into fv.handin (id, class_id, student_id, assessment_id, version, by_student, created_at, number)
  values (new.id, new.course_id, new.enrollment_id, new.assessment_id, new.version, new.sent_by = 'student', new.sent_at,
          (saves.did(new.course_id, new.enrollment_id)).number);
  return new;
end $$;
create trigger put_in instead of insert on public.submission for each row execute function saves.submission_in();

create view public.submission_writing as
  select id as submission_id, writing as body, fv.writing_words(writing) as plain, length(fv.writing_words(writing)) as chars
    from fv.handin where gone_at is null and writing is not null;
create function saves.writing_in() returns trigger language plpgsql set search_path = '' as $$
begin
  update fv.handin set writing = new.body where id = new.submission_id;
  return new;
end $$;
create trigger put_in instead of insert on public.submission_writing for each row execute function saves.writing_in();
create view public.writing_draft as
  select student_id as enrollment_id, assessment_id, fv.writing_words(body) as plain from fv.draft;

create view public.recording_part as
  select id, class_id as course_id, assessment_id, student_id as enrollment_id, position, ms, keep, speakers, type as mime,
         bytes as declared_bytes, bytes, 'ready' as status, id::text as path, request_id, arrived_at as ready_at, created_at
    from fv.recording_part;
create function saves.part_in() returns trigger language plpgsql set search_path = '' as $$
begin
  insert into fv.recording_part (id, class_id, assessment_id, student_id, position, ms, keep, speakers, type, bytes,
                                 request_id, arrived_at, created_at)
  values (new.id, new.course_id, new.assessment_id, new.enrollment_id, new.position, new.ms, new.keep, new.speakers, new.mime,
          new.bytes, new.request_id, new.ready_at, new.created_at);
  return new;
end $$;
create trigger put_in instead of insert on public.recording_part for each row execute function saves.part_in();

create view public.submission_recording as
  select id as submission_id, class_id as course_id, null::jsonb as parts, (recording->>'ms')::integer as ms,
         (recording->>'by')::uuid as sent_by, request_id, (recording->>'at')::timestamptz as sent_at
    from fv.handin where gone_at is null and recording is not null;
-- Each part is a file of the hand-in, as a student's own Send makes it (database/functions/student-soundsend.sql).
create function saves.recording_in() returns trigger language plpgsql set search_path = '' as $$
begin
  insert into fv.file (id, class_id, handin_id, kind, position, type, bytes, audio, stored_as, by_student, arrived_at, number)
  select gen_random_uuid(), p.class_id, new.submission_id, 'audio', x.n, p.type, p.bytes,
         jsonb_build_object('part', p.id, 'name', p.name, 'by', p.student_id, 'speakers', p.speakers, 'ms', p.ms,
                            'keep', p.keep, 'peaks', p.peaks), p.id, true, p.arrived_at, h.number
    from jsonb_array_elements(new.parts) with ordinality x (e, n)
    join fv.recording_part p on p.id = (x.e->>'id')::uuid
    join fv.handin h on h.id = new.submission_id;
  update fv.handin
     set recording = jsonb_build_object('ms', new.ms, 'by', new.sent_by, 'at', new.sent_at, 'isLate', false,
                                        'request', new.request_id, 'transcript', null)
   where id = new.submission_id;
  return new;
end $$;
create trigger put_in instead of insert on public.submission_recording for each row execute function saves.recording_in();

create view public.revision_request as
  select gen_random_uuid() as id, class_id as course_id, assessment_id, student_id as enrollment_id,
         put->>'whatToFix' as what_to_fix, null::uuid as first_submission_id
    from fv.mark_part where part = 'revision' and put is not null;
create function saves.request_in() returns trigger language plpgsql set search_path = '' as $$
begin
  perform fv.mark_land(saves.did(new.course_id, new.enrollment_id),
    jsonb_build_object('student', new.enrollment_id, 'work', new.assessment_id, 'part', 'revision',
      'put', jsonb_build_object('whatToFix', new.what_to_fix, 'reviseBy', null, 'criteria', '[]'::jsonb,
        'version', (select version from fv.handin where id = new.first_submission_id), 'first', null, 'isDone', false)));
  return new;
end $$;
create trigger put_in instead of insert on public.revision_request for each row execute function saves.request_in();

-- A teacher's comments on work that is still in: each pinned to the writing, and all of a recording's together.
create view public.writing_comments as
  select m.handin_id as submission_id, m.put->>'text' as text
    from fv.markup m join fv.handin h on h.id = m.handin_id
   where m.file_id is null and m.put ? 'start' and num_nulls(m.gone_at, h.gone_at) = 2;
create view public.recording_comments as
  select m.handin_id as submission_id, jsonb_agg(m.put || jsonb_build_object('id', m.id) order by (m.put->>'place')::integer) as comments
    from fv.markup m join fv.handin h on h.id = m.handin_id
   where m.file_id is null and m.put ? 'at' and num_nulls(m.gone_at, h.gone_at) = 2 group by 1;
