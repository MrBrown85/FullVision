-- What was written about each student and to the class, as today keeps it. An observation of several students, one for each now, stays so.
create or replace function fv_move.dates_day(p jsonb, p_was jsonb) returns jsonb
language sql immutable set search_path = '' as $$
    select coalesce(p_was, '{}') || jsonb_build_object('d', nullif(p->>'due', '')::date - date '1970-01-01', 'late', p->'late', 'until', nullif(p->>'until', '')::date - date '1970-01-01')
$$;

create or replace function fv_move.back_notes(p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    perform fv_move.put_back('public.observation', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select o.id, o.class_id as course_id, o.words as body, o.type as sentiment, o.context as context_type, o.assessment_id, o.starter as template_id,
               array(select t from unnest(o.tags) with ordinality x (t, i) where t not like 'tag:%' order by i) as dims,
               -- Today shows the day it was made.
               case when (o.created_at at time zone c.time_zone)::date is not distinct from o.day or o.day is null then o.created_at
                    else (o.day + time '12:00') at time zone c.time_zone end as created_at
          from fv.observation o join fv.class c on c.id = o.class_id where o.class_id = p_class and o.gone_at is null) r));
    delete from public.observation_student s using fv.observation o where o.id = s.observation_id and o.class_id = p_class and s.enrollment_id <> o.student_id;
    insert into public.observation_student (observation_id, enrollment_id) select id, student_id from fv.observation where class_id = p_class and gone_at is null on conflict do nothing;
    delete from public.observation_tag g using fv.observation o where o.id = g.observation_id and o.class_id = p_class and g.tag_id is distinct from o.competency_id;
    insert into public.observation_tag (observation_id, tag_id)
    select id, competency_id from fv.observation where class_id = p_class and gone_at is null and competency_id is not null on conflict do nothing;
    insert into public.custom_tag (id, course_id, label)
    select distinct fv_move.slot('customtag', p_class::text, substr(t, 5)), p_class, substr(t, 5) from fv.observation o cross join lateral unnest(o.tags) t
     where o.class_id = p_class and o.gone_at is null and t like 'tag:_%' and not exists (select 1 from public.custom_tag x where x.course_id = p_class and x.label = substr(t, 5));
    delete from public.observation_custom_tag g using fv.observation o, public.custom_tag x
     where o.id = g.observation_id and o.class_id = p_class and x.id = g.custom_tag_id and 'tag:' || x.label <> all (o.tags);
    insert into public.observation_custom_tag (observation_id, custom_tag_id)
    select distinct o.id, (select x.id from public.custom_tag x where x.course_id = p_class and x.label = substr(t, 5) order by x.created_at, x.id limit 1)
      from fv.observation o cross join lateral unnest(o.tags) t where o.class_id = p_class and o.gone_at is null and t like 'tag:_%' on conflict do nothing;
    perform fv_move.put_back('public.observation', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select f.id, f.class_id as course_id, coalesce(f.words, '') as body, f.kind as follow_up_kind, f.observation_id as follow_up_of, f.created_at
          from fv.followup f join fv.observation o on o.id = f.observation_id and o.gone_at is null where f.class_id = p_class and f.gone_at is null) r));

    delete from public.goal g using fv.progress p, public.tag t where p.class_id = p_class and t.id = p.competency_id
       and (g.enrollment_id, g.section_id) = (p.student_id, t.section_id) and (p.goal is null or p.gone_at is not null) and btrim(g.body) <> '';
    delete from public.reflection g using fv.progress p, public.tag t where p.class_id = p_class and t.id = p.competency_id
       and (g.enrollment_id, g.section_id) = (p.student_id, t.section_id) and (p.said is null or p.gone_at is not null);
    delete from public.section_override g using fv.progress p, public.tag t where p.class_id = p_class and t.id = p.competency_id
       and (g.enrollment_id, g.section_id) = (p.student_id, t.section_id) and (p.level is null or p.gone_at is not null);
    perform fv_move.put_back('public.goal', 'enrollment_id, section_id', (select jsonb_agg(to_jsonb(r)) from (
        select p.student_id as enrollment_id, t.section_id, p.goal->'words' as body, p.goal->'at' as updated_at
          from fv.progress p join public.tag t on t.id = p.competency_id where p.class_id = p_class and p.gone_at is null and p.goal is not null) r));
    perform fv_move.put_back('public.reflection', 'enrollment_id, section_id', (select jsonb_agg(to_jsonb(r)) from (
        select p.student_id as enrollment_id, t.section_id, fv_move.or_was(p.said->>'words', o.body) as body, p.said->'confidence' as confidence, p.said->'at' as updated_at
          from fv.progress p join public.tag t on t.id = p.competency_id left join public.reflection o on (o.enrollment_id, o.section_id) = (p.student_id, t.section_id)
         where p.class_id = p_class and p.gone_at is null and p.said is not null) r));
    perform fv_move.put_back('public.section_override', 'enrollment_id, section_id', (select jsonb_agg(to_jsonb(r)) from (
        select p.student_id as enrollment_id, t.section_id, p.level->'level' as level, case when p.level->>'reason' = '—' then o.reason else p.level->>'reason' end as reason, p.level->'at' as updated_at
          from fv.progress p join public.tag t on t.id = p.competency_id left join public.section_override o on (o.enrollment_id, o.section_id) = (p.student_id, t.section_id)
         where p.class_id = p_class and p.gone_at is null and p.level is not null) r));

    perform fv_move.put_back('public.core_self_assessment', 'enrollment_id, core_id, term_key', (select jsonb_agg(to_jsonb(r)) from (
        select s.student_id as enrollment_id, c.core as core_id, k.key as term_key, c.put->'step' as level, fv_move.or_was(c.put->>'words', o.body) as body,
               fv_move.or_was(c.put->>'goal', o.goal) as goal, c.put->'at' as updated_at
          from fv.selfassessment s cross join lateral (values ('COM', s.com), ('COL', s.col), ('CT', s.ct), ('CRT', s.crt), ('PPI', s.ppi), ('PAR', s.par), ('SAR', s.sar)) c (core, put)
         cross join lateral (select coalesce((select a.term_key from public.core_self_assessment a where a.enrollment_id = s.student_id and a.core_id = c.core
                    and coalesce(nullif(regexp_replace(a.term_key, '\D', '', 'g'), ''), '0')::smallint = s.term order by a.updated_at desc limit 1), 'T' || s.term) as key) k
          left join public.core_self_assessment o on (o.enrollment_id, o.core_id, o.term_key) = (s.student_id, c.core, k.key)
         where s.class_id = p_class and s.gone_at is null and c.put is not null) r));

    perform fv_move.put_back('public.no_school_day', 'course_id, day', (select jsonb_agg(to_jsonb(r)) from (
        select n.class_id as course_id, n.day, n.gone_at is null as is_off, coalesce(o.changed_at, now()) as changed_at,
               (select coalesce(jsonb_agg(jsonb_build_object('aid', x.m->'work', 'from', fv_move.dates_day(x.m->'from', w.was->'from'), 'to', fv_move.dates_day(x.m->'to', w.was->'to')) order by x.i), '[]')
                  from jsonb_array_elements(n.moves) with ordinality x (m, i)
                  left join lateral (select v as was from jsonb_array_elements(o.moves) v where v->>'aid' = x.m->>'work' limit 1) w on true) as moves
          from fv.noschool n left join public.no_school_day o on (o.course_id, o.day) = (n.class_id, n.day) where n.class_id = p_class) r));
