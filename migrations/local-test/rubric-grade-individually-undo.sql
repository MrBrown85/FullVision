-- Undo for migrations/2026120207_rubric_grade_individually.sql (2026-12-02).
--
-- == Which lever: PART 0 first ==
-- PART 0 deletes nothing. PART 1 deletes every rubric's Grade Individually setting, and refuses while one is ticked.
--
-- == PART 0, the stop that deletes nothing (recommended) ==
-- Puts upsert_rubric, get_class_bundle, duplicate_course and import_json_restore back word for word as live had
-- them before the file (each edit reversed, then checked against the md5 live had). On the server every rubric save,
-- class load, Duplicate Class and backup restore is then exactly as before the file: the "grade_individually" key is
-- ignored on a save and a restore, a new criterion gets the column's default (false), the bundle leaves the key out,
-- and a duplicated class's criteria read false. The column and what it holds stay.
-- What the app released with the file (shared/data-rubrics.js) then does: a class loaded from the bundle shows its
-- criteria unticked, but the app's own rubric reader (_loadCanonicalRubrics: the read-back after a save that adds
-- a criterion or checkbox, and the older get_gradebook class load) selects the column itself, so the ticks stored
-- before PART 0 show again there. A tick changed in the
-- Rubric editor is not stored: the save succeeds and the key is silently dropped. The form still starts a new
-- Group piece's rows from whatever default it shows. No grade, score or piece changes; a piece keeps its own rows
-- (collab_config). Run PART 0 alone (from "PART 0 begins" to "PART 0 ends"). On a database without the file it
-- changes nothing; a second run changes nothing.
--
-- == PART 1, the full removal: the rest of this file ==
-- Only after an app that no longer reads the column has been released and open tabs have reloaded. The app
-- released with the file selects grade_individually in its rubric read-back (shared/data-rubrics.js,
-- _loadCanonicalRubrics): with the column gone that read fails, so a class's rubric reloads keep stale rubrics, and
-- a new criterion's queued writes are dead-lettered when its id cannot be read back (giveUp in shared/data.js).
-- Needs PART 0 first (run whole, the file is PART 0 and then PART 1; alone, it stops if PART 0 has not run), then
-- drops the column. Dropping it leaves one dropped-column slot on the
-- table. It stops with nothing changed while any criterion is ticked: dropping the column would lose the setting.
-- Only on purpose, first:
--     update public.criterion set grade_individually = false where grade_individually;
-- Each touched row moves its class's sync cursor, so open devices reload the class. No grade, score or piece is
-- touched. It locks criterion (access exclusive, held to commit) before it counts, so nothing is written between
-- the count and the drop; a save waits for it, or it gives up after five seconds with nothing changed. On a
-- database where the file was never applied it changes nothing; a second run changes nothing.

