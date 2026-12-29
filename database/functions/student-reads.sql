-- What a student's page may read of all that isn't their marks: the class's bulletins, the forms they are asked to answer,
-- and what they said about their feedback with its answers. Observations, goals, levels set by hand and notes are the
-- teacher's: nothing here reads them, and nothing a student can reach may.

-- A class's bulletins, for one student: each once every page of the files it was posted with is stored. A file added since is
-- there once it is stored, and moves nothing. The oldest first, but one shown again comes back at that time for whoever
-- hasn't seen it.
create function fv.student_bulletins(p_student uuid) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(x.put || jsonb_build_object('postedAt', x.posted_at) order by x.at, x.id), '[]')
      from (select b.id, p.posted_at,
                   greatest(p.posted_at, case when r.seen_at is null then (
                       select max(m.created_at) from fv.reminder m
                        where m.bulletin_id = b.id and m.gone_at is null
                          and (m.student_id is null or m.student_id = p_student)) end) as at,
                   jsonb_build_object(
                       'id', b.id, 'kind', b.kind, 'words', b.words, 'link', b.link, 'linkTitle', b.link_title,
                       'files', p.files, 'reactionsOn', b.reactions_on, 'editedAt', b.edited_at,
                       'isPinned', b.is_pinned and coalesce(
                           b.pinned_until >= (clock_timestamp() at time zone fv.zone(c.time_zone))::date, true),
                       'pinnedUntil', b.pinned_until,
                       'work', (select a.id from fv.assessment a
                                 where a.id = b.assessment_id and a.gone_at is null and not a.is_draft),
                       'seenAt', r.seen_at, 'reaction', r.reaction) as put
              from fv.student s
              join fv.class c on c.id = s.class_id
              join fv.bulletin b on b.class_id = s.class_id and b.gone_at is null
              left join fv.bulletin_reader r on r.bulletin_id = b.id and r.student_id = s.id
              cross join lateral (
                  select greatest(b.posted_at, max(e.arrived_at) filter (where not e.is_added)) as posted_at,
                         coalesce(bool_and(e.is_whole or e.is_added), true) as is_whole,
                         coalesce(jsonb_agg(e.paper order by e.n) filter (where e.is_whole), '[]') as files
                    from (select w.paper, w.n, coalesce(w.paper->'isAdded' = 'true', false) as is_added,
                                 max(f.arrived_at) as arrived_at, count(*) = count(f.arrived_at) as is_whole
                            from jsonb_array_elements(b.files) with ordinality w (paper, n)
                            cross join jsonb_array_elements_text(w.paper->'pages') g (page)
                            left join fv.file f on f.id = g.page::uuid and f.bulletin_id = b.id and f.gone_at is null
                           group by w.paper, w.n) e) p
             where s.id = p_student and p.is_whole
               and (btrim(b.words) <> '' or b.link is not null or p.files <> '[]')) x
$$;

-- The forms that are on, and those they have sent. Whether one is open today is the page's to say, by its two days.
create function fv.student_forms(p_student uuid) returns jsonb
language sql stable set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object(
               'id', f.id, 'kind', f.kind, 'title', f.title, 'about', f.about, 'parent', f.parent_id,
               'opens', f.opens, 'closes', f.closes, 'isOn', f.is_on, 'sentAt', r.sent_at, 'answers', r.answers,
               'questions', (select coalesce(jsonb_agg(jsonb_build_object(
                                        'id', a.id, 'words', a.words, 'kind', a.kind, 'options', a.options,
                                        'cores', a.cores, 'isPrivate', a.is_private, 'translations', a.translations)
                                        order by a.position, a.id), '[]')
                               from fv.ask a where a.form_id = f.id and a.gone_at is null)) order by f.created_at, f.id), '[]')
      from fv.student s
      join fv.form f on f.class_id = s.class_id and f.gone_at is null
      left join fv.reply r on r.form_id = f.id and r.student_id = s.id and r.gone_at is null
     where s.id = p_student and (f.is_on or r.id is not null)
$$;

create function fv.student_reads(p_student uuid) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'bulletins', fv.student_bulletins(p_student),
        'forms', fv.student_forms(p_student),
        -- Hidden with the grade while the work is taken back.
        'feedback', (select coalesce(jsonb_agg(jsonb_build_object(
                                'id', f.id, 'work', f.assessment_id, 'makesSense', f.makes_sense, 'question', f.question,
                                'plan', f.plan, 'planAt', f.plan_at, 'wentWell', f.went_well, 'sentAt', f.sent_at,
                                'answer', f.answer, 'makesSenseNow', f.makes_sense_now, 'followUp', f.followup,
                                'followUpAnswer', f.followup_answer) order by f.id), '[]')
                       from fv.feedback f join fv.assessment a on a.id = f.assessment_id and a.gone_at is null
                      where f.student_id = p_student and f.gone_at is null
                         and not fv.is_taken_back(p_student, f.assessment_id)))
$$;
