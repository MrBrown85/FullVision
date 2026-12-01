-- 2026120102_audio_routes.sql: recordings, part 2 of 3: the functions behind the student page's recording routes.
-- NOT APPLIED. Apply only on Colin's OK, straight after 2026120101_audio.sql and before 2026120104_audio_teacher.sql.
--
-- == What it adds ==
-- For the student-submit edge function only (service_role, and its login fv_student_submit where it exists). Each
-- takes the device's session (its SHA-256, as every route does), the enrollment the student chose and the caller's
-- hashed address, and answers {ok: false, error} for anything a student can cause:
--   student_submit.rec_list            rec-list         each piece taking a recording: its settings and how it stands
--   student_submit.rec                 rec              one piece's recording: parts, members, status, link, transcript
--   student_submit.rec_part_start      rec-part-start   a new part, uploading: the one name to upload its file to
--   student_submit.rec_part_where      (rec-part-finish) where an unfinished part's file is, for the edge to read
--   student_submit.rec_part_finish     rec-part-finish  the part ready, after the edge function checked the file
--   student_submit.rec_part_update     rec-part-update  a name (30 characters), kept ranges, who speaks
--   student_submit.rec_part_move       rec-part-move    a part before another, or to the end (one shared order)
--   student_submit.rec_part_delete     rec-part-delete  the student's own part goes
--   student_submit.rec_links           rec-links        the names of the parts' files, for 60-second links
--   student_submit.rec_send            rec-send         the recording sent as the student's work, with a transcript
--   student_submit.rec_unsend          rec-unsend       the recording taken back
--   student_submit.rec_link            rec-link         a link sent as the work
--   student_submit.rec_feedback        rec-feedback     the teacher's comments at a moment, once returned
-- Helpers no role may call: student_submit._rec_ctx, _rec_members, _rec_sent, _rec_grading, _rec_returned,
-- _rec_revision, _rec_locked, _rec_part_json, _rec_parts_json, _rec_state, _rec_name, _rec_attach_target,
-- _rec_revision_target.
--
-- == The rules, held here ==
--   A piece takes a recording only when it takes work (students_send is not 'nothing') and takes_recording is
--   on (takes_link for a link). Send Work, the piece's dates (open, late, closed: _work_window) and a locked card
--   decide whether a part, a change to one, or a send is taken, as they do for photos; a part started while the
--   piece was open can be finished within two hours (as a send can). A student may delete their own part anytime.
--   A part belongs to the enrollment that recorded it. A group's recording (a piece done as a group:
--   student_submit._group_members) is its members' parts in one shared order. Anyone in the group may rename,
--   move or say who speaks in a part; only the student who recorded it may change its kept ranges or delete it.
--   At most 60 parts in a recording, each at most 3 hours and 100 MB. One student may have at most 3 parts
--   uploading at once and start at most 1 GB of parts an hour; a part counts against the class's 5 GB only once
--   it is stored, so no one student's uploads can stop the class's photo sends.
--   Send makes the recording the student's work: on the work they already have in (their photos, a PDF or
--   writing: "Also Sent", or work the teacher added for them), or as new work. It keeps a snapshot of each part
--   as it was; changing a part is refused until the recording is taken back (Unsend), and a part deleted while a
--   sent recording names it is hidden and kept until that recording goes. Anyone in the group may Send or Unsend;
--   Unsend is refused once grading has started (student_submit._grading_started for any member, or a comment at a
--   moment on it), as Unsend is for photos. Unsend from the teacher's work takes back only the recording and link.
--   Sent Again: when the piece is returned to a student for revision, the group's parts may change and that
--   student sends again, by revision_finish's rules for photos: the next version, late after the revision's last
--   day, the revision request told it is in; the first sending and its snapshot stay. Unsend of a version sent
--   again follows revision_unsend's rule (while the revision is in and not being graded).
--   The teacher's comments reach a student when the piece is returned to them (or at once in a class that returns
--   at once), while Students See Mark Up is on and the student is not Missing or Excused: the rule writing's
--   comments and Mark Up follow. A comment whose id starts mk- is a mark (a level clicked at that moment) and
--   reaches the student with mark: true.
--   Links are https only.
--   Limits per card: 600 part writes an hour (write_log kind 'recording'); sends count with photo sends (20 an hour).
--   Every write takes the class's lock first (_grade_return_lock_first), as every write to a class's work does,
--   so two members moving and sending at once take turns.
--
-- == What it changes that exists ==
-- Nothing. It only adds functions.
--
-- == What it does to existing rows ==
-- Nothing.
--
-- == What it depends on ==
-- 2026120101 (its tables, bucket and settings); the functions it calls, each as live has them (the guard checks
-- their md5s). Not collation, locale, time zone, search path or the applying role (as 2026120101 says). No
-- backslash and no non-ASCII character in the file.
--
-- == How to apply ==
-- See 2026120101's header: this file is its step 3, as one migration named audio_routes. One transaction; it
-- takes no table lock.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f   record;
    _md5 text;
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if to_regclass('public.recording_part') is null or to_regprocedure('public._rec_keep_ok(jsonb,integer)') is null then
        raise exception '2026120101_audio.sql first. Nothing was changed.';
    end if;
    if not has_schema_privilege('student_submit', 'create') then
        raise exception 'Run this as the owner of the student_submit schema (% is not). Nothing was changed.', current_user;
    end if;
    -- What the new code calls, as live has it (or as 2026120101 leaves it).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('student_submit._send_session(text,uuid)', 'c39242f54850eeeada19945ac8123644'),
            ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('student_submit._work_window(uuid)', '904f6388c7f2b65bfb9f093f343100e4'),
            ('student_submit._group_members(uuid,uuid)', 'b38b1af6f2dc142c94ce1cca454fd0fb'),
            ('student_submit._grading_started(uuid,uuid)', '059a3ce924808dc33421cee5912b0066'),
            ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90'),
            ('public._work_drop_expired(uuid)', '659e74fa25d56fbbb1f154e23a1e5e5e'),
            ('student_submit._write_limit(uuid,text,integer)', 'c2edfa96402a2eb7a839db3c106e11a9'),
            ('public._work_class_full(uuid,jsonb)', 'dd7995cc01d7b0655483e9c0d05ec035'),
            ('public._work_hold()', 'e0479f5f0ab703fd3cd77f677ec34eb2'),
            ('public._fv_timezone(text)', '028dfb6cb7ab9cf43e29b0267a65d8d6'),
            ('student_submit._listed(public.assessment,date)', 'ee5745a778e8ac1cb56f013d1c3e034e'),
            ('student_submit._returned_grade(uuid,uuid)', '21706ae9eec783107d9da24e52e1855a'),
            ('public._revision_state(uuid)', '894bb53b0ad066e21f36c3a8038d5c6c'),
            ('public._revision_settle(uuid,uuid,boolean)', '5abc02afbaa29294cdb317838657b37c'),
            ('public._rec_keep_ok(jsonb,integer)', '1d9eaeb330b119f84e90956baf9efee0'),
            ('public._rec_peaks_ok(jsonb)', 'b9d72f497f527a8532bc8b4a4a83a449'),
            ('public._rec_transcript_ok(jsonb)', '93e2f65771ffb15a61db1b9d27cd106a'),
            ('public._rec_kept_ms(jsonb)', 'b0d090f901ddbced6ba7823308c40888')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- New: absent, or as this file leaves them.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN new
            ('student_submit._rec_members(uuid,uuid)', '905b57388936d3aa8c1113c70840ae2b'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', '323fad058910c01e936cd4b5ddb7a063'),
            ('student_submit._rec_sent(uuid,uuid[])', '7b16204300e046db7e5b29e37a4f2308'),
            ('student_submit._rec_grading(uuid,uuid[],uuid)', 'ef73aedfa6fd9baf25888a3fdc23221a'),
            ('student_submit._rec_returned(uuid,uuid)', '70083dea34bb05998092b630b2709018'),
            ('student_submit._rec_name(text)', 'e3bc2c231f1e5cc0cd7a019e77199eb9'),
            ('student_submit._rec_part_json(recording_part)', 'c6bd6a3e846d58ad06d76e378809ee41'),
            ('student_submit._rec_parts_json(uuid,uuid[])', '0f3d47ac052279460d6616b6766524ef'),
            ('student_submit._rec_state(uuid,uuid,uuid[],jsonb)', '2d93efd08fe32dbfe0b87e3354faf085'),
            ('student_submit._rec_attach_target(jsonb,uuid,uuid,uuid)', '3af94410edbdfdc018afb4793b9e33f3'),
            ('student_submit._rec_revision(uuid,uuid)', 'ad98585019e97d0100494eccbfa2ac42'),
            ('student_submit._rec_locked(uuid,uuid[])', 'cfd81264c5e903136536bc52e4832794'),
            ('student_submit._rec_revision_target(jsonb,uuid,uuid)', 'f0f454b4a4255a7eab13028e062667df'),
            ('student_submit.rec_list(text,uuid,text)', '2d82529ce775a1765bab7e98173436fd'),
            ('student_submit.rec(text,uuid,uuid,text)', 'f01311f267f7e241185251265288c3cc'),
            ('student_submit.rec_links(text,uuid,uuid,text)', 'f449fcb817ba321671147fb3723c9e8a'),
            ('student_submit.rec_feedback(text,uuid,uuid,text)', '23b03d372f99635ffa8709ed84857c82'),
            ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)', 'b9676023ebe75f158f1d25f574832eb5'),
            ('student_submit.rec_part_where(text,uuid,uuid,text)', '2bae442049cee023c04ecf2488c76a03'),
            ('student_submit.rec_part_finish(text,uuid,uuid,boolean,text,text)', '55aa09f36263d817b30e788dd9c1e434'),
            ('student_submit.rec_part_update(text,uuid,uuid,jsonb,text)', '88bdcc57d826f07e97003a5f88b4d2cd'),
            ('student_submit.rec_part_move(text,uuid,uuid,uuid,text)', '313b8f204d41e59dfd75ddc8a89dc186'),
            ('student_submit.rec_part_delete(text,uuid,uuid,text)', '6fa74ef5bc522bc9cddca6957342fff1'),
            ('student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)', '3178834843aaf3f31aff54b7fcc72961'),
            ('student_submit.rec_unsend(text,uuid,uuid,text)', '3fe305e99f507c88296b11fb36cac680'),
            ('student_submit.rec_link(text,uuid,uuid,text,uuid,text)', 'db9eb9e47a25e0fd5b0d635eabbf6ceb')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% already exists and is not as this file leaves it (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'student_submit' and (p.proname = 'rec' or left(p.proname, 4) in ('rec_', '_rec'))
                  and p.oid not in (select coalesce(to_regprocedure(v.fn)::oid, 0) from (values
                      -- FINGERPRINTS-BEGIN names
                      ('student_submit._rec_members(uuid,uuid)'),
                      ('student_submit._rec_ctx(text,uuid,uuid,boolean)'),
                      ('student_submit._rec_sent(uuid,uuid[])'),
                      ('student_submit._rec_grading(uuid,uuid[],uuid)'),
                      ('student_submit._rec_returned(uuid,uuid)'),
                      ('student_submit._rec_name(text)'),
                      ('student_submit._rec_part_json(recording_part)'),
                      ('student_submit._rec_parts_json(uuid,uuid[])'),
                      ('student_submit._rec_state(uuid,uuid,uuid[],jsonb)'),
                      ('student_submit._rec_attach_target(jsonb,uuid,uuid,uuid)'),
                      ('student_submit._rec_revision(uuid,uuid)'),
                      ('student_submit._rec_locked(uuid,uuid[])'),
                      ('student_submit._rec_revision_target(jsonb,uuid,uuid)'),
                      ('student_submit.rec_list(text,uuid,text)'),
                      ('student_submit.rec(text,uuid,uuid,text)'),
                      ('student_submit.rec_links(text,uuid,uuid,text)'),
                      ('student_submit.rec_feedback(text,uuid,uuid,text)'),
                      ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)'),
                      ('student_submit.rec_part_where(text,uuid,uuid,text)'),
                      ('student_submit.rec_part_finish(text,uuid,uuid,boolean,text,text)'),
                      ('student_submit.rec_part_update(text,uuid,uuid,jsonb,text)'),
                      ('student_submit.rec_part_move(text,uuid,uuid,uuid,text)'),
                      ('student_submit.rec_part_delete(text,uuid,uuid,text)'),
                      ('student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)'),
                      ('student_submit.rec_unsend(text,uuid,uuid,text)'),
                      ('student_submit.rec_link(text,uuid,uuid,text,uuid,text)')
                      -- FINGERPRINTS-END
                  ) as v(fn))) then
        raise exception 'a function with one of this file''s names and other arguments is there. Nothing was changed.';
    end if;
