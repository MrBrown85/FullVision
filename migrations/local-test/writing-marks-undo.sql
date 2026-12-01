-- Undo 2026120102_writing_marks.sql: public._writing_runs back as it was, byte for byte.
-- Refuses, with nothing changed, while any draft or sent writing holds a highlight, a superscript or a
-- subscript (those rows would no longer meet the rule). Safe to run twice; harmless before the file.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _md5 text := coalesce(md5(pg_get_functiondef(to_regprocedure('public._writing_runs(jsonb)'))), 'absent');
    _n   bigint;
begin
    if _md5 not in ('04fc22dfbf4abd15a9cd0fb4d0ff2d2d', '82abd44054df9e2a0d700ed8f25e8f25') then
        raise exception 'public._writing_runs(jsonb) is neither as 2026120102 left it nor as before it (found %). Nothing was changed.', _md5;
    end if;
    select (select count(*) from public.writing_draft where body::text ~ '([{]|, )"(h|sup|sub)": ')
         + (select count(*) from public.submission_writing where body::text ~ '([{]|, )"(h|sup|sub)": ')
      into _n;
    if _n > 0 then
        raise exception '% drafts or sent writings hold a highlight, a superscript or a subscript. Nothing was changed.', _n;
    end if;
end
$guard$;

create or replace function public._writing_runs(p_runs jsonb)
 returns text
 language plpgsql
 immutable
 set search_path to 'pg_catalog', 'pg_temp'
as $function$
-- One line's runs, checked, as plain text (the header's rule). Stops with 22023 on anything else.
begin
    if jsonb_typeof(p_runs) is distinct from 'array' or jsonb_array_length(p_runs) > 2000 then
        raise exception 'a line''s runs must be a list of at most 2000' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_array_elements(p_runs) r
                where jsonb_typeof(r) <> 'object'
                   or jsonb_typeof(r->'x') is distinct from 'string'
                   or exists (select 1 from jsonb_object_keys(r) k where k collate "C" not in ('x', 'b', 'i', 'u', 'a'))
                   or (r ? 'b' and r->'b' <> 'true'::jsonb)
                   or (r ? 'i' and r->'i' <> 'true'::jsonb)
                   or (r ? 'u' and r->'u' <> 'true'::jsonb)
                   or (r ? 'a' and jsonb_typeof(r->'a') <> 'string')) then
        raise exception 'a run must be {x, b, i, u, a} with x a text and b, i and u true' using errcode = '22023';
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
    if md5(pg_get_functiondef(to_regprocedure('public._writing_runs(jsonb)'))) <> '04fc22dfbf4abd15a9cd0fb4d0ff2d2d' then
        raise exception 'public._writing_runs(jsonb) did not come back byte for byte. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
