-- Grade Individually kept on a rubric's criteria (2026-12-02). Applied to live Dec 2 2026. Slice G6 of group work graded two ways
-- (docs/plans/graded-for-plan.md, docs/status/graded-for-g6.md).
--
-- == What broke, and why this file ==
-- On a pair or group piece each row is graded for the group or for each student (G1, G2: the piece's
-- assessment.collab_config.eachStudent). A teacher who uses the same rubric on group work again and again, say a
-- jigsaw where Notes are always graded individually and the Simulation always as a group, has to tick the same
-- rows on every new piece: the rubric itself has nowhere to keep it. public.criterion has no column for it, and
-- upsert_rubric, get_class_bundle, duplicate_course and import_json_restore name every criterion column they carry,
-- so a key the app sent would be dropped. This file gives each criterion the setting as the rubric's default.
-- A piece takes a copy when the rubric is attached to it (the app does that, in the form); the server never copies
-- a criterion's default onto a piece, so editing the rubric later never changes a piece.
--
-- == What it adds ==
--   public.criterion.grade_individually boolean not null default false: ticked, the row is graded for each
--   student when this rubric goes on pair or group work. Nothing reads it on the server; it is the rubric's own
--   setting, saved and loaded with the rubric.
--
-- == What it changes that exists ==
--   upsert_rubric         each criterion in p_criteria may carry "grade_individually": no key (or null) keeps what
--                         is stored, true or false sets it, anything else stops the call with 22023 and nothing
--                         saved. A new criterion with no key gets false. The app already in teachers' browsers
--                         sends no key, so its saves keep the setting. The signature does not change.
--   get_class_bundle      "grade_individually" on each rubrics.criteria row.
--   duplicate_course      copies it.
--   import_json_restore   reads "grade_individually" on each criteria row of a backup: true or false as given;
--                         missing, or not a boolean, is false (a backup made before this file has no key), as a
--                         "comments" that is not a list is read as []. A restore over the same class puts it back,
--                         as it puts back every other criterion field.
-- Each patched in place behind its live md5 (migrations/baseline), one exact edit at a time.
-- Not changed: student_submit.page names the criterion fields it sends, so the column never reaches a student (its
-- md5 is checked). get_assessment_detail, a teacher-only reader that sends whole rows, now also shows it to the
-- class's own teacher.
--
-- == What it does to existing rows ==
-- Nothing but the new column: every existing criterion reads false (a constant default, stored once; no row is
-- rewritten, no trigger fires, no sync cursor moves). Count on live before the apply (Dec 2 2026): 454 criteria,
-- from the pre-check's "count: criteria" row (select count(*) from public.criterion).
--
-- == What applying it accepts ==
-- A browser still on the old app ignores the new key in the bundle, and its rubric saves keep the setting. A
-- backup made before this file, restored over the same class, sets every criterion it holds back to false, as it
-- puts back every other criterion field. The undo's full removal drops the column and with it every rubric's
-- setting (no grade, score or piece changes: a piece keeps its own rows in collab_config); it refuses while any
-- criterion is ticked unless run by hand past that check.
-- The file ends with notify pgrst, 'reload schema', so PostgREST reads the new column at once.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; the running role owns criterion; every
-- function it relies on or patches is the one it was tested against (md5 of pg_get_functiondef, public on the
-- search path), or, on a second run, as this file leaves it; no other function is named upsert_rubric; criterion
-- has the columns live has (or those and the new one). Its last step checks everything came out as written.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, search path and the applying role: nothing is sorted or compared as text but the
-- exact edits (byte for byte), the file sets its own search path and each function pins its own, the owner is
-- checked and grants are not touched. No backslash and no non-ASCII character is in the file.
--
-- == Locks ==
-- First thing, criterion, access exclusive, held to commit, for a moment (add column with a constant default does
-- not rewrite the table). A save or a class load in flight is waited for up to five seconds; past that the file
-- stops with "lock timeout" and nothing applied: run it again. One that starts while the file holds the lock waits
-- until it commits, then goes on. One transaction.
--
-- == How to apply ==
-- Only on the owner's OK. Tested on a throwaway PostgreSQL 17, ICU en-US and C
-- (local-test/sections/2026-12-02-rubric-grade-individually.md).
--   0. local-test/rubric-grade-individually-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/rubric-grade-individually-live-precheck.sql, read-only. Expected: only the count row.
--   2. This whole file as one migration named rubric_grade_individually.
--   3. local-test/rubric-grade-individually-live-postcheck.sql. Every row ok.
--   4. migrations/baseline/, docs/schema.generated.sql and types/database.d.ts in this pull request are as live
--      will be after the apply; CI's checks job compares them with live.
-- Undo: local-test/rubric-grade-individually-undo.sql. PART 0 alone is the stop that deletes nothing (the four
-- functions go back byte for byte; the column stays and nothing reads or writes it); the whole file is the full
-- removal.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