end
$guard$;

-- == 1. Helpers ==
create or replace function student_submit._rec_members(p_assessment_id uuid, p_enrollment_id uuid)
 returns uuid[]
 language sql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- The students whose parts make this student's recording: the group (a piece done as a group), else the student.
    select coalesce(student_submit._group_members(p_assessment_id, p_enrollment_id), array[p_enrollment_id]);
$function$;

create or replace function student_submit._rec_ctx(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_write boolean)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- Who is asking, for which piece, for every recording route. A write needs a card that is not locked and takes
-- the class's lock first, before anything is read. Then: the student still in the class, the piece listed. An
-- answer with 'error' is a refusal; 'refusal' (send_off, not_taking_work) refuses a write but not a read.
declare
    _in jsonb;
    _c  course%rowtype;
    _a  assessment%rowtype;
    _w  jsonb;
    _no text;
begin
    if p_assessment_id is null then
        raise exception 'an assessment is needed' using errcode = '22023';
    end if;
    _in := case when p_write then _send_session(p_session_token, p_enrollment_id)
                else _session_class(p_session_token, p_enrollment_id) end;
    if _in ? 'error' then
        return jsonb_build_object('error', _in->>'error');
    end if;
    if p_write then
        perform _grade_return_lock_first((_in->>'course_id')::uuid);
    end if;
    select * into _c from course where id = (_in->>'course_id')::uuid;
    if not exists (select 1 from enrollment e where e.id = p_enrollment_id and e.course_id = _c.id and e.withdrawn_at is null) then
        return jsonb_build_object('error', 'not_found');
    end if;
    select * into _a from assessment where id = p_assessment_id and course_id = _c.id;
    _w := case when _a.id is not null then _work_window(_a.id) end;
    if _a.id is null or not (_w->>'listed')::boolean then
        return jsonb_build_object('error', 'not_found');
    end if;
    _no := case when not _c.send_work then 'send_off'
                when _a.students_send = 'nothing' or not (_a.takes_recording or _a.takes_link) then 'not_taking_work' end;
    return jsonb_build_object('card_id', _in->'card_id', 'course_id', _c.id, 'refusal', _no,
                              'takes_recording', _a.takes_recording and _a.students_send <> 'nothing',
                              'takes_link', _a.takes_link and _a.students_send <> 'nothing',
                              'open', (_w->>'open')::boolean, 'late', (_w->>'late')::boolean, 'closes_on', _w->'closes_on',
                              'minutes', _a.recording_minutes, 'per', _a.recording_minutes_per,
                              'self_groups', _a.self_groups, 'self_group_max', _a.self_group_max);
end;
$function$;

create or replace function student_submit._rec_sent(p_assessment_id uuid, p_members uuid[])
 returns uuid
 language sql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- The group's work in that holds its recording or its link: the newest, or null.
    select s.id from submission s
     where s.assessment_id = p_assessment_id and s.enrollment_id = any (p_members) and s.state = 'sent'
       and (exists (select 1 from submission_recording r where r.submission_id = s.id)
            or exists (select 1 from submission_link l where l.submission_id = s.id))
     order by s.version desc, s.sent_at desc, s.id
     limit 1;
$function$;

create or replace function student_submit._rec_grading(p_assessment_id uuid, p_members uuid[], p_submission_id uuid)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- Grading has started on the group's work: for any member, by the rule Unsend follows, or a comment at a moment.
    select exists (select 1 from unnest(p_members) m where student_submit._grading_started(m, p_assessment_id))
        or exists (select 1 from recording_comments c
                    where c.submission_id = p_submission_id and jsonb_array_length(c.comments) > 0);
$function$;

create or replace function student_submit._rec_returned(p_enrollment_id uuid, p_assessment_id uuid)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- The teacher's comments reach this student: the piece returned to them (or a class that returns at once),
    -- Students See Mark Up on, and not Missing or Excused. Mark Up's and writing's comments follow the same rule.
    select coalesce((select a.students_see_markup from assessment a where a.id = p_assessment_id), false)
       and not exists (select 1 from score s where s.enrollment_id = p_enrollment_id and s.assessment_id = p_assessment_id
                                              and s.status in ('NS', 'EXC'))
       and (not public._grade_return_holds(p_enrollment_id)
            or exists (select 1 from grade_return g where g.enrollment_id = p_enrollment_id and g.assessment_id = p_assessment_id
                                                      and g.returned_at is not null));
$function$;

