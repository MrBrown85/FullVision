-- Undo for migrations/2026120502_score_out_of.sql (2026-12-05). Not applied anywhere but a throwaway database.
--
-- == Which lever: PART 0 first ==
-- PART 0 deletes nothing. PART 1 drops score.out_of, and refuses while any score has its own total.
--
-- == PART 0, the stop that deletes nothing (recommended) ==
-- Puts get_class_bundle, get_gradebook and import_json_restore back word for word as live had them before the file
-- (each edit reversed, then checked against the md5 live had), and upsert_score back to live's four-argument
-- function (the five-argument one dropped, live's text and grants put back). The column and every total a Confirm
-- saved stay, unread: the server then sends no out_of, so the app reads every score out of the piece's total again
-- (a quiz score of 8 with its own total 9 shows as 8 out of 10). What the app released with the file then does: a
-- Confirm that carries a student's own total is refused as a missing function argument and dead-lettered in the
-- teacher's outbox (the sync dot shows it); every other score write works. Run PART 0 alone (from "PART 0 begins"
-- to "PART 0 ends"). On a database without the file it changes nothing; a second run changes nothing.
--
-- == PART 1, the full removal: the rest of this file ==
-- Only after an app that no longer sends p_out_of has been released. Needs PART 0 first (run whole, the file is
-- PART 0 and then PART 1; alone, it stops if PART 0 has not run), then drops the column and its check. It stops
-- with nothing changed while any score has its own total: dropping it would change that student's grade. Only on
-- purpose, first (each such score then reads out of the piece's total):
--     update public.score set out_of = null where out_of is not null;
-- It locks score (access exclusive, held to commit) before it counts, so nothing is written between the count and
-- the drop; a save waits for it, or it gives up after five seconds with nothing changed. On a database where the
-- file was never applied it changes nothing; a second run changes nothing.

-- PART 0 begins
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $stop$
declare
  -- function, the file's text (taken out), live's text (put back): the file's edits, reversed
  _edits text[][] := array[
    array['public.get_class_bundle(uuid,bigint)',
          $a$jsonb_build_array(enr.ix, asm.ix, s.value, s.status, s.comment, s.modifier, s.report_note, s.out_of)$a$,
          $a$jsonb_build_array(enr.ix, asm.ix, s.value, s.status, s.comment, s.modifier, s.report_note)$a$],
    array['public.get_class_bundle(uuid,bigint)',
          $a$-- [student, assessment, value, status, comment, modifier, report_note, out_of]$a$,
          $a$-- [student, assessment, value, status, comment, modifier, report_note]$a$],
    array['public.get_gradebook(uuid)',
          $a$'status', sc.status, 'out_of', sc.out_of,$a$,
          $a$'status', sc.status,$a$],
    array['public.import_json_restore(jsonb,uuid)',
          $a$modifier, report_note, out_of)$a$,
          $a$modifier, report_note)$a$],
    array['public.import_json_restore(jsonb,uuid)',
          $a$nullif(r->>'report_note',''),
             case when jsonb_typeof(r->'out_of') = 'number' and (r->>'out_of')::numeric > 0 and (r->>'out_of')::numeric <= 100000 then (r->>'out_of')::numeric end$a$,
          $a$nullif(r->>'report_note','')$a$],
    array['public.import_json_restore(jsonb,uuid)',
          $a$modifier=excluded.modifier, report_note=excluded.report_note, out_of=excluded.out_of, updated_at=now();$a$,
          $a$modifier=excluded.modifier, report_note=excluded.report_note, updated_at=now();$a$]
  ];
  _f    record;
  _md5  text;
  _def  text;
  _hits int;
  i     int;
