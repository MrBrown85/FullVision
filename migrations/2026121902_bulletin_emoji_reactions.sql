-- 2026121902_bulletin_emoji_reactions.sql: a bulletin's reactions are Messages' six emoji, not three words.
--
-- == What broke, and why this file ==
-- Students reacted to a bulletin with Got It, Done or I Have a Question. Colin, Dec 19 2026: "remove 'Have a
-- question' ... We don't offer a way for the student to ask the question, so that will confuse users", then
-- "replace the words with emojis. use apple's ... teachers can say 'thumbs up' on their own." So a reaction is one of
-- the six Messages has: heart, thumbs_up, thumbs_down, haha, emphasize (!!) and question (?). The Let Students
-- React switch (bulletin.reactions_on) is unchanged.
--
--   1. bulletin_reaction.word takes the six. Every got_it and done already kept becomes thumbs_up, the nearest of the
--      six to both. question keeps its name.
--   2. student_submit.bulletin_react takes the six. A page not yet updated may still send got_it or done (the student
--      page and the students' app until the release): kept as thumbs_up, never refused, so no tap is lost.
--   3. fv_private.bulletin_json counts the six. It also still counts got_it (as thumbs_up), done (0) and question for a
--      teacher's page not yet updated.
--   4. list_bulletin_seen lists who gave each of the six, and got_it, done and question the same way.
--
-- Pre-check on live, Dec 19 2026: select word, count(*) from bulletin_reaction group by word;
--   done 9, got_it 16. No question.
--
-- What it does to existing rows: the 25 rows above have word set to thumbs_up. Nothing is deleted.
--
-- Tested with npm run test:db (FV_DB_TEST_APPLY) on a rebuild of live: every test passed, the student route's
-- got_it kept as thumbs_up. Applied to live on Dec 19 2026 through apply_migration, one transaction; after it,
-- 25 rows thumbs_up and fv_student_submit still runs bulletin_react. Then student-submit was deployed with the
-- six words (supabase/functions/student-submit/bulletin-routes.ts), and the live files matched the commit.
--
-- Undo: put back the three functions from 2026111803 (and 2026121714 for bulletin_json), set word back to got_it
-- where it is thumbs_up, delete the rows with any other new word, and put the check back to the three words.

begin;
set local lock_timeout = '5s';

-- == Guards: live is what this was written against, or this file has already run ==
do $$
declare
    _f record;
    _md5 text;
begin
    for _f in
        select * from (values
            ('fv_private.bulletin_json(uuid)', 'f492a76455683d0effbca538cf10e21e'),
            ('public.list_bulletin_seen(uuid)', '7e8055f12c4300d0e16d7c884b103494'),
            ('student_submit.bulletin_react(text,uuid,uuid,text,text)', 'e86e2c4c9454186390ad1fe9a845d8c1')
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 and pg_get_functiondef(to_regprocedure(_f.fn)) not like '%2026121902%' then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
end $$;

-- == 1. The words ==
alter table public.bulletin_reaction drop constraint if exists bulletin_reaction_word_check;
update public.bulletin_reaction set word = 'thumbs_up' where word in ('got_it', 'done');
alter table public.bulletin_reaction add constraint bulletin_reaction_word_check
    check (word in ('heart', 'thumbs_up', 'thumbs_down', 'haha', 'emphasize', 'question'));

-- == 2. A student's reaction ==
CREATE OR REPLACE FUNCTION student_submit.bulletin_react(p_session_token text, p_enrollment_id uuid, p_bulletin_id uuid, p_word text, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'student_submit', 'pg_temp'
AS $function$
declare
    _in jsonb := student_submit._session_class(p_session_token, p_enrollment_id);
    _no jsonb;
    -- 2026121902: Messages' six; got_it and done from a page not yet updated are kept as thumbs_up.
    _word text := case when p_word in ('got_it', 'done') then 'thumbs_up' else p_word end;
begin
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    if _word is not null and _word not in ('heart', 'thumbs_up', 'thumbs_down', 'haha', 'emphasize', 'question') then
        return jsonb_build_object('ok', false, 'error', 'bad_request');
    end if;
    if not student_submit._bulletin_visible(p_bulletin_id, p_enrollment_id) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if not (select b.reactions_on from public.bulletin b where b.id = p_bulletin_id) then
        return jsonb_build_object('ok', false, 'error', 'reactions_off');
    end if;
    _no := student_submit._write_limit((_in->>'card_id')::uuid, 'bulletin', 120);
    if _no is not null then
        return _no;
    end if;
    if _word is null then
        delete from public.bulletin_reaction where bulletin_id = p_bulletin_id and enrollment_id = p_enrollment_id;
    else
        insert into public.bulletin_reaction (bulletin_id, enrollment_id, word, updated_at)
        values (p_bulletin_id, p_enrollment_id, _word, now())
        on conflict (bulletin_id, enrollment_id) do update set word = excluded.word, updated_at = excluded.updated_at;
    end if;
    return jsonb_build_object('ok', true, 'reaction', _word);
end;
$function$;

-- == 3. A bulletin as the teacher's list reads it ==
CREATE OR REPLACE FUNCTION fv_private.bulletin_json(p_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with a as (select * from fv_private.bulletin_audience((select course_id from bulletin where id = p_id)) where state = 'can_see')
  select jsonb_build_object(
       'id', b.id, 'kind', b.kind, 'body', b.body, 'link_url', b.link_url, 'link_title', b.link_title,
       'pinned', fv_private.bulletin_pinned_now(b.pinned, b.pinned_until, c.timezone), 'pinned_until', b.pinned_until,
       -- 2026121714: no linked piece while it is in Recently Deleted
       'assessment_id', (select x.id from assessment x where x.id = b.assessment_id and x.deleted_at is null), 'reactions_on', b.reactions_on, 'visible', b.posted_at is not null,
       'posted_at', b.posted_at, 'shown_again_at', b.shown_again_at, 'edited_at', b.edited_at,
       'created_at', b.created_at, 'updated_at', b.updated_at, 'idempotency_key', b.idempotency_key,
       'files', coalesce((select jsonb_agg(jsonb_build_object(
              'id', f.id, 'kind', f.kind, 'title', f.title, 'page_count', f.page_count, 'bytes', f.bytes,
              'status', f.status, 'position', f.position, 'created_at', f.created_at,
              'paths', (select jsonb_agg(fv_private.bulletin_file_path(f.course_id, f.id, n) order by n) from generate_series(1, f.page_count) n))
             || case when f.status = 'uploading' then jsonb_build_object('finish_by', f.created_at + interval '2 hours') else '{}'::jsonb end
             order by f.position, f.id)
          from bulletin_file f where f.bulletin_id = b.id), '[]'::jsonb),
       'seen', (select count(*) from bulletin_seen s join a on a.enrollment_id = s.enrollment_id where s.bulletin_id = b.id),
       'can_see', (select count(*) from a),
       -- 2026121902: Messages' six; got_it and done for a page not yet updated.
       'reactions', (select jsonb_build_object(
                           'heart', count(*) filter (where r.word = 'heart'),
                           'thumbs_up', count(*) filter (where r.word = 'thumbs_up'),
                           'thumbs_down', count(*) filter (where r.word = 'thumbs_down'),
                           'haha', count(*) filter (where r.word = 'haha'),
                           'emphasize', count(*) filter (where r.word = 'emphasize'),
                           'question', count(*) filter (where r.word = 'question'),
                           'got_it', count(*) filter (where r.word = 'thumbs_up'),
                           'done', 0)
               from bulletin_reaction r join a on a.enrollment_id = r.enrollment_id where r.bulletin_id = b.id))
   from bulletin b join course c on c.id = b.course_id
  where b.id = p_id;
$function$;

-- == 4. Who has seen it, and who gave each reaction ==
CREATE OR REPLACE FUNCTION public.list_bulletin_seen(p_bulletin_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  _course uuid;
begin
  if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
  select b.course_id into _course from bulletin b where b.id = p_bulletin_id and fv_owns_course(b.course_id);
  if _course is null then
    raise exception 'bulletin not found' using errcode = 'P0002';
  end if;
  return (
    with a as (select x.enrollment_id id, x.roster_position, r.word,
             case when x.state <> 'can_see' then x.state when s.enrollment_id is null then 'not_seen' else 'seen' end k
          from fv_private.bulletin_audience(_course) x
          left join bulletin_seen s on s.bulletin_id = p_bulletin_id and s.enrollment_id = x.enrollment_id
          left join bulletin_reaction r on r.bulletin_id = p_bulletin_id and r.enrollment_id = x.enrollment_id)
    -- 2026121902: Messages' six; got_it (as thumbs_up) and done for a page not yet updated.
    select jsonb_build_object('bulletin_id', p_bulletin_id, 'reactions',
             (select jsonb_object_agg(g, coalesce((select jsonb_agg(id order by roster_position, id) from a
                                                    where word = case g when 'got_it' then 'thumbs_up' else g end
                                                      and k like '%seen'), '[]'))
                from unnest(array['heart', 'thumbs_up', 'thumbs_down', 'haha', 'emphasize', 'question', 'got_it', 'done']) g))
        || (select jsonb_object_agg(g, coalesce((select jsonb_agg(id order by roster_position, id) from a where k = g), '[]'))
              from unnest(array['not_seen', 'seen', 'paused', 'no_card']) g));
end;
$function$;

commit;
