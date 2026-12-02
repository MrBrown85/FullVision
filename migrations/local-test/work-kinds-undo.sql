-- Undo for 2026120205_work_kinds.sql. Not applied anywhere.
--
-- PART 0 is the stop that changes no row: the eight student functions that refuse a kind of work go back, byte for
-- byte, so every send is taken exactly as before the file and nothing is answered kind_off. The two columns, the
-- check, the teacher's two saves and the student page's `takes` stay: a teacher's ticks are kept, and are no
-- longer held to. Run PART 0 alone to stop; run the whole file to remove everything.
--
-- The full removal DELETES DATA, so it is Colin's decision: the two columns go, and with them which pieces had
-- Photos or Text Editor turned off (every piece takes both again, as before the file). A piece left taking only
-- a recording or a link keeps those two answers, which the old rules already held. Then the four other functions
-- go back byte for byte, the check goes and the two new functions are dropped. PostgreSQL keeps an empty slot for
-- each dropped column; nothing reads it. Safe to run twice.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

-- PART 0 begins
do $stop$
declare
  -- EDITS-BEGIN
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
    array['student_submit.work(text,uuid,text)',
          $s$                       'students_send', a.students_send,$s$,
          $s$                       'students_send', a.students_send,
                       -- 2026120205: the five kinds of work the piece takes, each true or false
                       'takes', public._work_takes(a.students_send, a.takes_photos, a.takes_writing, a.takes_recording,
                                                   a.takes_link),$s$],
    array['student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)',
          $s$    -- 2026112702: the writing is the student's draft at the revision the phone saved last, not empty.
    if p_draft_rev is not null then$s$,
          $s$    -- 2026120205: a kind of work the piece does not take (pages, writing, or a file sent as it is, which
    -- file_start says for its own transaction) is refused here, before anything is stored.
    if _kind_off(public._work_takes(_a.students_send, _a.takes_photos, _a.takes_writing, _a.takes_recording, _a.takes_link),
                 p_pages, p_draft_rev is not null, coalesce(current_setting('fv.send_kept_file', true), '') = 'on') then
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
                 p_pages, p_draft_rev is not null, false) then
        return jsonb_build_object('ok', false, 'error', 'kind_off');
    end if;

    -- 2026112702: the writing is the student's draft at the revision the phone saved last, not empty.
    if p_draft_rev is not null then$s$],
    array['student_submit.original_start(text,uuid,uuid,bigint,text)',
          $s$    if _no is not null then return _no; end if;
    _lim := $s$,
          $s$    if _no is not null then return _no; end if;
    -- 2026120205: the Word file is a file: kept only while the piece takes Files. The writing it became is in.
    if not coalesce((select (public._work_takes(a.students_send, a.takes_photos, a.takes_writing, a.takes_recording,
                                                a.takes_link)->>'files')::boolean
                       from submission s join assessment a on a.id = s.assessment_id
                      where s.id = p_submission_id), false) then
        return jsonb_build_object('ok', false, 'error', 'kind_off');
    end if;
    _lim := $s$],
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
  -- EDITS-END
  _fn   text;
  _def  text;
  _was  record;
  _hits int;
  i     int;
