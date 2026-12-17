-- 2026121713_hidden_from_class_reads.sql: the reads beside the class bundle leave out a hidden assessment
-- (2026-12-17). Not applied. Fourth of seven (docs/plans/recently-deleted-plan.md, section 3).
--
-- == What broke, and why this file ==
-- As 2026121712, for the reads the app makes beside the class bundle.
--
-- == What it changes ==
-- get_observations: observations linked to a hidden piece are left out, and their count. get_learning_map and
-- get_student_profile: a hidden piece's competency levels and coverage are left out. list_course_student_profiles:
-- its three newest observations leave out those linked to a hidden piece. get_assessment_detail: a hidden piece
-- answers as one that does not exist. get_withdrawn_student_records: a withdrawn student's marks on a hidden piece,
-- and observations linked to it, are left out.
--
-- == What it does to existing rows ==
-- Nothing.
--
-- == What applying it accepts ==
-- Nothing changes until 2026121716 hides a piece.
--
-- == The checks it makes first ==
-- PostgreSQL 17; 2026121712 is applied; every function it replaces is live's or this file's; the running role owns
-- them.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, version (17 only), search path. ASCII only (an arrow in one comment of
-- get_student_profile is written ->).
--
-- == Locks ==
-- None beyond replacing the functions.
--
-- == How to apply ==
-- After 2026121712, as its own migration named hidden_from_class_reads. Undo: local-test/recently-deleted-13-undo.sql.
--
-- One transaction: all or nothing. Safe to run twice.

begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

-- == 1. The checks, before anything changes ==
do $guard$
declare
    _f    record;
    _md5  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    -- Relied on, as live has them (or as the file before this one leaves them).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('public.get_class_bundle(uuid,bigint)', '00096dab93525bcd824f326900355f92')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Each one this file replaces: live's (first run) or this file's (a second run), owned by the role running this.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.get_assessment_detail(uuid)', '55d1f49f14d78a713eebadfd20417afa', 'public.get_assessment_detail(uuid)', 'c5c028282091a85a98a8008adb062816'),
            ('public.get_learning_map(uuid)', '151c16b70a6f7e70a87985463c62123d', 'public.get_learning_map(uuid)', '7b493867abad66b872aa2c3359b3fcb0'),
            ('public.get_observations(uuid,jsonb,integer,integer)', '184fc8e045969e593ea641901bf2f0c3', 'public.get_observations(uuid,jsonb,integer,integer)', 'd22103887511ce704ee2909610f5482b'),
            ('public.get_student_profile(uuid)', '32fdc89e09de01707c290d60ee3fed64', 'public.get_student_profile(uuid)', '8fe8fb394beb06dd4db28c31882c9b25'),
            ('public.get_withdrawn_student_records(uuid)', 'f0fcd70ecf38d2fdfd8dae40c60cdabf', 'public.get_withdrawn_student_records(uuid)', '600dae121a76247d0cd3f4b5998677f2'),
            ('public.list_course_student_profiles(uuid)', '382e0819ec46b04a2d431b7e00bcb609', 'public.list_course_student_profiles(uuid)', '6a1b6ce01283970193de7d4190f89b6a')
            -- FINGERPRINTS-END
        ) as v(before_sig, before_md5, after_sig, after_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.before_sig))) is distinct from _f.before_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.after_sig))) is distinct from _f.after_md5 then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.',
                _f.before_sig, coalesce(md5(pg_get_functiondef(to_regprocedure(_f.before_sig))), 'absent'), _f.before_md5;
        end if;
        if _f.before_sig <> _f.after_sig and to_regprocedure(_f.before_sig) is not null and to_regprocedure(_f.after_sig) is not null then
            raise exception 'both % and % are there. Nothing was changed.', _f.before_sig, _f.after_sig;
        end if;
        if exists (select 1 from pg_proc where oid in (to_regprocedure(_f.before_sig), to_regprocedure(_f.after_sig)) and proowner <> _me) then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.before_sig, current_user;
        end if;
    end loop;
end
$guard$;