begin
  -- upsert_score: the file's five-argument one, or live's four-argument one (left alone), never both, nothing else.
  for _f in select * from (values
      -- FINGERPRINTS-BEGIN undo-upsert
      ('public.upsert_score(uuid,uuid,numeric,smallint)', '4422dd90a27fea0e5f50ec2425d07bf3'),
      ('public.upsert_score(uuid,uuid,numeric,smallint,numeric)', 'a2e5ab43d2362db70a03794c1e167557')
      -- FINGERPRINTS-END
  ) as v(fn, md5) loop
    _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
    if _md5 <> 'absent' and _md5 <> _f.md5 then
      raise exception '% is neither live''s definition nor the file''s (md5 %). Nothing was changed.', _f.fn, _md5;
    end if;
  end loop;
  if (select count(*) from pg_proc where proname = 'upsert_score') <> 1 then
    raise exception 'upsert_score is not one function. Nothing was changed.';
  end if;
  -- Each reader: as the file left it (put back), as live had it (left alone), or neither (stop).
  for _f in select * from (values
      -- FINGERPRINTS-BEGIN undo-replaced
      ('public.get_class_bundle(uuid,bigint)', 'a9019163176142907924904d9d6f6f93', '9f9e33b40a8761d6573f8c785bf58831'),
      ('public.get_gradebook(uuid)', '0ca28a1e62ef28fd30e9312e61346041', '7c685561e2564210b3737d241e16d754'),
      ('public.import_json_restore(jsonb,uuid)', 'f1f5a633681fc08bf509c9ed4bc7472a', '5d3591e474fc32ad82af4258b87b6932')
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

-- upsert_score: the five-argument one goes; live's four-argument one, word for word, with live's grants.
drop function if exists public.upsert_score(uuid, uuid, numeric, smallint, numeric);
CREATE OR REPLACE FUNCTION public.upsert_score(p_enrollment_id uuid, p_assessment_id uuid, p_value numeric, p_modifier smallint DEFAULT NULL::smallint)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
    _id uuid; _old_v numeric; _old_s text; _old_m smallint;
    _m smallint := coalesce(p_modifier, 0);
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;

    insert into score (enrollment_id, assessment_id, value, modifier)
    values (p_enrollment_id, p_assessment_id, p_value, _m)
    on conflict (enrollment_id, assessment_id) do nothing
    returning id into _id;

    if _id is not null then
        perform _score_audit_diff(_id, null, p_value, null, null);
        return _id;
    end if;

    select id, value, status, modifier into _id, _old_v, _old_s, _old_m
      from score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id
       for update;

    if _old_v is distinct from p_value or _old_m is distinct from _m then
        update score set value = p_value, modifier = _m, scored_at = now(), updated_at = now()
         where id = _id;
        if _old_v is distinct from p_value then
            perform _score_audit_diff(_id, _old_v, p_value, _old_s, _old_s);
        end if;
    end if;
    return _id;
end; $function$;
revoke all on function public.upsert_score(uuid, uuid, numeric, smallint) from public, anon;
grant execute on function public.upsert_score(uuid, uuid, numeric, smallint) to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
-- PART 0 ends

-- PART 1 begins
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

lock table public.score in access exclusive mode;

do $remove$
declare
  _n   bigint;
  _f   record;
  _md5 text;
begin
  for _f in select * from (values
      -- FINGERPRINTS-BEGIN undo-after
      ('public.get_class_bundle(uuid,bigint)', 'a9019163176142907924904d9d6f6f93'),
      ('public.get_gradebook(uuid)', '0ca28a1e62ef28fd30e9312e61346041'),
      ('public.import_json_restore(jsonb,uuid)', 'f1f5a633681fc08bf509c9ed4bc7472a'),
      ('public.upsert_score(uuid,uuid,numeric,smallint)', '4422dd90a27fea0e5f50ec2425d07bf3')
      -- FINGERPRINTS-END
  ) as v(fn, before) loop
    _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
    if _md5 <> _f.before then
      raise exception '% is not live''s definition before the file (md5 %): run PART 0 first. Nothing was changed.', _f.fn, _md5;
    end if;
  end loop;
  if to_regprocedure('public.upsert_score(uuid,uuid,numeric,smallint,numeric)') is not null then
    raise exception 'The file''s upsert_score is still there: run PART 0 first. Nothing was changed.';
  end if;
  if exists (select 1 from pg_attribute where attrelid = 'public.score'::regclass and attname = 'out_of' and not attisdropped) then
    execute 'select count(*) from public.score where out_of is not null' into _n;
    if _n > 0 then
      raise exception '% scores have their own total; dropping the column would change those grades (the header says how to clear them on purpose). Nothing was changed.', _n;
    end if;
  end if;
  alter table public.score drop constraint if exists score_out_of_range;
  alter table public.score drop column if exists out_of;
end
$remove$;

notify pgrst, 'reload schema';
commit;
-- PART 1 ends