create or replace function student_submit._rec_revision(p_enrollment_id uuid, p_assessment_id uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- The student's open revision request for the piece, with how it stands (public._revision_state: open, sent,
    -- grading, returned), or null.
    select jsonb_build_object('id', r.id, 'revise_by', r.revise_by, 'what_to_fix', r.what_to_fix,
                              'first_version', r.first_version, 'first_submission_id', r.first_submission_id)
           || public._revision_state(r.id)
      from revision_request r
     where r.assessment_id = p_assessment_id and r.enrollment_id = p_enrollment_id and r.state = 'open'
     order by r.created_at desc, r.id
     limit 1;
$function$;

create or replace function student_submit._rec_locked(p_assessment_id uuid, p_members uuid[])
 returns boolean
 language sql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- The group's parts are held while its recording is sent, unless a member has a revision open and not yet sent
    -- again (Sent Again: the parts may change and go once more; the first sending keeps its own snapshot).
    select exists (select 1 from submission s join submission_recording r on r.submission_id = s.id
                    where s.assessment_id = p_assessment_id and s.enrollment_id = any (p_members) and s.state = 'sent')
       and not exists (select 1 from unnest(p_members) m
                        where student_submit._rec_revision(m, p_assessment_id)->>'state' = 'open');
$function$;

create or replace function student_submit._rec_name(p_name text)
 returns text
 language plpgsql
 immutable
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
-- A part's name: trimmed, 30 characters at most, no control character; empty is no name ("Part 3" on screen).
declare
    _n text := btrim(coalesce(p_name, ''));
begin
    if _n = '' then return null; end if;
    if char_length(_n) > 30 or _n collate "C" ~ '[[:cntrl:]]' then
        raise exception 'a part''s name is 1 to 30 characters' using errcode = '22023';
    end if;
    return _n;
end;
$function$;

create or replace function student_submit._rec_part_json(p recording_part)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    select jsonb_build_object('id', p.id, 'name', p.name, 'by', p.enrollment_id, 'speakers', to_jsonb(p.speakers),
                              'ms', p.ms, 'keep', p.keep, 'peaks', p.peaks, 'mime', p.mime, 'at', p.created_at,
                              'state', p.status, 'bytes', coalesce(p.bytes, p.declared_bytes));
$function$;

create or replace function student_submit._rec_parts_json(p_assessment_id uuid, p_members uuid[])
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- The group's parts as they are now, in the shared order (parts deleted while sent are hidden).
    select coalesce(jsonb_agg(student_submit._rec_part_json(p) order by p.position, p.created_at, p.id), '[]'::jsonb)
      from recording_part p
     where p.assessment_id = p_assessment_id and p.enrollment_id = any (p_members) and p.removed_at is null;
$function$;

create or replace function student_submit._rec_state(p_assessment_id uuid, p_enrollment_id uuid, p_members uuid[], p_ctx jsonb)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- How the group's recording stands for this student: none, draft, sent, returned or revise (returned for revision
-- and not yet sent again, with its last day and what to fix); when it was sent and by whom; whether it may be
-- taken back now.
declare
    _s  submission%rowtype;
    _r  submission_recording%rowtype;
    _rv jsonb := _rec_revision(p_enrollment_id, p_assessment_id);
    _st text;
begin
    select * into _s from submission where id = _rec_sent(p_assessment_id, p_members);
    select * into _r from submission_recording where submission_id = _s.id;
    if _s.id is null then
        _st := case when exists (select 1 from recording_part p where p.assessment_id = p_assessment_id
                                    and p.enrollment_id = any (p_members) and p.removed_at is null) then 'draft' else 'none' end;
    elsif _rv->>'state' = 'open' then
        _st := 'revise';
    elsif _rv->>'state' in ('sent', 'grading') then
        _st := 'sent';
    elsif exists (select 1 from grade_return g where g.enrollment_id = p_enrollment_id and g.assessment_id = p_assessment_id
                                                 and g.returned_at is not null) then
        _st := 'returned';
    else
        _st := 'sent';
    end if;
    return jsonb_build_object(
        'status', _st, 'submission_id', _s.id,
        'sent_at', coalesce(_r.sent_at, (select l.added_at from submission_link l where l.submission_id = _s.id)),
        'sent_by', coalesce(_r.sent_by, (select l.sent_by from submission_link l where l.submission_id = _s.id)),
        'revise', case when _st = 'revise' then jsonb_build_object('revise_by', _rv->'revise_by', 'what_to_fix', _rv->'what_to_fix') end,
        'can_unsend', _s.id is not null and (p_ctx->>'refusal') is null and (p_ctx->>'open')::boolean
                      and case when _s.version > 1
                               then (_rec_revision(_s.enrollment_id, p_assessment_id)->>'state') = 'sent'
                                    and not exists (select 1 from recording_comments c where c.submission_id = _s.id
                                                     and jsonb_array_length(c.comments) > 0)
                               else not _rec_grading(p_assessment_id, p_members, _s.id) end);
end;
$function$;

