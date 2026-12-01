-- 2026120102_writing_marks.sql: highlight, superscript and subscript in a student's writing.
-- NOT APPLIED. Waits for Colin's OK (CLAUDE.md rule 1).
--
-- == Why ==
-- Colin, Dec 1 2026 (the Audio Submissions Board's note on Word files): "Highlighting is part of writing ... four
-- colours (yellow, green, blue, pink), Word's colours mapped to the nearest. Write It Here gets a Highlight button,
-- pastes keep it, and the grader shows it. ... This changes the database's writing rule." And on math: "Write It
-- Here adds Superscript and Subscript (cm3, H2O) and a Symbols panel." docs/plans/audio-submissions-plan.md, W1.
-- The browser half is behind the build flag writingMarks (shared/writing-marks-rule.js); until this file is
-- applied, no browser sends the new keys (with the flag off the browser's rule refuses them).
--
-- == What it changes ==
-- One function, public._writing_runs(jsonb): the rule for one line's runs, which public._writing_plain calls for
-- every write of a draft or a sent writing and which both tables' checks use. A run may now also carry
--   h: 'y' | 'g' | 'b' | 'p'      highlighted yellow, green, blue or pink
--   sup: true / sub: true         superscript or subscript, never both on one run
-- Everything else about a run is as before: the same keys refused, the same 22023, the same plain text (the new
-- keys add no text, so every offset a teacher's comment points at is unchanged). The function's owner, search
-- path, grants and the other writing functions are untouched (create or replace keeps them). Symbols are plain
-- characters and need nothing here.
--
-- == What it does to existing rows ==
-- Nothing. It only accepts more: every draft and sent writing that passed before passes now with the same plain
-- text, so the tables' checks still hold and no row is read or written. Live on Dec 1 2026 (read-only):
--   select count(*), count(*) filter (where body::text ~ '([{]|, )"(h|sup|sub)": ') from public.writing_draft;      0, 0
--   select count(*), count(*) filter (where body::text ~ '([{]|, )"(h|sup|sub)": ') from public.submission_writing; 0, 0
--
-- == What applying it accepts ==
-- Writing may hold the four highlight colours, superscript and subscript. Nothing changes for anyone until the
-- edge function's writing-routes.ts (which applies the same rule before it asks the database) is deployed and
-- the app turns writingMarks on. Teacher comments on writing are drawn as outlines with the flag on, so they are
-- never taken for a student's highlight.
--
-- == What it depends on ==
-- public._writing_runs as live has it (the guard checks its md5). It does not depend on collation, locale, time
-- zone, search path or the applying role: keys and colours are compared collate "C", the function pins its own
-- search path, and the file is plain ASCII with no backslash.
--
-- == Locks ==
-- None on any table. Replacing the function takes a moment's lock on it; it gives up after five seconds with
-- nothing applied if a long transaction holds one: run it again. One transaction. Safe to run twice.
--
-- == How to apply ==
-- Only on Colin's OK. Tested on a throwaway PostgreSQL 17, ICU en-US and C (local-test/README.md,
-- "Writing marks").
--   0. local-test/writing-marks-live-fingerprints.sql, read-only. Expected: no rows.
--   1. This whole file as one migration named writing_marks.
--   2. local-test/writing-marks-live-postcheck.sql. Every row ok.
--   3. docs/schema.generated.sql and migrations/baseline/ refreshed from live.
--   4. Deploy student-submit (writing-routes.ts takes the same keys).
-- Undo: local-test/writing-marks-undo.sql (refuses while any writing holds the new keys; then puts the function
-- back byte for byte).
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _md5 text := coalesce(md5(pg_get_functiondef(to_regprocedure('public._writing_runs(jsonb)'))), 'absent');
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    -- As live has it, or as this file leaves it (a second run).
    if _md5 not in ('04fc22dfbf4abd15a9cd0fb4d0ff2d2d', '82abd44054df9e2a0d700ed8f25e8f25') then
        raise exception 'public._writing_runs(jsonb) is not the definition this migration was written against (found %). Nothing was changed.', _md5;
    end if;
end
$guard$;

create or replace function public._writing_runs(p_runs jsonb)
 returns text
 language plpgsql
 immutable
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
-- One line's runs, checked, as plain text (the header's rule; 2026120102 adds h, sup and sub). Stops with 22023 on anything else.
begin
    if jsonb_typeof(p_runs) is distinct from 'array' or jsonb_array_length(p_runs) > 2000 then
        raise exception 'a line''s runs must be a list of at most 2000' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_array_elements(p_runs) r
                where jsonb_typeof(r) <> 'object'
                   or jsonb_typeof(r->'x') is distinct from 'string'
                   or exists (select 1 from jsonb_object_keys(r) k where k collate "C" not in ('x', 'b', 'i', 'u', 'a', 'h', 'sup', 'sub'))
                   or (r ? 'b' and r->'b' <> 'true'::jsonb)
                   or (r ? 'i' and r->'i' <> 'true'::jsonb)
                   or (r ? 'u' and r->'u' <> 'true'::jsonb)
                   or (r ? 'a' and jsonb_typeof(r->'a') <> 'string')
                   or (r ? 'h' and (jsonb_typeof(r->'h') <> 'string' or (r->>'h') collate "C" not in ('y', 'g', 'b', 'p')))
                   or (r ? 'sup' and r->'sup' <> 'true'::jsonb)
                   or (r ? 'sub' and r->'sub' <> 'true'::jsonb)
                   or (r ? 'sup' and r ? 'sub')) then
        raise exception 'a run must be {x, b, i, u, a, h, sup, sub} with x a text, b, i, u, sup and sub true (never both sup and sub), and h one of y, g, b, p' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_array_elements(p_runs) r
                where length(r->>'x') not between 1 and 60000
                   or (r->>'x') collate "C" ~ '[[:cntrl:]]') then
        raise exception 'a run''s text must be 1 to 60000 characters with no tab, line break or other control character' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_array_elements(p_runs) r
                where r ? 'a'
                  and (length(r->>'a') not between 1 and 2000
                       or not ((r->>'a') collate "C" ~ '^(https?://|mailto:)[^[:space:][:cntrl:]]+$'))) then
        raise exception 'a link''s address must start http://, https:// or mailto:, with no space, at most 2000 characters' using errcode = '22023';
    end if;
    return coalesce((select string_agg(t.r->>'x', '' order by t.n) from jsonb_array_elements(p_runs) with ordinality as t(r, n)), '');
