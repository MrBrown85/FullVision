-- The App Icon Count, the server (2026-11-30). NOT APPLIED. Plan: docs/plans/badge-push-plan.md, PR 2.
-- The home-screen icon carries a number: a teacher's To Grade, a student's everything new. Colin chose live push,
-- count only (Nov 30): a push says a number and nothing else, at most one a phone every 15 minutes, only when the
-- number went up, and only for a phone whose owner turned it on. This file keeps who asked for it and works out
-- each number; the edge function supabase/functions/badge-push sends the pushes.
--
-- == What it adds ==
--   public.push_subscription   one row a phone (a browser's push subscription): exactly one of teacher_id (a
--       teacher's app) or device_session_id (a student page's sign-in on that device; the row goes when the
--       session goes: Sign Out, or the session deleted). endpoint (unique: the push service's address for that
--       phone), p256dh and auth (the phone's own public key and secret, RFC 8291; the push is encrypted to them),
--       last_count (the number last sent, or found on subscribing), last_pushed_at (when a push was last sent or
--       tried), failures (in a row), due_count and due_since (a rise waiting to be sent), claimed_at (a run of
--       badge-push is sending it), checked_at. Row security on, no policy, no grant to anon, authenticated or
--       service_role: reached only through the functions below. An endpoint must be on one of the five push
--       services browsers use (Google's, Mozilla's, Apple's, Microsoft's, Apple's older one), checked here and
--       again before each send, so the sender can never be pointed at another address.
--   For the teacher (authenticated, idempotent through p_idempotency_key and fv_idem_check, CLAUDE.md rule 7):
--     public.save_push_subscription(endpoint, p256dh, auth, key)   keeps this phone for the signed-in teacher,
--         its number as now. The same phone again replaces its keys. At most 20 phones a teacher.
--     public.delete_push_subscription(endpoint, key)                forgets this phone, if it is the teacher's.
--   For the student page (the student-submit edge function's login, as every student_submit function):
--     student_submit.push_subscribe(session, endpoint, p256dh, auth, ip)   keeps this phone for the device's
--         live session. At most 4 phones a session.
--     student_submit.push_unsubscribe(session, endpoint, ip)               forgets it.
--   The two numbers, callable by no API role (only the functions below, as their owner):
--     public.fv_teacher_to_grade(teacher)   To Grade summed over the teacher's classes: exactly what
--         GraderWork.classWorkCounts(cid).tograde counts in shared/grader.js (the port is section A below).
--     student_submit._device_new_count(session)   for each class on the device's session (the classes the
--         student page lists, as _session_classes picks them): to_do as _session_classes counts it, plus
--         returned work not yet seen, plus bulletins not yet seen (bulletins' "new", as student_submit.bulletins
--         counts it). Summed.
--   The sender's side:
--     fv_private.badge_push_call()    pg_cron, every 2 minutes (job fv_badge_push). Works out every live
--         phone's number. Lower than last sent: kept as the new last, nothing sent (the app shows the lower number
--         when it is next opened). Higher, and no push to that phone in 15 minutes: due. When any phone is due it
--         reads two Vault secrets and posts {route: 'run', secret} to badge-push through pg_net, the photo
--         sweep's way (2026111140, section 6).
--     fv_private.badge_push_due(limit)   badge-push's first call: the due phones (endpoint, keys, number, kind),
--         each claimed for 2 minutes so two runs never send twice.
--     fv_private.badge_push_done(results)   its second: each phone sent (the number kept, last_pushed_at now),
--         gone (the push service answered 404 or 410: the row deleted) or failed (tried again after 15 minutes;
--         48 failures in a row and the row is deleted).
--     fv_private.badge_push_check()   pg_cron, hourly (job fv_badge_push_check). A CALL THAT FAILS IS SEEN:
--         pg_net sends after the call's run has ended, so that run cannot know whether badge-push answered. A
--         phone due for more than 30 minutes means pushes are not going out (no Vault secrets, a wrong secret,
--         the function not deployed or failing, a push service refusing): this check then ends in an error,
--         so cron.job_run_details shows the hour's run as failed until the phone is sent or forgotten.
--   A login, fv_badge_push, that can run badge_push_due and badge_push_done and nothing else (as
--   2026112402 made fv_student_submit). It has no password until Colin sets one.
--
-- == The student binding (open: Colin is deciding) ==
-- A student's row is bound to the device's session (device_session_id), which ends at the class's midnight or
-- on Done, so a student's subscription lasts until then. Binding it to the card on that device instead (kept
-- past the session; gone on card sign-out, card replaced or the switch off) is being decided. Everything that
-- binding touches is here, and nothing else depends on it: the column device_session_id and its foreign key;
-- student_submit.push_subscribe and push_unsubscribe (who the row belongs to); student_submit._device_new_count
-- (whose number); in badge_push_call and badge_push_check, the "session not expired" test and the devices CTE.
-- The teacher side does not change either way.
--
-- == A. To Grade, as the app counts it ==
-- GraderWork.classWorkCounts(cid).tograde (shared/grader.js, workStateOf and workCounts) over every class the
-- teacher owns that is not deleted and not archived. For one student and one piece, in this order:
--   1. A revision (data-revisions.js revisionWorkState): the newest revision request on the piece (by created_at,
--      then id), read by _revision_state as the app reads it; open, sent or grading; and the piece not Missing or
--      Excused. Sent is To Grade; open and grading are not. Any of the three ends here.
--   2. A draft grade (grade_return.is_draft) is To Return, or, under Missing or Excused, nothing: not To Grade.
--   3. A grade (GradeState.stateOf: a score or feedback, or a ticked checkbox) is Returned: not To Grade.
--      "A score or feedback" is hasScoreOrFeedback over the scores as the class bundle loads them: the Overall
--      Comment; a competency or criterion level (on points and Complete/Incomplete work any value, a 0 too; on
--      other work above 0); a competency or criterion comment, a Went Beyond note, a line for one student; the
--      score row's own value only when the piece has no competency or criterion row for the student. Not the
--      Note for the Report and not a status.
--   4. The piece takes work (workOn): the class's student page and Send Work both on, the piece not a Draft
--      and its Students Send not Nothing. Otherwise nothing.
--   5. The student's own work is handed in (a sent submission): To Grade, Missing or Excused or not.
--   6. One per Group (Students Send by group): a member of the student's pair or group (the first list in the
--      piece's pairs or groups that names them, members still on the class list, at least two) handed it in,
--      and the student is not Missing or Excused: To Grade.
-- Then a pair or group graded together counts once (groupGradingUnits): on a piece done in pairs or groups,
-- each pair or group with a member To Grade who is not Graded Separately counts 1; each member Graded
-- Separately counts for themselves; a student in no pair or group counts for themselves. DIBELS benchmarks
-- count nothing. A withdrawn student counts nothing. migrations/local-test/badge_push.py holds the two
-- together: the app's own code, loaded with the same rows, and this function, over every case of
-- tests/fixtures/grade-state-cases.json and a class with every kind of work.
--
-- == What it changes that exists ==
-- Nothing. No function, table, trigger, policy or grant that exists is changed. Two pg_cron jobs are added.
--
-- == What it does to existing rows ==
-- None. The table starts empty.
--
-- == What applying it accepts ==
-- Nothing is sent to anyone until badge-push is deployed with its secrets and an app that subscribes is
-- released. After that: a phone whose owner turned the App Icon Count on gets a notification "FullVision: 4 to
-- grade" (a student: "3 new") when the number rises, at most every 15 minutes. The payload is the number and
-- whether it is a teacher's or a student's, encrypted to the phone's own key (RFC 8291): Google's, Apple's,
-- Mozilla's and Microsoft's push services carry it without being able to read it; they see that a push went to
-- a phone. The rows stay in ca-central-1 and hold no name, class or grade. Every 2 minutes the database works
-- out the number for every phone that asked.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns submission; every
-- function the new code calls is the one it was tested against (md5 of pg_get_functiondef, from
-- migrations/baseline/function-md5.txt); the new names are free or as this file makes them; pg_cron, pg_net
-- and Vault are installed; the login fv_student_submit exists; no pg_cron job of either name runs something
-- else. Its last step checks that everything came out as written, grants and row security included.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, search path and the applying role: the endpoint's pattern is matched under
-- collate "C", the file sets its own search path and each function pins its own, grants are set and read
-- explicitly. No backslash and no non-ASCII character is in the file.
--
-- == How to apply ==
-- Only on Colin's OK, after the PR's deploy steps say so. Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/README.md, "The App Icon Count").
--   1. This whole file as one migration named app_icon_push.
--   2. docs/schema.generated.sql and migrations/baseline/ refreshed from live.
-- Undo: local-test/app-icon-push-undo.sql (drops the jobs, the functions, the table and the login).
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f    record;
    _md5  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if (select relowner from pg_class where oid = to_regclass('public.submission')) is distinct from _me then
        raise exception 'Run this as the owner of public.submission (% is not). Nothing was changed.', current_user;
    end if;
    -- What the new code calls, as live has it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public._fv_timezone(text)', '028dfb6cb7ab9cf43e29b0267a65d8d6'),
            ('public._revision_state(uuid)', '894bb53b0ad066e21f36c3a8038d5c6c'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('student_submit._bulletin_visible(uuid,uuid)', 'cab9dc514218ac1839b112895e2baa11'),
            ('student_submit._device_session(text)', '86d4747f0dd055fa4a61945046ca64d3'),
            ('student_submit._listed(public.assessment,date)', 'ee5745a778e8ac1cb56f013d1c3e034e'),
            ('student_submit._returned_grade(uuid,uuid)', '21706ae9eec783107d9da24e52e1855a')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- A second run finds its own; anything else of these names is not this file's.
    if to_regclass('public.push_subscription') is not null
       and not exists (select 1 from pg_constraint where conname = 'push_subscription_one_owner'
                                                     and conrelid = to_regclass('public.push_subscription')) then
        raise exception 'public.push_subscription exists and is not this file''s. Nothing was changed.';
    end if;
    if to_regclass('cron.job') is null or to_regprocedure('cron.schedule(text,text,text)') is null then
        raise exception 'pg_cron is not installed (cron.job, cron.schedule): the timer needs it. Nothing was changed.';
    end if;
    if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then
        raise exception 'pg_net is not installed (net.http_post). Nothing was changed.';
    end if;
    if to_regclass('vault.decrypted_secrets') is null then
        raise exception 'Vault is not installed (vault.decrypted_secrets). Nothing was changed.';
    end if;
    if not exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
        raise exception 'The login fv_student_submit (2026112402) is not there. Nothing was changed.';
    end if;
end
$guard$;

do $jobs$
declare
    _bad text;
begin
    execute 'select string_agg(jobname, '', '') from cron.job'
         || ' where (jobname = ''fv_badge_push'' and command <> ''select fv_private.badge_push_call()'')'
         || '    or (jobname = ''fv_badge_push_check'' and command <> ''select fv_private.badge_push_check()'')' into _bad;
    if _bad is not null then
        raise exception 'a pg_cron job named % runs something else. Nothing was changed.', _bad;
    end if;
end
$jobs$;

-- == The login badge-push signs in with ==
do $login$
begin
    if not exists (select 1 from pg_roles where rolname = 'fv_badge_push') then
        create role fv_badge_push with login nosuperuser nocreatedb nocreaterole noinherit noreplication
            connection limit 5;
    end if;
end
$login$;

-- == The table ==
-- The push services a browser subscribes through. Anything else is refused, here and in badge-push.
create or replace function public._push_endpoint_ok(p_endpoint text)
 returns boolean
 language sql
 immutable parallel safe
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
    select coalesce(length(p_endpoint) <= 1024
       and p_endpoint collate "C" ~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com|api[.]push[.]apple[.]com|[a-z0-9-]+[.]notify[.]windows[.]com)/[!-~]+$', false);
$function$;

create table if not exists public.push_subscription (
    id                uuid        not null default gen_random_uuid(),
    teacher_id        uuid,
    device_session_id uuid,
    endpoint          text        not null,
    p256dh            text        not null,
    auth              text        not null,
    created_at        timestamptz not null default now(),
    last_count        integer,
    last_pushed_at    timestamptz,
    failures          integer     not null default 0,
    due_count         integer,
    due_since         timestamptz,
    claimed_at        timestamptz,
    checked_at        timestamptz,
    constraint push_subscription_pkey primary key (id),
    constraint push_subscription_endpoint_key unique (endpoint),
    constraint push_subscription_one_owner check ((teacher_id is null) <> (device_session_id is null)),
    constraint push_subscription_endpoint_check check (public._push_endpoint_ok(endpoint)),
    -- The phone's P-256 public key (65 bytes) and auth secret (16 bytes), base64url without padding.
    constraint push_subscription_p256dh_check check (p256dh collate "C" ~ '^[A-Za-z0-9_-]{87}$'),
    constraint push_subscription_auth_check check (auth collate "C" ~ '^[A-Za-z0-9_-]{22}$'),
    constraint push_subscription_counts_check check (failures >= 0 and coalesce(last_count, 0) >= 0 and coalesce(due_count, 0) >= 0),
    constraint push_subscription_teacher_id_fkey foreign key (teacher_id) references public.teacher(id) on delete cascade,
    constraint push_subscription_device_session_id_fkey foreign key (device_session_id)
        references student_submit.device_session(id) on delete cascade
);
create index if not exists push_subscription_teacher on public.push_subscription (teacher_id) where teacher_id is not null;
create index if not exists push_subscription_device_session on public.push_subscription (device_session_id) where device_session_id is not null;
alter table public.push_subscription enable row level security;
revoke all on table public.push_subscription from public, anon, authenticated, service_role;

-- == A. To Grade ==
-- A score or feedback on one student's piece, or a ticked checkbox: GradeState.stateOf's Returned, and
-- studentWorkGradingStarted less the draft (read from the rows as the class bundle loads them: shared/data.js
-- _gradebookCellsToScoreCache, hasScoreOrFeedback and isScoreEntered; data-rubrics.js getRubricCheckIds).
create or replace function public._push_cell_graded(p_enrollment_id uuid, p_assessment_id uuid, p_course_id uuid, p_score_mode text)
 returns boolean
 language sql
 stable
 set search_path to 'public', 'pg_temp'
as $function$
    with s as (select s.value, s.comment from score s
                where s.enrollment_id = p_enrollment_id and s.assessment_id = p_assessment_id),
    t as (select t.value, t.comment from tag_score t
            join tag on tag.id = t.tag_id
            join section sec on sec.id = tag.section_id and sec.course_id = p_course_id
           where t.enrollment_id = p_enrollment_id and t.assessment_id = p_assessment_id),
    r as (select r.value, r.comment, r.beyond, r.own_comment from rubric_score r
            join criterion c on c.id = r.criterion_id
            join rubric rb on rb.id = c.rubric_id and rb.course_id = p_course_id
           where r.enrollment_id = p_enrollment_id and r.assessment_id = p_assessment_id)
    select
        -- The Overall Comment is on every entry of the cell, or makes one of its own.
        exists (select 1 from s where coalesce(s.comment, '') <> '')
        or exists (select 1 from t
                    where (case when p_score_mode in ('points', 'complete') then t.value is not null else coalesce(t.value, 0) > 0 end)
                       or coalesce(t.comment, '') <> '')
        or exists (select 1 from r
                    where (case when p_score_mode in ('points', 'complete') then r.value is not null else coalesce(r.value, 0) > 0 end)
                       or coalesce(r.comment, '') <> '' or coalesce(r.beyond, '') <> '' or coalesce(r.own_comment, '') <> '')
        -- The score row's own value makes an entry only when no competency or criterion row did.
        or (not exists (select 1 from t) and not exists (select 1 from r)
            and exists (select 1 from s
                         where case when p_score_mode in ('points', 'complete') then s.value is not null else coalesce(s.value, 0) > 0 end))
        or exists (select 1 from rubric_check_score x
                     join criterion_check ck on ck.id = x.check_id
                     join criterion c on c.id = ck.criterion_id
                     join rubric rb on rb.id = c.rubric_id and rb.course_id = p_course_id
                    where x.enrollment_id = p_enrollment_id and x.assessment_id = p_assessment_id);
$function$;

-- To Grade for one class: GraderWork.classWorkCounts(cid).tograde. Section A of the header says each step.
-- With p_assessment_id, that piece's alone (GraderWork.workCounts(cid, aid).tograde): what the parity test
-- compares piece by piece.
create or replace function public._push_class_to_grade(p_course_id uuid, p_assessment_id uuid default null)
 returns integer
 language sql
 stable
 set search_path to 'public', 'pg_temp'
as $function$
    with
    crs as (select c.id from course c
             where c.id = p_course_id and c.deleted_at is null and c.student_page_enabled and c.send_work),
    -- The class list (getStudents: withdrawn students are not on it).
    enr as (select e.id from enrollment e join crs on crs.id = e.course_id where e.withdrawn_at is null),
    -- Every piece but a DIBELS benchmark, Drafts included (a revision on one still counts).
    asm as (select a.id, a.is_draft, a.students_send, a.group_work, a.score_mode, a.collab_mode,
                   case when jsonb_typeof(a.collab_config) = 'object' then a.collab_config else '{}'::jsonb end as cfg
              from assessment a join crs on crs.id = a.course_id
             where a.score_mode <> 'dibels' and (p_assessment_id is null or a.id = p_assessment_id)),
    stat as (select s.enrollment_id as eid, s.assessment_id as aid, s.status
               from score s join enr on enr.id = s.enrollment_id join asm on asm.id = s.assessment_id),
    -- Work handed in: a student's own (getStudentSubmission).
    sent as (select distinct s.assessment_id as aid, s.enrollment_id as eid
               from submission s join asm on asm.id = s.assessment_id join enr on enr.id = s.enrollment_id
              where s.state = 'sent'),
    -- 1. A revision: the newest request, as the server reads it, when open, sent or grading and not Missing or Excused.
    rev as (select distinct on (r.assessment_id, r.enrollment_id) r.assessment_id as aid, r.enrollment_id as eid, r.id
              from revision_request r join asm on asm.id = r.assessment_id join enr on enr.id = r.enrollment_id
             order by r.assessment_id, r.enrollment_id, r.created_at desc, r.id desc),
    revopen as (select rev.aid, rev.eid, x.state
                  from rev
                  cross join lateral (select public._revision_state(rev.id)->>'state' as state) x
                  left join stat on stat.aid = rev.aid and stat.eid = rev.eid
                 where x.state in ('open', 'sent', 'grading')
                   and coalesce(stat.status, '') not in ('NS', 'EXC')),
    -- The pairs or groups of a piece done in pairs or groups (getCollabGroupOf, groupGradingUnits): each list,
    -- in order, with its members in order (duplicates kept, as the app keeps them).
    lists as (select a.id as aid, l.ord, l.list
                from asm a
               cross join lateral jsonb_array_elements(
                         case when jsonb_typeof(a.cfg->(case a.collab_mode when 'pairs' then 'pairs' else 'groups' end)) = 'array'
                              then a.cfg->(case a.collab_mode when 'pairs' then 'pairs' else 'groups' end)
                              else '[]'::jsonb end) with ordinality as l(list, ord)
               where a.collab_mode in ('pairs', 'groups')),
    members as (select lists.aid, lists.ord, m.item #>> '{}' as member
                  from lists
                 cross join lateral jsonb_array_elements(case when jsonb_typeof(lists.list) = 'array' then lists.list else '[]'::jsonb end)
                       as m(item)
                 -- an id is matched exactly, as indexOf matches it
                 where jsonb_typeof(m.item) = 'string'),
    -- 6. One per Group: the first list naming the student, its members on the class list, two or more.
    firstlist as (select distinct on (mb.aid, enr.id) mb.aid, enr.id as eid, mb.ord
                    from members mb
                    join asm on asm.id = mb.aid and asm.group_work = 'group'
                    join enr on enr.id::text = mb.member
                   order by mb.aid, enr.id, mb.ord),
    grp as (select f.aid, f.eid,
                   (select count(*) from members mb join enr on enr.id::text = mb.member
                     where mb.aid = f.aid and mb.ord = f.ord) as n,
                   exists (select 1 from members mb join enr on enr.id::text = mb.member
                            join sent on sent.aid = mb.aid and sent.eid = enr.id
                           where mb.aid = f.aid and mb.ord = f.ord) as work_in
              from firstlist f),
    -- Steps 2 to 6 for each student with work in, their own or their group's.
    cand as (select aid, eid from sent
             union
             select aid, eid from grp where n >= 2 and work_in),
    norm as (select c.aid, c.eid
               from cand c
               join asm a on a.id = c.aid
               left join stat on stat.aid = c.aid and stat.eid = c.eid
              where not exists (select 1 from revopen r where r.aid = c.aid and r.eid = c.eid)
                and not coalesce((select g.is_draft from grade_return g
                                   where g.enrollment_id = c.eid and g.assessment_id = c.aid), false)
                and not a.is_draft and a.students_send <> 'nothing'
                and not public._push_cell_graded(c.eid, c.aid, p_course_id, a.score_mode)
                and (exists (select 1 from sent where sent.aid = c.aid and sent.eid = c.eid)
                     or coalesce(stat.status, '') not in ('NS', 'EXC'))),
    tograde as (select aid, eid from norm
                union
                select aid, eid from revopen where state = 'sent'),
    -- Counting: a pair or group graded together once (groupGradingUnits over the whole class list).
    rmembers as (select mb.aid, mb.ord, mb.member, enr.id as eid,
                        coalesce(jsonb_typeof(a.cfg->'gradedSeparately') = 'array'
                                 and (a.cfg->'gradedSeparately') @> jsonb_build_array(mb.member), false) as separate
                   from members mb
                   join enr on enr.id::text = mb.member
                   join asm a on a.id = mb.aid),
    -- listed: the piece's pairs or groups list is not empty (groupGradingUnits is not null).
    piece as (select a.id as aid, exists (select 1 from lists l where l.aid = a.id) as listed
                from asm a)
    select coalesce(sum(
               case when not p.listed then (select count(*) from tograde t where t.aid = p.aid)
                    else
                        -- each pair or group with a linked member To Grade
                        (select count(*) from (select distinct rm.ord from rmembers rm
                                                where rm.aid = p.aid and not rm.separate
                                                  and exists (select 1 from tograde t where t.aid = rm.aid and t.eid = rm.eid)) x)
                        -- each member Graded Separately who is To Grade, once for each list naming them
                      + (select count(*) from rmembers rm
                          where rm.aid = p.aid and rm.separate
                            and exists (select 1 from tograde t where t.aid = rm.aid and t.eid = rm.eid))
                        -- each student To Grade in no pair or group
                      + (select count(*) from tograde t
                          where t.aid = p.aid and not exists (select 1 from rmembers rm where rm.aid = t.aid and rm.eid = t.eid))
               end), 0)::int
      from piece p;
$function$;

create or replace function public.fv_teacher_to_grade(p_teacher_id uuid)
 returns integer
 language sql
 stable
 set search_path to 'public', 'pg_temp'
as $function$
    select coalesce(sum(public._push_class_to_grade(c.id)), 0)::int
      from course c
     where c.teacher_id = p_teacher_id and c.deleted_at is null and not c.is_archived
       and c.student_page_enabled and c.send_work;
$function$;

-- == B. A student's number ==
-- For each class on the device's session that the student page lists (as _session_classes picks them): to_do
-- (_session_classes's own count: Missing, and posted work never returned and not Excused), returned work not yet
-- seen (shared/student-view.js: a grade the student is given, not seen since it was returned or changed), and
-- bulletins not yet seen (student_submit.bulletins' "new").
create or replace function student_submit._device_new_count(p_session_id uuid)
 returns integer
 language sql
 stable
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    select coalesce(sum(
               (select count(*)
                  from assessment a
                 cross join lateral _returned_grade(e.id, a.id) as g(r)
                 where a.course_id = c.id
                   and student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date)
                   and a.score_mode <> 'dibels'
                   and (coalesce(g.r->>'status', '') = 'NS'
                        or (coalesce(g.r->>'status', '') <> 'EXC' and g.r->>'returned_at' is null)))
             + (select count(*)
                  from assessment a
                 cross join lateral _returned_grade(e.id, a.id) as g(r)
                 where a.course_id = c.id
                   and student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date)
                   and a.score_mode <> 'dibels'
                   and jsonb_typeof(g.r->'grade') = 'object'
                   and (g.r->>'seen_at' is null
                        or (g.r->>'seen_at')::timestamptz < greatest(coalesce((g.r->>'returned_at')::timestamptz, '-infinity'),
                                                                     coalesce((g.r->>'updated_at')::timestamptz, '-infinity'))))
             + (select count(*) from public.bulletin b
                 where b.course_id = e.course_id
                   and student_submit._bulletin_visible(b.id, e.id)
                   and not exists (select 1 from public.bulletin_seen s
                                    where s.bulletin_id = b.id and s.enrollment_id = e.id))
           ), 0)::int
      from device_session_enrollment x
      join student_card k on k.id = x.card_id
      join enrollment e on e.id = x.enrollment_id
      join student s on s.id = e.student_id
      join course c on c.id = e.course_id
     where x.session_id = p_session_id
       and k.stopped_at is null and e.withdrawn_at is null and c.deleted_at is null and c.student_page_enabled
       and e.page_paused_at is null;
$function$;

-- == The teacher's two calls ==
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_idempotency_key uuid default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _uid    uuid := (select auth.uid());
    _cached jsonb;
    _owner  uuid;
    _out    jsonb;
begin
    if _uid is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'save_push_subscription');
    if _cached is not null then return _cached; end if;
    if coalesce(p_p256dh, '') collate "C" !~ '^[A-Za-z0-9_-]{87}$' or coalesce(p_auth, '') collate "C" !~ '^[A-Za-z0-9_-]{22}$' then
        raise exception 'a push subscription''s keys are its p256dh and auth, base64url' using errcode = '22023';
    end if;
    if not exists (select 1 from teacher t where t.id = _uid and t.deleted_at is null) then
        raise exception 'teacher not found' using errcode = 'P0002';
    end if;
    if not public._push_endpoint_ok(p_endpoint) then
        _out := jsonb_build_object('ok', false, 'error', 'not_supported');
    else
        -- One teacher's phones, one at a time.
        perform 1 from teacher where id = _uid for update;
        select p.teacher_id into _owner from push_subscription p where p.endpoint = p_endpoint for update;
        if found and _owner is null then
            -- A student page's subscription: never the teacher's to take.
            _out := jsonb_build_object('ok', false, 'error', 'not_supported');
        elsif _owner is distinct from _uid
              and (select count(*) from push_subscription p where p.teacher_id = _uid) >= 20 then
            _out := jsonb_build_object('ok', false, 'error', 'too_many');
        else
            insert into push_subscription (teacher_id, endpoint, p256dh, auth, last_count, checked_at)
            values (_uid, p_endpoint, p_p256dh, p_auth, public.fv_teacher_to_grade(_uid), now())
            on conflict (endpoint) do update
               set teacher_id = excluded.teacher_id, p256dh = excluded.p256dh, auth = excluded.auth,
                   last_count = excluded.last_count, last_pushed_at = null, failures = 0,
                   due_count = null, due_since = null, claimed_at = null, checked_at = excluded.checked_at;
            _out := jsonb_build_object('ok', true);
        end if;
    end if;
    perform fv_idem_store(p_idempotency_key, 'save_push_subscription', _out);
    return _out;
