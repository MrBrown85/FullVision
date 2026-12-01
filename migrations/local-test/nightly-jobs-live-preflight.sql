-- Read-only, one statement. Before 2026120107_nightly_jobs_commit.sql: what the first nightly runs after it will do,
-- having not run since Nov 27 2026. Each row is a count; nothing here writes (every function it calls is stable or
-- immutable). The photo job runs at 10:27 UTC and the grade job at 10:47 UTC; files it queues are deleted from Storage
-- by the 10-minute removal worker.
with opened as (
    select c.id, greatest(o.last_opened_at, c.created_at) as last_opened
      from public.course c left join public.course_opened o on o.course_id = c.id
     where c.deleted_at is null),
unopened as (select id from opened where last_opened < now() - interval '365 days'),
cells as (
    select x.enrollment_id, x.assessment_id
      from (select enrollment_id, assessment_id from public.score
            union all select enrollment_id, assessment_id from public.tag_score
            union all select enrollment_id, assessment_id from public.rubric_score
            union all select enrollment_id, assessment_id from public.rubric_check_score
            union all select enrollment_id, assessment_id from public.grade_return) x
      join public.enrollment e on e.id = x.enrollment_id
      join public.assessment a on a.id = x.assessment_id and a.course_id = e.course_id and a.score_mode <> 'dibels'
     group by 1, 2),
drift as (
    select c.*, g.enrollment_id is not null as has_row
      from cells c left join public.grade_return g on g.enrollment_id = c.enrollment_id and g.assessment_id = c.assessment_id
     where public._grade_copy(c.enrollment_id, c.assessment_id) is distinct from g.working_copy)
select 'photo job: sends never finished (two hours), dropped with their pages' as what,
       (select count(*) from public.submission where state = 'sending' and created_at < now() - interval '2 hours') as n
union all
select 'photo job: Word, .doc or Pages files never finished, dropped',
       (select count(*) from public.submission_original where status = 'uploading' and started_at < now() - interval '2 hours')
union all
select 'photo job: recording parts never finished, dropped',
       (select count(*) from public.recording_part where status = 'uploading' and created_at < now() - interval '2 hours')
union all
select 'photo job: handouts never finished, dropped',
       (select count(*) from public.assessment_resource where kind <> 'link' and status = 'uploading' and created_at < now() - interval '2 hours')
union all
select 'photo job: PDF originals never finished, given up (the PDF keeps its pages)',
       (select count(*) from public.assessment_resource where kind = 'pdf' and original_status = 'uploading'
           and original_started_at < now() - interval '2 hours')
union all
select '365-day rule: classes not opened for 365 days', (select count(*) from unopened)
union all
select '365-day rule: their sent pages deleted (Mark Up copied first)',
       (select count(*) from public.submission_file f join public.submission s on s.id = f.submission_id
         where s.state = 'sent' and s.course_id in (select id from unopened))
union all
select '365-day rule: their Word, .doc and Pages files deleted',
       (select count(*) from public.submission_original o join public.submission s on s.id = o.submission_id
         where s.state = 'sent' and s.course_id in (select id from unopened))
union all
select '365-day rule: their recording parts deleted',
       (select count(*) from public.recording_part where course_id in (select id from unopened))
union all
select 'strays: student-photos files over a day old that no page names, queued for deletion',
       (select count(*) from storage.objects o
         where o.bucket_id = 'student-photos' and o.archived_at is null and not o.is_delete_marker
           and o.created_at < now() - interval '24 hours'
           and o.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}){4}(-thumb)?\.jpg$'
           and not exists (select 1 from public.submission_file f where f.path = o.name or f.thumb_path = o.name)
           and not exists (select 1 from public.submission_file_removal r where r.bucket = o.bucket_id and r.path = o.name and not r.done))
union all
select 'strays: handout pages over a day old that no handout names, queued for deletion',
       (select count(*) from storage.objects o
         where o.bucket_id = 'student-photos' and o.archived_at is null and not o.is_delete_marker
           and o.created_at < now() - interval '24 hours'
           and o.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/handouts/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[1-9][0-9]?\.jpg$'
           and not exists (select 1 from fv_private.handout_path_parts(o.name) h join public.assessment_resource a on a.id = h.resource_id
                            where a.course_id = h.course_id and a.kind = 'pdf' and h.page <= a.page_count)
           and not exists (select 1 from public.submission_file_removal r where r.bucket = o.bucket_id and r.path = o.name and not r.done))
union all
select 'photo job: log rows over 90 days old deleted', (select count(*) from public.photo_check_log where at < now() - interval '90 days')
union all
select 'grade job: return rows whose student or piece is gone, deleted',
       (select count(*) from public.grade_return g
         where not exists (select 1 from public.enrollment e where e.id = g.enrollment_id)
            or not exists (select 1 from public.assessment a where a.id = g.assessment_id))
union all
select 'grade job: cells with a grade and no return row, given one', (select count(*) from drift where not has_row)
union all
select 'grade job: return rows behind the grade book, brought up to date', (select count(*) from drift where has_row)
union all
select 'grade job: log rows over 90 days old deleted',
       (select count(*) from public.grade_return_repair_log where at < now() - interval '90 days');