-- == 2. The student's reads ==
create or replace function student_submit.rec_list(p_session_token text, p_enrollment_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- Each listed piece of the class that takes a recording or a link: its settings, and how the student's (or their
-- group's) recording stands. Reads only.
declare
    _in     jsonb := _session_class(p_session_token, p_enrollment_id);
    _course course%rowtype;
    _today  date;
    _out    jsonb := '[]'::jsonb;
    _a      assessment%rowtype;
    _m      uuid[];
    _ctx    jsonb;
begin
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    select * into _course from course where id = (_in->>'course_id')::uuid;
    _today := (now() at time zone public._fv_timezone(_course.timezone))::date;
    for _a in select * from assessment a
               where a.course_id = _course.id and (a.takes_recording or a.takes_link) and a.students_send <> 'nothing'
                 and student_submit._listed(a, _today)
               order by a.date_assigned nulls first, a.display_order, a.created_at, a.id loop
        _ctx := _rec_ctx(p_session_token, p_enrollment_id, _a.id, false);
        continue when _ctx ? 'error';
        _m := _rec_members(_a.id, p_enrollment_id);
        _out := _out || jsonb_build_array(jsonb_build_object(
            'assessment_id', _a.id,
            'settings', jsonb_build_object('takes_recording', (_ctx->>'takes_recording')::boolean, 'takes_link', (_ctx->>'takes_link')::boolean,
                                           'minutes', _a.recording_minutes, 'per', _a.recording_minutes_per,
                                           'self_groups', _a.self_groups, 'self_group_max', _a.self_group_max,
                                           'open', (_ctx->>'refusal') is null and (_ctx->>'open')::boolean,
                                           'closes_on', _ctx->'closes_on', 'late_now', _ctx->'late'),
            'summary', (select jsonb_build_object(
                                   'status', _rec_state(_a.id, p_enrollment_id, _m, _ctx)->'status',
                                   'parts', count(p.id), 'ms', coalesce(sum(public._rec_kept_ms(p.keep)), 0),
                                   'last_at', max(p.updated_at),
                                   'new_from_partner', count(p.id) filter (where p.enrollment_id <> p_enrollment_id
                                        and p.created_at > coalesce((select max(x.updated_at) from recording_part x
                                                                      where x.assessment_id = _a.id and x.enrollment_id = p_enrollment_id),
                                                                     '-infinity'::timestamptz)))
                          from recording_part p
                         where p.assessment_id = _a.id and p.enrollment_id = any (_m) and p.removed_at is null)));
    end loop;
    return jsonb_build_object('ok', true, 'recordings', _out);
end;
$function$;

create or replace function student_submit.rec(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- One piece's recording for this student: the group's parts in their order, the members, how it stands, the link
-- and the students' transcript sent with it. Reads only.
declare
    _ctx jsonb := _rec_ctx(p_session_token, p_enrollment_id, p_assessment_id, false);
    _m   uuid[];
    _st  jsonb;
    _sub uuid;
begin
    if _ctx ? 'error' then
        return jsonb_build_object('ok', false, 'error', _ctx->>'error');
    end if;
    _m := _rec_members(p_assessment_id, p_enrollment_id);
    _st := _rec_state(p_assessment_id, p_enrollment_id, _m, _ctx);
    _sub := (_st->>'submission_id')::uuid;
    return jsonb_build_object(
        'ok', true, 'assessment_id', p_assessment_id, 'me', p_enrollment_id,
        'parts', _rec_parts_json(p_assessment_id, _m),
        'members', (select coalesce(jsonb_agg(jsonb_build_object(
                               'id', e.id, 'name', coalesce(nullif(btrim(st.preferred_name), ''), st.first_name),
                               'initials', left(coalesce(nullif(btrim(st.preferred_name), ''), st.first_name), 1)
                                           || coalesce(left(btrim(st.last_name), 1), ''))
                             order by array_position(_m, e.id)), '[]'::jsonb)
                      from enrollment e join student st on st.id = e.student_id where e.id = any (_m)),
        'status', _st->'status', 'sent_at', _st->'sent_at', 'sent_by', _st->'sent_by', 'can_unsend', _st->'can_unsend',
        'revise', _st->'revise',
        'link', (select jsonb_build_object('url', l.url, 'at', l.added_at) from submission_link l where l.submission_id = _sub),
        'transcript', (select r.transcript || jsonb_build_object('by', 'students') from submission_recording r
                        where r.submission_id = _sub and r.transcript is not null),
        'target_ms', case when _ctx->>'minutes' is not null then (_ctx->>'minutes')::int * 60000 end,
        'target_per', _ctx->'per',
        'settings', jsonb_build_object('takes_recording', (_ctx->>'takes_recording')::boolean, 'takes_link', (_ctx->>'takes_link')::boolean,
                                       'open', (_ctx->>'refusal') is null and (_ctx->>'open')::boolean,
                                       'closes_on', _ctx->'closes_on', 'late_now', _ctx->'late',
                                       'self_groups', _ctx->'self_groups', 'self_group_max', _ctx->'self_group_max'));
end;
$function$;

create or replace function student_submit.rec_links(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The names of the files of the group's ready parts, and of every part its sent recording names, for the edge
-- function to make 60-second links to. Only the database names a file.
declare
    _ctx jsonb := _rec_ctx(p_session_token, p_enrollment_id, p_assessment_id, false);
    _m   uuid[];
    _sub uuid;
begin
    if _ctx ? 'error' then
        return jsonb_build_object('ok', false, 'error', _ctx->>'error');
    end if;
    _m := _rec_members(p_assessment_id, p_enrollment_id);
    _sub := _rec_sent(p_assessment_id, _m);
    return jsonb_build_object('ok', true, 'bucket', 'student-audio', 'parts', coalesce((
        select jsonb_agg(jsonb_build_object('id', p.id, 'path', p.path, 'mime', p.mime) order by p.position, p.created_at, p.id)
          from recording_part p
         where p.status = 'ready'
           and ((p.assessment_id = p_assessment_id and p.enrollment_id = any (_m) and p.removed_at is null)
                or exists (select 1 from submission_recording r where r.submission_id = _sub
                              and r.parts @> jsonb_build_array(jsonb_build_object('id', p.id::text))))), '[]'::jsonb));
end;
$function$;

create or replace function student_submit.rec_feedback(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The teacher's comments at a moment on the group's sent recording, once the piece is returned to this student
-- (_rec_returned), with the criteria they name and this student's returned level on each. Reads only.
declare
    _ctx  jsonb := _rec_ctx(p_session_token, p_enrollment_id, p_assessment_id, false);
    _sub  uuid;
    _list jsonb;
    _g    jsonb;
begin
    if _ctx ? 'error' then
        return jsonb_build_object('ok', false, 'error', _ctx->>'error');
    end if;
    _sub := _rec_sent(p_assessment_id, _rec_members(p_assessment_id, p_enrollment_id));
    if _sub is null or not _rec_returned(p_enrollment_id, p_assessment_id) then
        return jsonb_build_object('ok', true, 'returned', false, 'comments', '[]'::jsonb, 'criteria', '[]'::jsonb);
    end if;
    -- A comment whose id starts mk- is a mark: the teacher clicked a level at that moment (its text may be empty).
    _list := coalesce((select jsonb_agg(x || jsonb_build_object('mark', left(x->>'id', 3) = 'mk-') order by n)
                         from recording_comments c, jsonb_array_elements(c.comments) with ordinality as e(x, n)
                        where c.submission_id = _sub), '[]'::jsonb);
    _g := _returned_grade(p_enrollment_id, p_assessment_id)->'grade'->'criteria';
    return jsonb_build_object('ok', true, 'returned', true, 'comments', _list, 'criteria', coalesce((
        select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name,
                                            'level', _g->(k.id::text)->'value', 'modifier', _g->(k.id::text)->'modifier')
                         order by k.display_order, k.id)
          from criterion k join assessment a on a.rubric_id = k.rubric_id
         where a.id = p_assessment_id
           and exists (select 1 from jsonb_array_elements(_list) x where x->>'crit' = k.id::text)), '[]'::jsonb));
end;
$function$;

-- == 3. The student's part writes ==
create or replace function student_submit.rec_part_start(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_name text,
                                                         p_ms integer, p_peaks jsonb, p_mime text, p_bytes bigint, p_request_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- A new part, uploading: at the end of the group's order, its whole length kept, the student who recorded it its
-- speaker. Answers the one name its file is uploaded to. The same request again answers the same part.
declare
    _ctx  jsonb;
    _m    uuid[];
    _name text := _rec_name(p_name);
    _p    recording_part%rowtype;
    _lim  jsonb;
    _id   uuid := gen_random_uuid();
begin
    if p_request_id is null or p_ms is null or p_ms not between 1 and 10800000 or p_bytes is null or p_bytes not between 1 and 104857600
       or p_mime is null or p_mime not in ('audio/webm', 'audio/ogg', 'audio/mp4', 'audio/x-m4a', 'audio/mpeg', 'audio/wav',
                                           'audio/x-wav', 'audio/wave', 'audio/aac', 'audio/flac', 'audio/x-flac')
       or not coalesce(public._rec_peaks_ok(p_peaks), false) then
        raise exception 'a part is its length (at most 3 hours), size (at most 100 MB), audio type and peaks' using errcode = '22023';
    end if;
    _ctx := _rec_ctx(p_session_token, p_enrollment_id, p_assessment_id, true);
    if _ctx ? 'error' then return jsonb_build_object('ok', false, 'error', _ctx->>'error'); end if;
    select * into _p from recording_part where enrollment_id = p_enrollment_id and request_id = p_request_id;
    if found then
        return jsonb_build_object('ok', true, 'replayed', true, 'part_id', _p.id, 'bucket', 'student-audio', 'path', _p.path,
                                  'finish_by', _p.created_at + _work_hold(), 'part', _rec_part_json(_p));
    end if;
    if _ctx->>'refusal' is not null then return jsonb_build_object('ok', false, 'error', _ctx->>'refusal'); end if;
    if not (_ctx->>'takes_recording')::boolean then return jsonb_build_object('ok', false, 'error', 'not_taking_work'); end if;
    if not (_ctx->>'open')::boolean then
        return jsonb_build_object('ok', false, 'error', 'work_closed', 'closed_on', _ctx->'closes_on');
    end if;
    _m := _rec_members(p_assessment_id, p_enrollment_id);
    if _rec_locked(p_assessment_id, _m) then
        return jsonb_build_object('ok', false, 'error', 'already_sent');
    end if;
    perform _work_drop_expired((_ctx->>'course_id')::uuid);
    if (select count(*) from recording_part p where p.assessment_id = p_assessment_id and p.enrollment_id = any (_m)
                                                and p.removed_at is null) >= 60 then
        return jsonb_build_object('ok', false, 'error', 'too_many_parts');
    end if;
    -- One student's uploads cannot fill the class: at most 3 parts uploading at once, and 1 GB of parts started in an
    -- hour (a part still uploading counts only here, never against the class's 5 GB).
    if (select count(*) from recording_part p where p.enrollment_id = p_enrollment_id and p.status = 'uploading') >= 3 then
        return jsonb_build_object('ok', false, 'error', 'too_many_uploading');
    end if;
    if p_bytes + (select coalesce(sum(p.declared_bytes), 0) from recording_part p
                   where p.enrollment_id = p_enrollment_id and p.created_at > now() - interval '1 hour') > 1073741824 then
        return jsonb_build_object('ok', false, 'error', 'too_many',
                                  'retry_after_s', greatest(1, ceil(extract(epoch from (
                                      (select min(p.created_at) from recording_part p where p.enrollment_id = p_enrollment_id
                                          and p.created_at > now() - interval '1 hour') + interval '1 hour' - now())))::int));
    end if;
    _lim := _write_limit((_ctx->>'card_id')::uuid, 'recording', 600);
    if _lim is not null then return _lim; end if;
    -- The class holds 5 GB of work, photos and recordings together; the part counts as one file.
    if _work_class_full((_ctx->>'course_id')::uuid, jsonb_build_array(jsonb_build_object('bytes', p_bytes, 'thumb_bytes', 0))) is not null then
        return jsonb_build_object('ok', false, 'error', 'class_full');
    end if;
    insert into recording_part (id, course_id, assessment_id, enrollment_id, position, name, ms, keep, peaks, speakers, mime,
                                declared_bytes, status, path, request_id)
    values (_id, (_ctx->>'course_id')::uuid, p_assessment_id, p_enrollment_id,
            coalesce((select max(p.position) from recording_part p where p.assessment_id = p_assessment_id
                                                                     and p.enrollment_id = any (_m)), 0) + 1,
            _name, p_ms, jsonb_build_array(jsonb_build_array(0, p_ms)), coalesce(p_peaks, '[]'::jsonb), array[p_enrollment_id],
            p_mime, p_bytes, 'uploading',
            (_ctx->>'course_id') || '/' || p_assessment_id::text || '/' || p_enrollment_id::text || '/' || _id::text, p_request_id)
    returning * into _p;
    return jsonb_build_object('ok', true, 'replayed', false, 'part_id', _p.id, 'bucket', 'student-audio', 'path', _p.path,
                              'finish_by', _p.created_at + _work_hold(), 'part', _rec_part_json(_p));
end;
$function$;

create or replace function student_submit.rec_part_where(p_session_token text, p_enrollment_id uuid, p_part_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- Before a finish: where this student's unfinished part is, its type and the size they said, so the edge function
-- reads only the name the database gives.
declare
    _in jsonb := _send_session(p_session_token, p_enrollment_id);
    _p  recording_part%rowtype;
begin
    if _in ? 'error' then return jsonb_build_object('ok', false, 'error', _in->>'error'); end if;
    select * into _p from recording_part where id = p_part_id and enrollment_id = p_enrollment_id;
    if _p.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    if _p.status = 'ready' then return jsonb_build_object('ok', true, 'ready', true); end if;
    return jsonb_build_object('ok', true, 'ready', false, 'bucket', 'student-audio', 'path', _p.path, 'mime', _p.mime,
                              'declared_bytes', _p.declared_bytes);
end;
$function$;

create or replace function student_submit.rec_part_finish(p_session_token text, p_enrollment_id uuid, p_part_id uuid,
                                                          p_accepted boolean, p_sha256 text, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The edge function read the stored file's first bytes (p_accepted: they are audio of the part's type) and, for a
-- file of 20 MB or less, its sha256. The size and type Storage recorded are read here from storage's own table.
-- A part not taken is deleted and its file queued.
declare
    _in  jsonb;
    _p   recording_part%rowtype;
    _a   assessment%rowtype;
    _w   jsonb;
    _o   record;
    _why text;
begin
    if p_part_id is null or p_accepted is null or (p_sha256 is not null and p_sha256 collate "C" !~ '^[0-9a-f]{64}$') then
        raise exception 'a finish is a part, whether it was taken, and its sha256 or null' using errcode = '22023';
    end if;
    _in := _send_session(p_session_token, p_enrollment_id);
    if _in ? 'error' then return jsonb_build_object('ok', false, 'error', _in->>'error'); end if;
    perform _grade_return_lock_first((_in->>'course_id')::uuid);
    select * into _p from recording_part where id = p_part_id and enrollment_id = p_enrollment_id for update;
    if _p.id is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
    if _p.status = 'ready' then return jsonb_build_object('ok', true, 'replayed', true, 'part', _rec_part_json(_p)); end if;
    select * into _a from assessment where id = _p.assessment_id;
    _w := _work_window(_a.id);
    select nullif(o.metadata->>'size', '')::bigint as bytes, split_part(o.metadata->>'mimetype', ';', 1) as mime into _o
      from storage.objects o
     where o.bucket_id = 'student-audio' and o.name = _p.path collate "C" and o.archived_at is null and not o.is_delete_marker
     limit 1;
    _why := case when _p.created_at < now() - _work_hold() then 'gone'
                 when not p_accepted then 'not_audio'
                 when _o.bytes is null and p_accepted then null
                 when _o.bytes > _p.declared_bytes or _o.bytes > 104857600 or _o.mime is distinct from _p.mime then 'bad_file'
                 -- started while the piece was open (its first day counted as a send's is), else closed under it
                 when not (_w->>'open')::boolean
                      and ((_p.created_at at time zone public._fv_timezone((select c.timezone from course c where c.id = _p.course_id)))::date
                           <= (_w->>'closes_on')::date) is not true then 'work_closed' end;
    if _why is null and _o.bytes is null then
        return jsonb_build_object('ok', false, 'error', 'missing');
    end if;
    if _why is not null then
        perform set_config('fv.work_removal_reason', case _why when 'gone' then 'expired' else 'refused' end, true);
        delete from recording_part where id = _p.id;
        perform set_config('fv.work_removal_reason', '', true);
        return jsonb_build_object('ok', false, 'error', _why);
    end if;
    update recording_part set status = 'ready', bytes = _o.bytes, sha256 = p_sha256, ready_at = now(), updated_at = now()
     where id = _p.id
    returning * into _p;
    return jsonb_build_object('ok', true, 'replayed', false, 'part', _rec_part_json(_p));
end;
$function$;

create or replace function student_submit.rec_part_update(p_session_token text, p_enrollment_id uuid, p_part_id uuid, p_patch jsonb, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- A part's name, kept ranges or speakers. Anyone in the group may rename it or say who speaks; only the student who
-- recorded it may change what is kept. Refused while the recording is sent.
declare
    _a   uuid := (select p.assessment_id from recording_part p where p.id = p_part_id);
    _ctx jsonb;
    _m   uuid[];
    _p   recording_part%rowtype;
    _sp  uuid[];
    _lim jsonb;
begin
    if p_patch is null or jsonb_typeof(p_patch) <> 'object' or p_patch = '{}'::jsonb
       or exists (select 1 from jsonb_object_keys(p_patch) k where k not in ('name', 'keep', 'speakers'))
       or (p_patch ? 'name' and jsonb_typeof(p_patch->'name') not in ('string', 'null'))
       or (p_patch ? 'speakers' and (jsonb_typeof(p_patch->'speakers') <> 'array' or jsonb_array_length(p_patch->'speakers') not between 1 and 60
                                     or exists (select 1 from jsonb_array_elements(p_patch->'speakers') x
                                                 where jsonb_typeof(x) <> 'string'
                                                    or (x#>>'{}') collate "C" !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))) then
        raise exception 'a part''s change is its name, keep or speakers' using errcode = '22023';
    end if;
    if p_part_id is null or _a is null then
        _ctx := _send_session(p_session_token, p_enrollment_id);
        return jsonb_build_object('ok', false, 'error', coalesce(_ctx->>'error', 'not_found'));
    end if;
    _ctx := _rec_ctx(p_session_token, p_enrollment_id, _a, true);
    if _ctx ? 'error' then return jsonb_build_object('ok', false, 'error', _ctx->>'error'); end if;
    _m := _rec_members(_a, p_enrollment_id);
    select * into _p from recording_part where id = p_part_id and enrollment_id = any (_m) and removed_at is null for update;
    if _p.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    if _ctx->>'refusal' is not null then return jsonb_build_object('ok', false, 'error', _ctx->>'refusal'); end if;
    -- Changes, like a send, only while the piece is open.
    if not (_ctx->>'open')::boolean then
        return jsonb_build_object('ok', false, 'error', 'work_closed', 'closed_on', _ctx->'closes_on');
    end if;
    if _rec_locked(_a, _m) then return jsonb_build_object('ok', false, 'error', 'already_sent'); end if;
    if p_patch ? 'keep' and _p.enrollment_id <> p_enrollment_id then
        return jsonb_build_object('ok', false, 'error', 'not_yours');
    end if;
    if p_patch ? 'keep' and not coalesce(public._rec_keep_ok(p_patch->'keep', _p.ms), false) then
        raise exception 'keep is the part''s kept ranges, in order, inside its length' using errcode = '22023';
    end if;
    if p_patch ? 'speakers' then
        _sp := array(select distinct x::uuid from jsonb_array_elements_text(p_patch->'speakers') x order by 1);
        if not (_sp <@ _m) then return jsonb_build_object('ok', false, 'error', 'not_in_group'); end if;
    end if;
    _lim := _write_limit((_ctx->>'card_id')::uuid, 'recording', 600);
    if _lim is not null then return _lim; end if;
    update recording_part
       set name = case when p_patch ? 'name' then _rec_name(p_patch->>'name') else name end,
           keep = case when p_patch ? 'keep' then p_patch->'keep' else keep end,
           speakers = case when p_patch ? 'speakers' then _sp else speakers end,
           updated_at = now()
     where id = _p.id
    returning * into _p;
    return jsonb_build_object('ok', true, 'part', _rec_part_json(_p));
end;
$function$;

create or replace function student_submit.rec_part_move(p_session_token text, p_enrollment_id uuid, p_part_id uuid, p_before_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- A part moved before another of the group's (null: to the end). The group's parts are numbered again 1, 2, 3,
-- under the class's lock, so two members moving at once take turns and the order stays one order.
declare
    _a     uuid := (select p.assessment_id from recording_part p where p.id = p_part_id);
    _ctx   jsonb;
    _m     uuid[];
    _order uuid[];
    _at    int;
    _lim   jsonb;
begin
    if p_part_id is null or _a is null then
        _ctx := _send_session(p_session_token, p_enrollment_id);
        return jsonb_build_object('ok', false, 'error', coalesce(_ctx->>'error', 'not_found'));
    end if;
    _ctx := _rec_ctx(p_session_token, p_enrollment_id, _a, true);
    if _ctx ? 'error' then return jsonb_build_object('ok', false, 'error', _ctx->>'error'); end if;
    _m := _rec_members(_a, p_enrollment_id);
    _order := array(select p.id from recording_part p
                     where p.assessment_id = _a and p.enrollment_id = any (_m) and p.removed_at is null and p.id <> p_part_id
                     order by p.position, p.created_at, p.id);
    if not exists (select 1 from recording_part p where p.id = p_part_id and p.enrollment_id = any (_m) and p.removed_at is null)
       or (p_before_id is not null and not (p_before_id = any (_order))) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if _ctx->>'refusal' is not null then return jsonb_build_object('ok', false, 'error', _ctx->>'refusal'); end if;
    -- Changes, like a send, only while the piece is open.
    if not (_ctx->>'open')::boolean then
        return jsonb_build_object('ok', false, 'error', 'work_closed', 'closed_on', _ctx->'closes_on');
    end if;
    if _rec_locked(_a, _m) then return jsonb_build_object('ok', false, 'error', 'already_sent'); end if;
    _lim := _write_limit((_ctx->>'card_id')::uuid, 'recording', 600);
    if _lim is not null then return _lim; end if;
    _at := coalesce(array_position(_order, p_before_id), cardinality(_order) + 1);
    _order := _order[1:_at - 1] || p_part_id || _order[_at:];
    update recording_part p set position = x.n, updated_at = case when p.id = p_part_id then now() else p.updated_at end
      from unnest(_order) with ordinality as x(id, n)
     where p.id = x.id and p.position is distinct from x.n::int;
    return jsonb_build_object('ok', true, 'order', to_jsonb(_order));
end;
$function$;

create or replace function student_submit.rec_part_delete(p_session_token text, p_enrollment_id uuid, p_part_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The student's own part goes (its file is queued). One a sent recording still names is hidden and kept until that
-- recording goes. Deleting it again answers deleted: false.
declare
    _a   uuid := (select p.assessment_id from recording_part p where p.id = p_part_id);
    _ctx jsonb;
    _m   uuid[];
    _p   recording_part%rowtype;
    _lim jsonb;
begin
    if p_part_id is null or _a is null then
        _ctx := _send_session(p_session_token, p_enrollment_id);
        if _ctx ? 'error' then return jsonb_build_object('ok', false, 'error', _ctx->>'error'); end if;
        return jsonb_build_object('ok', true, 'deleted', false);
    end if;
    _ctx := _rec_ctx(p_session_token, p_enrollment_id, _a, true);
    if _ctx ? 'error' then return jsonb_build_object('ok', false, 'error', _ctx->>'error'); end if;
    _m := _rec_members(_a, p_enrollment_id);
    select * into _p from recording_part where id = p_part_id for update;
    if _p.id is null or _p.removed_at is not null then return jsonb_build_object('ok', true, 'deleted', false); end if;
    if _p.enrollment_id <> p_enrollment_id then
        return jsonb_build_object('ok', false, 'error', case when _p.enrollment_id = any (_m) then 'not_yours' else 'not_found' end);
    end if;
    if _rec_locked(_a, _m) then return jsonb_build_object('ok', false, 'error', 'already_sent'); end if;
    _lim := _write_limit((_ctx->>'card_id')::uuid, 'recording', 600);
    if _lim is not null then return _lim; end if;
    if exists (select 1 from submission_recording r where r.parts @> jsonb_build_array(jsonb_build_object('id', _p.id::text))) then
        update recording_part set removed_at = now(), updated_at = now() where id = _p.id;
    else
        perform set_config('fv.work_removal_reason', 'deleted', true);
        delete from recording_part where id = _p.id;
        perform set_config('fv.work_removal_reason', '', true);
    end if;
    return jsonb_build_object('ok', true, 'deleted', true);
end;
$function$;

-- == 4. Send, Unsend and a link ==
create or replace function student_submit._rec_attach_target(p_ctx jsonb, p_enrollment_id uuid, p_assessment_id uuid, p_request_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The work a recording or a link is sent on: the group's work in that holds a link or a recording; else this
-- student's own work in ("Also Sent"); else new work, sent now (counted with photo sends, 20 an hour). Answers
-- {submission_id} or a refusal. Called under the class's lock.
declare
    _m    uuid[] := _rec_members(p_assessment_id, p_enrollment_id);
    _sub  uuid := _rec_sent(p_assessment_id, _m);
    _s    submission%rowtype;
    _n    int;
    _old  timestamptz;
begin
    if _sub is not null then
        return jsonb_build_object('submission_id', _sub);
    end if;
    if exists (select 1 from revision_request q where q.assessment_id = p_assessment_id and q.enrollment_id = p_enrollment_id
                                                  and q.state = 'open') then
        return jsonb_build_object('ok', false, 'error', 'revision_open');
    end if;
    select * into _s from submission
     where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id and state = 'sent'
     order by version desc limit 1;
    if _s.id is not null then
        if _s.on_paper then return jsonb_build_object('ok', false, 'error', 'already_sent'); end if;
        if _grading_started(p_enrollment_id, p_assessment_id) then return jsonb_build_object('ok', false, 'error', 'grading_started'); end if;
        return jsonb_build_object('submission_id', _s.id);
    end if;
    delete from send_log where at < now() - interval '1 day';
    select count(*), min(at) into _n, _old from send_log where card_id = (p_ctx->>'card_id')::uuid and at > now() - interval '1 hour';
    if _n >= 20 then
        return jsonb_build_object('ok', false, 'error', 'too_many',
                                  'retry_after_s', greatest(1, ceil(extract(epoch from (_old + interval '1 hour' - now())))::int));
    end if;
    insert into send_log (card_id) values ((p_ctx->>'card_id')::uuid);
    insert into submission (course_id, assessment_id, enrollment_id, state, intent, sent_by, is_late, card_id, sent_at)
    values ((p_ctx->>'course_id')::uuid, p_assessment_id, p_enrollment_id, 'sent', 'new', 'student',
            coalesce((p_ctx->>'late')::boolean, false), (p_ctx->>'card_id')::uuid, now())
    returning * into _s;
    return jsonb_build_object('submission_id', _s.id, 'new', true);
end;
$function$;

create or replace function student_submit._rec_revision_target(p_ctx jsonb, p_enrollment_id uuid, p_assessment_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- Sent Again: the work a recording goes on when the piece was returned to this student for revision, by the rules
-- revision_finish follows for photos. Not yet sent again: the next version, sent now, late after the revision's last
-- day, and the request told the revision is in. Sent again with photos or writing and no recording: on that work.
-- Answers null when no revision is open, {submission_id} or a refusal. Called under the class's lock.
declare
    _rv  jsonb;
    _v   smallint;
    _s   submission%rowtype;
begin
    perform public._revision_settle(p_enrollment_id, p_assessment_id, false);
    _rv := _rec_revision(p_enrollment_id, p_assessment_id);
    if _rv is null then return null; end if;
    if _rv->>'state' in ('grading', 'returned') then return jsonb_build_object('ok', false, 'error', 'grading_started'); end if;
    if _rv->>'state' = 'sent' then
        select * into _s from submission where id = (_rv->>'revision_submission_id')::uuid;
        if _s.sent_by <> 'student' or exists (select 1 from submission_recording r where r.submission_id = _s.id) then
            return jsonb_build_object('ok', false, 'error', 'already_sent');
        end if;
        return jsonb_build_object('submission_id', _s.id);
    end if;
    _v := coalesce((select max(s.version) from submission s
                     where s.assessment_id = p_assessment_id and s.enrollment_id = p_enrollment_id and s.state = 'sent') + 1,
                   (_rv->>'first_version')::smallint + 1);
    insert into submission (course_id, assessment_id, enrollment_id, version, state, intent, sent_by, is_late, card_id, sent_at)
    values ((p_ctx->>'course_id')::uuid, p_assessment_id, p_enrollment_id, _v, 'sent', 'new', 'student',
            _rv->>'revise_by' is not null
              and (now() at time zone public._fv_timezone((select c.timezone from course c where c.id = (p_ctx->>'course_id')::uuid)))::date
                  > (_rv->>'revise_by')::date,
            (p_ctx->>'card_id')::uuid, now())
    returning * into _s;
    update revision_request
       set grade_mark = (select md5(coalesce(g.working_copy::text, '')) from (select 1) one
                           left join grade_return g on g.enrollment_id = p_enrollment_id and g.assessment_id = p_assessment_id),
           revision_in_at = _s.sent_at,
           in_returned_at = (select g.returned_at from grade_return g
                              where g.enrollment_id = p_enrollment_id and g.assessment_id = p_assessment_id),
           updated_at = now()
     where id = (_rv->>'id')::uuid;
    return jsonb_build_object('submission_id', _s.id, 'new', true, 'late', _s.is_late);
end;
$function$;

create or replace function student_submit.rec_send(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_transcript jsonb,
                                                   p_request_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The group's recording sent as the student's work, as it is now: every part ready, in the shared order, with the
-- students' transcript if they made one. The same request again answers the same send.
declare
    _ctx   jsonb;
    _m     uuid[];
    _t     jsonb;
    _r     submission_recording%rowtype;
    _on    jsonb;
    _parts jsonb;
begin
    if p_request_id is null then raise exception 'a request id is needed' using errcode = '22023'; end if;
    _t := case when p_transcript is null or jsonb_typeof(p_transcript) = 'null' then null else p_transcript - 'by' end;
    if _t is not null and not public._rec_transcript_ok(_t) then
        raise exception 'a transcript is {lang, lines: [{at, part, text}]}' using errcode = '22023';
    end if;
    _ctx := _rec_ctx(p_session_token, p_enrollment_id, p_assessment_id, true);
    if _ctx ? 'error' then return jsonb_build_object('ok', false, 'error', _ctx->>'error'); end if;
    _m := _rec_members(p_assessment_id, p_enrollment_id);
    select r.* into _r from submission_recording r join submission s on s.id = r.submission_id
     where r.request_id = p_request_id and r.sent_by = p_enrollment_id and s.assessment_id = p_assessment_id;
    if _r.submission_id is not null then
        return jsonb_build_object('ok', true, 'replayed', true, 'submission_id', _r.submission_id, 'sent_at', _r.sent_at,
                                  'late', _r.is_late, 'parts', jsonb_array_length(_r.parts), 'ms', _r.ms);
    end if;
    if _ctx->>'refusal' is not null then return jsonb_build_object('ok', false, 'error', _ctx->>'refusal'); end if;
    if not (_ctx->>'takes_recording')::boolean then return jsonb_build_object('ok', false, 'error', 'not_taking_work'); end if;
    if not (_ctx->>'open')::boolean then
        return jsonb_build_object('ok', false, 'error', 'work_closed', 'closed_on', _ctx->'closes_on');
    end if;
    perform _work_drop_expired((_ctx->>'course_id')::uuid);
    -- Returned to this student for revision: the parts may go once more (Sent Again, _rec_revision_target below);
    -- else one recording is sent for the group.
    if _rec_revision(p_enrollment_id, p_assessment_id) is null
       and exists (select 1 from submission_recording r where r.submission_id = _rec_sent(p_assessment_id, _m)) then
        return jsonb_build_object('ok', false, 'error', 'already_sent');
    end if;
    if exists (select 1 from recording_part p where p.assessment_id = p_assessment_id and p.enrollment_id = any (_m)
                                                and p.removed_at is null and p.status = 'uploading') then
        return jsonb_build_object('ok', false, 'error', 'uploading');
    end if;
    select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'by', p.enrollment_id, 'speakers', to_jsonb(p.speakers),
                                        'ms', p.ms, 'keep', p.keep, 'mime', p.mime, 'bytes', p.bytes)
                     order by p.position, p.created_at, p.id)
      into _parts
      from recording_part p
     where p.assessment_id = p_assessment_id and p.enrollment_id = any (_m) and p.removed_at is null and p.status = 'ready';
    if _parts is null then return jsonb_build_object('ok', false, 'error', 'no_parts'); end if;
    _on := _rec_revision_target(_ctx, p_enrollment_id, p_assessment_id);
    if _on ? 'error' then return _on; end if;
    if _on is null then
        _on := _rec_attach_target(_ctx, p_enrollment_id, p_assessment_id, p_request_id);
        if _on ? 'error' then return _on; end if;
    end if;
    insert into submission_recording (submission_id, course_id, parts, ms, transcript, sent_by, request_id, is_late)
    values ((_on->>'submission_id')::uuid, (_ctx->>'course_id')::uuid, _parts,
            (select sum(public._rec_kept_ms(x->'keep')) from jsonb_array_elements(_parts) x), _t, p_enrollment_id, p_request_id,
            coalesce((_on->>'late')::boolean, (_ctx->>'late')::boolean, false))
    returning * into _r;
    update submission set updated_at = now() where id = _r.submission_id;
    return jsonb_build_object('ok', true, 'replayed', false, 'submission_id', _r.submission_id, 'sent_at', _r.sent_at,
                              'late', _r.is_late, 'parts', jsonb_array_length(_r.parts), 'ms', _r.ms);
end;
$function$;

create or replace function student_submit.rec_unsend(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The group's recording and link taken back, by anyone in the group, while the piece is open and grading has not
-- started (a version sent again: while its revision is in and not being graded, revision_unsend's rule). Work that
-- holds nothing else goes; work with photos or writing, or the teacher's work (Add Work), keeps them: the group
-- takes back only its recording and link. The parts stay the group's. Nothing in: unsent false (also the answer to
-- an Unsend sent twice).
declare
    _ctx jsonb;
    _m   uuid[];
    _s   submission%rowtype;
    _rv  jsonb;
begin
    _ctx := _rec_ctx(p_session_token, p_enrollment_id, p_assessment_id, true);
    if _ctx ? 'error' then return jsonb_build_object('ok', false, 'error', _ctx->>'error'); end if;
    _m := _rec_members(p_assessment_id, p_enrollment_id);
    select * into _s from submission where id = _rec_sent(p_assessment_id, _m) for update;
    if _s.id is null then return jsonb_build_object('ok', true, 'unsent', false); end if;
    if _ctx->>'refusal' is not null then return jsonb_build_object('ok', false, 'error', _ctx->>'refusal'); end if;
    if not (_ctx->>'open')::boolean then
        return jsonb_build_object('ok', false, 'error', 'work_closed', 'closed_on', _ctx->'closes_on');
    end if;
    if _s.version > 1 then
        _rv := _rec_revision(_s.enrollment_id, p_assessment_id);
        if _rv is null or _rv->>'state' <> 'sent'
           or exists (select 1 from recording_comments c where c.submission_id = _s.id and jsonb_array_length(c.comments) > 0) then
            return jsonb_build_object('ok', false, 'error', 'grading_started');
        end if;
    elsif _rec_grading(p_assessment_id, _m, _s.id) then
        return jsonb_build_object('ok', false, 'error', 'grading_started');
    end if;
    perform set_config('fv.work_removal_reason', 'unsend', true);
    if _s.sent_by = 'student' and not exists (select 1 from submission_file f where f.submission_id = _s.id)
       and not exists (select 1 from submission_writing w where w.submission_id = _s.id) then
        delete from submission where id = _s.id;
        if _rv is not null then
            -- The revision is no longer in: the student may send it again.
            update revision_request set grade_mark = null, revision_in_at = null, in_returned_at = null, updated_at = now()
             where id = (_rv->>'id')::uuid;
        end if;
    else
        delete from submission_recording where submission_id = _s.id;
        delete from submission_link where submission_id = _s.id;
        update submission set updated_at = now() where id = _s.id;
    end if;
    perform set_config('fv.work_removal_reason', '', true);
    return jsonb_build_object('ok', true, 'unsent', true);
end;
$function$;

create or replace function student_submit.rec_link(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_url text,
                                                   p_request_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- A link sent as the work (https only, printable characters, 12 to 2,000), on the work a recording is sent on,
-- by anyone in the group. A new link replaces the group's link while grading has not started. The same request
-- again answers the same link.
declare
    _ctx jsonb;
    _m   uuid[];
    _l   submission_link%rowtype;
    _on  jsonb;
    _url text := btrim(coalesce(p_url, ''));
begin
    if p_request_id is null or char_length(_url) not between 12 and 2000 or _url collate "C" !~ '^https://[!-~]+$' then
        raise exception 'a link is https only, 12 to 2,000 printable characters, with a request id' using errcode = '22023';
    end if;
    _ctx := _rec_ctx(p_session_token, p_enrollment_id, p_assessment_id, true);
    if _ctx ? 'error' then return jsonb_build_object('ok', false, 'error', _ctx->>'error'); end if;
    _m := _rec_members(p_assessment_id, p_enrollment_id);
    select l.* into _l from submission_link l join submission s on s.id = l.submission_id
     where l.request_id = p_request_id and l.sent_by = p_enrollment_id and s.assessment_id = p_assessment_id;
    if _l.submission_id is not null then
        return jsonb_build_object('ok', true, 'replayed', true, 'submission_id', _l.submission_id, 'url', _l.url, 'at', _l.added_at);
    end if;
    if _ctx->>'refusal' is not null then return jsonb_build_object('ok', false, 'error', _ctx->>'refusal'); end if;
    if not (_ctx->>'takes_link')::boolean then return jsonb_build_object('ok', false, 'error', 'not_taking_work'); end if;
    if not (_ctx->>'open')::boolean then
        return jsonb_build_object('ok', false, 'error', 'work_closed', 'closed_on', _ctx->'closes_on');
    end if;
    _on := _rec_attach_target(_ctx, p_enrollment_id, p_assessment_id, p_request_id);
    if _on ? 'error' then return _on; end if;
    if not coalesce((_on->>'new')::boolean, false) and _rec_grading(p_assessment_id, _m, (_on->>'submission_id')::uuid) then
        return jsonb_build_object('ok', false, 'error', 'grading_started');
    end if;
    insert into submission_link (submission_id, course_id, url, sent_by, request_id)
    values ((_on->>'submission_id')::uuid, (_ctx->>'course_id')::uuid, _url, p_enrollment_id, p_request_id)
    on conflict (submission_id) do update
       set url = excluded.url, sent_by = excluded.sent_by, request_id = excluded.request_id, added_at = now()
    returning * into _l;
    update submission set updated_at = now() where id = _l.submission_id;
    return jsonb_build_object('ok', true, 'replayed', false, 'submission_id', _l.submission_id, 'url', _l.url, 'at', _l.added_at);
end;
$function$;

-- == 5. Who may call what ==
do $grants$
declare
    _f text;
begin
    for _f in select unnest(array[
        'student_submit._rec_members(uuid,uuid)', 'student_submit._rec_ctx(text,uuid,uuid,boolean)', 'student_submit._rec_sent(uuid,uuid[])',
        'student_submit._rec_grading(uuid,uuid[],uuid)', 'student_submit._rec_returned(uuid,uuid)', 'student_submit._rec_name(text)',
        'student_submit._rec_part_json(recording_part)', 'student_submit._rec_parts_json(uuid,uuid[])',
        'student_submit._rec_state(uuid,uuid,uuid[],jsonb)', 'student_submit._rec_attach_target(jsonb,uuid,uuid,uuid)',
        'student_submit._rec_revision(uuid,uuid)', 'student_submit._rec_locked(uuid,uuid[])',
        'student_submit._rec_revision_target(jsonb,uuid,uuid)'
    ]) loop
        execute format('revoke all on function %s from public, anon, authenticated, service_role', to_regprocedure(_f));
    end loop;
    for _f in select unnest(array[
        'student_submit.rec_list(text,uuid,text)', 'student_submit.rec(text,uuid,uuid,text)', 'student_submit.rec_links(text,uuid,uuid,text)',
        'student_submit.rec_feedback(text,uuid,uuid,text)',
        'student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)',
        'student_submit.rec_part_where(text,uuid,uuid,text)', 'student_submit.rec_part_finish(text,uuid,uuid,boolean,text,text)',
        'student_submit.rec_part_update(text,uuid,uuid,jsonb,text)', 'student_submit.rec_part_move(text,uuid,uuid,uuid,text)',
        'student_submit.rec_part_delete(text,uuid,uuid,text)', 'student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)',
        'student_submit.rec_unsend(text,uuid,uuid,text)', 'student_submit.rec_link(text,uuid,uuid,text,uuid,text)'
    ]) loop
        execute format('revoke all on function %s from public, anon, authenticated, service_role', to_regprocedure(_f));
        execute format('grant execute on function %s to service_role', to_regprocedure(_f));
        -- The student-submit login (2026112402), where it exists, as it was given the others.
        if exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
            execute format('grant execute on function %s to fv_student_submit', to_regprocedure(_f));
        end if;
    end loop;
end
$grants$;

-- == 6. Everything came out as written ==
do $lastcheck$
declare
    _f record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN check
            ('student_submit._rec_members(uuid,uuid)', '905b57388936d3aa8c1113c70840ae2b'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', '323fad058910c01e936cd4b5ddb7a063'),
            ('student_submit._rec_sent(uuid,uuid[])', '7b16204300e046db7e5b29e37a4f2308'),
            ('student_submit._rec_grading(uuid,uuid[],uuid)', 'ef73aedfa6fd9baf25888a3fdc23221a'),
            ('student_submit._rec_returned(uuid,uuid)', '70083dea34bb05998092b630b2709018'),
            ('student_submit._rec_name(text)', 'e3bc2c231f1e5cc0cd7a019e77199eb9'),
            ('student_submit._rec_part_json(recording_part)', 'c6bd6a3e846d58ad06d76e378809ee41'),
            ('student_submit._rec_parts_json(uuid,uuid[])', '0f3d47ac052279460d6616b6766524ef'),
            ('student_submit._rec_state(uuid,uuid,uuid[],jsonb)', '2d93efd08fe32dbfe0b87e3354faf085'),
            ('student_submit._rec_attach_target(jsonb,uuid,uuid,uuid)', '3af94410edbdfdc018afb4793b9e33f3'),
            ('student_submit._rec_revision(uuid,uuid)', 'ad98585019e97d0100494eccbfa2ac42'),
            ('student_submit._rec_locked(uuid,uuid[])', 'cfd81264c5e903136536bc52e4832794'),
            ('student_submit._rec_revision_target(jsonb,uuid,uuid)', 'f0f454b4a4255a7eab13028e062667df'),
            ('student_submit.rec_list(text,uuid,text)', '2d82529ce775a1765bab7e98173436fd'),
            ('student_submit.rec(text,uuid,uuid,text)', 'f01311f267f7e241185251265288c3cc'),
            ('student_submit.rec_links(text,uuid,uuid,text)', 'f449fcb817ba321671147fb3723c9e8a'),
            ('student_submit.rec_feedback(text,uuid,uuid,text)', '23b03d372f99635ffa8709ed84857c82'),
            ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)', 'b9676023ebe75f158f1d25f574832eb5'),
            ('student_submit.rec_part_where(text,uuid,uuid,text)', '2bae442049cee023c04ecf2488c76a03'),
            ('student_submit.rec_part_finish(text,uuid,uuid,boolean,text,text)', '55aa09f36263d817b30e788dd9c1e434'),
            ('student_submit.rec_part_update(text,uuid,uuid,jsonb,text)', '88bdcc57d826f07e97003a5f88b4d2cd'),
            ('student_submit.rec_part_move(text,uuid,uuid,uuid,text)', '313b8f204d41e59dfd75ddc8a89dc186'),
            ('student_submit.rec_part_delete(text,uuid,uuid,text)', '6fa74ef5bc522bc9cddca6957342fff1'),
            ('student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)', '3178834843aaf3f31aff54b7fcc72961'),
            ('student_submit.rec_unsend(text,uuid,uuid,text)', '3fe305e99f507c88296b11fb36cac680'),
            ('student_submit.rec_link(text,uuid,uuid,text,uuid,text)', 'db9eb9e47a25e0fd5b0d635eabbf6ceb')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written. Nothing was changed.', _f.fn;
        end if;
        if has_function_privilege('anon', to_regprocedure(_f.fn), 'execute') then
            raise exception '% can be called by a visitor. Nothing was changed.', _f.fn;
        end if;
        if _f.fn like 'student_submit.%' and has_function_privilege('authenticated', to_regprocedure(_f.fn), 'execute') then
            raise exception '% can be called by a signed-in teacher. Nothing was changed.', _f.fn;
        end if;
        if _f.fn like 'student_submit.!_%' escape '!'
           and (has_function_privilege('service_role', to_regprocedure(_f.fn), 'execute')
                or has_function_privilege('authenticated', to_regprocedure(_f.fn), 'execute')) then
            raise exception '% is a helper and can be called by an API role. Nothing was changed.', _f.fn;
        end if;
    end loop;
    if not has_function_privilege('service_role', to_regprocedure('student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)'), 'execute') then
        raise exception 'the grants did not come out as written. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