-- PART 0 begins
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $stop$
declare
  -- function, the file's text (taken out), live's text (put back): the file's edits, reversed
  _edits text[][] := array[
    array['public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)',
          '    _overall     jsonb;
    _each        boolean;',
          '    _overall     jsonb;'],
    array['public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)',
          '        -- 2026120207: this criterion''s Grade Individually default. No "grade_individually" key (or null) keeps
        -- what is stored; true or false sets it.
        if jsonb_typeof(_elem->''grade_individually'') not in (''boolean'', ''null'') then
            raise exception ''grade_individually must be true, false or null'' using errcode = ''22023'';
        end if;
        _each := case when jsonb_typeof(_elem->''grade_individually'') = ''boolean''
                      then (_elem->''grade_individually'')::boolean end;
        if _elem ? ''id'' and nullif(_elem->>''id'','''') is not null then',
          '        if _elem ? ''id'' and nullif(_elem->>''id'','''') is not null then'],
    array['public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)',
          '                comments           = coalesce(_comments, comments),
                grade_individually = coalesce(_each, grade_individually),',
          '                comments           = coalesce(_comments, comments),'],
    array['public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)',
          'weight, display_order, level_5_descriptor, level_6_descriptor, comments, grade_individually',
          'weight, display_order, level_5_descriptor, level_6_descriptor, comments'],
    array['public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)',
          'coalesce(_comments, ''[]''::jsonb), coalesce(_each, false)',
          'coalesce(_comments, ''[]''::jsonb)'],
    array['public.get_class_bundle(uuid,bigint)',
          '''display_order'', c.display_order, ''comments'', c.comments, ''grade_individually'', c.grade_individually',
          '''display_order'', c.display_order, ''comments'', c.comments'],
    array['public.duplicate_course(uuid,uuid)',
          'level_5_descriptor, level_6_descriptor, comments, grade_individually)',
          'level_5_descriptor, level_6_descriptor, comments)'],
    array['public.duplicate_course(uuid,uuid)',
          '_row.level_5_descriptor, _row.level_6_descriptor, _row.comments, _row.grade_individually);',
          '_row.level_5_descriptor, _row.level_6_descriptor, _row.comments);'],
    array['public.import_json_restore(jsonb,uuid)',
          'level_5_descriptor, level_6_descriptor, grade_individually, comments)',
          'level_5_descriptor, level_6_descriptor, comments)'],
    array['public.import_json_restore(jsonb,uuid)',
          '_row->>''level_5_descriptor'', _row->>''level_6_descriptor'',
                coalesce(case when jsonb_typeof(_row->''grade_individually'') = ''boolean''
                              then (_row->''grade_individually'')::boolean end, false),',
          '_row->>''level_5_descriptor'', _row->>''level_6_descriptor'','],
    array['public.import_json_restore(jsonb,uuid)',
          '          comments=excluded.comments, grade_individually=excluded.grade_individually,',
          '          comments=excluded.comments,']
  ];
  _f    record;
  _md5  text;
  _def  text;
  _hits int;
  i     int;
begin
  -- Each function: as the file left it (put back), as live had it (left alone), or neither (stop).
  for _f in select * from (values
      -- FINGERPRINTS-BEGIN undo-replaced
      ('public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)', '27da30778e5e7e8b2094d32bd404ed87', '7e64754cd8396070ebb676786b6d1434'),
      ('public.get_class_bundle(uuid,bigint)', '481cba076e47cf26dbd523cfe7943d2e', 'a9019163176142907924904d9d6f6f93'),
      ('public.duplicate_course(uuid,uuid)', '07496e59952ea9fddc55373e21322b09', '4aec15d85e558a0f2b49b8027ca26063'),
      ('public.import_json_restore(jsonb,uuid)', '1c23aac8893f1c47a5b8f840f0e4648b', 'f1f5a633681fc08bf509c9ed4bc7472a')
      -- FINGERPRINTS-END
  ) as v(fn, before, after) loop
    _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
    if _md5 <> _f.before and _md5 <> _f.after then
      raise exception '% is neither live''s definition nor the file''s (md5 %). Nothing was changed.', _f.fn, _md5;
    end if;
    if _md5 = _f.before then
      continue;
    end if;
    _def := pg_get_functiondef(_f.fn::regprocedure);
    for i in 1 .. array_length(_edits, 1) loop
      if _edits[i][1] <> _f.fn then
        continue;
      end if;
      _hits := (length(_def) - length(replace(_def, _edits[i][2], ''))) / length(_edits[i][2]);
      if _hits <> 1 then
        raise exception '% has % matches for an edit of the file, expected 1. Nothing was changed.', _f.fn, _hits;
      end if;
      _def := replace(_def, _edits[i][2], _edits[i][3]);
    end loop;
    if md5(_def) <> _f.before then
      raise exception '% with the edits reversed is not live''s definition (md5 %). Nothing was changed.', _f.fn, md5(_def);
    end if;
    execute _def;
  end loop;
end
$stop$;

notify pgrst, 'reload schema';
commit;
-- PART 0 ends

-- PART 1 begins
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

lock table public.criterion in access exclusive mode;

do $remove$
declare
  _n   bigint;
  _f   record;
  _md5 text;
begin
  for _f in select * from (values
      -- FINGERPRINTS-BEGIN undo-after
      ('public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)', '27da30778e5e7e8b2094d32bd404ed87'),
      ('public.get_class_bundle(uuid,bigint)', '481cba076e47cf26dbd523cfe7943d2e'),
      ('public.duplicate_course(uuid,uuid)', '07496e59952ea9fddc55373e21322b09'),
      ('public.import_json_restore(jsonb,uuid)', '1c23aac8893f1c47a5b8f840f0e4648b')
      -- FINGERPRINTS-END
  ) as v(fn, before) loop
    _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
    if _md5 <> _f.before then
      raise exception '% is not live''s definition before the file (md5 %): run PART 0 first. Nothing was changed.', _f.fn, _md5;
    end if;
  end loop;
  if not exists (select 1 from pg_attribute where attrelid = 'public.criterion'::regclass
                  and attname = 'grade_individually' and not attisdropped) then
    return;   -- never applied, or already removed
  end if;
  select count(*) into _n from public.criterion where grade_individually;
  if _n > 0 then
    raise exception '% criteria are ticked Grade Individually; dropping the column would lose that (the header says how to clear it on purpose). Nothing was changed.', _n;
  end if;
  alter table public.criterion drop column grade_individually;
end
$remove$;

notify pgrst, 'reload schema';
commit;
-- PART 1 ends