end;
$$;

create or replace function fv_move.back_forms(p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    perform fv_move.put_back('public.questionnaire', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select f.id, f.class_id as course_id, f.kind, f.title, f.about as theme, f.report as report_period, f.template as template_id,
               (select p.id from fv.form p where p.id = f.parent_id and p.gone_at is null) as parent_id, f.opens as opens_on, f.closes as closes_on, f.is_on,
               f.family_words as myed_comment, f.created_at from fv.form f where f.class_id = p_class and f.gone_at is null) r));
    perform fv_move.put_back('public.question', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select q.id, q.form_id as questionnaire_id, coalesce(q.words, '') as prompt, q.kind, q.options, q.cores as core_ids, q.repeated as repeated_key, q.is_private as teacher_only,
               q.translations as prompt_translations, q.position as display_order, q.gone_at is not null as archived, coalesce(q.gone_at, o.updated_at, now()) as updated_at
          from fv.ask q join fv.form f on f.id = q.form_id and f.gone_at is null left join public.question o on o.id = q.id where q.class_id = p_class) r));
    perform fv_move.put_back('public.response', 'id', (select jsonb_agg(jsonb_build_object('id', r.id, 'questionnaire_id', r.form_id, 'enrollment_id', r.student_id, 'submitted_at', r.sent_at))
                                                         from fv.reply r join fv.form f on f.id = r.form_id and f.gone_at is null where r.class_id = p_class and r.gone_at is null));
    delete from public.answer a using fv.reply r where r.id = a.response_id and r.class_id = p_class and not r.answers ? a.question_id::text;
    perform fv_move.put_back('public.answer', 'response_id, question_id', (select jsonb_agg(to_jsonb(x)) from (
        select r.id as response_id, e.key as question_id, e.value->'num' as value_num, e.value->'text' as value_text, e.value->'json' as value_json
          from fv.reply r join fv.form f on f.id = r.form_id and f.gone_at is null cross join lateral jsonb_each(r.answers) e where r.class_id = p_class and r.gone_at is null) x));

    delete from public.feedback_reflection t using fv.feedback f where f.id = t.id and f.class_id = p_class and f.gone_at is not null;
    perform fv_move.put_back('public.feedback_reflection', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select f.id, f.class_id as course_id, f.assessment_id, f.student_id as enrollment_id, case when f.makes_sense then 'yes' else 'not_sure' end as makes_sense, f.question,
               f.plan, f.plan_at, f.went_well, f.sent_at, f.answer->'words' as answer, f.answer->'at' as answered_at, f.answer_seen_at,
               case f.makes_sense_now when true then 'yes' when false then 'not_sure' end as sense_now, coalesce(f.followup_at, o.sense_now_at) as sense_now_at, f.followup as follow_up,
               f.followup_answer->'words' as follow_up_answer, f.followup_answer->'at' as follow_up_answered_at, f.followup_seen_at as follow_up_answer_seen_at
          from fv.feedback f left join public.feedback_reflection o on o.id = f.id where f.class_id = p_class and f.gone_at is null) r));