begin
  for _fn in select unnest(array['student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)',
                                 'student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)',
                                 'student_submit.original_start(text,uuid,uuid,bigint,text)',
                                 'student_submit._rec_ctx(text,uuid,uuid,boolean)',
                                 'student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)',
                                 'student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)',
                                 'student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)',
                                 'student_submit.rec_link(text,uuid,uuid,text,uuid,text)']) loop
    select * into _was from (values
        -- FINGERPRINTS-BEGIN replaces
        ('public._assessment_work_json(uuid)', '7d6c4ec11842c13d6d1c2da74f2e868b', 'c8d1650aea9f6221e4ed524b107ee9de'),
        ('public.set_assessment_student_work(uuid,jsonb,uuid)', '5e0739e369e11059098be427ece2eaba', '9d07419f815babbcfe493a98ceda5686'),
        ('public.set_assessment_recording(uuid,jsonb,uuid)', 'b23a740d333e918996ea493ce46080e8', '714d1b7a1d560919a4c380b069ab0a66'),
        ('student_submit.work(text,uuid,text)', '99e40fcbb96e14a007e674d99adc0f31', '89bd4942f234874ffa251267729d8cb3'),
        ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', 'ac971be89e84e18103eea2e7be220ab6', '97b3f419cc96d0f3f0994454cd4ab018'),
        ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', 'a489d7771345b6a75c43cd038733b715', 'f21196a69ad1f4baa51838d528b75e47'),
        ('student_submit.original_start(text,uuid,uuid,bigint,text)', 'ee5977f3ef3c016bdac4d470240794f7', 'a4005163de2b06140db52d0e99e505cf'),
        ('student_submit._rec_ctx(text,uuid,uuid,boolean)', '323fad058910c01e936cd4b5ddb7a063', 'af227b8472e234dae1c8fe28c7a088c4'),
        ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)', '9181024c1de56b7dfdfaf44ea40a6351', '9b942b68e4fd425c782278054ea6e78f'),
        ('student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)', 'd75e3db8e2dbbf4e575bf2d28933e25c', '051d33d8541c065e89cefa514680ae10'),
        ('student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)', '3178834843aaf3f31aff54b7fcc72961', '6fcc5f0dfabc19a0122c97ceac9d14d4'),
        ('student_submit.rec_link(text,uuid,uuid,text,uuid,text)', 'db9eb9e47a25e0fd5b0d635eabbf6ceb', 'c6c2caf3f82840eeb63869a3c7a5f3ad')
        -- FINGERPRINTS-END
        ) as v(fn, before, becomes) where v.fn = _fn;
    _def := pg_get_functiondef(to_regprocedure(_fn));
    if md5(_def) = _was.before then continue; end if;   -- already as before the file
    if md5(_def) is distinct from _was.becomes then
      raise exception '% is neither as 2026120205 left it nor as it was before. Nothing was changed.', _fn;
    end if;
    for i in 1 .. array_length(_edits, 1) loop
      if _edits[i][1] = _fn then
        _hits := (length(_def) - length(replace(_def, _edits[i][3], ''))) / length(_edits[i][3]);
        if _hits <> 1 then
          raise exception '% has % matches for an edit, expected 1. Nothing was changed.', _fn, _hits;
        end if;
        _def := replace(_def, _edits[i][3], _edits[i][2]);
      end if;
    end loop;
    execute _def;
    if md5(pg_get_functiondef(to_regprocedure(_fn))) <> _was.before then
      raise exception '% did not come back as it was. Nothing was changed.', _fn;
    end if;
  end loop;
end
$stop$;
-- PART 0 ends

lock table public.assessment in access exclusive mode;

do $unpatch$
declare
  -- EDITS-BEGIN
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
    array['student_submit.work(text,uuid,text)',
          $s$                       'students_send', a.students_send,$s$,
          $s$                       'students_send', a.students_send,
                       -- 2026120205: the five kinds of work the piece takes, each true or false
                       'takes', public._work_takes(a.students_send, a.takes_photos, a.takes_writing, a.takes_recording,
                                                   a.takes_link),$s$],
    array['student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)',
          $s$    -- 2026112702: the writing is the student's draft at the revision the phone saved last, not empty.
    if p_draft_rev is not null then$s$,
          $s$    -- 2026120205: a kind of work the piece does not take (pages, writing, or a file sent as it is, which
    -- file_start says for its own transaction) is refused here, before anything is stored.
    if _kind_off(public._work_takes(_a.students_send, _a.takes_photos, _a.takes_writing, _a.takes_recording, _a.takes_link),
                 p_pages, p_draft_rev is not null, coalesce(current_setting('fv.send_kept_file', true), '') = 'on') then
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
                 p_pages, p_draft_rev is not null, false) then
        return jsonb_build_object('ok', false, 'error', 'kind_off');
    end if;

    -- 2026112702: the writing is the student's draft at the revision the phone saved last, not empty.
    if p_draft_rev is not null then$s$],
    array['student_submit.original_start(text,uuid,uuid,bigint,text)',
          $s$    if _no is not null then return _no; end if;
    _lim := $s$,
          $s$    if _no is not null then return _no; end if;
    -- 2026120205: the Word file is a file: kept only while the piece takes Files. The writing it became is in.
    if not coalesce((select (public._work_takes(a.students_send, a.takes_photos, a.takes_writing, a.takes_recording,
                                                a.takes_link)->>'files')::boolean
                       from submission s join assessment a on a.id = s.assessment_id
                      where s.id = p_submission_id), false) then
        return jsonb_build_object('ok', false, 'error', 'kind_off');
    end if;
    _lim := $s$],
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
  -- EDITS-END
  _fn   text;
  _def  text;
  _was  record;
  _hits int;
  i     int;
