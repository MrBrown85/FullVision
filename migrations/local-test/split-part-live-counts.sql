-- Read-only, on live, before and after 2026120203_split_recording_part.sql: the same numbers both times (the file
-- changes no row). parts: every part; files: distinct stored files; queued: audio files waiting for the removal worker.
select (select count(*) from public.recording_part) as parts,
       (select count(distinct path) from public.recording_part) as files,
       (select coalesce(sum(bytes), 0) from public.recording_part where status = 'ready') as ready_bytes,
       (select count(*) from public.submission_file_removal where bucket = 'student-audio' and not done) as queued;