end;
$$;

create or replace function fv_move.back_bulletins(p_class uuid) returns void
language plpgsql set search_path = '' as $$
declare
    _count bigint;
begin
    perform fv_move.put_back('public.bulletin', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select b.id, b.class_id as course_id, b.kind, fv_move.or_was(b.words, t.body) as body, b.link as link_url, b.link_title, b.is_pinned as pinned, b.pinned_until, b.assessment_id, b.reactions_on,
               b.edited_at, b.posted_at, (select max(m.created_at) from fv.reminder m where m.bulletin_id = b.id and m.student_id is null and m.gone_at is null) as shown_again_at
          from fv.bulletin b left join public.bulletin t on t.id = b.id where b.class_id = p_class and b.gone_at is null) r));
    -- A file goes by its first page: today's own when it has one with it.
    with f as (
        select b.id as bulletin, x.i, x.f, coalesce(o.id, fv_move.slot('bulletinfile', x.f->'pages'->>0)) as id, jsonb_array_length(x.f->'pages') as pages
          from fv.bulletin b cross join lateral jsonb_array_elements(b.files) with ordinality x (f, i)
          left join public.bulletin_file o on o.bulletin_id = b.id and fv_move.slot('page', o.id::text, '1')::text = x.f->'pages'->>0
         where b.class_id = p_class and b.gone_at is null and jsonb_array_length(coalesce(nullif(x.f->'pages', 'null'), '[]')) > 0),
    sent as (
        select fv_move.sends(p_class, 'bulletin-files', concat_ws('/', p_class, f.id, p.n) || '.jpg', p.page, g.bytes, g.sha256), g.bytes, f.id
          from f cross join lateral jsonb_array_elements_text(f.f->'pages') with ordinality p (page, n) join fv.file g on g.id::text = p.page and g.arrived_at is not null),
    gone as (delete from public.bulletin_file t using fv.bulletin b where b.id = t.bulletin_id and b.class_id = p_class and t.status = 'ready' and t.id not in (select id from f))
    select fv_move.put_back('public.bulletin_file', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select f.id, p_class as course_id, f.bulletin as bulletin_id, f.f->'kind' as kind, coalesce(nullif(btrim(f.f->>'name'), ''), 'File') as title, f.pages as page_count,
               coalesce(o.bytes, (select least(sum(s.bytes), f.pages * 2097152::bigint) from sent s where s.id = f.id), 1) as bytes, 'ready' as status,
               coalesce(case when o.position is not null and o.position = f.i then o.position end, f.i) as position
          from f left join public.bulletin_file o on o.id = f.id) r))
         + (select count(*) from sent) into strict _count;   -- counted, so that each is listed though today has its size already
    delete from public.bulletin_reminder t using fv.reminder m where m.class_id = p_class and m.gone_at is not null and (t.bulletin_id, t.enrollment_id) = (m.bulletin_id, m.student_id);
    perform fv_move.put_back('public.bulletin_reminder', 'bulletin_id, enrollment_id', (select jsonb_agg(to_jsonb(r)) from (
        select m.bulletin_id, m.student_id as enrollment_id, max(m.created_at) as reminded_at from fv.reminder m join fv.bulletin b on b.id = m.bulletin_id and b.gone_at is null
         where m.class_id = p_class and m.gone_at is null and m.student_id is not null group by 1, 2) r));
    perform fv_move.put_back('public.bulletin_seen', 'bulletin_id, enrollment_id', (select jsonb_agg(jsonb_build_object('bulletin_id', r.bulletin_id, 'enrollment_id', r.student_id, 'seen_at', r.seen_at))
        from fv.bulletin_reader r join fv.bulletin b on b.id = r.bulletin_id and b.gone_at is null where r.class_id = p_class));
    delete from public.bulletin_reaction t using fv.bulletin_reader r where r.class_id = p_class and r.reaction is null and (t.bulletin_id, t.enrollment_id) = (r.bulletin_id, r.student_id);
    perform fv_move.put_back('public.bulletin_reaction', 'bulletin_id, enrollment_id', (select jsonb_agg(jsonb_build_object('bulletin_id', r.bulletin_id, 'enrollment_id', r.student_id, 'word', r.reaction))
        from fv.bulletin_reader r join fv.bulletin b on b.id = r.bulletin_id and b.gone_at is null where r.class_id = p_class and r.reaction is not null));
