-- Undo for 2026120103_teams.sql. Puts the database back as it was before the file.
--
-- It refuses, with nothing changed, while a group students made stands (asking or OK'd): those students' groups are
-- on their pieces' groups, and the piece would keep them with nothing to say students made them. The teacher can
-- answer No or use Change Groups first. Groups that ended, were refused or changed are history only and go.
-- The two settings (assessment.self_groups, self_group_max) are dropped only when 2026120101_audio.sql is not
-- applied (it uses them too): its table public.recording_part marks it. Safe to run twice.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $refuse$
declare
    _n bigint := 0;
begin
    if to_regclass('public.assessment_team') is not null then
        execute 'select count(*) from public.assessment_team where state in (''asking'', ''ok'')' into _n;
    end if;
    if _n > 0 then
        raise exception 'Groups students made still stand (% of them). Nothing was changed.', _n;
    end if;
end
$refuse$;

drop trigger if exists assessment_team_guard on public.assessment;
drop function if exists public.list_team_requests(uuid), public.answer_team_request(uuid, text, uuid),
    public.change_groups(uuid, jsonb, uuid);
drop function if exists student_submit.team(text, uuid, uuid, text), student_submit.team_start(text, uuid, uuid, text),
    student_submit.team_join(text, uuid, uuid, text, text), student_submit.team_leave(text, uuid, uuid, text),
    student_submit.team_remove(text, uuid, uuid, uuid, text), student_submit.team_again(text, uuid, uuid, text);
drop function if exists student_submit._team_begin(text, uuid, uuid, text, text, boolean),
    student_submit._team_answer(uuid, uuid, text, text, uuid), student_submit._team_refuse(text, text, text, uuid),
    student_submit._team_why_not(jsonb, uuid, uuid), student_submit._team_new(uuid, uuid, uuid, boolean),
    student_submit._team_out(uuid, uuid, text, uuid), student_submit._team_state(uuid, uuid, jsonb),
    student_submit._team_last(uuid, uuid), student_submit._team_piece(uuid, uuid),
    student_submit._team_teacher_group(uuid, uuid), student_submit._team_members(uuid, text), student_submit._team_name(uuid);
drop function if exists public._team_plan(jsonb, jsonb, text[]), public._team_index(jsonb, text, int),
    public._team_mates(jsonb, text), public._team_graded(uuid, uuid), public._team_guard(), public._team_sync(uuid),
    public._team_without(jsonb, text[]), public._team_lists(text, jsonb), public._team_same(jsonb, jsonb),
    public._team_ids(jsonb);
drop table if exists student_submit.team_try;
drop table if exists public.assessment_team_member;
drop table if exists public.assessment_team;

do $settings$
begin
    if to_regclass('public.recording_part') is null then
        alter table public.assessment drop constraint if exists assessment_self_group_max_check;
        alter table public.assessment drop constraint if exists assessment_self_groups_check;
        alter table public.assessment drop column if exists self_group_max;
        alter table public.assessment drop column if exists self_groups;
    end if;
end
$settings$;

commit;