begin
  for _fn in select distinct _edits[k][1] from generate_subscripts(_edits, 1) k loop
    select * into _was from (values
        -- FINGERPRINTS-BEGIN replaces
        ('public._assessment_work_json(uuid)', '7d6c4ec11842c13d6d1c2da74f2e868b', 'c8d1650aea9f6221e4ed524b107ee9de'),
        ('public.set_assessment_student_work(uuid,jsonb,uuid)', '5e0739e369e11059098be427ece2eaba', '9d07419f815babbcfe493a98ceda5686'),
        ('public.set_assessment_recording(uuid,jsonb,uuid)', 'b23a740d333e918996ea493ce46080e8', '714d1b7a1d560919a4c380b069ab0a66'),
        ('student_submit.work(text,uuid,text)', '99e40fcbb96e14a007e674d99adc0f31', '89bd4942f234874ffa251267729d8cb3'),
        ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', 'ac971be89e84e18103eea2e7be220ab6', '97b3f419cc96d0f3f0994454cd4ab018'),
        ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', 'a489d7771345b6a75c43cd038733b715', 'f21196a69ad1f4baa51838d528b75e47'),
        ('student_submit.original_start(text,uuid,uuid,bigint,text)', 'ee5977f3ef3c016bdac4d470240794f7', 'a4005163de2b06140db52d0e99e505cf'),
        ('student_submit._rec_ctx(text,uuid,uuid,boolean)', '323fad058910c01e936cd4b5ddb7a063', 'af227b8472e234dae1c8fe28c7a088c4'),
        ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)', '9181024c1de56b7dfdfaf44ea40a6351', '9b942b68e4fd425c782278054ea6e78f'),
        ('student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)', 'd75e3db8e2dbbf4e575bf2d28933e25c', '051d33d8541c065e89cefa514680ae10'),
        ('student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)', '3178834843aaf3f31aff54b7fcc72961', '6fcc5f0dfabc19a0122c97ceac9d14d4'),
        ('student_submit.rec_link(text,uuid,uuid,text,uuid,text)', 'db9eb9e47a25e0fd5b0d635eabbf6ceb', 'c6c2caf3f82840eeb63869a3c7a5f3ad')
        -- FINGERPRINTS-END
        ) as v(fn, before, becomes) where v.fn = _fn;
    _def := pg_get_functiondef(to_regprocedure(_fn));
    if md5(_def) = _was.before then continue; end if;   -- already as before the file
    if md5(_def) is distinct from _was.becomes then
      raise exception '% is neither as 2026120205 left it nor as it was before. Nothing was changed.', _fn;
    end if;
    for i in 1 .. array_length(_edits, 1) loop
      if _edits[i][1] = _fn then
        _hits := (length(_def) - length(replace(_def, _edits[i][3], ''))) / length(_edits[i][3]);
        if _hits <> 1 then
          raise exception '% has % matches for an edit, expected 1. Nothing was changed.', _fn, _hits;
        end if;
        _def := replace(_def, _edits[i][3], _edits[i][2]);
      end if;
    end loop;
    execute _def;
    if md5(pg_get_functiondef(to_regprocedure(_fn))) <> _was.before then
      raise exception '% did not come back as it was. Nothing was changed.', _fn;
    end if;
  end loop;
end
$unpatch$;

alter table public.assessment drop constraint if exists assessment_takes_one_check;
-- Which pieces had Photos or Text Editor off goes with these two columns.
alter table public.assessment drop column if exists takes_photos, drop column if exists takes_writing;

drop function if exists student_submit._kind_off(jsonb, jsonb, boolean, boolean);
drop function if exists public._work_takes(text, boolean, boolean, boolean, boolean);

commit;