end;
$$;

create or replace function fv_move.back_reports(p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    delete from public.term_rating t using fv.report r where r.class_id = p_class and r.gone_at is not null and (t.enrollment_id, t.term) = (r.student_id, r.report);
    perform fv_move.put_back('public.term_rating', 'enrollment_id, term', (select jsonb_agg(to_jsonb(x)) from (
        select r.student_id as enrollment_id, r.report as term, fv_move.or_was(r.words, t.narrative_html) as narrative_html, r.approved->'at' as approved_at, r.record as draft_meta,
               r.basis as reporting_basis, r.deadline as ie_deadline, r.absences, r.lates,
               jsonb_strip_nulls(coalesce(t.habits, '{}') || jsonb_build_object('completes', r.completes, 'ready', r.ready, 'others', r.others, 'part', r.part, 'feedback', r.feedback, 'devices', r.devices)) as habits
          from fv.report r left join public.term_rating t on (t.enrollment_id, t.term) = (r.student_id, r.report) where r.class_id = p_class and r.gone_at is null) x));
    delete from public.term_rating_assessment x using public.term_rating t, fv.report r
     where t.id = x.term_rating_id and r.class_id = p_class and (t.enrollment_id, t.term) = (r.student_id, r.report) and x.assessment_id is distinct from r.piece_id;
    insert into public.term_rating_assessment (term_rating_id, assessment_id)
    select t.id, r.piece_id from fv.report r join public.term_rating t on (t.enrollment_id, t.term) = (r.student_id, r.report)
     where r.class_id = p_class and r.gone_at is null and r.piece_id is not null on conflict do nothing;
    delete from public.term_rating_observation x using public.term_rating t, fv.report r
     where t.id = x.term_rating_id and r.class_id = p_class and (t.enrollment_id, t.term) = (r.student_id, r.report) and x.observation_id <> all (coalesce(r.quotes, '{}'));
    insert into public.term_rating_observation (term_rating_id, observation_id)
    select t.id, o.id from fv.report r join public.term_rating t on (t.enrollment_id, t.term) = (r.student_id, r.report) cross join lateral unnest(r.quotes) q
      join fv.observation o on o.id = q and o.gone_at is null where r.class_id = p_class and r.gone_at is null on conflict do nothing;

    perform fv_move.put_back('public.report_issue', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select p.copy_id as id, p.class_id as course_id, min(p.report) as term, min(p.paper) as paper, min(p.printed_at) as issued_at, fv_move.owner(p_class) as issued_by, count(*) as student_count
          from fv.printed p where p.class_id = p_class and p.gone_at is null and p.copy_id is not null group by 1, 2) r));
    perform fv_move.put_back('public.report_issue_student', 'issue_id, enrollment_id', (select jsonb_agg(to_jsonb(r)) from (
        select p.copy_id as issue_id, p.student_id as enrollment_id, p.sheets, p.hash, p.pages as html from fv.printed p where p.class_id = p_class and p.gone_at is null and p.copy_id is not null) r));
    perform fv_move.put_back('public.rubric_print', 'enrollment_id, assessment_id', (select jsonb_agg(to_jsonb(r)) from (
        select distinct on (p.student_id, p.assessment_id) p.student_id as enrollment_id, p.assessment_id, p.hash as content_hash, p.printed_at
          from fv.printed p where p.class_id = p_class and p.gone_at is null and p.assessment_id is not null order by p.student_id, p.assessment_id, p.printed_at desc) r));