lock table public.criterion in access exclusive mode;

do $guard$
declare
    _f    record;
    _md5  text;
    _c    text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if (select relowner from pg_class where oid = to_regclass('public.criterion')) is distinct from _me then
        raise exception 'Run this as the owner of public.criterion (% is not). Nothing was changed.', current_user;
    end if;
    -- What the four functions call or what reads criterion rows whole, as live has them.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public._touch_course_sync_cursor(uuid,text)', 'b0b9eb6dbbe09e9edc5640cde262248d'),
            ('public._touch_course_sync_cursor_from_trigger()', '225aac90e5534c2826298d084e77991c'),
            ('public._rubric_comment_list(jsonb,boolean)', '9d4ac363cc858896b9efd137afe6fd54'),
            ('public.delete_rubric(uuid)', '8800838f8148a080b9042c1e646c1ca7'),
            ('public.get_assessment_detail(uuid)', '55d1f49f14d78a713eebadfd20417afa'),
            ('student_submit.page(text,uuid,text)', 'b7a634670f440fb67b6470a2c94f8154')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- The four patched in place: as live has them, or as this file leaves them (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)', '27da30778e5e7e8b2094d32bd404ed87', '7e64754cd8396070ebb676786b6d1434'),
            ('public.get_class_bundle(uuid,bigint)', '481cba076e47cf26dbd523cfe7943d2e', 'a9019163176142907924904d9d6f6f93'),
            ('public.duplicate_course(uuid,uuid)', '07496e59952ea9fddc55373e21322b09', '4aec15d85e558a0f2b49b8027ca26063'),
            ('public.import_json_restore(jsonb,uuid)', '1c23aac8893f1c47a5b8f840f0e4648b', 'f1f5a633681fc08bf509c9ed4bc7472a')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'upsert_rubric'
                  and p.oid is distinct from to_regprocedure('public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)')) then
        raise exception 'another function named upsert_rubric is there. Nothing was changed.';
    end if;
    select string_agg(attname || ' ' || format_type(atttypid, atttypmod) || case when attnotnull then ' not null' else '' end, ', ' order by attnum)
      into _c
      from pg_attribute where attrelid = 'public.criterion'::regclass and attnum > 0 and not attisdropped;
    if _c not in ('id uuid not null, rubric_id uuid not null, name text not null, level_4_descriptor text, level_3_descriptor text, level_2_descriptor text, level_1_descriptor text, level_4_value numeric not null, level_3_value numeric not null, level_2_value numeric not null, level_1_value numeric not null, weight numeric not null, display_order integer not null, created_at timestamp with time zone not null, updated_at timestamp with time zone not null, level_5_descriptor text, level_6_descriptor text, comments jsonb not null',
                  'id uuid not null, rubric_id uuid not null, name text not null, level_4_descriptor text, level_3_descriptor text, level_2_descriptor text, level_1_descriptor text, level_4_value numeric not null, level_3_value numeric not null, level_2_value numeric not null, level_1_value numeric not null, weight numeric not null, display_order integer not null, created_at timestamp with time zone not null, updated_at timestamp with time zone not null, level_5_descriptor text, level_6_descriptor text, comments jsonb not null, grade_individually boolean not null') then
        raise exception 'public.criterion is not as 2026112601 left it (found %). Nothing was changed.', _c;
    end if;
end
$guard$;

-- == 1. The column ==
alter table public.criterion add column if not exists grade_individually boolean not null default false;
comment on column public.criterion.grade_individually is
    'Grade Individually as the rubric''s default (2026120207): ticked, this row is graded for each student when the rubric goes on pair or group work. A piece takes a copy when the rubric is attached (assessment.collab_config.eachStudent); the server never copies it onto a piece.';

