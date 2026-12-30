-- With the clock stopped, one way: what an old app still saves to today's tables is brought to the new side, and nothing is ever
-- copied back. Today's tables are only read. Of a mark or a comment, only what was changed there comes, and the newer stands where
-- its time is known (293-late-marks.sql). For anything else, what was edited on the new side since both were last the same stands; what
-- was deleted there stays deleted; and a delete on today's side deletes nothing here. A setting changed there is never brought, nor
-- anything else that would change what a student was given or how it counts. What is left is noted, by its id and none of its words.

-- What was left where it is, and why. done_at: it has come since. No one's words or names.
create table if not exists fv_move.left_there (
    class_id uuid        not null references fv.class (id) on delete cascade,   -- or a teacher's own place
    thing    text        not null,
    id       uuid        not null,   -- of a mark, its student
    part     text        not null default '',   -- which field; none: the whole of it. Of a mark, its work, which part, and what that is about
    why      text        not null,   -- changed here since, newer here, may not have been meant, taken off there, a setting, to be pressed here, answered here already, deleted here, deleted there, its place is taken, no place for it here, waits for its files
    noted_at timestamptz not null default now(),
    done_at  timestamptz,
    primary key (class_id, thing, id, part, why)
);

-- What a save moves that fv_move.today_at doesn't hear of: groups, printed reports, cards, retells, and what is a teacher's own.
create or replace function fv_move.today_more(p_class uuid) returns jsonb
language sql stable set search_path = '' as $$
    select case when exists (select 1 from public.teacher where id = p_class) then jsonb_build_array(
        (select jsonb_build_array(count(*), max(o.updated_at)) from public.observation_template o where o.teacher_id = p_class),
        (select jsonb_build_array(count(*), max(c.updated_at)) from public.comment_template c where c.teacher_id = p_class),
        (select jsonb_build_array(count(*), max(d.updated_at)) from public.competency_descriptor d where d.teacher_id = p_class))
    else jsonb_build_array(
        (select jsonb_build_array(count(*), max(t.asked_at), max(t.answered_at)) from public.assessment_team t where t.course_id = p_class),
        (select jsonb_build_array(count(*), max(m.joined_at), max(m.left_at)) from public.assessment_team_member m where m.course_id = p_class),
        (select jsonb_build_array(count(*), max(i.issued_at)) from public.report_issue i where i.course_id = p_class),
        (select jsonb_build_array(count(*), max(k.created_at), max(k.stopped_at)) from public.student_card k join public.enrollment e on e.id = k.enrollment_id where e.course_id = p_class),
        (select jsonb_build_array(count(*), max(l.created_at), max(l.retired_at)) from public.scan_label l join public.enrollment e on e.id = l.enrollment_id where e.course_id = p_class),
        (select jsonb_build_array(count(*), max(t.updated_at)) from public.recording_transcript t join public.submission s on s.id = t.submission_id where s.course_id = p_class),
        (select jsonb_build_array(count(*), max(t.started_at), max(t.reopened_at), max(t.marked_at)) from public.quiz_attempt t join public.assessment a on a.id = t.assessment_id where a.course_id = p_class),
        (select jsonb_build_array(count(*), max(q.updated_at)) from public.quiz_picture q where q.course_id = p_class),
        (select jsonb_build_array(count(*), max(w.updated_at)) from public.quiz_write_later w where w.course_id = p_class),
        (select max(w.changed_at) from public.quiz_written_mark w join public.assessment a on a.id = w.assessment_id where a.course_id = p_class),
        (select jsonb_build_array(count(*), max(v.updated_at)) from public.revision_request v where v.course_id = p_class),
        (select jsonb_build_array(count(*), max(d.updated_at)) from public.dibels_score d join public.assessment a on a.id = d.assessment_id where a.course_id = p_class),
        (select max(m.changed_at) from public.mark_change m join public.assessment a on a.id = m.assessment_id where a.course_id = p_class),
        (select jsonb_build_array(count(*), max(r.reminded_at)) from public.bulletin_reminder r join public.bulletin b on b.id = r.bulletin_id where b.course_id = p_class),
        (select count(*) from public.bulletin_file f where f.course_id = p_class and f.status = 'ready')) end