end;
$function$;

do $lastcheck$
begin
    if md5(pg_get_functiondef(to_regprocedure('public._writing_runs(jsonb)'))) <> '82abd44054df9e2a0d700ed8f25e8f25' then
        raise exception 'public._writing_runs(jsonb) did not come out as written. Nothing was changed.';
    end if;
    if has_function_privilege('anon', to_regprocedure('public._writing_runs(jsonb)'), 'execute')
       or has_function_privilege('authenticated', to_regprocedure('public._writing_runs(jsonb)'), 'execute') then
        raise exception 'public._writing_runs(jsonb) can be called by a role that should not. Nothing was changed.';
    end if;
    -- The new keys pass, the old rule still holds, and the plain text is the same.
    if public._writing_plain('{"v": 1, "blocks": [{"t": "p", "c": [{"x": "H"}, {"x": "2", "sub": true}, {"x": "O", "h": "y"}, {"x": "3", "sup": true, "b": true}]}]}'::jsonb) <> 'H2O3' then
        raise exception 'the new keys are not read as written. Nothing was changed.';
    end if;
    begin
        perform public._writing_runs('[{"x": "a", "sup": true, "sub": true}]'::jsonb);
        raise exception 'both sup and sub were accepted. Nothing was changed.' using errcode = 'P0001';
    exception when sqlstate '22023' then null;
    end;
end
$lastcheck$;

commit;
