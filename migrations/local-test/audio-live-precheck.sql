-- Read-only. Before 2026120101_audio.sql: what the files would refuse or change in rows that exist. Expected: only
-- the two count rows (they say how many pieces get the six settings at their defaults, and the write_log rows whose
-- check is rebuilt). Any other row: stop, and read what it names.
select 'count: pieces that get the six settings, all off' as what, count(*)::text as n from public.assessment
union all
select 'count: write_log rows the rebuilt check reads', count(*)::text from student_submit.write_log
union all
select 'write_log holds a kind the rebuilt check would refuse: ' || kind, count(*)::text
  from student_submit.write_log
 where kind not in ('reflect', 'seen', 'finish', 'answer', 'bulletin', 'quiz', 'writing', 'recording')
 group by kind
union all
select 'a file is already in a bucket named student-audio', count(*)::text
  from storage.objects where bucket_id = 'student-audio' having count(*) > 0
union all
select 'a policy on storage.objects names student-audio: ' || policyname, '1'
  from pg_policies where schemaname = 'storage' and tablename = 'objects'
   and (coalesce(qual, '') like '%student-audio%' or coalesce(with_check, '') like '%student-audio%');