end;
$$;

-- What students are in the middle of.
create or replace function fv_move.back_under_way(p_class uuid) returns void
language plpgsql set search_path = '' as $$
begin
    delete from public.writing_draft t where t.course_id = p_class and not exists (select 1 from fv.draft d where (d.student_id, d.assessment_id) = (t.enrollment_id, t.assessment_id));
    perform fv_move.put_back('public.writing_draft', 'enrollment_id, assessment_id', (select jsonb_agg(to_jsonb(r)) from (
        select student_id as enrollment_id, assessment_id, class_id as course_id, body, public._writing_plain(body) as plain, length(public._writing_plain(body)) as chars, rev, saved_at
          from fv.draft where class_id = p_class) r));
    perform fv_move.put_back('public.recording_part', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select p.id, p.class_id as course_id, p.assessment_id, p.student_id as enrollment_id, p.request_id, p.position, p.name, p.ms, p.keep, p.peaks, p.speakers, p.type as mime,
               p.bytes, coalesce(o.declared_bytes, p.bytes) as declared_bytes, p.sha256, p.plays as file_id, 'ready' as status, p.created_at, p.updated_at, p.arrived_at as ready_at, p.gone_at as removed_at,
               concat_ws('/', p.class_id, p.assessment_id, p.student_id, coalesce(p.plays, p.id)) as path
          from fv.recording_part p left join public.recording_part o on o.id = p.id where p.class_id = p_class and p.arrived_at is not null) r));
    perform fv_move.sends(p_class, 'student-audio', concat_ws('/', p.class_id, p.assessment_id, p.student_id, p.id), p.id::text, p.bytes, p.sha256)
       from fv.recording_part p where p.class_id = p_class and p.arrived_at is not null and p.gone_at is null and p.plays is null;
    delete from public.recording_take t where t.course_id = p_class and t.device_hash is not null and not exists (select 1 from fv.take k where (k.student_id, k.assessment_id) = (t.enrollment_id, t.assessment_id));
    perform fv_move.put_back('public.recording_take', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select id, class_id as course_id, assessment_id, student_id as enrollment_id, type as mime, device as device_hash, lengths as piece_ms, named as links_to, named_at as links_at, started_at
          from fv.take where class_id = p_class) r));

    -- Today's always says who started a group. On the new side nobody did once that student is deleted for good: then it is who
    -- today's side has (280-forget.sql), or the longest member, one still in it first.
    perform fv_move.put_back('public.assessment_team', 'id', (select jsonb_agg(to_jsonb(r)) from (
        select t.id, t.class_id as course_id, t.assessment_id, t.code,
               coalesce(t.started_by, o.started_by, (select (m->>'student')::uuid from jsonb_array_elements(t.members) with ordinality x (m, n) order by m->>'left' is not null, n limit 1)) as started_by, t.created_at, t.asked_at,
               case when fv_move.is_standing(t) then fv_move.in_team(t.members) end as synced,
               case when t.gone_at is not null then 'ended' when t.answer is not null then t.answer->>'said' when t.needs_ok then 'asking' else 'ok' end as state,
               case when t.gone_at is not null then coalesce(o.answered_at, t.gone_at) when t.answer is not null then coalesce(o.answered_at, now()) end as answered_at
          from fv.team t left join public.assessment_team o on o.id = t.id where t.class_id = p_class) r));
    update public.assessment_team_member m set left_at = coalesce(m.left_at, (x.m->>'left')::timestamptz), removed_by = (x.m->>'by')::uuid,
           left_why = coalesce(m.left_why, case when x.m->>'by' is not null then 'removed' when t.gone_at is not null then 'ended' else 'left' end)
      from fv.team t cross join lateral jsonb_array_elements(t.members) x (m)
     where t.class_id = p_class and m.team_id = t.id and m.enrollment_id::text = x.m->>'student' and m.joined_at = (x.m->>'joined')::timestamptz and x.m->>'left' is not null and m.left_at is null;
    insert into public.assessment_team_member (team_id, assessment_id, course_id, enrollment_id, joined_at, left_at, left_why, removed_by)
    select t.id, t.assessment_id, t.class_id, (x.m->>'student')::uuid, (x.m->>'joined')::timestamptz, (x.m->>'left')::timestamptz,
           case when x.m->>'left' is null then null when x.m->>'by' is not null then 'removed' when t.gone_at is not null then 'ended' else 'left' end, (x.m->>'by')::uuid
      from fv.team t cross join lateral jsonb_array_elements(t.members) x (m)
     where t.class_id = p_class and not exists (select 1 from public.assessment_team_member m where m.team_id = t.id and m.enrollment_id::text = x.m->>'student' and m.joined_at = (x.m->>'joined')::timestamptz)
     order by x.m->>'left' is null;
end;
$$;