-- == 2. What the app reads beside the class bundle ==
CREATE OR REPLACE FUNCTION public.get_observations(p_course_id uuid, p_filters jsonb DEFAULT '{}'::jsonb, p_page integer DEFAULT 1, p_page_size integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
    _filters jsonb := coalesce(p_filters, '{}'::jsonb);
    _page int := greatest(coalesce(p_page, 1), 1);
    _size int := least(greatest(coalesce(p_page_size, 50), 1), 200);
    _offset int := (_page - 1) * _size;
    _total bigint;
    _ids uuid[];
    _rows jsonb;
    _students_index jsonb;
    _tags_index jsonb;
    _ctags_index jsonb;
    _enr_filter uuid[];
    _sent_filter text[];
    _tag_filter uuid[];
    _ctag_filter uuid[];
    _asmt_filter uuid;
    _search text;
    _since timestamptz;
    _until timestamptz;
begin
    -- Unpack filters.
    if _filters ? 'enrollment_id' and nullif(_filters->>'enrollment_id','') is not null then
        _enr_filter := array[(_filters->>'enrollment_id')::uuid];
    end if;
    if _filters ? 'enrollment_ids' and jsonb_typeof(_filters->'enrollment_ids') = 'array' then
        select array_agg((v #>> '{}')::uuid) into _enr_filter
          from jsonb_array_elements(_filters->'enrollment_ids') v;
    end if;

    if _filters ? 'sentiment' and nullif(_filters->>'sentiment','') is not null then
        _sent_filter := array[_filters->>'sentiment'];
    end if;
    if _filters ? 'sentiments' and jsonb_typeof(_filters->'sentiments') = 'array' then
        select array_agg(v #>> '{}') into _sent_filter
          from jsonb_array_elements(_filters->'sentiments') v;
    end if;

    if _filters ? 'tag_ids' and jsonb_typeof(_filters->'tag_ids') = 'array' then
        select array_agg((v #>> '{}')::uuid) into _tag_filter
          from jsonb_array_elements(_filters->'tag_ids') v;
    end if;
    if _filters ? 'custom_tag_ids' and jsonb_typeof(_filters->'custom_tag_ids') = 'array' then
        select array_agg((v #>> '{}')::uuid) into _ctag_filter
          from jsonb_array_elements(_filters->'custom_tag_ids') v;
    end if;

    if _filters ? 'assessment_id' and nullif(_filters->>'assessment_id','') is not null then
        _asmt_filter := (_filters->>'assessment_id')::uuid;
    end if;
    _search := nullif(_filters->>'search', '');
    _since  := nullif(_filters->>'since', '')::timestamptz;
    _until  := nullif(_filters->>'until', '')::timestamptz;

    -- Find matching observation IDs.
    with
    base as (
      select o.id, o.created_at
        from observation o
       where o.course_id = p_course_id
         and o.follow_up_of is null
         and not exists (select 1 from public.assessment hx where hx.id = o.assessment_id and hx.deleted_at is not null)   -- 2026121712
         and (_sent_filter is null or o.sentiment = any(_sent_filter))
         and (_asmt_filter is null or o.assessment_id = _asmt_filter)
         and (_search     is null or o.body ilike '%' || _search || '%')
         and (_since      is null or o.created_at >= _since)
         and (_until      is null or o.created_at <= _until)
    ),
    filtered as (
      select b.id, b.created_at
        from base b
       where (_enr_filter is null or exists (
               select 1 from observation_student os
                where os.observation_id = b.id and os.enrollment_id = any(_enr_filter)))
         and (_tag_filter is null or exists (
               select 1 from observation_tag ot
                where ot.observation_id = b.id and ot.tag_id = any(_tag_filter)))
         and (_ctag_filter is null or exists (
               select 1 from observation_custom_tag oct
                where oct.observation_id = b.id and oct.custom_tag_id = any(_ctag_filter)))
    ),
    paged as (
      select id from filtered
       order by created_at desc
       offset _offset limit _size
    )
    select count(*) from filtered into _total;

    select array_agg(id) into _ids from (
      select id from observation o
       where o.course_id = p_course_id
         and o.follow_up_of is null
         and not exists (select 1 from public.assessment hx where hx.id = o.assessment_id and hx.deleted_at is not null)   -- 2026121712
         and (_sent_filter is null or o.sentiment = any(_sent_filter))
         and (_asmt_filter is null or o.assessment_id = _asmt_filter)
         and (_search     is null or o.body ilike '%' || _search || '%')
         and (_since      is null or o.created_at >= _since)
         and (_until      is null or o.created_at <= _until)
         and (_enr_filter is null or exists (
               select 1 from observation_student os
                where os.observation_id = o.id and os.enrollment_id = any(_enr_filter)))
         and (_tag_filter is null or exists (
               select 1 from observation_tag ot
                where ot.observation_id = o.id and ot.tag_id = any(_tag_filter)))
         and (_ctag_filter is null or exists (
               select 1 from observation_custom_tag oct
                where oct.observation_id = o.id and oct.custom_tag_id = any(_ctag_filter)))
       order by o.created_at desc
       offset _offset limit _size
    ) x;

    -- Hydrate rows.
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', o.id, 'body', o.body,
             'sentiment', o.sentiment, 'context_type', o.context_type,
             'assessment_id', o.assessment_id,
             'created_at', o.created_at, 'updated_at', o.updated_at,
             'dims', to_jsonb(coalesce(o.dims, '{}'::text[])),
             'level', o.level,
             'enrollment_ids', coalesce((
                select jsonb_agg(os.enrollment_id)
                  from observation_student os where os.observation_id = o.id
             ), '[]'::jsonb),
             'tag_ids', coalesce((
                select jsonb_agg(ot.tag_id)
                  from observation_tag ot where ot.observation_id = o.id
             ), '[]'::jsonb),
             'custom_tag_ids', coalesce((
                select jsonb_agg(oct.custom_tag_id)
                  from observation_custom_tag oct where oct.observation_id = o.id
             ), '[]'::jsonb)
           ) order by o.created_at desc), '[]'::jsonb)
      into _rows
      from observation o
     where o.id = any(coalesce(_ids, '{}'::uuid[]));

    -- Students index: limited to the enrollments referenced by the page.
    select coalesce(jsonb_object_agg(e.id, jsonb_build_object(
             'first_name', s.first_name,
             'last_name',  s.last_name,
             'preferred_name', s.preferred_name,
             'roster_position', e.roster_position
           )), '{}'::jsonb)
      into _students_index
      from enrollment e
      join student s on s.id = e.student_id
     where e.id in (
       select os.enrollment_id from observation_student os
        where os.observation_id = any(coalesce(_ids, '{}'::uuid[]))
     );

    -- Tags index: all tags referenced by the page.
    select coalesce(jsonb_object_agg(t.id, jsonb_build_object(
             'code', t.code, 'label', t.label, 'section_id', t.section_id
           )), '{}'::jsonb)
      into _tags_index
      from tag t
     where t.id in (
       select ot.tag_id from observation_tag ot
        where ot.observation_id = any(coalesce(_ids, '{}'::uuid[]))
     );

    select coalesce(jsonb_object_agg(ct.id, jsonb_build_object('label', ct.label)), '{}'::jsonb)
      into _ctags_index
      from custom_tag ct
     where ct.id in (
       select oct.custom_tag_id from observation_custom_tag oct
        where oct.observation_id = any(coalesce(_ids, '{}'::uuid[]))
     );

    return jsonb_build_object(
      'observations',  _rows,
      'total',         _total,
      'page',          _page,
      'page_size',     _size,
      'has_more',      _offset + _size < _total,
      'students_index',    _students_index,
      'tags_index',        _tags_index,
      'custom_tags_index', _ctags_index,
      -- Follow-ups of the page's observations (2026111703).
      'follow_ups', coalesce((
         select jsonb_agg(jsonb_build_object(
                  'id', f.id, 'follow_up_of', f.follow_up_of, 'kind', f.follow_up_kind, 'body', f.body,
                  'created_at', f.created_at, 'updated_at', f.updated_at) order by f.created_at)
           from observation f where f.follow_up_of = any(coalesce(_ids, '{}'::uuid[]))), '[]'::jsonb)
    );
end; $function$;

CREATE OR REPLACE FUNCTION public.get_learning_map(p_course_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
    _course course%rowtype;
    _groups jsonb;
    _subjects jsonb;
begin
    select * into _course from course where id = p_course_id;
    if not found then
        raise exception 'course not found or not owned';
    end if;

    -- Competency groups (flat list; sections reference them by id).
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', cg.id, 'name', cg.name, 'color', cg.color,
             'display_order', cg.display_order,
             'counts_as_one', cg.counts_as_one
           ) order by cg.display_order, cg.name), '[]'::jsonb)
      into _groups
      from competency_group cg
     where cg.course_id = p_course_id;

    -- Per-tag class_avg: most-recent tag_score per (student, tag), averaged.
    -- Includes only enrollments that are still active (withdrawn_at is null).
    with
    active_enr as (
      select id from enrollment where course_id = p_course_id and withdrawn_at is null
    ),
    -- Most-recent tag_score per (enrollment, tag): dedup to the latest updated_at.
    latest_ts as (
      select distinct on (ts.enrollment_id, ts.tag_id)
             ts.enrollment_id, ts.tag_id, ts.value + ts.modifier / 3.0 as value
        from (select * from tag_score where value is not null) ts
        join active_enr e on e.id = ts.enrollment_id
        join assessment a on a.id = ts.assessment_id and a.deleted_at is null   -- 2026121712
       order by ts.enrollment_id, ts.tag_id, ts.updated_at desc
    ),
    tag_avg as (
      select tag_id, round(avg(value)::numeric, 2) as class_avg
        from latest_ts
       group by tag_id
    ),
    -- Per-tag coverage: how many course assessments target this tag.
    tag_cov as (
      select at.tag_id, count(distinct at.assessment_id) as coverage
        from assessment_tag at
        join assessment a on a.id = at.assessment_id
       where a.course_id = p_course_id and a.deleted_at is null
       group by at.tag_id
    ),
    -- Tags hydrated with avg + coverage.
    tags_hydrated as (
      select t.id, t.section_id, t.code, t.label, t.i_can_text, t.i_can_statements, t.source_text, t.bank_id, t.display_order,
             tag_avg.class_avg,
             coalesce(tag_cov.coverage, 0) as coverage_count
        from tag t
        join section s on s.id = t.section_id
        left join tag_avg on tag_avg.tag_id = t.id
        left join tag_cov on tag_cov.tag_id = t.id
       where s.course_id = p_course_id
    ),
    -- Group tags into their owning section.
    sections_with_tags as (
      select s.id as section_id, s.subject_id, s.name, s.display_order,
             s.competency_group_id,
             coalesce(jsonb_agg(
               jsonb_build_object(
                 'id', t.id, 'code', t.code, 'label', t.label,
                 'i_can_text', t.i_can_text, 'i_can_statements', to_jsonb(t.i_can_statements), 'source_text', t.source_text,
                 'bank_id', t.bank_id,
                 'display_order', t.display_order,
                 'class_avg', t.class_avg,
                 'coverage_count', t.coverage_count
               ) order by t.display_order, t.label
             ) filter (where t.id is not null), '[]'::jsonb) as tags
        from section s
        left join tags_hydrated t on t.section_id = s.id
       where s.course_id = p_course_id and s.removed_at is null
       group by s.id, s.subject_id, s.name, s.display_order, s.competency_group_id
    ),
    subjects_with_sections as (
      select subj.id, subj.name, subj.display_order,
             coalesce(jsonb_agg(
               jsonb_build_object(
                 'id', sec.section_id,
                 'name', sec.name,
                 'display_order', sec.display_order,
                 'competency_group_id', sec.competency_group_id,
                 'tags', sec.tags
               ) order by sec.display_order, sec.name
             ) filter (where sec.section_id is not null), '[]'::jsonb) as sections
        from subject subj
        left join sections_with_tags sec on sec.subject_id = subj.id
       where subj.course_id = p_course_id
       group by subj.id, subj.name, subj.display_order
    )
    select coalesce(jsonb_agg(
             jsonb_build_object(
               'id', sws.id, 'name', sws.name,
               'display_order', sws.display_order,
               'sections', sws.sections
             ) order by sws.display_order, sws.name
           ), '[]'::jsonb)
      into _subjects
      from subjects_with_sections sws;

    return jsonb_build_object(
      'competency_groups', _groups,
      'subjects', _subjects
    );
end; $function$;

CREATE OR REPLACE FUNCTION public.get_student_profile(p_enrollment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
    enr         enrollment%rowtype;
    stu         student%rowtype;
    course_row  course%rowtype;
    _tree       jsonb;
begin
    select * into enr from enrollment where id = p_enrollment_id;
    if not found then
        raise exception 'enrollment not found or not owned';
    end if;
    select * into stu from student where id = enr.student_id;
    select * into course_row from course where id = enr.course_id;

    -- Compose the competency tree: subjects -> sections -> tags, each tag
    -- carrying the student's latest tag_score value.
    with
    groups as (
      select jsonb_agg(jsonb_build_object(
               'id', cg.id, 'name', cg.name, 'color', cg.color,
               'display_order', cg.display_order
             ) order by cg.display_order, cg.name) as groups_jsonb
        from competency_group cg where cg.course_id = enr.course_id
    ),
    latest_ts as (
      select distinct on (ts.tag_id)
             ts.tag_id, ts.value + ts.modifier / 3.0 as value
        from (select * from tag_score where value is not null) ts
       where ts.enrollment_id = p_enrollment_id
         and not exists (select 1 from public.assessment hx where hx.id = ts.assessment_id and hx.deleted_at is not null)   -- 2026121712
       order by ts.tag_id, ts.updated_at desc
    ),
    tag_rows as (
      select t.id, t.section_id, t.code, t.label, t.i_can_text, t.display_order,
             lts.value as latest_value,
             (select count(distinct at.assessment_id)
                from assessment_tag at
                join assessment a on a.id = at.assessment_id
               where at.tag_id = t.id and a.course_id = enr.course_id and a.deleted_at is null) as coverage_count
        from tag t
        join section s on s.id = t.section_id
        left join latest_ts lts on lts.tag_id = t.id
       where s.course_id = enr.course_id
    ),
    sections_with_tags as (
      select s.id as section_id, s.subject_id, s.name, s.display_order,
             s.competency_group_id,
             fv_section_proficiency(p_enrollment_id, s.id) as proficiency,
             (select to_jsonb(o.*) from section_override o
               where o.enrollment_id = p_enrollment_id and o.section_id = s.id) as override,
             coalesce(jsonb_agg(jsonb_build_object(
               'id', t.id, 'code', t.code, 'label', t.label,
               'i_can_text', t.i_can_text,
               'display_order', t.display_order,
               'latest_value', t.latest_value,
               'coverage_count', t.coverage_count
             ) order by t.display_order, t.label) filter (where t.id is not null), '[]'::jsonb) as tags
        from section s
        left join tag_rows t on t.section_id = s.id
       where s.course_id = enr.course_id and s.removed_at is null
       group by s.id, s.subject_id, s.name, s.display_order, s.competency_group_id
    ),
    subjects_with_sections as (
      select subj.id, subj.name, subj.display_order,
             coalesce(jsonb_agg(jsonb_build_object(
               'id', swt.section_id,
               'name', swt.name,
               'display_order', swt.display_order,
               'competency_group_id', swt.competency_group_id,
               'proficiency', swt.proficiency,
               'override',    swt.override,
               'tags',        swt.tags
             ) order by swt.display_order, swt.name) filter (where swt.section_id is not null), '[]'::jsonb) as sections
        from subject subj
        left join sections_with_tags swt on swt.subject_id = subj.id
       where subj.course_id = enr.course_id
       group by subj.id, subj.name, subj.display_order
    )
    select jsonb_build_object(
      'competency_groups', coalesce((select groups_jsonb from groups), '[]'::jsonb),
      'subjects', coalesce(jsonb_agg(jsonb_build_object(
         'id', sws.id, 'name', sws.name,
         'display_order', sws.display_order,
         'sections', sws.sections
      ) order by sws.display_order, sws.name), '[]'::jsonb)
    )
    into _tree
    from subjects_with_sections sws;

    return jsonb_build_object(
        'student', to_jsonb(stu),
        'enrollment', to_jsonb(enr),
        'course', to_jsonb(course_row),
        'overall_proficiency',
            case when course_row.grading_system in ('proficiency','both')
                 then fv_overall_proficiency(p_enrollment_id, enr.course_id)
                 else null end,
        'letter',
            case when course_row.grading_system in ('letter','both')
                 then fv_course_letter_pipeline(p_enrollment_id, enr.course_id)
                 else null end,
        'counts', fv_status_counts(p_enrollment_id, enr.course_id),
        'notes', (
            select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc), '[]'::jsonb)
              from note n where n.enrollment_id = p_enrollment_id
        ),
        'goals', (
            select coalesce(jsonb_agg(to_jsonb(g)), '[]'::jsonb)
              from goal g where g.enrollment_id = p_enrollment_id
        ),
        'reflections', (
            select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb)
              from reflection r where r.enrollment_id = p_enrollment_id
        ),
        'competency_tree', _tree
    );
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_course_student_profiles(p_course_id uuid)
 RETURNS TABLE(student jsonb, enrollment jsonb, overall_proficiency numeric, letter jsonb, counts jsonb, goals jsonb, reflections jsonb, section_overrides jsonb, is_flagged boolean, recent_observations jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    select
        to_jsonb(s.*) as student,
        to_jsonb(e.*) as enrollment,
        case when c.grading_system in ('proficiency','both')
             then fv_overall_proficiency(e.id, e.course_id)
             else null end as overall_proficiency,
        case when c.grading_system in ('letter','both')
             then fv_course_letter_pipeline(e.id, e.course_id)
             else jsonb_build_object('Q', null, 'R', null, 'S', null) end as letter,
        fv_status_counts(e.id, e.course_id) as counts,
        coalesce((
            select jsonb_object_agg(g.section_id::text, g.body)
              from goal g
             where g.enrollment_id = e.id
        ), '{}'::jsonb) as goals,
        coalesce((
            select jsonb_object_agg(
                r.section_id::text,
                jsonb_build_object(
                    'confidence', r.confidence,
                    'text',       r.body,
                    'date',       r.updated_at
                )
            )
              from reflection r
             where r.enrollment_id = e.id
        ), '{}'::jsonb) as reflections,
        coalesce((
            select jsonb_object_agg(
                so.section_id::text,
                jsonb_build_object(
                    'level',      so.level,
                    'reason',     so.reason,
                    'date',       so.updated_at,
                    'calculated', fv_section_proficiency(e.id, so.section_id)
                )
            )
              from section_override so
             where so.enrollment_id = e.id
        ), '{}'::jsonb) as section_overrides,
        e.is_flagged,
        coalesce((
            select jsonb_agg(
                jsonb_build_object(
                    'id',          ro.id,
                    'text',        ro.body,
                    'sentiment',   ro.sentiment,
                    'context',     ro.context_type,
                    'created_at',  ro.created_at,
                    'observed_at', ro.created_at
                )
                order by ro.created_at desc
            )
            from (
                select o.*
                  from observation o
                  join observation_student os on os.observation_id = o.id
                 where o.course_id = e.course_id
                   and os.enrollment_id = e.id
                   and not exists (select 1 from public.assessment hx where hx.id = o.assessment_id and hx.deleted_at is not null)   -- 2026121712
                 order by o.created_at desc
                 limit 3
            ) ro
        ), '[]'::jsonb) as recent_observations
    from enrollment e
    join student s on s.id = e.student_id
    join course c on c.id = e.course_id
    where e.course_id = p_course_id
      and e.withdrawn_at is null
    order by e.roster_position nulls last, s.last_name, s.first_name;
$function$;

CREATE OR REPLACE FUNCTION public.get_assessment_detail(p_assessment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
    _a assessment%rowtype;
    _course course%rowtype;
    _category category%rowtype;  _has_cat bool := false;
    _module module%rowtype;      _has_mod bool := false;
    _rubric rubric%rowtype;      _has_rub bool := false;
    _criteria jsonb;
    _crit_tags jsonb;
    _linked_tags jsonb;
    _cells jsonb;
begin
    -- 2026121712: a piece in Recently Deleted answers as one that does not exist
    select * into _a from assessment where id = p_assessment_id and deleted_at is null;
    if not found then
        raise exception 'assessment not found or not owned';
    end if;
    select * into _course from course where id = _a.course_id;

    if _a.category_id is not null then
        select * into _category from category where id = _a.category_id;
        _has_cat := found;
    end if;
    if _a.module_id is not null then
        select * into _module from module where id = _a.module_id;
        _has_mod := found;
    end if;
    if _a.rubric_id is not null then
        select * into _rubric from rubric where id = _a.rubric_id;
        _has_rub := found;

        select coalesce(jsonb_agg(to_jsonb(c) order by c.display_order, c.name), '[]'::jsonb)
          into _criteria
          from criterion c where c.rubric_id = _a.rubric_id;

        select coalesce(jsonb_agg(jsonb_build_object(
                 'criterion_id', ct.criterion_id,
                 'tag_id',       ct.tag_id,
                 'tag_code',     t.code,
                 'tag_label',    t.label,
                 'section_id',   t.section_id
               )), '[]'::jsonb)
          into _crit_tags
          from criterion_tag ct
          join criterion c on c.id = ct.criterion_id
          join tag t on t.id = ct.tag_id
         where c.rubric_id = _a.rubric_id;
    else
        _criteria := '[]'::jsonb;
        _crit_tags := '[]'::jsonb;
    end if;

    -- Linked tags (via assessment_tag).
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', t.id, 'code', t.code, 'label', t.label,
             'i_can_text', t.i_can_text, 'section_id', t.section_id
           ) order by t.display_order, t.label), '[]'::jsonb)
      into _linked_tags
      from assessment_tag at
      join tag t on t.id = at.tag_id
     where at.assessment_id = p_assessment_id;

    -- Per-cell state for every active enrollment.
    with enrs as (
      select e.id as enrollment_id, e.student_id, e.roster_position, e.is_flagged,
             s.first_name, s.last_name, s.preferred_name
        from enrollment e join student s on s.id = e.student_id
       where e.course_id = _a.course_id and e.withdrawn_at is null
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'enrollment_id',   enrs.enrollment_id,
             'student_id',      enrs.student_id,
             'first_name',      enrs.first_name,
             'last_name',       enrs.last_name,
             'preferred_name',  enrs.preferred_name,
             'roster_position', enrs.roster_position,
             'is_flagged',      enrs.is_flagged,
             'score', (
                select to_jsonb(s) from score s
                 where s.enrollment_id = enrs.enrollment_id
                   and s.assessment_id = p_assessment_id
             ),
             'overall', to_jsonb(fv_assessment_overall(enrs.enrollment_id, p_assessment_id)),
             'rubric_scores', coalesce((
                select jsonb_agg(jsonb_build_object('criterion_id', rs.criterion_id, 'value', rs.value, 'modifier', rs.modifier))
                  from rubric_score rs
                 where rs.enrollment_id = enrs.enrollment_id
                   and rs.assessment_id = p_assessment_id
             ), '[]'::jsonb),
             'tag_scores', coalesce((
                select jsonb_agg(jsonb_build_object('tag_id', ts.tag_id, 'value', ts.value, 'modifier', ts.modifier))
                  from tag_score ts
                 where ts.enrollment_id = enrs.enrollment_id
                   and ts.assessment_id = p_assessment_id
             ), '[]'::jsonb)
           ) order by enrs.roster_position, enrs.last_name, enrs.first_name), '[]'::jsonb)
      into _cells
      from enrs;

    return jsonb_build_object(
      'assessment',     to_jsonb(_a),
      'course',         to_jsonb(_course),
      'category',       case when _has_cat then to_jsonb(_category) else null end,
      'module',         case when _has_mod then to_jsonb(_module)   else null end,
      'rubric',         case when _has_rub then to_jsonb(_rubric)   else null end,
      'criteria',       _criteria,
      'criterion_tags', _crit_tags,
      'linked_tags',    _linked_tags,
      'cells',          _cells
    );