-- == 2. The four patched in place ==
-- One exact edit at a time to each live definition. Each must match the number of times written, or the migration
-- stops and nothing is changed. An edit already as this file leaves it is skipped (a second run).
do $migration$
declare
  _edits text[][] := array[
    -- function, text to find, replacement, times it must be found
    array['public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)',
          '    _overall     jsonb;',
          '    _overall     jsonb;
    _each        boolean;', '1'],
    array['public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)',
          '        if _elem ? ''id'' and nullif(_elem->>''id'','''') is not null then',
          '        -- 2026120207: this criterion''s Grade Individually default. No "grade_individually" key (or null) keeps
        -- what is stored; true or false sets it.
        if jsonb_typeof(_elem->''grade_individually'') not in (''boolean'', ''null'') then
            raise exception ''grade_individually must be true, false or null'' using errcode = ''22023'';
        end if;
        _each := case when jsonb_typeof(_elem->''grade_individually'') = ''boolean''
                      then (_elem->''grade_individually'')::boolean end;
        if _elem ? ''id'' and nullif(_elem->>''id'','''') is not null then', '1'],
    array['public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)',
          '                comments           = coalesce(_comments, comments),',
          '                comments           = coalesce(_comments, comments),
                grade_individually = coalesce(_each, grade_individually),', '1'],
    array['public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)',
          'weight, display_order, level_5_descriptor, level_6_descriptor, comments',
          'weight, display_order, level_5_descriptor, level_6_descriptor, comments, grade_individually', '1'],
    array['public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)',
          'coalesce(_comments, ''[]''::jsonb)',
          'coalesce(_comments, ''[]''::jsonb), coalesce(_each, false)', '1'],
    array['public.get_class_bundle(uuid,bigint)',
          '''display_order'', c.display_order, ''comments'', c.comments',
          '''display_order'', c.display_order, ''comments'', c.comments, ''grade_individually'', c.grade_individually', '1'],
    array['public.duplicate_course(uuid,uuid)',
          'level_5_descriptor, level_6_descriptor, comments)',
          'level_5_descriptor, level_6_descriptor, comments, grade_individually)', '1'],
    array['public.duplicate_course(uuid,uuid)',
          '_row.level_5_descriptor, _row.level_6_descriptor, _row.comments);',
          '_row.level_5_descriptor, _row.level_6_descriptor, _row.comments, _row.grade_individually);', '1'],
    array['public.import_json_restore(jsonb,uuid)',
          'level_5_descriptor, level_6_descriptor, comments)',
          'level_5_descriptor, level_6_descriptor, grade_individually, comments)', '1'],
    array['public.import_json_restore(jsonb,uuid)',
          '_row->>''level_5_descriptor'', _row->>''level_6_descriptor'',',
          '_row->>''level_5_descriptor'', _row->>''level_6_descriptor'',
                coalesce(case when jsonb_typeof(_row->''grade_individually'') = ''boolean''
                              then (_row->''grade_individually'')::boolean end, false),', '1'],
    array['public.import_json_restore(jsonb,uuid)',
          '          comments=excluded.comments,',
          '          comments=excluded.comments, grade_individually=excluded.grade_individually,', '1']
  ];
  _def text;
  _hits int;
  _have int;
  i int;
  _fn text;
begin
  for i in 1 .. array_length(_edits, 1) loop
    _fn := _edits[i][1];
    _def := pg_get_functiondef(_fn::regprocedure);
    -- How many times the replacement is already there, and the text to find.
    _have := (length(_def) - length(replace(_def, _edits[i][3], ''))) / length(_edits[i][3]);
    if _have = _edits[i][4]::int then
      continue;   -- already as this file leaves it (a second run)
    end if;
    if _have <> 0 then
      raise exception '% has % copies of "%", expected 0 or %. Nothing was changed.', _fn, _have, _edits[i][3], _edits[i][4];
    end if;
    _hits := (length(_def) - length(replace(_def, _edits[i][2], ''))) / length(_edits[i][2]);
    if _hits <> _edits[i][4]::int then
      raise exception '% has % matches for "%", expected %. Nothing was changed.', _fn, _hits, _edits[i][2], _edits[i][4];
    end if;
    execute replace(_def, _edits[i][2], _edits[i][3]);
  end loop;
end
$migration$;

-- == Everything is as the header says ==
do $final$
declare
    _f    record;
    _md5  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)', '7e64754cd8396070ebb676786b6d1434'),
            ('public.get_class_bundle(uuid,bigint)', 'a9019163176142907924904d9d6f6f93'),
            ('public.duplicate_course(uuid,uuid)', '4aec15d85e558a0f2b49b8027ca26063'),
            ('public.import_json_restore(jsonb,uuid)', 'f1f5a633681fc08bf509c9ed4bc7472a')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.becomes);
        end if;
    end loop;
    if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname = 'upsert_rubric') <> 1 then
        _bad := _bad || 'upsert_rubric does not have one signature'::text;
    end if;
    if not exists (select 1 from pg_attribute a join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
                    where a.attrelid = 'public.criterion'::regclass and a.attname = 'grade_individually'
                      and a.atttypid = 'boolean'::regtype and a.attnotnull and not a.attisdropped
                      and pg_get_expr(d.adbin, d.adrelid) = 'false') then
        _bad := _bad || 'criterion.grade_individually is not boolean not null default false'::text;
    end if;
    if not (has_function_privilege('authenticated', 'public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)', 'execute')
            and has_function_privilege('service_role', 'public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)', 'execute')
            and not has_function_privilege('anon', 'public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)', 'execute')) then
        _bad := _bad || 'upsert_rubric is not run by a teacher and the service role only'::text;
    end if;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

-- PostgREST reads the new column at once, not at its next schema reload.
notify pgrst, 'reload schema';

commit;
