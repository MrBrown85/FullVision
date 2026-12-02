-- 2026120205_work_kinds.sql: the five kinds of work a piece takes (Photos, Files, Text Editor, Recording, Link).
-- NOT APPLIED. Apply only on Colin's OK.
--
-- THIS FILE CHANGES NO ROW'S MEANING AND DELETES NOTHING. Every piece gains two answers, both Yes: it takes photos
-- and it takes writing, as every piece does today. Until a teacher turns one off, every piece takes exactly what it
-- takes today.
--
-- == Why ==
-- Colin, Dec 1 2026 (docs/plans/student-work-card-plan.md, "Data: the contract every slice builds to"). The Student
-- Work card's "What Can They Send?" becomes five ticks: Photos, Files, Text Editor, Recording, Link. Three of them
-- are stored already (Files is students_send 'photos_files'; takes_recording; takes_link). Photos and Text Editor
-- are not: every piece that takes work takes both, and the server takes any kind whatever the teacher chose.
--
-- == The rule, in one place ==
-- public._work_takes(students_send, takes_photos, takes_writing, takes_recording, takes_link): the five answers,
-- each true or false, from a piece's five stored settings.
--   photos     takes_photos                        (new column, default true)
--   files      students_send = 'photos_files'      (as today; 'photos' now means "no files")
--   writing    takes_writing                       (new column, default true)
--   recording  takes_recording                     (as today)
--   link       takes_link                          (as today; on its own it needs no recording)
-- All five are false while the piece takes no work (students_send 'nothing'); the stored ticks stay as they are, so
-- No and then Yes brings back every tick but Files, which is the Yes itself ('photos' or 'photos_files').
-- At least one is true while the piece takes work: the table's new check, and the two saves refuse a change that
-- would leave none (22023).
--
-- == What it adds ==
--   assessment.takes_photos, assessment.takes_writing   boolean, not null, default true.
--   assessment_takes_one_check   students_send 'nothing', or at least one of the five on.
--   public._work_takes(text, boolean, boolean, boolean, boolean)   the rule above. Runs for no client role
--                                (postgres only).
--   student_submit._kind_off(jsonb, jsonb, boolean)   whether a send carries a kind its piece does not take: its
--                                pages, its writing. Runs for no client role.
--
-- == What it changes that exists ==
--   public._assessment_work_json          also answers takes_photos and takes_writing (so set_assessment_student_work
--                                         and list_course_submissions do).
--   public.set_assessment_student_work    takes four more keys, each true or false: takes_photos, takes_writing,
--                                         takes_recording, takes_link. The last two are also set_assessment_recording's:
--                                         here so that all five ticks can change in one save (turning Photos off and
--                                         Recording on as two calls would be refused or not by which landed first).
--                                         Refuses a change that leaves a piece taking work with no kind on.
--   public.set_assessment_recording       refuses the same.
--   public.list_course_submissions        its answer also says work_kinds: true, so the app knows this server keeps
--                                         the kinds before it sends one (a class with no piece has no row to show
--                                         it). list_course_submissions_since answers through it.
--   student_submit.work                   each piece also carries takes: {photos, files, writing, recording, link}.
--   student_submit._send_begin            a send (send_start, replace, writing_start) whose pages or writing are
--   student_submit.revision_start         of a kind that is off answers kind_off and stores nothing. A page says
--                                         where it came from when the phone knows: 'photo' needs Photos, 'pdf'
--                                         needs Files, and 'word' (any page made inside the Word-file flow: the
--                                         file's pictures, and that flow's own "Send a PDF") needs Text Editor,
--                                         as the writing it comes with does. One that does not say is taken while
--                                         Photos or Files is on (a PDF reaches the server as pictures of its
--                                         pages, so the server cannot tell the two apart).
--   student_submit._rec_ctx               a piece that takes work, but neither a recording nor a link, answers
--                                         kind_off where it answered not_taking_work, to every recording route
--                                         that refuses by it: starting a part or a take, sending, a link, and
--                                         renaming, moving, splitting a part or unsending (rec_part_update,
--                                         rec_part_move, rec_part_split, rec_unsend, none of them patched: they
--                                         pass on what _rec_ctx says). No live piece takes a recording or a link.
--   student_submit.rec_part_start, rec_take_start, rec_send   kind_off, where they answered not_taking_work, when
--                                         the piece takes no recording.
--   student_submit.rec_link               kind_off, where it answered not_taking_work, when the piece takes no link.
-- Each function is patched by exact edits, only if it is exactly as live has it (md5, read from live Dec 1).
-- Not changed: writing_save (a draft is always kept: nothing a student typed is lost when Text Editor goes off),
-- every finish (a piece's kinds are read when a send starts), send_start, replace and writing_start themselves
-- (they start through _send_begin), deleting a part (rec_part_delete asks nothing of the piece's settings), and
-- every read. duplicate_assessment and import_json_restore do not copy the Student Work settings (a copy starts
-- taking nothing, with both new answers Yes), as before.
--
-- == The Word-file flow follows Text Editor, not Files ==
-- The released student page offers a Word file on every piece that takes writing, the 27 live pieces set to
-- 'photos' (Files off) among them: a .docx comes in as writing, its pictures as pages, its original is kept, and
-- a .doc or Pages file is sent as it is. So everything in that flow goes by the Text Editor tick (takes_writing),
-- which every piece has on: a piece with every default behaves exactly as today.
--
-- == Not in this file: files sent as they are, and a Word file's original (slice D2) ==
-- A .doc or Pages file sent as it is (file_start) and the Word file a piece of writing came from (original_start)
-- are taken exactly as today, whatever the ticks say. The server refuses them when Text Editor is off in a later
-- migration (D2, docs/plans/student-work-card-plan.md), applied only after the student page that follows the
-- ticks is released; until then that one rule is the page's alone. file_start and original_start are checked to
-- be as live has them (relied on), and are not touched.
--
-- == What it does to existing rows ==
-- Every row gets takes_photos true and takes_writing true (the default; no row is rewritten). Live, Dec 1
-- (read-only, local-test/work-kinds-live-precheck.sql): 209 pieces: 98 take nothing, 27 'photos', 84 'photos_files';
-- none takes a recording or a link. All 111 that take work have Photos on, so none breaks the new check, and every
-- one takes photos, PDF pages, writing, Word files and files sent as they are exactly as before the file.
--
-- == What the app already sends ==
-- The released app sends set_assessment_student_work only students_send, after_due, accept_until, group_work and
-- students_see_markup, and set_assessment_recording its six keys: none is refused or stored differently. It never
-- turns Photos or Text Editor off, so with it no piece that takes work can be left with no kind on. Once the new
-- form has turned both off on a piece, an older copy of the app still open in a browser can be refused (turning
-- that piece's recording off, or its Student Work from No to "Yes, Photos"): that one change becomes a failed save
-- on the sync dot. The released app, the released student page and the edge function now deployed read none of
-- the new answers (takes_photos, takes_writing, work_kinds, takes); a refusal they do not know (kind_off) reaches
-- the page as not_found.
--
-- == Order with the app ==
-- 1. This file. 2. The edge function student-submit from the same pull request (it passes kind_off, takes and a
-- page's `from` on; until then kind_off is answered as not_found and no page says where it came from). 3. The app.
-- Each step works with the one before: see the pull request's table of old and new together.
--
-- == What applying it accepts ==
-- Nothing changes for a student on any piece that exists. Once a teacher turns a kind off, the server holds a
-- send's pages and writing to it, but between Photos and Files only as far as the phone says: a page of a PDF and
-- a photo are both pictures when they arrive. Text Editor off refuses a send with writing and a page from a Word
-- file; it is not yet held to for a file sent as it is or a Word file's original (D2, above).
--
-- == What it depends on ==
-- Each function it patches as live has it (the guard checks their md5s), public.assessment's checks and columns as
-- live has them. Not collation, locale, time zone, search path or the applying role's privileges beyond owning the
-- table: words are compared with words written here, each function pins its search path, grants are explicit, and
-- the file has no backslash and no non-ASCII character.
--
-- == Locks ==
-- Access exclusive on public.assessment for the moment it takes to add two columns (no rewrite: a constant
-- default) and one check over a few hundred rows. A save or a student's page in flight is waited for up to five
-- seconds; past that the file stops with "lock timeout" and nothing applied: run it again. One transaction: all
-- or nothing. Safe to run twice.
--
-- == How to apply ==
-- Only on Colin's OK. Tested on a throwaway PostgreSQL 17 rebuilt from the repo and proved equal to it
-- (scripts/db-rebuild.mjs --check), under ICU en-US and under C: local-test/work_kinds.py
-- (local-test/sections/2026-12-01-work-kinds.md).
--   0. local-test/work-kinds-live-precheck.sql, read-only. Expected: only rows that start "count:".
--   1. This whole file as one migration named work_kinds.
--   2. local-test/work-kinds-live-postcheck.sql. Every row ok.
--   3. Deploy student-submit from the pull request's commit (docs/migrations.md, "Edge functions").
-- Undo: local-test/work-kinds-undo.sql. PART 0 alone is the stop that changes no row.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

lock table public.assessment in access exclusive mode;

-- == 1. The checks, before anything changes ==
do $guard$
declare
    _f   record;
    _md5 text;
    _def text;
    _me  oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if (select relowner from pg_class where oid = to_regclass('public.assessment')) is distinct from _me then
        raise exception 'Run this as the owner of public.assessment (% is not). Nothing was changed.', current_user;
    end if;
    -- The three kinds stored already, as 2026111101 and 2026120101 made them.
    if (select count(*) from pg_attribute a
         where a.attrelid = to_regclass('public.assessment') and not a.attisdropped and a.attnotnull
           and (a.attname, a.atttypid) in (('students_send', 'text'::regtype), ('takes_recording', 'boolean'::regtype),
                                           ('takes_link', 'boolean'::regtype))) <> 3 then
        raise exception 'public.assessment has not students_send, takes_recording and takes_link as expected. Nothing was changed.';
    end if;
    -- The two new columns: absent, or exactly as this file makes them (a second run).
    for _f in
        select a.attname, a.atttypid::regtype::text as typ, a.attnotnull, pg_get_expr(d.adbin, d.adrelid) as def
          from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
         where a.attrelid = to_regclass('public.assessment') and not a.attisdropped
           and a.attname in ('takes_photos', 'takes_writing')
    loop
        if _f.typ <> 'boolean' or not _f.attnotnull or _f.def is distinct from 'true' then
            raise exception 'public.assessment.% is there and not as this file makes it. Nothing was changed.', _f.attname;
        end if;
    end loop;
    -- Patched: as live has them, or as this file leaves them (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public._assessment_work_json(uuid)', '7d6c4ec11842c13d6d1c2da74f2e868b', 'c8d1650aea9f6221e4ed524b107ee9de'),
            ('public.set_assessment_student_work(uuid,jsonb,uuid)', '5e0739e369e11059098be427ece2eaba', '9d07419f815babbcfe493a98ceda5686'),
            ('public.set_assessment_recording(uuid,jsonb,uuid)', 'b23a740d333e918996ea493ce46080e8', '714d1b7a1d560919a4c380b069ab0a66'),
            ('public.list_course_submissions(uuid)', '525db92cdf4129afb9e2bc15aa7d4725', 'd1c743247920e9d73b30e2a2e2834aba'),
            ('student_submit.work(text,uuid,text)', '99e40fcbb96e14a007e674d99adc0f31', '89bd4942f234874ffa251267729d8cb3'),
            ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', 'ac971be89e84e18103eea2e7be220ab6', '9e4845f1eda68dff37df47d567a1a6e9'),
            ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', 'a489d7771345b6a75c43cd038733b715', '9b0557f8af6e5475bf5d1e3abb110b7c'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', '323fad058910c01e936cd4b5ddb7a063', 'af227b8472e234dae1c8fe28c7a088c4'),
            ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)', '9181024c1de56b7dfdfaf44ea40a6351', '9b942b68e4fd425c782278054ea6e78f'),
            ('student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)', 'd75e3db8e2dbbf4e575bf2d28933e25c', '051d33d8541c065e89cefa514680ae10'),
            ('student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)', '3178834843aaf3f31aff54b7fcc72961', '6fcc5f0dfabc19a0122c97ceac9d14d4'),
            ('student_submit.rec_link(text,uuid,uuid,text,uuid,text)', 'db9eb9e47a25e0fd5b0d635eabbf6ceb', 'c6c2caf3f82840eeb63869a3c7a5f3ad')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    -- Relied on, as live has them: the functions that start a send through _send_begin, a draft's save, and the two
    -- this file leaves taking a file whatever the Files tick says (file_start, original_start).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('student_submit.send_start(text,uuid,uuid,jsonb,text,text,uuid,text)', 'e1ccea79acc7dedcbbe10da2a4548643'),
            ('student_submit.replace(text,uuid,uuid,jsonb,text,text,uuid,text)', '1dad4dba0d66dcd87820b72485ecb28c'),
            ('student_submit.writing_start(text,uuid,uuid,text,jsonb,integer,text,text,uuid,text)', '49e18446699e681a1cf843e348bd89ac'),
            ('student_submit.file_start(text,uuid,uuid,text,text,bigint,text,text,uuid,text)', 'cc05cace07fec4df9a40e39f457019dd'),
            ('student_submit.original_start(text,uuid,uuid,bigint,text)', 'ee5977f3ef3c016bdac4d470240794f7'),
            ('student_submit.writing_save(text,uuid,uuid,jsonb,integer,text)', 'be98cfa8f342ffb87d3453ca39d6bd6c'),
            ('public.list_course_submissions_since(uuid,text)', 'e049269c4cb6b33dda39919a4e614678')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- New: absent, or as this file leaves it.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN new
            ('public._work_takes(text,boolean,boolean,boolean,boolean)', '76d17c3ec07483aa8c78018e291c7c28'),
            ('student_submit._kind_off(jsonb,jsonb,boolean)', 'f2ecc11f6d229f38a88cf4d94eeaa7f6')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> 'absent' and _md5 <> _f.becomes then
            raise exception '% already exists and is not as this file leaves it (found %). Nothing was changed.', _f.fn, _md5;
        end if;
    end loop;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where (n.nspname, p.proname) in (('public', '_work_takes'), ('student_submit', '_kind_off'))
                  and p.oid not in (coalesce(to_regprocedure('public._work_takes(text,boolean,boolean,boolean,boolean)')::oid, 0),
                                    coalesce(to_regprocedure('student_submit._kind_off(jsonb,jsonb,boolean)')::oid, 0))) then
        raise exception 'a function named _work_takes or _kind_off with other arguments is there. Nothing was changed.';
    end if;
    -- The checks this file relies on, as live has them; its own, absent or as it leaves it.
    for _f in
        select * from (values
            ('assessment_students_send_check',
             'CHECK ((students_send = ANY (ARRAY[''nothing''::text, ''photos''::text, ''photos_files''::text])))', false),
            ('assessment_takes_one_check',
             'CHECK (((students_send = ''nothing''::text) OR takes_photos OR (students_send = ''photos_files''::text) OR takes_writing OR takes_recording OR takes_link))', true)
        ) as v(con, def, mine)
    loop
        _def := (select pg_get_constraintdef(c.oid) from pg_constraint c
                  where c.conrelid = to_regclass('public.assessment') and c.conname = _f.con and c.convalidated);
        if (_def is null and not _f.mine) or _def <> _f.def then
            raise exception '% on public.assessment is not as this file was written against (found %). Nothing was changed.', _f.con, coalesce(_def, 'absent');
        end if;
    end loop;
end
$guard$;

-- == 2. The two new answers, and the check ==
-- A constant default: PostgreSQL 17 adds the columns without rewriting a row.
alter table public.assessment
    add column if not exists takes_photos boolean not null default true,
    add column if not exists takes_writing boolean not null default true;

do $check$
begin
    if not exists (select 1 from pg_constraint c
                    where c.conrelid = 'public.assessment'::regclass and c.conname = 'assessment_takes_one_check') then
        -- The rule of public._work_takes, written out: a check cannot call it and be read from the table alone.
        alter table public.assessment
            add constraint assessment_takes_one_check
            check (students_send = 'nothing' or takes_photos or students_send = 'photos_files' or takes_writing
                   or takes_recording or takes_link);
    end if;
end
$check$;

-- == 3. The rule: the five kinds a piece takes ==
create or replace function public._work_takes(p_send text, p_photos boolean, p_writing boolean, p_recording boolean, p_link boolean)
 returns jsonb
 language sql
 immutable
 set search_path to 'public', 'pg_temp'
as $function$
    -- (2026120205) The five kinds of work a piece takes, each true or false, from its row's students_send,
    -- takes_photos, takes_writing, takes_recording and takes_link: what the student page is told
    -- (student_submit.work), what a send is held to (student_submit._kind_off) and what a save must leave at least
    -- one of (set_assessment_student_work, set_assessment_recording). All false while the piece takes no work.
    -- Files is students_send 'photos_files'. The table's assessment_takes_one_check is this rule written out.
    select jsonb_build_object(
               'photos', p_send <> 'nothing' and p_photos,
               'files', p_send = 'photos_files',
               'writing', p_send <> 'nothing' and p_writing,
               'recording', p_send <> 'nothing' and p_recording,
               'link', p_send <> 'nothing' and p_link);
$function$;

create or replace function student_submit._kind_off(p_takes jsonb, p_pages jsonb, p_writing boolean)
 returns boolean
 language plpgsql
 immutable
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- (2026120205) Whether a send carries a kind of work its piece does not take. p_takes is public._work_takes'
-- answer; p_pages the send's pages; p_writing whether it carries writing. A page may say where it came from:
-- 'photo' needs Photos; 'pdf' needs Files; 'word' (a page made inside the Word-file flow) needs Text Editor, as
-- the writing it comes with does, whatever Photos and Files say. A page that does not say needs Photos or Files:
-- a PDF reaches the server as pictures of its pages, so only the phone knows which it was. Any other word for
-- `from` is the caller's bug (22023). A file sent as it is (file_start) and a Word file's original
-- (original_start) are not asked about here: they are taken whatever the ticks say until the student page follows
-- them (docs/plans/student-work-card-plan.md, slice D2).
declare
    _p    jsonb;
    _from text;
begin
    if coalesce(p_writing, false) and not (p_takes->>'writing')::boolean then
        return true;
    end if;
    for _p in select x from jsonb_array_elements(case when jsonb_typeof(p_pages) = 'array' then p_pages else '[]'::jsonb end) x loop
        _from := case when jsonb_typeof(_p) = 'object' and jsonb_typeof(_p->'from') <> 'null' then _p->>'from' end;
        if _from is not null and (jsonb_typeof(_p->'from') <> 'string' or _from not in ('photo', 'pdf', 'word')) then
            raise exception 'a page is from photo, pdf or word' using errcode = '22023';
        end if;
        if not (case _from when 'photo' then (p_takes->>'photos')::boolean
                           when 'pdf' then (p_takes->>'files')::boolean
                           when 'word' then (p_takes->>'writing')::boolean
                           else (p_takes->>'photos')::boolean or (p_takes->>'files')::boolean end) then
            return true;
        end if;
    end loop;
    return false;
end;
$function$;

-- Called only inside SECURITY DEFINER functions owned by this role. Supabase's default privileges grant a new
-- function in public to authenticated and service_role: taken back here, service_role too.
revoke all on function public._work_takes(text, boolean, boolean, boolean, boolean) from public, anon, authenticated, service_role;
revoke all on function student_submit._kind_off(jsonb, jsonb, boolean) from public, anon, authenticated, service_role;

-- == 4. Twelve existing functions, each patched by exact edits from the body the guard checked ==
do $patch$
declare
  _edits text[][] := array[
    -- function, text to find, replacement
    array['public._assessment_work_json(uuid)',
          $s$                              'self_groups', a.self_groups, 'self_group_max', a.self_group_max)
      from assessment a$s$,
          $s$                              'self_groups', a.self_groups, 'self_group_max', a.self_group_max,
                              -- 2026120205: Photos and Text Editor, the two kinds of work not stored until now
                              'takes_photos', a.takes_photos, 'takes_writing', a.takes_writing)
      from assessment a$s$],
    array['public.set_assessment_student_work(uuid,jsonb,uuid)',
          $s$    _until  date;
begin$s$,
          $s$    _until  date;
    _n      assessment%rowtype;
begin$s$],
    array['public.set_assessment_student_work(uuid,jsonb,uuid)',
          $s$        if _k not in ('students_send', 'after_due', 'accept_until', 'group_work', 'students_see_markup') then$s$,
          $s$        -- 2026120205: the four kinds of work that are true or false (Files is students_send 'photos_files').
        -- takes_recording and takes_link are set_assessment_recording's too: here so all five change in one save.
        if _k not in ('students_send', 'after_due', 'accept_until', 'group_work', 'students_see_markup',
                      'takes_photos', 'takes_writing', 'takes_recording', 'takes_link') then$s$],
    array['public.set_assessment_student_work(uuid,jsonb,uuid)',
          $s$    if p_patch ? 'students_see_markup' and jsonb_typeof(p_patch->'students_see_markup') <> 'boolean' then
        raise exception 'students_see_markup must be true or false' using errcode = '22023';
    end if;$s$,
          $s$    if p_patch ? 'students_see_markup' and jsonb_typeof(p_patch->'students_see_markup') <> 'boolean' then
        raise exception 'students_see_markup must be true or false' using errcode = '22023';
    end if;
    for _k in select unnest(array['takes_photos', 'takes_writing', 'takes_recording', 'takes_link']) loop
        if p_patch ? _k and jsonb_typeof(p_patch->_k) <> 'boolean' then
            raise exception '% must be true or false', _k using errcode = '22023';
        end if;
    end loop;$s$],
    array['public.set_assessment_student_work(uuid,jsonb,uuid)',
          $s$    select * into _a from assessment where id = p_assessment_id for update;
    _after := $s$,
          $s$    select * into _a from assessment where id = p_assessment_id for update;
    -- 2026120205: the piece as this save would leave it. While it takes work, at least one kind stays on
    -- (public._work_takes; the table's assessment_takes_one_check).
    _n := jsonb_populate_record(_a, p_patch - 'accept_until');
    if _n.students_send <> 'nothing'
       and not exists (select 1 from jsonb_each(public._work_takes(_n.students_send, _n.takes_photos, _n.takes_writing,
                                                                   _n.takes_recording, _n.takes_link)) k
                        where k.value = 'true'::jsonb) then
        raise exception 'a piece that takes work takes at least one of photos, files, writing, a recording or a link'
            using errcode = '22023';
    end if;
    _after := $s$],
    array['public.set_assessment_student_work(uuid,jsonb,uuid)',
          $s$                                      else students_see_markup end,
           updated_at = now()$s$,
          $s$                                      else students_see_markup end,
           takes_photos = _n.takes_photos,
           takes_writing = _n.takes_writing,
           takes_recording = _n.takes_recording,
           takes_link = _n.takes_link,
           updated_at = now()$s$],
    array['public.set_assessment_recording(uuid,jsonb,uuid)',
          $s$    _a      assessment%rowtype;
begin$s$,
          $s$    _a      assessment%rowtype;
    _n      assessment%rowtype;
begin$s$],
    array['public.set_assessment_recording(uuid,jsonb,uuid)',
          $s$    select * into _a from assessment where id = p_assessment_id for update;
    update assessment$s$,
          $s$    select * into _a from assessment where id = p_assessment_id for update;
    -- 2026120205: the piece as this save would leave it. While it takes work, at least one kind stays on
    -- (public._work_takes; the table's assessment_takes_one_check), so the last one cannot be turned off here.
    _n := jsonb_populate_record(_a, p_patch);
    if _n.students_send <> 'nothing'
       and not exists (select 1 from jsonb_each(public._work_takes(_n.students_send, _n.takes_photos, _n.takes_writing,
                                                                   _n.takes_recording, _n.takes_link)) k
                        where k.value = 'true'::jsonb) then
        raise exception 'a piece that takes work takes at least one of photos, files, writing, a recording or a link'
            using errcode = '22023';
    end if;
    update assessment$s$],
    array['public.list_course_submissions(uuid)',
          $s$        'bucket', _work_bucket(),$s$,
          $s$        'bucket', _work_bucket(),
        -- 2026120205: this server keeps the five kinds of work (takes_photos, takes_writing); the app asks before
        -- it sends one, and a class with no piece has no row to show it
        'work_kinds', true,$s$],
    array['student_submit.work(text,uuid,text)',
          $s$                       'students_send', a.students_send,$s$,
          $s$                       'students_send', a.students_send,
                       -- 2026120205: the five kinds of work the piece takes, each true or false
                       'takes', public._work_takes(a.students_send, a.takes_photos, a.takes_writing, a.takes_recording,
                                                   a.takes_link),$s$],
    array['student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)',
          $s$    -- 2026112702: the writing is the student's draft at the revision the phone saved last, not empty.
    if p_draft_rev is not null then$s$,
          $s$    -- 2026120205: pages or writing of a kind the piece does not take are refused here, before anything is
    -- stored. A file sent as it is (file_start, no pages and no writing) is not asked about: slice D2.
    if _kind_off(public._work_takes(_a.students_send, _a.takes_photos, _a.takes_writing, _a.takes_recording, _a.takes_link),
                 p_pages, p_draft_rev is not null) then
        return jsonb_build_object('ok', false, 'error', 'kind_off');
    end if;

    -- 2026112702: the writing is the student's draft at the revision the phone saved last, not empty.
    if p_draft_rev is not null then$s$],
    array['student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)',
          $s$    -- 2026112702: the writing is the student's draft at the revision the phone saved last, not empty.
    if p_draft_rev is not null then$s$,
          $s$    -- 2026120205: a kind of work the piece does not take (pages or writing) is refused here, before
    -- anything is stored.
    if _kind_off(public._work_takes(_a.students_send, _a.takes_photos, _a.takes_writing, _a.takes_recording, _a.takes_link),
                 p_pages, p_draft_rev is not null) then
        return jsonb_build_object('ok', false, 'error', 'kind_off');
    end if;

    -- 2026112702: the writing is the student's draft at the revision the phone saved last, not empty.
    if p_draft_rev is not null then$s$],
    array['student_submit._rec_ctx(text,uuid,uuid,boolean)',
          $s$                when _a.students_send = 'nothing' or not (_a.takes_recording or _a.takes_link) then 'not_taking_work' end;$s$,
          $s$                when _a.students_send = 'nothing' then 'not_taking_work'
                -- 2026120205: the piece takes work, but neither a recording nor a link
                when not (_a.takes_recording or _a.takes_link) then 'kind_off' end;$s$],
    array['student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)',
          $s$    if not (_ctx->>'takes_recording')::boolean then return jsonb_build_object('ok', false, 'error', 'not_taking_work'); end if;$s$,
          $s$    -- 2026120205: the piece takes work (a link), but not a recording
    if not (_ctx->>'takes_recording')::boolean then return jsonb_build_object('ok', false, 'error', 'kind_off'); end if;$s$],
    array['student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)',
          $s$    if not (_ctx->>'takes_recording')::boolean then return jsonb_build_object('ok', false, 'error', 'not_taking_work'); end if;$s$,
          $s$    -- 2026120205: the piece takes work (a link), but not a recording
    if not (_ctx->>'takes_recording')::boolean then return jsonb_build_object('ok', false, 'error', 'kind_off'); end if;$s$],
    array['student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)',
          $s$    if not (_ctx->>'takes_recording')::boolean then return jsonb_build_object('ok', false, 'error', 'not_taking_work'); end if;$s$,
          $s$    -- 2026120205: the piece takes work (a link), but not a recording
    if not (_ctx->>'takes_recording')::boolean then return jsonb_build_object('ok', false, 'error', 'kind_off'); end if;$s$],
    array['student_submit.rec_link(text,uuid,uuid,text,uuid,text)',
          $s$    if not (_ctx->>'takes_link')::boolean then return jsonb_build_object('ok', false, 'error', 'not_taking_work'); end if;$s$,
          $s$    -- 2026120205: the piece takes work (a recording), but not a link
    if not (_ctx->>'takes_link')::boolean then return jsonb_build_object('ok', false, 'error', 'kind_off'); end if;$s$]
  ];
  _fn   text;
  _def  text;
  _hits int;
  i     int;
begin
  for _fn in select distinct _edits[k][1] from generate_subscripts(_edits, 1) k loop
    _def := pg_get_functiondef(to_regprocedure(_fn));
    if md5(_def) = (select v.becomes from (values
        -- FINGERPRINTS-BEGIN patched
        ('public._assessment_work_json(uuid)', 'c8d1650aea9f6221e4ed524b107ee9de'),
        ('public.set_assessment_student_work(uuid,jsonb,uuid)', '9d07419f815babbcfe493a98ceda5686'),
        ('public.set_assessment_recording(uuid,jsonb,uuid)', '714d1b7a1d560919a4c380b069ab0a66'),
        ('public.list_course_submissions(uuid)', 'd1c743247920e9d73b30e2a2e2834aba'),
        ('student_submit.work(text,uuid,text)', '89bd4942f234874ffa251267729d8cb3'),
        ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', '9e4845f1eda68dff37df47d567a1a6e9'),
        ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', '9b0557f8af6e5475bf5d1e3abb110b7c'),
        ('student_submit._rec_ctx(text,uuid,uuid,boolean)', 'af227b8472e234dae1c8fe28c7a088c4'),
        ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)', '9b942b68e4fd425c782278054ea6e78f'),
        ('student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)', '051d33d8541c065e89cefa514680ae10'),
        ('student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)', '6fcc5f0dfabc19a0122c97ceac9d14d4'),
        ('student_submit.rec_link(text,uuid,uuid,text,uuid,text)', 'c6c2caf3f82840eeb63869a3c7a5f3ad')
        -- FINGERPRINTS-END
        ) as v(fn, becomes) where v.fn = _fn) then
      continue;   -- a second run: already as this file leaves it
    end if;
    for i in 1 .. array_length(_edits, 1) loop
      if _edits[i][1] = _fn then
        _hits := (length(_def) - length(replace(_def, _edits[i][2], ''))) / length(_edits[i][2]);
        if _hits <> 1 then
          raise exception '% has % matches for an edit, expected 1. Nothing was changed.', _fn, _hits;
        end if;
        _def := replace(_def, _edits[i][2], _edits[i][3]);
      end if;
    end loop;
    execute _def;
  end loop;
end
$patch$;

-- == 5. Everything came out as written ==
do $lastcheck$
declare
    _f record;
    _t jsonb;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN check
            ('public._work_takes(text,boolean,boolean,boolean,boolean)', '76d17c3ec07483aa8c78018e291c7c28'),
            ('student_submit._kind_off(jsonb,jsonb,boolean)', 'f2ecc11f6d229f38a88cf4d94eeaa7f6'),
            ('public._assessment_work_json(uuid)', 'c8d1650aea9f6221e4ed524b107ee9de'),
            ('public.set_assessment_student_work(uuid,jsonb,uuid)', '9d07419f815babbcfe493a98ceda5686'),
            ('public.set_assessment_recording(uuid,jsonb,uuid)', '714d1b7a1d560919a4c380b069ab0a66'),
            ('public.list_course_submissions(uuid)', 'd1c743247920e9d73b30e2a2e2834aba'),
            ('student_submit.work(text,uuid,text)', '89bd4942f234874ffa251267729d8cb3'),
            ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', '9e4845f1eda68dff37df47d567a1a6e9'),
            ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', '9b0557f8af6e5475bf5d1e3abb110b7c'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', 'af227b8472e234dae1c8fe28c7a088c4'),
            ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)', '9b942b68e4fd425c782278054ea6e78f'),
            ('student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)', '051d33d8541c065e89cefa514680ae10'),
            ('student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)', '6fcc5f0dfabc19a0122c97ceac9d14d4'),
            ('student_submit.rec_link(text,uuid,uuid,text,uuid,text)', 'c6c2caf3f82840eeb63869a3c7a5f3ad')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written. Nothing was changed.', _f.fn;
        end if;
        if has_function_privilege('anon', to_regprocedure(_f.fn), 'execute') then
            raise exception '% can be called by a visitor who is not signed in. Nothing was changed.', _f.fn;
        end if;
    end loop;
    if exists (select 1 from (values ('anon'), ('authenticated'), ('service_role')) r(role),
                             (values ('public._work_takes(text,boolean,boolean,boolean,boolean)'), ('student_submit._kind_off(jsonb,jsonb,boolean)')) f(fn)
                where has_function_privilege(r.role, to_regprocedure(f.fn), 'execute')) then
        raise exception 'public._work_takes or student_submit._kind_off can be called by a client role. Nothing was changed.';
    end if;
    if (select pg_get_constraintdef(c.oid) from pg_constraint c
         where c.conrelid = 'public.assessment'::regclass and c.conname = 'assessment_takes_one_check' and c.convalidated)
           is distinct from 'CHECK (((students_send = ''nothing''::text) OR takes_photos OR (students_send = ''photos_files''::text) OR takes_writing OR takes_recording OR takes_link))' then
        raise exception 'assessment_takes_one_check did not come out as written. Nothing was changed.';
    end if;
    if (select count(*) from pg_attribute a join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
         where a.attrelid = 'public.assessment'::regclass and not a.attisdropped and a.attnotnull
           and a.atttypid = 'boolean'::regtype and a.attname in ('takes_photos', 'takes_writing')
           and pg_get_expr(d.adbin, d.adrelid) = 'true') <> 2 then
        raise exception 'the two columns did not come out as written. Nothing was changed.';
    end if;
    -- The rule answers as written: the stored ticks read false while the piece takes no work; "Yes, Photos" takes
    -- photos and writing; Files is photos_files.
    if public._work_takes('nothing', true, true, true, true)
           <> '{"photos": false, "files": false, "writing": false, "recording": false, "link": false}'::jsonb then
        raise exception 'public._work_takes does not answer as written (a piece that takes nothing). Nothing was changed.';
    end if;
    if public._work_takes('photos', true, true, false, false)
           <> '{"photos": true, "files": false, "writing": true, "recording": false, "link": false}'::jsonb then
        raise exception 'public._work_takes does not answer as written (photos). Nothing was changed.';
    end if;
    _t := public._work_takes('photos_files', false, false, false, true);
    if _t <> '{"photos": false, "files": true, "writing": false, "recording": false, "link": true}'::jsonb then
        raise exception 'public._work_takes does not answer as written (files and a link). Nothing was changed.';
    end if;
    -- And a send is held to it: a page that says photo needs Photos; one that does not say needs Photos or Files;
    -- one from a Word file needs Text Editor, not Files; a send with no pages and no writing is never refused.
    if not student_submit._kind_off(_t, '[{"from": "photo"}]'::jsonb, false)
       or student_submit._kind_off(_t, '[{"from": "pdf"}, {"width": 10}]'::jsonb, false)
       or not student_submit._kind_off(_t, '[{"from": "word"}]'::jsonb, false)
       or not student_submit._kind_off(_t, '[]'::jsonb, true)
       or student_submit._kind_off(public._work_takes('photos', true, true, false, false), '[{"from": "word"}]'::jsonb, true)
       or student_submit._kind_off(public._work_takes('photos', true, true, false, false), '[]'::jsonb, false) then
        raise exception 'student_submit._kind_off does not answer as written. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