end;
$function$;

create or replace function public.delete_push_subscription(p_endpoint text, p_idempotency_key uuid default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _uid    uuid := (select auth.uid());
    _cached jsonb;
    _n      int;
    _out    jsonb;
begin
    if _uid is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    _cached := fv_idem_check(p_idempotency_key, 'delete_push_subscription');
    if _cached is not null then return _cached; end if;
    delete from push_subscription p where p.endpoint = p_endpoint and p.teacher_id = _uid;
    get diagnostics _n = row_count;
    _out := jsonb_build_object('ok', true, 'deleted', _n);
    perform fv_idem_store(p_idempotency_key, 'delete_push_subscription', _out);
    return _out;
end;
$function$;

-- == The student page's two calls ==
create or replace function student_submit.push_subscribe(p_session_token text, p_endpoint text, p_p256dh text, p_auth text, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
declare
    _session device_session%rowtype;
    _found   boolean;
    _owner   uuid;
begin
    select * into _session from _device_session(p_session_token);
    if _session.id is null then
        return jsonb_build_object('ok', false, 'error', 'signed_out');
    end if;
    if coalesce(p_p256dh, '') collate "C" !~ '^[A-Za-z0-9_-]{87}$' or coalesce(p_auth, '') collate "C" !~ '^[A-Za-z0-9_-]{22}$' then
        raise exception 'a push subscription''s keys are its p256dh and auth, base64url' using errcode = '22023';
    end if;
    if not public._push_endpoint_ok(p_endpoint) then
        return jsonb_build_object('ok', false, 'error', 'not_supported');
    end if;
    -- One device's phones, one at a time.
    perform 1 from device_session where id = _session.id for update;
    select true, p.teacher_id into _found, _owner from push_subscription p where p.endpoint = p_endpoint for update;
    if _found and _owner is not null then
        -- A teacher's subscription: never a student's to take.
        return jsonb_build_object('ok', false, 'error', 'not_supported');
    end if;
    if not exists (select 1 from push_subscription p where p.endpoint = p_endpoint and p.device_session_id = _session.id)
       and (select count(*) from push_subscription p where p.device_session_id = _session.id) >= 4 then
        return jsonb_build_object('ok', false, 'error', 'too_many');
    end if;
    insert into push_subscription (device_session_id, endpoint, p256dh, auth, last_count, checked_at)
    values (_session.id, p_endpoint, p_p256dh, p_auth, student_submit._device_new_count(_session.id), now())
    on conflict (endpoint) do update
       set device_session_id = excluded.device_session_id, p256dh = excluded.p256dh, auth = excluded.auth,
           last_count = excluded.last_count, last_pushed_at = null, failures = 0,
           due_count = null, due_since = null, claimed_at = null, checked_at = excluded.checked_at;
    return jsonb_build_object('ok', true);
end;
$function$;

create or replace function student_submit.push_unsubscribe(p_session_token text, p_endpoint text, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
declare
    _session device_session%rowtype;
begin
    select * into _session from _device_session(p_session_token);
    if _session.id is null then
        -- Signed out: the session is gone, and its phones went with it.
        return jsonb_build_object('ok', false, 'error', 'signed_out');
    end if;
    delete from push_subscription p where p.endpoint = p_endpoint and p.device_session_id = _session.id;
    return jsonb_build_object('ok', true);
end;
$function$;

-- == The sender's side ==
-- pg_cron, every 2 minutes: work out every live phone's number, mark what is due, and when anything is due ask
-- badge-push to send. Returns pg_net's request id, or null when nothing was due. Never puts the secret in a
-- message.
create or replace function fv_private.badge_push_call()
 returns bigint
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _url    text;
    _secret text;
begin
    with live as (
        select p.id, p.teacher_id, p.device_session_id
          from push_subscription p
          left join student_submit.device_session d on d.id = p.device_session_id
          left join teacher t on t.id = p.teacher_id
         where (p.claimed_at is null or p.claimed_at < now() - interval '2 minutes')
           and ((p.teacher_id is not null and t.deleted_at is null) or d.expires_at > now())
           for update of p skip locked),
    teachers as (select x.teacher_id, public.fv_teacher_to_grade(x.teacher_id) as n
                   from (select distinct teacher_id from live where teacher_id is not null) x),
    devices as (select x.device_session_id, student_submit._device_new_count(x.device_session_id) as n
                  from (select distinct device_session_id from live where device_session_id is not null) x),
    counted as (select live.id, coalesce(teachers.n, devices.n) as n
                  from live
                  left join teachers on teachers.teacher_id = live.teacher_id
                  left join devices on devices.device_session_id = live.device_session_id)
    update push_subscription p
       set checked_at = now(),
           last_count = case when p.last_count is null or c.n < p.last_count then c.n else p.last_count end,
           due_count = case when p.last_count is not null and c.n > p.last_count
                             and (p.last_pushed_at is null or p.last_pushed_at <= now() - interval '15 minutes')
                            then c.n end,
           -- kept while a rise waits (throttled, or a send that failed), so the hourly check sees it
           due_since = case when p.last_count is not null and c.n > p.last_count then coalesce(p.due_since, now()) end,
           claimed_at = null
      from counted c
     where p.id = c.id;

    if not exists (select 1 from push_subscription p
                    where p.due_count is not null and (p.claimed_at is null or p.claimed_at < now() - interval '2 minutes')) then
        return null;
    end if;
    select s.decrypted_secret into _url from vault.decrypted_secrets s where s.name = 'fv_badge_push_url';
    select s.decrypted_secret into _secret from vault.decrypted_secrets s where s.name = 'fv_badge_push_secret';
    if _url is null or _secret is null then
        raise exception 'badge push: the Vault secrets fv_badge_push_url and fv_badge_push_secret are not both set; nothing was sent.';
    end if;
    if _url <> 'https://novsfeqjhbleyyaztmlh.supabase.co/functions/v1/badge-push?forceFunctionRegion=ca-central-1' then
        raise exception 'badge push: fv_badge_push_url is not this project''s badge-push address with ?forceFunctionRegion=ca-central-1; nothing was sent.';
    end if;
    if _secret collate "C" !~ '^[0-9a-f]{64}$' then
        raise exception 'badge push: fv_badge_push_secret is not 64 lower-case hex characters.';
    end if;
    return net.http_post(url := _url,
                         body := jsonb_build_object('route', 'run', 'secret', _secret),
                         params := '{}'::jsonb,
                         headers := '{"Content-Type": "application/json"}'::jsonb,
                         timeout_milliseconds := 10000);
end;
$function$;

-- badge-push's first call: the due phones, each claimed for 2 minutes. Only the number and the kind go with
-- each one: never a name, a class or a title.
create or replace function fv_private.badge_push_due(p_limit integer)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _out jsonb;
begin
    if p_limit is null or p_limit < 1 or p_limit > 1000 then
        raise exception 'a limit of 1 to 1000' using errcode = '22023';
    end if;
    with due as (
        select p.id from push_subscription p
         where p.due_count is not null and (p.claimed_at is null or p.claimed_at < now() - interval '2 minutes')
         order by p.due_since, p.id
         limit p_limit
           for update skip locked),
    claimed as (
        update push_subscription p set claimed_at = now()
          from due where p.id = due.id
        returning p.id, p.endpoint, p.p256dh, p.auth, p.due_count, p.teacher_id is not null as teacher)
    select coalesce(jsonb_agg(jsonb_build_object(
               'id', c.id, 'endpoint', c.endpoint, 'p256dh', c.p256dh, 'auth', c.auth, 'count', c.due_count,
               'kind', case when c.teacher then 'teacher' else 'student' end) order by c.id), '[]'::jsonb)
      into _out
      from claimed c;
    return jsonb_build_object('ok', true, 'due', _out);
end;
$function$;

-- badge-push's second call: [{id, count, outcome: sent | gone | failed}, ...]. A row it does not name is left
-- claimed and is taken again in 2 minutes.
create or replace function fv_private.badge_push_done(p_results jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _r      jsonb;
    _sent   int := 0;
    _gone   int := 0;
    _failed int := 0;
begin
    if jsonb_typeof(p_results) is distinct from 'array' or jsonb_array_length(p_results) > 1000 then
        raise exception 'the results are a list of at most 1000' using errcode = '22023';
    end if;
    for _r in select * from jsonb_array_elements(p_results) loop
        if jsonb_typeof(_r) is distinct from 'object'
           or coalesce(_r->>'id', '') collate "C" !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           or coalesce(_r->>'outcome', '') not in ('sent', 'gone', 'failed')
           or jsonb_typeof(_r->'count') is distinct from 'number'
           or (_r->>'count')::numeric not between 0 and 1000000 or (_r->>'count')::numeric <> trunc((_r->>'count')::numeric) then
            raise exception 'a result is {id, count, outcome}' using errcode = '22023';
        end if;
        if _r->>'outcome' = 'sent' then
            update push_subscription
               set last_count = (_r->>'count')::int, last_pushed_at = now(), failures = 0,
                   due_count = null, due_since = null, claimed_at = null
             where id = (_r->>'id')::uuid and claimed_at is not null;
            _sent := _sent + 1;
        elsif _r->>'outcome' = 'gone' then
            delete from push_subscription where id = (_r->>'id')::uuid;
            _gone := _gone + 1;
        else
            -- Tried again after 15 minutes; a phone that fails 48 times in a row (12 hours) is forgotten.
            delete from push_subscription where id = (_r->>'id')::uuid and failures + 1 >= 48;
            update push_subscription
               set failures = failures + 1, last_pushed_at = now(), due_count = null, claimed_at = null
             where id = (_r->>'id')::uuid;
            _failed := _failed + 1;
        end if;
    end loop;
    return jsonb_build_object('ok', true, 'sent', _sent, 'gone', _gone, 'failed', _failed);
end;
$function$;

-- pg_cron, hourly: a phone due for more than 30 minutes means pushes are not going out. The run then ends in an
-- error, so cron.job_run_details shows it, until the phone is sent or forgotten.
create or replace function fv_private.badge_push_check()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
    _n     int;
    _since timestamptz;
begin
    select count(*), min(p.due_since) into _n, _since
      from push_subscription p
      left join student_submit.device_session d on d.id = p.device_session_id
     where p.due_since < now() - interval '30 minutes'
       and (p.teacher_id is not null or d.expires_at > now());
    if _n > 0 then
        raise exception 'badge push: % phone(s) have waited for their App Icon Count push since % (more than 30 minutes): badge-push is not sending (Vault secrets, BADGE_PUSH_SECRET, the deploy, or a push service refusing).', _n, _since;
    end if;
    return 0;
end;
$function$;

-- == Who can run what ==
revoke all on function public._push_endpoint_ok(text) from public, anon, authenticated, service_role;
revoke all on function public._push_cell_graded(uuid, uuid, uuid, text) from public, anon, authenticated, service_role;
revoke all on function public._push_class_to_grade(uuid,uuid) from public, anon, authenticated, service_role;
revoke all on function public.fv_teacher_to_grade(uuid) from public, anon, authenticated, service_role;
revoke all on function student_submit._device_new_count(uuid) from public, anon, authenticated, service_role;
revoke all on function public.save_push_subscription(text, text, text, uuid) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, uuid) to authenticated, service_role;
revoke all on function public.delete_push_subscription(text, uuid) from public, anon;
grant execute on function public.delete_push_subscription(text, uuid) to authenticated, service_role;
revoke all on function student_submit.push_subscribe(text, text, text, text, text) from public, anon, authenticated;
grant execute on function student_submit.push_subscribe(text, text, text, text, text) to service_role, fv_student_submit;
revoke all on function student_submit.push_unsubscribe(text, text, text) from public, anon, authenticated;
grant execute on function student_submit.push_unsubscribe(text, text, text) to service_role, fv_student_submit;
revoke all on function fv_private.badge_push_call() from public, anon, authenticated, service_role;
revoke all on function fv_private.badge_push_check() from public, anon, authenticated, service_role;
revoke all on function fv_private.badge_push_due(integer) from public, anon, authenticated, service_role;
revoke all on function fv_private.badge_push_done(jsonb) from public, anon, authenticated, service_role;
grant usage on schema fv_private to fv_badge_push;
grant execute on function fv_private.badge_push_due(integer) to fv_badge_push;
grant execute on function fv_private.badge_push_done(jsonb) to fv_badge_push;

-- == The two jobs ==
do $cron$
begin
    if not exists (select 1 from cron.job where jobname = 'fv_badge_push') then
        perform cron.schedule('fv_badge_push', '*/2 * * * *', 'select fv_private.badge_push_call()');
    end if;
    if not exists (select 1 from cron.job where jobname = 'fv_badge_push_check') then
        perform cron.schedule('fv_badge_push_check', '41 * * * *', 'select fv_private.badge_push_check()');
    end if;
end
$cron$;

-- == Everything is as the header says ==
do $lastcheck$
declare
    _f   record;
    _bad text[] := '{}';
    _md5 text;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN final
            ('public._push_endpoint_ok(text)', '5fe6e087a48df30dcc811227f1990991', 'owner'),
            ('public._push_cell_graded(uuid,uuid,uuid,text)', 'c324373d9414da98c0134ad5db20ff5e', 'owner'),
            ('public._push_class_to_grade(uuid,uuid)', '0c1e0557ecddacc049ca279532205c8e', 'owner'),
            ('public.fv_teacher_to_grade(uuid)', 'b7252f3474a3fae76f8c0e4b73bc65c2', 'owner'),
            ('student_submit._device_new_count(uuid)', '9ac594d50b20e3b3699e00bd4f526c9d', 'owner'),
            ('public.save_push_subscription(text,text,text,uuid)', 'bbe66a778e6499f24e1549856db05b5e', 'teacher'),
            ('public.delete_push_subscription(text,uuid)', '5a2882244324010f301ae12a49ca601d', 'teacher'),
            ('student_submit.push_subscribe(text,text,text,text,text)', '2a2491fe93d63acb3c1df63f3f7c3af6', 'student'),
            ('student_submit.push_unsubscribe(text,text,text)', 'f341dc374e8db689a863ace019e14d00', 'student'),
            ('fv_private.badge_push_call()', 'cf64dc1a4af71e6faf56b8a59d6a874a', 'owner'),
            ('fv_private.badge_push_check()', 'a97b755407de95400bde0f64f9131cd3', 'owner'),
            ('fv_private.badge_push_due(integer)', '1af4a0292b0c536a0efbbb30698ad7ef', 'sender'),
            ('fv_private.badge_push_done(jsonb)', 'c52ac608765e0b1eeee48beb5daf4e99', 'sender')
            -- FINGERPRINTS-END
        ) as v(fn, becomes, runs)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('function %s is %s, not %s', _f.fn, _md5, _f.becomes);
            continue;
        end if;
        if exists (select 1 from pg_proc p, aclexplode(p.proacl) a where p.oid = to_regprocedure(_f.fn) and a.grantee = 0)
           or (select proacl from pg_proc where oid = to_regprocedure(_f.fn)) is null then
            _bad := _bad || format('function %s may be run by PUBLIC', _f.fn);
        end if;
        if has_function_privilege('anon', to_regprocedure(_f.fn), 'execute') then
            _bad := _bad || format('function %s may be run by anon', _f.fn);
        end if;
        if has_function_privilege('authenticated', to_regprocedure(_f.fn), 'execute') <> (_f.runs = 'teacher') then
            _bad := _bad || format('function %s: authenticated may run it is not %s', _f.fn, _f.runs = 'teacher');
        end if;
        if has_function_privilege('service_role', to_regprocedure(_f.fn), 'execute') <> (_f.runs in ('teacher', 'student')) then
            _bad := _bad || format('function %s: service_role may run it is not %s', _f.fn, _f.runs in ('teacher', 'student'));
        end if;
        if has_function_privilege('fv_student_submit', to_regprocedure(_f.fn), 'execute') <> (_f.runs = 'student') then
            _bad := _bad || format('function %s: fv_student_submit may run it is not %s', _f.fn, _f.runs = 'student');
        end if;
        if has_function_privilege('fv_badge_push', to_regprocedure(_f.fn), 'execute') <> (_f.runs = 'sender') then
            _bad := _bad || format('function %s: fv_badge_push may run it is not %s', _f.fn, _f.runs = 'sender');
        end if;
        if not exists (select 1 from pg_proc p, unnest(coalesce(p.proconfig, '{}')) s
                        where p.oid = to_regprocedure(_f.fn) and s ~ '^search_path=(.*, )?pg_temp$') then
            _bad := _bad || format('function %s does not end its search_path with pg_temp', _f.fn);
        end if;
    end loop;
    if not (select relrowsecurity from pg_class where oid = 'public.push_subscription'::regclass) then
        _bad := _bad || 'push_subscription has row security off'::text;
    end if;
    if exists (select 1 from pg_policy where polrelid = 'public.push_subscription'::regclass) then
        _bad := _bad || 'push_subscription has a policy'::text;
    end if;
    if has_table_privilege('anon', 'public.push_subscription', 'select,insert,update,delete')
       or has_table_privilege('authenticated', 'public.push_subscription', 'select,insert,update,delete')
       or has_table_privilege('service_role', 'public.push_subscription', 'select,insert,update,delete')
       or has_table_privilege('fv_badge_push', 'public.push_subscription', 'select,insert,update,delete')
       or has_table_privilege('fv_student_submit', 'public.push_subscription', 'select,insert,update,delete') then
        _bad := _bad || 'a client role or a login may read or write push_subscription'::text;
    end if;
    if (select count(*) from cron.job where jobname in ('fv_badge_push', 'fv_badge_push_check')) <> 2 then
        _bad := _bad || 'the two pg_cron jobs are not both scheduled'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'This file did not come out as written: %. Nothing was changed.', array_to_string(_bad, '; ');
    end if;
end
$lastcheck$;

notify pgrst, 'reload schema';

commit;
