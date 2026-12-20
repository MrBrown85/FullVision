-- Undo of ../2026121902_bulletin_emoji_reactions.sql. Safe without the file and safe twice.
-- Deploy the student-submit edge function and the website from before the file first: a page that sends an emoji is
-- refused once this has run.
-- The fast stop, with nothing else changed, is to turn Let Students React off on a bulletin.
-- The full removal, below. The three functions go back as 2026111803, 2026121714 and 2026111801 left them. A thumbs up
-- goes back to Got It (the file did not keep which were Done). A heart, thumbs down, ha ha or exclamation marks has no
-- old word, so those rows are DELETED; a question mark stays a question.
begin;
set local lock_timeout = '5s';
do $guard$
declare
    _f record;
    _md5 text;
begin
    for _f in
        select * from (values
            ('fv_private.bulletin_json(uuid)', 'f492a76455683d0effbca538cf10e21e'),
            ('public.list_bulletin_seen(uuid)', '7e8055f12c4300d0e16d7c884b103494'),
            ('student_submit.bulletin_react(text,uuid,uuid,text,text)', 'e86e2c4c9454186390ad1fe9a845d8c1')
        ) as v(fn, old_md5)
    loop
        _md5 := md5(pg_get_functiondef(to_regprocedure(_f.fn)));
        if _md5 is distinct from _f.old_md5 and pg_get_functiondef(to_regprocedure(_f.fn)) not like '%2026121902%' then
            raise exception '% is neither as the file left it nor as it was before it. Nothing was changed.', _f.fn;
        end if;
    end loop;
end
$guard$;

alter table public.bulletin_reaction drop constraint if exists bulletin_reaction_word_check;
delete from public.bulletin_reaction where word in ('heart', 'thumbs_down', 'haha', 'emphasize');
update public.bulletin_reaction set word = 'got_it' where word = 'thumbs_up';
alter table public.bulletin_reaction add constraint bulletin_reaction_word_check
    check (word in ('got_it', 'done', 'question'));

create or replace function student_submit.bulletin_react(p_session_token text, p_enrollment_id uuid, p_bulletin_id uuid, p_word text, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
declare
    _in jsonb := student_submit._session_class(p_session_token, p_enrollment_id);
    _no jsonb;
begin
    if _in ? 'error' then
        return jsonb_build_object('ok', false, 'error', _in->>'error');
    end if;
    if p_word is not null and p_word not in ('got_it', 'done', 'question') then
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
    if p_word is null then
        delete from public.bulletin_reaction where bulletin_id = p_bulletin_id and enrollment_id = p_enrollment_id;
    else
        insert into public.bulletin_reaction (bulletin_id, enrollment_id, word, updated_at)
        values (p_bulletin_id, p_enrollment_id, p_word, now())
        on conflict (bulletin_id, enrollment_id) do update set word = excluded.word, updated_at = excluded.updated_at;
    end if;
    return jsonb_build_object('ok', true, 'reaction', p_word);
end;
$function$;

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
       'reactions', (select jsonb_build_object('got_it', count(*) filter (where r.word = 'got_it'),
                           'done', count(*) filter (where r.word = 'done'),
                           'question', count(*) filter (where r.word = 'question'))
               from bulletin_reaction r join a on a.enrollment_id = r.enrollment_id where r.bulletin_id = b.id))
   from bulletin b join course c on c.id = b.course_id
  where b.id = p_id;
$function$;

create or replace function public.list_bulletin_seen(p_bulletin_id uuid)
 returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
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
    select jsonb_build_object('bulletin_id', p_bulletin_id, 'reactions',
             (select jsonb_object_agg(g, coalesce((select jsonb_agg(id order by roster_position, id) from a where word = g and k like '%seen'), '[]'))
                from unnest(array['got_it', 'done', 'question']) g))
        || (select jsonb_object_agg(g, coalesce((select jsonb_agg(id order by roster_position, id) from a where k = g), '[]'))
              from unnest(array['not_seen', 'seen', 'paused', 'no_card']) g));
end;
$function$;

commit;