$$;

-- When today's side last touched a pen mark, a comment on writing, or one at a moment of a recording: with the rest of its page.
create or replace function fv_move.marked_at(p_fields jsonb) returns timestamptz
language sql stable set search_path = '' as $$
    select case when p_fields->>'file' is not null then (select greatest(m.working_at, m.given_at) from public.markup m where m.file_id = (p_fields->>'file')::uuid)
                when p_fields->'put' ? 'at' then (select r.updated_at from public.recording_comments r where r.submission_id = (p_fields->>'handin')::uuid)
                else (select greatest(c.working_at, c.given_at) from public.writing_comments c where c.submission_id = (p_fields->>'handin')::uuid) end
$$;

-- What today's side says (pg_temp.say) and the new side doesn't, changed there since both were last the same. why: it is left, and
-- not brought over. What is brought is dated just after that moment, so anything edited here since, even if it lands later from a
-- device that was offline, is newer.
create or replace function fv_move.late_edits(p_class uuid) returns table (thing text, id uuid, field text, put jsonb, why text, at timestamptz)
language plpgsql set search_path = '' as $$
declare
    _same  timestamptz := coalesce((select w.kept_at from fv_move.watch w where w.class_id = p_class),
                                   (select c.landed_at from fv.change c where c.class_id = p_class and c.number = 1), now());
    _waits uuid[] := array(select w.id from fv_move.waits(p_class) w where w.thing = 'bulletin');
begin
    return query
    with n as materialized (select t.*, t.fields->'here' is distinct from 'false' as is_here from fv_move.things_of(p_class) t),
    gone as materialized (
        select n.id from n left join pg_temp.say s using (thing, id) left join fv_move.agreed a on (a.class_id, a.thing, a.id) = (p_class, n.thing, n.id)
         where n.is_here and (s.id is null and a.id is not null or s.fields->'here' = 'false')),
    differs as materialized (
        select n.thing, n.id, n.is_here, f.field, f.was, x.put
          from n left join pg_temp.say s using (thing, id) left join fv_move.agreed a on (a.class_id, a.thing, a.id) = (p_class, n.thing, n.id)
         cross join lateral jsonb_each(n.fields) f (field, was)
         cross join lateral (select case when s.id is null then 'false' else coalesce(s.fields->f.field, 'null') end as put) x
         where (s.id is not null or f.field = 'here' and a.id is not null) and x.put is distinct from f.was
           and (a.id is null or fv_move.print(x.put) is distinct from a.prints->f.field))
    select d.thing, d.id, d.field, d.put,
           case when d.field = 'here' and d.put = 'false' then 'deleted there'
                when not d.is_here and (d.field <> 'here' or fv_move.edited_here(d.thing, d.id, 'here')) then 'deleted here'
                when d.thing = 'bulletin' and d.field = 'files' and d.id = any (_waits) then 'waits for its files'
                when fv_move.edited_here(d.thing, d.id, d.field) then 'changed here since'
                -- It only lost what was deleted there, which is still here.
                when exists (select 1 from gone g where strpos(d.was::text, g.id::text) > 0 and strpos(d.put::text, g.id::text) = 0) then 'deleted there'
                -- Of these, only words, colours, dates and places come. The rest is how a class is set, or how a mark counts.
                when d.thing in ('class', 'category', 'rubric', 'criterion', 'checkbox', 'assessment', 'passage', 'question', 'try', 'team', 'student', 'progress')
                 and d.field not in ('here', 'name', 'title', 'description', 'words', 'label', 'colour', 'block', 'position', 'assigned', 'due', 'unit', 'person', 'designations', 'isFlagged',
                                     'note', 'goal', 'said') then 'a setting' end,
           greatest(_same, (select max(l.made_at) from fv.field_line l where l.id = d.id and l.thing = d.thing and l.field = d.field)) + interval '1 microsecond'
      from differs d;
end;
$$;

