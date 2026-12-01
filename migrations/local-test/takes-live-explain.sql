-- Read-only. The shapes 2026120108_recording_takes.sql runs against storage.objects and submission_file_removal, with
-- a made-up take, so their plans can be read on live: each storage.objects one should use the (bucket_id, name)
-- index for the collate "C" range (an Index Scan or Bitmap Index Scan on it), never a Seq Scan of the table. Run each
-- as it is (explain only plans; nothing runs).

-- public._take_landed: every piece of one take.
explain select o.name, o.metadata, o.created_at
  from storage.objects o
 where o.bucket_id = 'student-takes'
   and o.name >= '00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000003/00000000-0000-4000-8000-000000000004/' collate "C"
   and o.name < '00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000003/00000000-0000-4000-8000-0000000000040' collate "C"
   and o.archived_at is null and not o.is_delete_marker;

-- public._take_last_at: the newest piece of one take.
explain select max(o.created_at)
  from storage.objects o
 where o.bucket_id = 'student-takes'
   and o.name >= '00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000003/00000000-0000-4000-8000-000000000004/' collate "C"
   and o.name < '00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000003/00000000-0000-4000-8000-0000000000040' collate "C"
   and o.archived_at is null and not o.is_delete_marker;

-- student_submit._take_hour_bytes: one take's pieces landed in the hour (run once a take of the student).
explain select coalesce(sum(case when (o.metadata->>'size') collate "C" ~ '^[0-9]{1,12}$' then (o.metadata->>'size')::bigint else 262144 end), 0)
  from storage.objects o
 where o.bucket_id = 'student-takes'
   and o.name >= '00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000003/00000000-0000-4000-8000-000000000004/' collate "C"
   and o.name < '00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000003/00000000-0000-4000-8000-0000000000040' collate "C"
   and o.created_at > now() - interval '1 hour';

-- student_submit.rec_take_start: a take id whose pieces are still queued for deletion (the (bucket, path) unique key).
explain select 1 from public.submission_file_removal r
 where r.bucket = 'student-takes' and not r.done
   and r.path = any (array(select '00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000003/00000000-0000-4000-8000-000000000004/' || g::text
                             from generate_series(0, 1099) g));