end; $function$;

CREATE OR REPLACE FUNCTION public.get_withdrawn_student_records(p_enrollment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  _withdrawn_at timestamptz;
begin
  select e.withdrawn_at into _withdrawn_at from public.enrollment e where e.id = p_enrollment_id;
  if not found then
    raise exception 'enrollment % not found', p_enrollment_id using errcode = 'P0002';
  end if;
  if _withdrawn_at is null then
    raise exception 'enrollment % is not withdrawn', p_enrollment_id using errcode = '22023';
  end if;

  return jsonb_build_object(
    'scores', coalesce((
      select jsonb_agg(jsonb_build_object(
               'assessment', a.title, 'date', coalesce(a.due_date, a.date_assigned),
               'score_mode', a.score_mode, 'max_points', a.max_points, 'out_of', sc.out_of,
               'value', sc.value, 'modifier', sc.modifier, 'status', sc.status, 'comment', sc.comment)
             order by coalesce(a.due_date, a.date_assigned), a.title)
        from public.score sc
        join public.assessment a on a.id = sc.assessment_id and a.deleted_at is null   -- 2026121712
       where sc.enrollment_id = p_enrollment_id), '[]'::jsonb),
    'tag_scores', coalesce((
      select jsonb_agg(jsonb_build_object(
               'assessment', a.title, 'date', coalesce(a.due_date, a.date_assigned),
               'code', t.code, 'competency', t.label,
               'value', ts.value, 'modifier', ts.modifier)
             order by coalesce(a.due_date, a.date_assigned), a.title, t.label)
        from public.tag_score ts
        join public.assessment a on a.id = ts.assessment_id and a.deleted_at is null
        join public.tag t on t.id = ts.tag_id
       where ts.enrollment_id = p_enrollment_id), '[]'::jsonb),
    'rubric_scores', coalesce((
      select jsonb_agg(jsonb_build_object(
               'assessment', a.title, 'date', coalesce(a.due_date, a.date_assigned),
               'criterion', c.name, 'value', rs.value, 'modifier', rs.modifier, 'comment', rs.comment, 'beyond', rs.beyond, 'own', rs.own_comment)
             order by coalesce(a.due_date, a.date_assigned), a.title, c.display_order)
        from public.rubric_score rs
        join public.assessment a on a.id = rs.assessment_id and a.deleted_at is null
        join public.criterion c on c.id = rs.criterion_id
       where rs.enrollment_id = p_enrollment_id), '[]'::jsonb),
    'observations', coalesce((
      select jsonb_agg(jsonb_build_object(
               'date', o.created_at, 'sentiment', o.sentiment, 'context', o.context_type, 'body', o.body)
             order by o.created_at)
        from public.observation o
        join public.observation_student os on os.observation_id = o.id
       where os.enrollment_id = p_enrollment_id
         and not exists (select 1 from public.assessment hx where hx.id = o.assessment_id and hx.deleted_at is not null)), '[]'::jsonb)
  );
end;
$function$;

-- == The last check: everything as written ==
do $final$
declare
    _f    record;
    _md5  text;
    _got  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('public.get_assessment_detail(uuid)', 'c5c028282091a85a98a8008adb062816', '', 'authenticated, service_role'),
            ('public.get_learning_map(uuid)', '7b493867abad66b872aa2c3359b3fcb0', '', 'authenticated, service_role'),
            ('public.get_observations(uuid,jsonb,integer,integer)', 'd22103887511ce704ee2909610f5482b', '', 'authenticated, service_role'),
            ('public.get_student_profile(uuid)', '8fe8fb394beb06dd4db28c31882c9b25', '', 'authenticated, service_role'),
            ('public.get_withdrawn_student_records(uuid)', '600dae121a76247d0cd3f4b5998677f2', '', 'authenticated, service_role'),
            ('public.list_course_student_profiles(uuid)', '6a1b6ce01283970193de7d4190f89b6a', '', 'authenticated, service_role')
            -- FINGERPRINTS-END
        ) as v(fn, becomes, old_sig, may)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
        if _f.old_sig <> '' and to_regprocedure(_f.old_sig) is not null then
            _bad := _bad || format('%s is still there', _f.old_sig);
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner
                   -- the edge function's login has its grants on live, and CREATE OR REPLACE keeps them
                   and a.grantee is distinct from to_regrole('fv_student_submit')) x;
        if coalesce(_got, '') is distinct from _f.may then
            _bad := _bad || format('grant: %s may be run by %s, not %s', _f.fn, coalesce(_got, 'its owner only'), _f.may);
        end if;
    end loop;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

commit;