-- What a class has that carries no number.
create or replace function fv_move.unnumbered(p_class uuid) returns bigint
language sql stable set search_path = '' as $$
    select (select count(*) + count(stopped_at) from fv.card where class_id = p_class) + (select count(*) from fv.bulletin_reader where class_id = p_class)
         + (select count(*) from fv.draft where class_id = p_class) + (select count(*) from fv.take where class_id = p_class)
         + (select count(*) from fv.recording_part where class_id = p_class)
         + (select count(*) from fv.student_session_place p join fv.student s on s.id = p.student_id where s.class_id = p_class)
$$;

-- One class, or one teacher's own place, in one transaction: all of what is late, or none. Whoever saves to it on the new side
-- meanwhile waits until this is done.
create or replace function fv_move.bring(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _w       fv_move.watch;
    _own     boolean := exists (select 1 from fv.teacher where id = p_class);
    _teacher uuid := coalesce((select c.teacher_id from public.course c where c.id = p_class), p_class);
    _now     jsonb;
    _more    jsonb;
    _wrong   text;
    _change  fv.change;
    _at      record;
    _before  bigint;
    _count   bigint;
    _passed  jsonb := '[]';   -- what the new side would not take, and why
    _is_first boolean;        -- the first look since the clock last ran
    _same    timestamptz;     -- when both sides were last the same
    _pens    uuid[];          -- what is marked on work here already
begin
    insert into fv_move.watch (class_id) values (p_class) on conflict do nothing;
    select * into _w from fv_move.watch where class_id = p_class for update;
    perform 1 from fv.class_log where class_id = p_class for update;
    -- First, so a save that comes while this runs is found by the next run.
    _now := fv_move.today_at(p_class);
    _more := fv_move.today_more(p_class);

    -- Made here since, or gone from today's side whole, as a class put back here after today's own 30 days: there is nothing there to say.
    if not exists (select 1 from public.course where id = p_class union all select 1 from public.teacher where id = p_class) then
        update fv_move.watch set seen = _now, seen_more = _more, known_at = now(), looked_at = now(), found_at = null, trouble = null where class_id = p_class;
        return;
    end if;

    -- What was deleted for good here has to have left today's side first (280-forget.sql), or it would come back.
    if exists (select 1 from fv_move.forgotten f where f.done_at is null and f.class_id = p_class) then
        update fv_move.watch set trouble = 'waits for the job fv-forget' where class_id = p_class
           and exists (select 1 from fv_move.forgotten f where f.done_at is null and f.class_id = p_class and f.noted_at < now() - interval '1 hour');
        return;
    end if;
    if not _own then
        -- These would change a grade. What else has no place here is only noted, and the rest is brought.
        _wrong := (select string_agg(s.found || ' ' || s.what, '; ') from fv_move.stops(p_class) s
                    where starts_with(s.what, 'work with a factor of 0') or starts_with(s.what, 'students whose id'));
        if _wrong is not null then raise exception 'not brought over: %', _wrong; end if;
    end if;

    -- What today's side says now, by the move itself, done and taken back. A pen mark made here goes by its own id again.
    drop table if exists pg_temp.say;
    create temp table say on commit drop as select s.thing, s.id, s.fields, s.id as as_said from fv_move.said(p_class) s;
    update pg_temp.say s set id = k.id from fv.markup k cross join lateral (values (k.id::text), ('mk-' || k.id)) x (name)
     where k.class_id = p_class and s.thing = 'markup' and s.id = fv_move.slot('markup', coalesce(k.file_id, k.handin_id)::text, x.name);
    -- One that went there and back has two names, and by the older it looks rubbed out.
    delete from pg_temp.say s using (select ctid as at, row_number() over (partition by id order by fields->'here' = 'false', ctid) as n from pg_temp.say where thing = 'markup') x
     where s.ctid = x.at and x.n > 1;

    _is_first := _w.known_at is null or coalesce(_w.known_at < _w.kept_at, false);
    _same := coalesce(_w.kept_at, (select c.landed_at from fv.change c where c.class_id = p_class and c.number = 1), now());
    if _is_first then
        insert into fv_move.known (class_id, thing, id)
        select p_class, 'markup', s.as_said from pg_temp.say s where s.thing = 'markup' and fv_move.marked_at(s.fields) <= _w.kept_at
        union
        select p_class, 'file', s.as_said from pg_temp.say s join fv_move.files(p_class) f on f.id = s.as_said
         where s.thing = 'file' and f.kind in ('original', 'audio') and f.arrived_at <= _w.kept_at
           and not exists (select 1 from fv_move.waiting(p_class) w where w.whole = f.id)
            on conflict do nothing;
        insert into fv_move.agreed (class_id, thing, id, prints)
        select p_class, s.thing, s.id, (select jsonb_object_agg(key, fv_move.print(value)) from jsonb_each(s.fields)) from pg_temp.say s
         where s.thing = 'markup' and s.id <> s.as_said and fv_move.marked_at(s.fields) <= _w.kept_at on conflict do nothing;
    end if;

    drop table if exists pg_temp.edit;
    create temp table edit on commit drop as select * from fv_move.late_edits(p_class);
    if not _own then perform fv_move.marks_look(p_class, _is_first, _w.seen is distinct from _now, _same); end if;
    _before := fv_move.unnumbered(p_class);

    begin
        perform set_config('fv_move.is_alone', 'on', true);
        perform fv.class_turn(p_class);
        insert into fv.change (id, class_id, number, device_id, made_by, made_at, outcome)
        values (gen_random_uuid(), p_class, fv_move.turn(p_class), gen_random_uuid(), _teacher, now(), '{"moved": "late"}') returning * into _change;
        if _own then
            perform fv_move.own(p_class);
        else
            perform fv_move.teacher(_teacher);
            -- But for anyone deleted for good, whom that job has still to delete there.
            delete from fv.person p using fv_move.forgotten f where f.thing = 'person' and p.id = f.id and not exists (select 1 from fv.student t where t.person_id = p.id);
            -- A card stopped there stops here, which makes room for the one that took its place.
            update fv.card n set stopped_at = k.stopped_at from public.student_card k
             where n.class_id = p_class and k.id = n.id and n.stopped_at is null and k.stopped_at > _w.kept_at;
            perform fv_move.map(p_class), fv_move.rubrics(p_class), fv_move.students(p_class), fv_move.cards(p_class), fv_move.work(p_class),
                    fv_move.notes(p_class), fv_move.forms(p_class), fv_move.bulletins(p_class), fv_move.quizzes(p_class), fv_move.reports(p_class);
        end if;
        for _at in select e.at, jsonb_agg(jsonb_build_object('thing', e.thing, 'id', e.id, 'part', e.field, 'put', e.put)) as edits
                     from pg_temp.edit e where e.why is null group by e.at order by e.at loop
            _change.made_at := _at.at;
            _passed := _passed || fv.things_land(_change, _at.edits);
        end loop;
        _count := (select count(*) from pg_temp.edit e where e.why is null) - jsonb_array_length(_passed);
        if not _own then
            -- Shown again there, to one student or to all, after it was shown again before.
            update fv.reminder n set created_at = r.at, number = fv_move.turn(p_class) from (
                select b.id, r.enrollment_id, r.reminded_at from public.bulletin_reminder r join public.bulletin b on b.id = r.bulletin_id where b.course_id = p_class
                union all select b.id, null, b.shown_again_at from public.bulletin b where b.course_id = p_class) r (bulletin, student, at)
             where n.class_id = p_class and n.gone_at is null and n.id = fv_move.slot('reminder', r.bulletin::text, r.student::text) and r.at > n.created_at;
            -- Work, a student or a row of a rubric has just come: what is said of their marks could not be told before.
            if fv_move.turned(p_class) > 0 then perform fv_move.marks_look(p_class, false, false, _same); end if;
            _count := _count + fv_move.marks_land(p_class);
            _pens := array(select k.id from fv.markup k where k.class_id = p_class);
            perform fv_move.handins(p_class), fv_move.markups(p_class), fv_move.under_way(p_class);
            -- What was marked on work there is no student's yet, whatever today's side counts as given.
            update fv.markup k set given = null, given_at = null where k.class_id = p_class and k.number = fv_move.turn(p_class) and k.given is not null and k.id <> all (_pens);
            -- In a class that holds nothing back it all is, as when it is typed here.
            perform fv.mark_return_on_save((select c from fv.change c where c.id = _change.id));
            _count := _count + (select count(*) from fv.report where class_id = p_class and number = fv_move.turn(p_class))
                             + (select count(*) from fv.mark_return where class_id = p_class and number = fv_move.turn(p_class));
        end if;
        _count := _count + fv_move.turned(p_class) + fv_move.unnumbered(p_class) - _before;
        -- Nothing was late: leave no trace of having looked.
        if _count = 0 then raise exception using errcode = 'FV002'; end if;
    exception when sqlstate 'FV002' then null;
    end;
    perform set_config('fv_move.is_alone', '', true);

    update pg_temp.edit e set why = case p->>'why' when 'answered' then 'answered here already' when 'gone' then 'deleted here' else 'changed here since' end
      from jsonb_array_elements(_passed) p where (e.thing, e.id::text, e.field) = (p->>'thing', p->>'id', p->>'part');

    -- What today's side says now is not news again: brought, or left and noted.
    update fv_move.agreed a set prints = a.prints || e.prints
      from (select e.thing, e.id, jsonb_object_agg(e.field, fv_move.print(e.put)) as prints from pg_temp.edit e where e.why is distinct from 'waits for its files' group by 1, 2) e
     where (a.class_id, a.thing, a.id) = (p_class, e.thing, e.id);
    -- Nor is what both sides say, however each came to say it.
    insert into fv_move.agreed as a (class_id, thing, id, prints)
    select p_class, s.thing, s.id, (select jsonb_object_agg(key, fv_move.print(value)) from jsonb_each(s.fields)
                                     where not exists (select 1 from pg_temp.edit e where e.why = 'waits for its files' and (e.thing, e.id, e.field) = (s.thing, s.id, key)))
      from pg_temp.say s join fv_move.things_of(p_class) n using (thing, id)
        on conflict (class_id, thing, id) do update set prints = a.prints || excluded.prints where not a.prints @> excluded.prints;
    insert into fv_move.known (class_id, thing, id)
    select p_class, 'markup', s.as_said from pg_temp.say s join fv.markup k on k.id = s.id where s.thing = 'markup'
    union
    select p_class, 'file', s.as_said from pg_temp.say s join fv.file h on h.handin_id = (s.fields->>'handin')::uuid and h.kind = s.fields->>'kind'
     where s.thing = 'file' and h.kind in ('original', 'audio') and not exists (select 1 from fv_move.waiting(p_class) w where w.whole = s.as_said)
        on conflict do nothing;

    if not _own then perform fv_move.marks_said(p_class); end if;
    insert into fv_move.left_there as l (class_id, thing, id, part, why)
    select p_class, e.thing, e.id, e.field, e.why from pg_temp.edit e where e.why <> 'waits for its files'
    union all
    select p_class, w.thing, w.id, w.part, 'waits for its files' from fv_move.waits(p_class) w
    union all
    select p_class, 'handin', s.id, '', 'its place is taken' from public.submission s
      join fv.handin h on (h.student_id, h.assessment_id, h.version) = (s.enrollment_id, s.assessment_id, s.version) and h.gone_at is null
     where s.course_id = p_class and s.state = 'sent' and not exists (select 1 from fv.handin n where n.id = s.id)
    union all
    select p_class, 'class', p_class, s.found || ' ' || s.what, 'no place for it here' from fv_move.stops(p_class) s where not _own
    union all
    select p_class, 'card', k.id, '', 'its place is taken' from public.student_card k join fv.student s on s.id = k.enrollment_id
     where s.class_id = p_class and not exists (select 1 from fv.card n where n.id = k.id)
        on conflict (class_id, thing, id, part, why) do update set noted_at = now(), done_at = null where l.done_at is not null or l.why not in ('waits for its files', 'its place is taken', 'no place for it here');
    update fv_move.left_there l set done_at = now() where l.class_id = p_class and l.why = 'waits for its files' and l.done_at is null
       and not exists (select 1 from fv_move.waits(p_class) w where (w.thing, w.id, w.part) = (l.thing, l.id, l.part));

    update fv_move.watch set seen = _now, seen_more = _more, known_at = now(), looked_at = now(), trouble = null,
        -- Looked at once more in five minutes: a save under way while this looked may show no sign of itself.
        found_at = case when _w.seen is distinct from _now or _w.seen_more is distinct from _more then now() end
     where class_id = p_class;
end;
$$;

-- A class made in an old app since, which the new side never had: moved whole, as each was.
create or replace function fv_move.bring_new(p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    perform fv_move.move(p_class);
    insert into fv_move.watch as w (class_id, seen, sent, kept_at) values (p_class, fv_move.today_at(p_class), 1, now())
        on conflict (class_id) do update set seen = excluded.seen, sent = excluded.sent, kept_at = excluded.kept_at, trouble = null;
end;
$$;

-- What there is to look at. A class today's side has saved to since it was last looked at; one whose files have come; and each of
-- them once a night, in case a save showed no sign of itself. Nothing else: a run with none is over as soon as it has asked.
create or replace function fv_move.late_classes() returns table (class_id uuid, is_new boolean)
language sql stable set search_path = '' as $$
    select l.class_id, false from fv.class_log l left join fv_move.watch w using (class_id)
     where not fv.class_is_over(l.class_id)
       and (w.known_at is null or w.known_at < w.kept_at or w.found_at < now() - interval '5 minutes'
            or w.seen is distinct from fv_move.today_at(l.class_id) or w.seen_more is distinct from fv_move.today_more(l.class_id)
            or extract(hour from now() at time zone 'America/Vancouver') = 2 and w.looked_at < now() - interval '12 hours'
            or exists (select 1 from fv_move.left_there t where t.class_id = l.class_id and t.why = 'waits for its files' and t.done_at is null
                          and not exists (select 1 from fv_move.waits(l.class_id) x where (x.thing, x.id, x.part) = (t.thing, t.id, t.part))))
    union all
    select c.id, true from public.course c join public.teacher t on t.id = c.teacher_id and t.deleted_at is null
     where c.deleted_at is null and not exists (select 1 from fv.class n where n.id = c.id)
       and not exists (select 1 from fv_move.forgotten f where f.thing = 'class' and f.id = c.id)
$$;

-- Run by a job of its own each ten minutes: `call fv_move.late_all()`. Each class is kept before the next is begun, and one with
-- trouble stops no other: what is wrong is in fv_move.watch, with no one's words in it, and fails this run, so the job's own record
-- says so. The job ends itself once today's tables are deleted. It does nothing while the clock runs, which does all this and more.
create or replace procedure fv_move.late_all()
language plpgsql as $$
declare
    _c     record;
    _wrong text;
    _table text;
    _rule  text;
begin
    if to_regclass('public.course_sync_cursor') is null then
        if exists (select 1 from cron.job where jobname = 'fv-late') then perform cron.unschedule('fv-late'); end if;
        return;
    end if;
    if exists (select 1 from cron.job j where j.jobname = 'fv-move-keep' and to_jsonb(j)->>'active' is distinct from 'false') then return; end if;
    -- A teacher's own things first: an observation names the starter it began with.
    for _c in select x.class_id, x.is_new from fv_move.late_classes() x order by not exists (select 1 from fv.teacher t where t.id = x.class_id), x.class_id loop
        if not pg_try_advisory_xact_lock(hashtext('fv_move.keep')) then exit; end if;
        begin
            set local lock_timeout = '3s';
            if _c.is_new then perform fv_move.bring_new(_c.class_id); else perform fv_move.bring(_c.class_id); end if;
        exception when others then
            get stacked diagnostics _table = table_name, _rule = constraint_name;
            _wrong := concat_ws(', ', _wrong, _c.class_id || ' ' || sqlstate);
            insert into fv_move.watch as w (class_id, trouble) values (_c.class_id, concat_ws(' ', sqlstate, case when sqlstate = 'P0001' then sqlerrm end, nullif(_table, ''), nullif(_rule, '')))
                on conflict (class_id) do update set trouble = excluded.trouble;
        end;
        commit;
    end loop;
    if _wrong <> '' then raise exception 'not brought over: %', _wrong; end if;
end;
$$;
