-- 2026120103_teams.sql: groups students make themselves with a code (Work Together), and the teacher's OK.
-- NOT APPLIED. Waits for Colin's OK (CLAUDE.md rule 1).
--
-- == Why ==
-- Colin, Nov 30 2026 (the Audio Submissions Board, artboards 58-60 and 68-73; docs/plans/audio-submissions-plan.md,
-- "Colin's rulings" and "The database"): "Students can group after an assignment is made (teacher: Change Groups;
-- students: a 4-letter code)." "Work Together works on any assignment that takes work when the teacher allows it,
-- with the teacher's OK. Not on quizzes." Call 6: "Say No to a student-made group dissolves it; each student keeps
-- what they added themselves."
--
-- == What it adds ==
--   1. Two settings on a piece, assessment.self_groups ('no' | 'yes' | 'ok', default 'no': Can Students Make Their
--      Own Groups? No, Yes, Yes With My OK) and assessment.self_group_max (null: Any Number; else 2 to 99). Added
--      only where absent, with exactly the definitions 2026120101_audio.sql gives them, so the two files can be
--      applied in either order. Every existing piece reads 'no': nothing changes for any class.
--   2. public.assessment_team: one group students made on a piece (its 4-letter code, its state asking | ok | no |
--      changed | ended, who started it, when it asked and was answered, and `synced`, the member list last written
--      to the piece's groups). public.assessment_team_member: who is or was in it, when they joined, and when and
--      why they left (left, removed, no, changed, ended), and who removed them. One standing group per student per
--      piece (a unique index). Row security on, no policy, no grant: only the functions below read or write them.
--      student_submit.team_try: one row per join try, for the limit of ten an hour per card.
--   3. The student's six, for the student-submit edge function only (service_role, and fv_student_submit):
--        student_submit.team(session, enrollment, assessment, ip)              the student's group on the piece
--        student_submit.team_start(session, enrollment, assessment, ip)        a new group, with a new code
--        student_submit.team_join(session, enrollment, assessment, code, ip)   join with a code
--        student_submit.team_leave(session, enrollment, assessment, ip)        leave
--        student_submit.team_remove(session, enrollment, assessment, member, ip)   take someone else out
--      There is no Same Group as Last Time (Colin, Dec 1: "There shouldn't be a same group as last time option for
--      students"): a student is in a group only by starting it or typing its code, never put in one by another.
--      Each answers { ok: true, team } or { ok: false, error } (signed_out, not_found, not_allowed, closed,
--      wrong_code, full, too_many_tries, already_in_group, already_sent, not_in_group, graded, card_locked, ...).
--   4. The teacher's three (authenticated, the class's teacher only; idempotent through p_idempotency_key):
--        public.list_team_requests(course)                      the groups students made that stand, by piece
--        public.answer_team_request(team, 'ok' | 'no', asked_at, key)   OK or Say No to the group as the teacher saw it
--        public.change_groups(assessment, groups, key)          Change Groups' save
--   5. A trigger on assessment (assessment_team_guard): a save of the piece's groups from a device that has not
--      heard of a group students made puts that group back; a teacher who sets the piece to Individual, or moves
--      one of its students into another group, makes it the teacher's (state changed).
--
-- == How a group works ==
-- A group of two or more is one of the piece's own groups (collab_config, as the teacher's Pairs and Groups are)
-- from the moment it has two members, OK'd or not, so student_submit._group_members, the teacher's grading units
-- and the grader read it unchanged; the piece is then sent One per Group (group_work 'group'). An Individual piece
-- becomes Groups; a Pairs piece becomes Groups with its pairs kept as groups. With 'yes' a group is OK at once;
-- with 'ok' it asks, and works while it asks; someone new joining a group the teacher OK'd asks again. Say No
-- takes the group off the piece: each student keeps what they added (their own submissions; nothing is copied or
-- deleted). Codes use the twenty letters B C D F G H J K M N P Q R S T V W X Y Z (no vowels, no I, O or L), are
-- unique on their piece, work only for a student of the piece's class, on that piece, while the piece is listed
-- and open for work and the group stands. A student in a group the teacher made cannot start or join one.
--
-- == What it changes that exists ==
-- No function is patched. assessment gains the two columns (where absent) and the trigger. The guard checks every
-- existing function the new ones call against the md5 live has (migrations/baseline/function-md5.txt).
--
-- == What it does to existing rows ==
-- Nothing. Existing pieces read self_groups 'no'; the new tables start empty. The trigger acts only on a piece
-- that has a group students made, and there is none until the edge function and app that use this are released.
--
-- == What applying it accepts ==
-- Nothing changes for anyone until (a) a teacher's piece is set to Yes or Yes, With My OK (set_assessment_student_work
-- learns the two settings in 2026120101_audio.sql), and (b) the edge function's team routes and the app are
-- deployed and released with the workTogether build flag on. After that a student of the class who has the code can
-- see the first and last names of the others in that group, and only those (artboards 59 and 70).
--
-- == What it depends on ==
-- The functions it calls, as live has them (the guard checks their md5s). Not on 2026120101_audio.sql. It does not
-- depend on collation, locale, time zone, search path or the applying role: each function pins its own search path,
-- codes are compared byte for byte against a list of letters (no range), ids are compared as lowercase text, the
-- class's day is the class's own time zone (student_submit._work_window), grants are set explicitly, and the file
-- has no backslash and no non-ASCII character.
--
-- == Locks ==
-- assessment for a moment while the columns, constraints and trigger are added (no rewrite: the defaults are
-- constants); it gives up after five seconds with nothing applied if a long transaction holds it: run it again.
-- One transaction. At run time every write locks the piece's row (FOR NO KEY UPDATE, so an insert into a table with a
-- foreign key to it, such as writing_draft, is never held up) and then the class (_grade_return_lock_first), the
-- order save_collab and update_assessment take them in (the row, then its trigger's sync cursor), so two students
-- joining the last place, a join and the teacher's answer or save of the groups, take turns and never deadlock.
--
-- == How to apply ==
-- Only on Colin's OK. Tested on a throwaway PostgreSQL 17, ICU en-US and C (local-test/README.md, "Teams").
--   0. local-test/teams-live-fingerprints.sql, read-only. Expected: no rows.
--   1. This whole file as one migration named teams.
--   2. local-test/teams-live-postcheck.sql. Every row ok.
--   3. docs/schema.generated.sql and migrations/baseline/ refreshed from live, then types/database.d.ts.
-- Fast stop: drop trigger assessment_team_guard on public.assessment (saves of groups behave exactly as before).
-- Undo: local-test/teams-undo.sql (refuses while a group students made stands; then drops what this file made,
-- keeping the two columns if 2026120101_audio.sql is applied).
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f   record;
    _md5 text;
    _me  oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if (select relowner from pg_class where oid = to_regclass('public.assessment')) is distinct from _me
       or not has_schema_privilege('student_submit', 'create') then
        raise exception 'Run this as the owner of public.assessment (% is not). Nothing was changed.', current_user;
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relied
            ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
            ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('student_submit._send_session(text,uuid)', 'c39242f54850eeeada19945ac8123644'),
            ('student_submit._work_window(uuid)', '904f6388c7f2b65bfb9f093f343100e4'),
            ('student_submit._grading_started(uuid,uuid)', '059a3ce924808dc33421cee5912b0066')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '% is not the definition this migration was tested against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- The two columns: absent, or exactly as this file (and 2026120101_audio.sql) makes them.
    if exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'assessment' and column_name = 'self_groups'
                  and (data_type <> 'text' or is_nullable <> 'NO' or column_default is distinct from '''no''::text'))
       or exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'assessment' and column_name = 'self_group_max'
                  and (data_type <> 'integer' or is_nullable <> 'YES' or column_default is not null)) then
        raise exception 'assessment.self_groups or self_group_max is there and is not as this file makes it. Nothing was changed.';
    end if;
    if to_regclass('public.assessment_team') is not null or to_regclass('public.assessment_team_member') is not null
       or to_regclass('student_submit.team_try') is not null then
        raise exception 'the teams tables are already there (applied before?). Nothing was changed.';
    end if;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where (n.nspname = 'student_submit' and (left(p.proname, 4) = 'team' or left(p.proname, 5) = '_team'))
                   or (n.nspname = 'public' and p.proname in ('list_team_requests', 'answer_team_request', 'change_groups'))
                   or (n.nspname = 'public' and left(p.proname, 5) = '_team')) then
        raise exception 'a function with one of this file''s names is already there. Nothing was changed.';
    end if;
end
$guard$;

-- == 1. The piece's two settings (the same definitions as 2026120101_audio.sql; whichever runs first adds them) ==
alter table public.assessment add column if not exists self_groups text not null default 'no';
alter table public.assessment add column if not exists self_group_max integer;
do $settings$
begin
    if not exists (select 1 from pg_constraint where conrelid = 'public.assessment'::regclass and conname = 'assessment_self_groups_check') then
        alter table public.assessment add constraint assessment_self_groups_check check (self_groups in ('no', 'yes', 'ok'));
    end if;
    if not exists (select 1 from pg_constraint where conrelid = 'public.assessment'::regclass and conname = 'assessment_self_group_max_check') then
        alter table public.assessment add constraint assessment_self_group_max_check
            check (self_group_max is null or self_group_max between 2 and 99);
    end if;
end
$settings$;

-- == 2. The tables ==
create table public.assessment_team (
    id            uuid not null default gen_random_uuid(),
    assessment_id uuid not null,
    course_id     uuid not null,
    code          text not null,
    state         text not null,
    started_by    uuid not null,
    created_at    timestamptz not null default now(),
    asked_at      timestamptz not null default now(),
    answered_at   timestamptz,
    synced        jsonb,
    constraint assessment_team_pkey primary key (id),
    constraint assessment_team_id_piece_key unique (id, assessment_id),
    constraint assessment_team_code_key unique (assessment_id, code),
    constraint assessment_team_piece_fkey foreign key (assessment_id, course_id)
        references public.assessment (id, course_id) on delete cascade,
    constraint assessment_team_started_by_fkey foreign key (started_by, course_id)
        references public.enrollment (id, course_id) on delete cascade,
    constraint assessment_team_code_check check (
        length(code) = 4 and translate(code, 'BCDFGHJKMNPQRSTVWXYZ', '') = ''),
    constraint assessment_team_state_check check (state in ('asking', 'ok', 'no', 'changed', 'ended')),
    constraint assessment_team_synced_check check (synced is null or jsonb_typeof(synced) = 'array')
);
create index assessment_team_course_idx on public.assessment_team (course_id, state);
create index assessment_team_started_by_idx on public.assessment_team (started_by);
comment on table public.assessment_team is
    'A group students made on a piece with a code (2026120103_teams.sql). synced: the member list last written to the piece''s groups.';

create table public.assessment_team_member (
    id            bigint generated always as identity,
    team_id       uuid not null,
    assessment_id uuid not null,
    course_id     uuid not null,
    enrollment_id uuid not null,
    joined_at     timestamptz not null default now(),
    left_at       timestamptz,
    left_why      text,
    removed_by    uuid,
    constraint assessment_team_member_pkey primary key (id),
    constraint assessment_team_member_team_fkey foreign key (team_id, assessment_id)
        references public.assessment_team (id, assessment_id) on delete cascade,
    constraint assessment_team_member_enrollment_fkey foreign key (enrollment_id, course_id)
        references public.enrollment (id, course_id) on delete cascade,
    constraint assessment_team_member_removed_by_fkey foreign key (removed_by)
        references public.enrollment (id) on delete set null,
    constraint assessment_team_member_left_check check (
        (left_at is null) = (left_why is null)
        and (left_why is null or left_why in ('left', 'removed', 'no', 'changed', 'ended'))
        and (removed_by is null or left_why = 'removed'))
);
create unique index assessment_team_member_one_group on public.assessment_team_member (assessment_id, enrollment_id)
    where left_at is null;
create index assessment_team_member_team_idx on public.assessment_team_member (team_id);
create index assessment_team_member_enrollment_idx on public.assessment_team_member (enrollment_id, joined_at);
create index assessment_team_member_removed_by_idx on public.assessment_team_member (removed_by) where removed_by is not null;
comment on table public.assessment_team_member is
    'Who is or was in a group students made (2026120103_teams.sql); left_at null: in it now.';

create table student_submit.team_try (
    id      bigint generated always as identity,
    card_id uuid not null,
    at      timestamptz not null default now(),
    constraint team_try_pkey primary key (id),
    constraint team_try_card_fkey foreign key (card_id) references public.student_card (id) on delete cascade
);
create index team_try_card_at on student_submit.team_try (card_id, at);

alter table public.assessment_team enable row level security;
alter table public.assessment_team_member enable row level security;
alter table student_submit.team_try enable row level security;
revoke all on table public.assessment_team, public.assessment_team_member, student_submit.team_try
    from public, anon, authenticated, service_role;

-- == 3. Lists of ids (the piece's groups are jsonb arrays of arrays of enrollment ids as text) ==
create or replace function public._team_ids(p_list jsonb)
 returns text[]
 language sql
 immutable
 set search_path to 'public', 'pg_temp'
as $function$
    -- One group's ids, lowercased, each once, in order; nothing that is not a string.
    select coalesce(array_agg(x.id order by x.first), '{}'::text[])
      from (select lower(m.v #>> '{}') as id, min(m.o) as first
              from jsonb_array_elements(case when jsonb_typeof(p_list) = 'array' then p_list else '[]'::jsonb end)
                   with ordinality m(v, o)
             where jsonb_typeof(m.v) = 'string'
             group by lower(m.v #>> '{}')) x;
$function$;

create or replace function public._team_same(p_a jsonb, p_b jsonb)
 returns boolean
 language sql
 immutable
 set search_path to 'public', 'pg_temp'
as $function$
    -- The same students, in any order.
    select _team_ids(p_a) <@ _team_ids(p_b) and _team_ids(p_b) <@ _team_ids(p_a)
       and cardinality(_team_ids(p_a)) = cardinality(_team_ids(p_b));
$function$;

create or replace function public._team_lists(p_mode text, p_config jsonb)
 returns jsonb
 language sql
 immutable
 set search_path to 'public', 'pg_temp'
as $function$
    -- The piece's groups as _group_members reads them: pairs on a Pairs piece, groups on a Groups piece.
    select case when p_mode in ('pairs', 'groups')
                 and jsonb_typeof(p_config -> (case p_mode when 'pairs' then 'pairs' else 'groups' end)) = 'array'
                then p_config -> (case p_mode when 'pairs' then 'pairs' else 'groups' end)
                else '[]'::jsonb end;
$function$;

create or replace function public._team_without(p_lists jsonb, p_ids text[])
 returns jsonb
 language sql
 immutable
 set search_path to 'public', 'pg_temp'
as $function$
    -- Every group with those students taken out; a group left empty goes.
    select coalesce(jsonb_agg(g.kept order by g.o), '[]'::jsonb)
      from (select l.o, to_jsonb(array(select x from unnest(_team_ids(l.v)) with ordinality u(x, k)
                                          where not (x = any (p_ids)) order by u.k)) as kept
              from jsonb_array_elements(p_lists) with ordinality l(v, o)
             where jsonb_typeof(l.v) = 'array') g
     where jsonb_array_length(g.kept) > 0;
$function$;

-- == 4. The piece's groups follow its teams ==
create or replace function public._team_sync(p_assessment_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
-- Writes the piece's standing groups of two or more into its collab_config. A group a team last wrote (synced) is
-- replaced where it stands, so the teacher's "Group 3" stays Group 3; a new one goes at the end; every other group is
-- left as it is, less any student now in a team. Called under the class's lock, the piece's row locked first.
declare
    _a     assessment%rowtype;
    _lists jsonb;
    _out   jsonb := '[]'::jsonb;
    _l     record;
    _now   jsonb;
    _n     jsonb;
    _m     jsonb;
    _ids   text[];
    _done  uuid[] := '{}';
    _added boolean := false;
    _mode  text;
    _conf  jsonb;
begin
    select * into _a from assessment where id = p_assessment_id for no key update;
    if _a.id is null then return; end if;
    _lists := _team_lists(_a.collab_mode, _a.collab_config);
    -- Each team that stands or last wrote a group: its students now (an empty list when it no longer stands or has
    -- fewer than two), what it last wrote, and when it was made.
    select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'synced', t.synced, 'members',
               case when t.state in ('asking', 'ok') and jsonb_array_length(x.m) >= 2 then x.m else '[]'::jsonb end)
               order by t.created_at, t.id), '[]'::jsonb)
      into _now
      from assessment_team t
     cross join lateral (select coalesce(jsonb_agg(m.enrollment_id::text order by m.joined_at, m.id), '[]'::jsonb) as m
                           from assessment_team_member m join enrollment e on e.id = m.enrollment_id
                          where m.team_id = t.id and m.left_at is null and e.withdrawn_at is null) x
     where t.assessment_id = _a.id and (t.state in ('asking', 'ok') or t.synced is not null);
    _ids := array(select x from jsonb_array_elements(_now) n, unnest(_team_ids(n->'members')) x);
    for _l in select l.v from jsonb_array_elements(_lists) with ordinality l(v, o) order by l.o loop
        select n.v into _n from jsonb_array_elements(_now) n(v)
         where n.v->'synced' <> 'null'::jsonb and not ((n.v->>'id')::uuid = any (_done))
           and _team_same(n.v->'synced', _l.v) limit 1;
        if _n is not null then
            _done := _done || (_n->>'id')::uuid;
            if jsonb_array_length(_n->'members') >= 2 then
                _out := _out || jsonb_build_array(_n->'members'); _added := true;
            end if;
        else
            _m := to_jsonb(array(select x from unnest(_team_ids(_l.v)) with ordinality u(x, k)
                                  where not (x = any (_ids)) order by u.k));
            if jsonb_array_length(_m) > 0 then _out := _out || jsonb_build_array(_m); end if;
        end if;
        _n := null;
    end loop;
    for _n in select n.v from jsonb_array_elements(_now) with ordinality n(v, o)
               where not ((n.v->>'id')::uuid = any (_done)) and jsonb_array_length(n.v->'members') >= 2 order by n.o loop
        _out := _out || jsonb_build_array(_n->'members');
        _added := true;
    end loop;
    update assessment_team t
       set synced = case when jsonb_array_length(n.v->'members') >= 2 then n.v->'members' end
      from jsonb_array_elements(_now) n(v)
     where t.id = (n.v->>'id')::uuid
       and t.synced is distinct from case when jsonb_array_length(n.v->'members') >= 2 then n.v->'members' end;
    _lists := _out;
    if _added then
        _mode := 'groups';
        _conf := (coalesce(_a.collab_config, '{}'::jsonb) - 'pairs') || jsonb_build_object('groups', _lists);
    elsif _a.collab_mode = 'none' then
        return;
    else
        _mode := _a.collab_mode;
        _conf := coalesce(_a.collab_config, '{}'::jsonb)
                 || jsonb_build_object(case _a.collab_mode when 'pairs' then 'pairs' else 'groups' end, _lists);
    end if;
    if _mode is distinct from _a.collab_mode or _conf is distinct from _a.collab_config
       or (_added and _a.group_work <> 'group') then
        perform set_config('fv.team_sync', 'on', true);
        update assessment
           set collab_mode = _mode, collab_config = _conf,
               group_work = case when _added then 'group' else group_work end,
               updated_at = now()
         where id = _a.id;
        perform set_config('fv.team_sync', '', true);
    end if;
end;
$function$;

create or replace function public._team_guard()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
-- Before a save of a piece's groups (save_collab, or any update of collab_mode or collab_config): a group students
-- made that the save leaves out, and none of whose students it puts elsewhere, was left out by a device that had not
-- heard of it, and goes back. One the teacher set to Individual, or whose student the save puts in another group,
-- is the teacher's now (state changed; its code stops). _team_sync's own writes pass through.
declare
    _t      record;
    _lists  jsonb;
    _key    text;
begin
    if current_setting('fv.team_sync', true) = 'on' then return new; end if;
    if not exists (select 1 from assessment_team t where t.assessment_id = new.id and t.synced is not null
                    and t.state in ('asking', 'ok')) then
        return new;
    end if;
    _lists := _team_lists(new.collab_mode, new.collab_config);
    for _t in select t.id, t.synced from assessment_team t
               where t.assessment_id = new.id and t.synced is not null and t.state in ('asking', 'ok')
               order by t.created_at, t.id loop
        if exists (select 1 from jsonb_array_elements(_lists) l where _team_same(l, _t.synced)) then
            continue;
        end if;
        if new.collab_mode <> 'none'
           and not exists (select 1 from jsonb_array_elements(_lists) l, unnest(_team_ids(l)) x
                            where x = any (_team_ids(_t.synced))) then
            _lists := _lists || jsonb_build_array(_t.synced);
        else
            update assessment_team set state = 'changed', synced = null, answered_at = coalesce(answered_at, now())
             where id = _t.id;
            update assessment_team_member set left_at = now(), left_why = 'changed'
             where team_id = _t.id and left_at is null;
        end if;
    end loop;
    if new.collab_mode <> 'none' then
        _key := case new.collab_mode when 'pairs' then 'pairs' else 'groups' end;
        new.collab_config := coalesce(new.collab_config, '{}'::jsonb) || jsonb_build_object(_key, _lists);
    end if;
    return new;
end;
$function$;

create trigger assessment_team_guard before update of collab_mode, collab_config on public.assessment
    for each row execute function public._team_guard();

-- == 5. Reading a student's group ==
create or replace function student_submit._team_name(p_enrollment_id uuid)
 returns text
 language sql
 stable
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    select btrim(coalesce(nullif(btrim(s.preferred_name), ''), s.first_name) || ' ' || coalesce(s.last_name, ''))
      from enrollment e join student s on s.id = e.student_id where e.id = p_enrollment_id;
$function$;

create or replace function student_submit._team_members(p_team_id uuid, p_why text)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- A team's members in the order they joined: those in it now (p_why null), or those who left it for p_why.
    select coalesce(jsonb_agg(jsonb_build_object('id', m.enrollment_id, 'name', _team_name(m.enrollment_id),
                                                 'joined_at', m.joined_at, 'started_it', m.enrollment_id = t.started_by)
                              order by m.joined_at, m.id), '[]'::jsonb)
      from assessment_team_member m
      join assessment_team t on t.id = m.team_id
      join enrollment e on e.id = m.enrollment_id
     where m.team_id = p_team_id and e.withdrawn_at is null
       and (case when p_why is null then m.left_at is null else m.left_why = p_why end);
$function$;

create or replace function student_submit._team_teacher_group(p_assessment_id uuid, p_enrollment_id uuid)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- The group the teacher made that the student is in on the piece (not one students made), or null.
    select l.v
      from assessment a
     cross join lateral jsonb_array_elements(_team_lists(a.collab_mode, a.collab_config)) l(v)
     where a.id = p_assessment_id and jsonb_typeof(l.v) = 'array'
       and p_enrollment_id::text = any (_team_ids(l.v))
       and not exists (select 1 from assessment_team t
                        where t.assessment_id = a.id and t.synced is not null and _team_same(t.synced, l.v))
     limit 1;
$function$;

create or replace function student_submit._team_piece(p_course_id uuid, p_assessment_id uuid)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- The piece as Work Together sees it, for a student of p_course_id: null when it is not one of the class's
    -- listed pieces; else { allowed, open, needs_ok, max }. Allowed: Yes or Yes With My OK, a piece that takes
    -- work, not DIBELS, not a quiz. Open: listed and taking work today (Student Work's window).
    select jsonb_build_object(
               'allowed', a.self_groups in ('yes', 'ok') and a.students_send <> 'nothing' and a.score_mode <> 'dibels'
                          and not exists (select 1 from quiz z where z.assessment_id = a.id),
               'open', coalesce((w.w->>'open')::boolean, false),
               'needs_ok', a.self_groups = 'ok',
               'max', a.self_group_max,
               'title', a.title)
      from assessment a
     cross join lateral (select student_submit._work_window(a.id) as w) w
     where a.id = p_assessment_id and a.course_id = p_course_id and coalesce((w.w->>'listed')::boolean, false);
$function$;

create or replace function student_submit._team_sent(p_enrollment_id uuid, p_assessment_id uuid)
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- The student has work handed in on the piece. They cannot start or join a group until they Unsend it: a group's
    -- members see the group's work, and work sent alone was sent for the teacher only.
    select exists (select 1 from submission s
                    where s.enrollment_id = p_enrollment_id and s.assessment_id = p_assessment_id and s.state = 'sent');
$function$;

create or replace function student_submit._team_state(p_enrollment_id uuid, p_assessment_id uuid, p_piece jsonb)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- What TeamData.get answers (s/team-data.js), in the database's names.
declare
    _t     assessment_team%rowtype;
    _no    assessment_team%rowtype;
    _tg    jsonb;
    _state text := 'none';
    _code  text;
    _mem   jsonb := '[]'::jsonb;
begin
    select t.* into _t from assessment_team_member m join assessment_team t on t.id = m.team_id
     where m.assessment_id = p_assessment_id and m.enrollment_id = p_enrollment_id and m.left_at is null;
    if _t.id is not null then
        _state := _t.state; _code := _t.code; _mem := _team_members(_t.id, null);
    else
        _tg := _team_teacher_group(p_assessment_id, p_enrollment_id);
        if _tg is not null then
            _state := 'ok';
            select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', _team_name(e.id), 'joined_at', null,
                                                         'started_it', false) order by x.k), '[]'::jsonb)
              into _mem
              from unnest(_team_ids(_tg)) with ordinality x(id, k)
              join enrollment e on e.id::text = x.id and e.withdrawn_at is null;
        else
            -- The newest group the student was in on this piece, if the teacher said No to it and none came after.
            select t.* into _no from assessment_team_member m join assessment_team t on t.id = m.team_id
             where m.assessment_id = p_assessment_id and m.enrollment_id = p_enrollment_id
             order by m.joined_at desc, m.id desc limit 1;
            if _no.state = 'no' then
                _state := 'no'; _mem := _team_members(_no.id, 'no');
            end if;
        end if;
    end if;
    return jsonb_build_object(
        'state', _state, 'code', _code, 'members', _mem,
        'can_start', _state in ('none', 'no') and coalesce((p_piece->>'allowed')::boolean, false)
                     and coalesce((p_piece->>'open')::boolean, false) and not _team_sent(p_enrollment_id, p_assessment_id),
        'needs_ok', coalesce((p_piece->>'needs_ok')::boolean, false),
        'max', p_piece->'max',
        'by_teacher', _tg is not null,
        'already_sent', _team_sent(p_enrollment_id, p_assessment_id));
end;
$function$;

-- == 6. The student's calls ==
create or replace function student_submit._team_begin(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid,
                                                     p_route text, p_ip_hash text, p_write boolean)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The session, the class and the piece, the same for each call: { error } or { card_id, course_id, piece }. A
-- write takes its locks before it reads the piece, so what it reads is what it changes. Nothing is
-- logged here (student_submit.attempt keeps card sign-ins only); the edge function logs each route's outcome.
declare
    _in    jsonb := _send_session(p_session_token, p_enrollment_id);
    _piece jsonb;
begin
    if _in ? 'error' then
        return jsonb_build_object('error', _in->>'error');
    end if;
    -- A write locks the piece's row first, then the class: the order save_collab and update_assessment take them in
    -- (the row, then the class's sync cursor from the row's trigger), so a join and a teacher's save of the piece
    -- wait for each other and never deadlock. Two joins wait here for each other too. FOR NO KEY UPDATE, not FOR
    -- UPDATE: it waits for those saves (their UPDATE takes the same mode) but not for the key-share lock a row
    -- inserted into writing_draft (a foreign key to assessment) takes, so an Unsend of writing, which holds the
    -- class and then writes the draft, never waits on a join that holds this row.
    if p_write then
        perform 1 from assessment a where a.id = p_assessment_id and a.course_id = (_in->>'course_id')::uuid for no key update;
        perform _grade_return_lock_first((_in->>'course_id')::uuid);
    end if;
    _piece := _team_piece((_in->>'course_id')::uuid, p_assessment_id);
    if _piece is null then
        return jsonb_build_object('error', 'not_found');
    end if;
    return _in || jsonb_build_object('piece', _piece);
end;
$function$;

create or replace function student_submit._team_answer(p_enrollment_id uuid, p_assessment_id uuid, p_route text,
                                                      p_ip_hash text, p_course_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
begin
    return jsonb_build_object('ok', true,
        'team', _team_state(p_enrollment_id, p_assessment_id, _team_piece(p_course_id, p_assessment_id)));
end;
$function$;

create or replace function student_submit._team_refuse(p_error text, p_route text, p_ip_hash text, p_course_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
begin
    return jsonb_build_object('ok', false, 'error', p_error);
end;
$function$;

create or replace function student_submit._team_why_not(p_in jsonb, p_enrollment_id uuid, p_assessment_id uuid)
 returns text
 language sql
 stable
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- Why the student cannot start or join a group on the piece now, or null.
    select case
        when not coalesce((p_in->'piece'->>'allowed')::boolean, false) then 'not_allowed'
        when not coalesce((p_in->'piece'->>'open')::boolean, false) then 'closed'
        when exists (select 1 from assessment_team_member m where m.assessment_id = p_assessment_id
                      and m.enrollment_id = p_enrollment_id and m.left_at is null) then 'already_in_group'
        when _team_teacher_group(p_assessment_id, p_enrollment_id) is not null then 'already_in_group'
        when _team_sent(p_enrollment_id, p_assessment_id) then 'already_sent'
    end;
$function$;

create or replace function student_submit._team_new(p_course_id uuid, p_assessment_id uuid, p_starter uuid, p_needs_ok boolean)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- A new team with a code no team on the piece has had, its starter in it.
declare
    _letters constant text := 'BCDFGHJKMNPQRSTVWXYZ';
    _code text;
    _id   uuid;
begin
    for _try in 1..200 loop
        _code := '';
        for _i in 1..4 loop
            _code := _code || substr(_letters, 1 + floor(random() * 20)::int, 1);
        end loop;
        exit when not exists (select 1 from assessment_team t where t.assessment_id = p_assessment_id and t.code = _code);
        _code := null;
    end loop;
    if _code is null then
        raise exception 'no code left on this piece' using errcode = '54000';
    end if;
    insert into assessment_team (assessment_id, course_id, code, state, started_by)
    values (p_assessment_id, p_course_id, _code, case when p_needs_ok then 'asking' else 'ok' end, p_starter)
    returning id into _id;
    insert into assessment_team_member (team_id, assessment_id, course_id, enrollment_id)
    values (_id, p_assessment_id, p_course_id, p_starter);
    return _id;
end;
$function$;

create or replace function student_submit.team(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- The student's group on a piece (TeamData.get). Reads only.
declare
    _in jsonb := _team_begin(p_session_token, p_enrollment_id, p_assessment_id, 'team', p_ip_hash, false);
begin
    if _in ? 'error' then return jsonb_build_object('ok', false, 'error', _in->>'error'); end if;
    return jsonb_build_object('ok', true, 'team', _team_state(p_enrollment_id, p_assessment_id, _in->'piece'));
end;
$function$;

create or replace function student_submit.team_start(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- A new group with a new code, the student its first member.
declare
    _in  jsonb := _team_begin(p_session_token, p_enrollment_id, p_assessment_id, 'team-start', p_ip_hash, true);
    _c   uuid;
    _why text;
begin
    if _in ? 'error' then return jsonb_build_object('ok', false, 'error', _in->>'error'); end if;
    _c := (_in->>'course_id')::uuid;
    _why := _team_why_not(_in, p_enrollment_id, p_assessment_id);
    if _why is not null then return _team_refuse(_why, 'team-start', p_ip_hash, _c); end if;
    perform _team_new(_c, p_assessment_id, p_enrollment_id, (_in->'piece'->>'needs_ok')::boolean);
    return _team_answer(p_enrollment_id, p_assessment_id, 'team-start', p_ip_hash, _c);
end;
$function$;

create or replace function student_submit.team_join(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid,
                                                   p_code text, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- Join a group with its code. Every try counts, right or wrong: ten an hour per card.
declare
    _in   jsonb := _team_begin(p_session_token, p_enrollment_id, p_assessment_id, 'team-join', p_ip_hash, true);
    _c    uuid;
    _card uuid;
    _why  text;
    _code text := upper(btrim(coalesce(p_code, '')));
    _t    assessment_team%rowtype;
    _n    int;
begin
    if _in ? 'error' then return jsonb_build_object('ok', false, 'error', _in->>'error'); end if;
    _c := (_in->>'course_id')::uuid;
    _card := (_in->>'card_id')::uuid;
    delete from team_try where at < now() - interval '1 day';
    if (select count(*) from team_try y where y.card_id = _card and y.at > now() - interval '1 hour') >= 10 then
        return _team_refuse('too_many_tries', 'team-join', p_ip_hash, _c);
    end if;
    insert into team_try (card_id) values (_card);
    _why := _team_why_not(_in, p_enrollment_id, p_assessment_id);
    if _why is not null then return _team_refuse(_why, 'team-join', p_ip_hash, _c); end if;
    select * into _t from assessment_team t
     where t.assessment_id = p_assessment_id and t.code = _code and t.state in ('asking', 'ok')
     for update;
    if _t.id is null then return _team_refuse('wrong_code', 'team-join', p_ip_hash, _c); end if;
    select count(*) into _n from assessment_team_member m join enrollment e on e.id = m.enrollment_id
     where m.team_id = _t.id and m.left_at is null and e.withdrawn_at is null;
    if (_in->'piece'->>'max') is not null and _n >= (_in->'piece'->>'max')::int then
        return _team_refuse('full', 'team-join', p_ip_hash, _c);
    end if;
    insert into assessment_team_member (team_id, assessment_id, course_id, enrollment_id)
    values (_t.id, p_assessment_id, _c, p_enrollment_id);
    -- Someone new in a group the teacher OK'd asks again.
    if _t.state = 'ok' and (_in->'piece'->>'needs_ok')::boolean then
        update assessment_team set state = 'asking', asked_at = now(), answered_at = null where id = _t.id;
    end if;
    perform _team_sync(p_assessment_id);
    return _team_answer(p_enrollment_id, p_assessment_id, 'team-join', p_ip_hash, _c);
end;
$function$;

create or replace function student_submit._team_out(p_team_id uuid, p_enrollment_id uuid, p_why text, p_by uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- One student out of a team; a team with no one left has ended.
begin
    update assessment_team_member set left_at = now(), left_why = p_why, removed_by = p_by
     where team_id = p_team_id and enrollment_id = p_enrollment_id and left_at is null;
    if not exists (select 1 from assessment_team_member m where m.team_id = p_team_id and m.left_at is null) then
        update assessment_team set state = 'ended' where id = p_team_id and state in ('asking', 'ok');
    end if;
end;
$function$;

create or replace function student_submit.team_leave(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- Leave the group. What the student added stays theirs.
declare
    _in jsonb := _team_begin(p_session_token, p_enrollment_id, p_assessment_id, 'team-leave', p_ip_hash, true);
    _c  uuid;
    _t  uuid;
begin
    if _in ? 'error' then return jsonb_build_object('ok', false, 'error', _in->>'error'); end if;
    _c := (_in->>'course_id')::uuid;
    select m.team_id into _t from assessment_team_member m
     where m.assessment_id = p_assessment_id and m.enrollment_id = p_enrollment_id and m.left_at is null;
    if _t is null then return _team_refuse('not_in_group', 'team-leave', p_ip_hash, _c); end if;
    -- Once the piece closes the groups stay as they are; a graded student stays where they were.
    if not coalesce((_in->'piece'->>'open')::boolean, false) then return _team_refuse('closed', 'team-leave', p_ip_hash, _c); end if;
    if public._team_graded(p_enrollment_id, p_assessment_id) then return _team_refuse('graded', 'team-leave', p_ip_hash, _c); end if;
    perform _team_out(_t, p_enrollment_id, 'left', null);
    perform _team_sync(p_assessment_id);
    return _team_answer(p_enrollment_id, p_assessment_id, 'team-leave', p_ip_hash, _c);
end;
$function$;

create or replace function student_submit.team_remove(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid,
                                                     p_member_id uuid, p_ip_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- Take someone else out of the group (joined by mistake). Kept: who did it, for the teacher.
declare
    _in jsonb := _team_begin(p_session_token, p_enrollment_id, p_assessment_id, 'team-remove', p_ip_hash, true);
    _c  uuid;
    _t  uuid;
begin
    if _in ? 'error' then return jsonb_build_object('ok', false, 'error', _in->>'error'); end if;
    _c := (_in->>'course_id')::uuid;
    select m.team_id into _t from assessment_team_member m
     where m.assessment_id = p_assessment_id and m.enrollment_id = p_enrollment_id and m.left_at is null;
    if _t is null or p_member_id is null or p_member_id = p_enrollment_id
       or not exists (select 1 from assessment_team_member m where m.team_id = _t and m.enrollment_id = p_member_id
                       and m.left_at is null) then
        return _team_refuse('not_in_group', 'team-remove', p_ip_hash, _c);
    end if;
    if not coalesce((_in->'piece'->>'open')::boolean, false) then return _team_refuse('closed', 'team-remove', p_ip_hash, _c); end if;
    if public._team_graded(p_member_id, p_assessment_id) then return _team_refuse('graded', 'team-remove', p_ip_hash, _c); end if;
    perform _team_out(_t, p_member_id, 'removed', p_enrollment_id);
    perform _team_sync(p_assessment_id);
    return _team_answer(p_enrollment_id, p_assessment_id, 'team-remove', p_ip_hash, _c);
end;
$function$;

-- == 7. The teacher's calls ==
create or replace function public.list_team_requests(p_course_id uuid)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
-- The groups students made that stand in a class (asking or OK'd), by piece: who is in each, who removed whom, and
-- what its members have handed in or started so far (pages; writing). The class's teacher only. Reads only.
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_course(p_course_id) then raise exception 'course not found' using errcode = 'P0002'; end if;
    return jsonb_build_object('teams', coalesce((
        select jsonb_agg(jsonb_build_object(
                   'id', t.id, 'assessment_id', t.assessment_id, 'code', t.code, 'state', t.state,
                   'started_by', t.started_by, 'asked_at', t.asked_at, 'answered_at', t.answered_at,
                   'members', (select coalesce(jsonb_agg(jsonb_build_object('enrollment_id', m.enrollment_id, 'joined_at', m.joined_at)
                                                         order by m.joined_at, m.id), '[]'::jsonb)
                                 from assessment_team_member m join enrollment e on e.id = m.enrollment_id
                                where m.team_id = t.id and m.left_at is null and e.withdrawn_at is null),
                   'removed', (select coalesce(jsonb_agg(jsonb_build_object('enrollment_id', m.enrollment_id, 'by', m.removed_by, 'at', m.left_at)
                                                         order by m.left_at, m.id), '[]'::jsonb)
                                 from assessment_team_member m where m.team_id = t.id and m.left_why = 'removed'),
                   'added', jsonb_build_object(
                       'photos', (select count(*) from submission s join submission_file f on f.submission_id = s.id
                                   join assessment_team_member m on m.enrollment_id = s.enrollment_id
                                  where m.team_id = t.id and m.left_at is null and s.assessment_id = t.assessment_id
                                    and s.state = 'sent'),
                       'writing', exists (select 1 from submission s join submission_writing w on w.submission_id = s.id
                                   join assessment_team_member m on m.enrollment_id = s.enrollment_id
                                  where m.team_id = t.id and m.left_at is null and s.assessment_id = t.assessment_id
                                    and s.state = 'sent')))
               order by t.asked_at, t.id)
          from assessment_team t
         where t.course_id = p_course_id and t.state in ('asking', 'ok')), '[]'::jsonb));
end;
$function$;

create or replace function public.answer_team_request(p_team_id uuid, p_answer text, p_asked_at timestamptz,
                                                      p_idempotency_key uuid default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- OK, or Say No: No takes the group off the piece and each student keeps what they added (call 6). p_asked_at is the
-- group's asked_at as the teacher's screen showed it: a group that has changed since (someone joined, so it asked
-- again) is answered `changed` with nothing done, so a teacher never OKs a student they did not see.
declare
    _cached jsonb;
    _course uuid;
    _t      assessment_team%rowtype;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if coalesce(p_answer, '') not in ('ok', 'no') then
        raise exception 'answer must be ok or no' using errcode = '22023';
    end if;
    if p_asked_at is null then
        raise exception 'asked_at is the group''s as the teacher saw it' using errcode = '22023';
    end if;
    select t.course_id into _course from assessment_team t where t.id = p_team_id and fv_owns_course(t.course_id);
    if _course is null then raise exception 'group not found' using errcode = 'P0002'; end if;
    -- The piece's row, then the class, then the team: the order every path takes them in.
    perform 1 from assessment a join assessment_team t on t.assessment_id = a.id where t.id = p_team_id for no key update of a;
    perform _grade_return_lock_first(_course);
    _cached := fv_idem_check(p_idempotency_key, 'answer_team_request');
    if _cached is not null then return _cached; end if;
    select * into _t from assessment_team where id = p_team_id for update;
    if _t.state not in ('asking', 'ok') then
        -- Not remembered: the screen reads what is there.
        return jsonb_build_object('result', 'answered', 'team_id', _t.id, 'state', _t.state);
    end if;
    if _t.asked_at <> p_asked_at then
        return jsonb_build_object('result', 'changed', 'team_id', _t.id, 'state', _t.state, 'asked_at', _t.asked_at);
    end if;
    if p_answer = 'ok' then
        update assessment_team set state = 'ok', answered_at = now() where id = _t.id;
    else
        update assessment_team set state = 'no', answered_at = now() where id = _t.id;
        update assessment_team_member set left_at = now(), left_why = 'no' where team_id = _t.id and left_at is null;
        perform _team_sync(_t.assessment_id);
    end if;
    _cached := jsonb_build_object('result', p_answer, 'team_id', _t.id, 'state', p_answer);
    perform fv_idem_store(p_idempotency_key, 'answer_team_request', _cached);
    return _cached;
end;
$function$;

create or replace function public._team_graded(p_enrollment_id uuid, p_assessment_id uuid)
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
    -- Grading has started for the student on the piece, as the app's studentWorkGradingStarted reads it: a Draft
    -- or Returned grade, marks or comments (student_submit._grading_started), or a level, points, a comment or a
    -- criterion's level saved. A Late, Missing or Excused mark alone is not.
    select student_submit._grading_started(p_enrollment_id, p_assessment_id)
        or exists (select 1 from score s where s.enrollment_id = p_enrollment_id and s.assessment_id = p_assessment_id
                    and (s.value is not null or nullif(btrim(coalesce(s.comment, '')), '') is not null))
        or exists (select 1 from tag_score s where s.enrollment_id = p_enrollment_id and s.assessment_id = p_assessment_id
                    and (s.value is not null or nullif(btrim(coalesce(s.comment, '')), '') is not null))
        or exists (select 1 from rubric_score s where s.enrollment_id = p_enrollment_id and s.assessment_id = p_assessment_id
                    and (s.value is not null or nullif(btrim(coalesce(s.comment, '')), '') is not null));
$function$;

create or replace function public._team_mates(p_lists jsonb, p_id text)
 returns text
 language sql
 immutable
 set search_path to 'public', 'pg_temp'
as $function$
    -- The others in p_id's group of two or more, sorted byte for byte, as one key; '' for none.
    select coalesce((select coalesce((select string_agg(x, ',' order by x collate "C")
                                        from unnest(_team_ids(g.v)) x where x <> p_id), '')
                       from (select l.v, l.o from jsonb_array_elements(p_lists) with ordinality l(v, o)
                              where jsonb_typeof(l.v) = 'array' and p_id = any (_team_ids(l.v))
                                and cardinality(_team_ids(l.v)) >= 2
                              order by l.o limit 1) g), '');
$function$;

create or replace function public._team_index(p_lists jsonb, p_id text, p_min int)
 returns int
 language sql
 immutable
 set search_path to 'public', 'pg_temp'
as $function$
    -- Where p_id is in the lists (from 0), counting only groups of at least p_min; null when nowhere.
    select (l.o - 1)::int from jsonb_array_elements(p_lists) with ordinality l(v, o)
     where p_id = any (_team_ids(l.v)) and cardinality(_team_ids(l.v)) >= p_min
     order by l.o limit 1;
$function$;

create or replace function public._team_plan(p_before jsonb, p_asked jsonb, p_graded text[])
 returns jsonb
 language plpgsql
 immutable
 set search_path to 'public', 'pg_temp'
as $function$
-- Change Groups' rules (shared/team-groups.js, TeamGroups.plan, the same): nobody in two groups; a graded student
-- stays with the students they were with (alone if they were alone). { groups, moved: [{ id, from, to }], stayed }.
declare
    _seen   text[] := '{}';
    _after  jsonb := '[]'::jsonb;
    _g      jsonb;
    _ids    text[];
    _all    text[];
    _id     text;
    _was    text[];
    _best   int;
    _most   int;
    _i      int;
    _n      int;
    _stayed jsonb := '[]'::jsonb;
    _groups jsonb;
    _moved  jsonb;
begin
    for _g in select v from jsonb_array_elements(p_asked) v loop
        _ids := array(select x from unnest(_team_ids(_g)) with ordinality u(x, k) where not (x = any (_seen)) order by u.k);
        _seen := _seen || _ids;
        _after := _after || jsonb_build_array(to_jsonb(_ids));
    end loop;
    _all := array(select z.x from (select distinct y.x from (select unnest(_team_ids(v)) as x from jsonb_array_elements(p_before) v
                                                             union all select unnest(_seen)) y) z
                   order by z.x collate "C");
    foreach _id in array _all loop
        continue when not (_id = any (p_graded)) or _team_mates(p_before, _id) = _team_mates(_after, _id);
        _after := _team_without(_after, array[_id]);
        _was := array(select x from unnest(_team_ids((select v from jsonb_array_elements(p_before) v
                                                     where _id = any (_team_ids(v)) limit 1))) x where x <> _id);
        _best := null; _most := 0; _i := 0;
        for _g in select v from jsonb_array_elements(_after) v loop
            _n := (select count(*) from unnest(_team_ids(_g)) x where x = any (coalesce(_was, '{}')));
            if _n > _most then _most := _n; _best := _i; end if;
            _i := _i + 1;
        end loop;
        if _best is null then
            _after := _after || jsonb_build_array(jsonb_build_array(_id));
        else
            _after := jsonb_set(_after, array[_best::text], (_after -> _best) || to_jsonb(_id));
        end if;
        _stayed := _stayed || jsonb_build_array(jsonb_build_object('id', _id));
    end loop;
    _groups := coalesce((select jsonb_agg(v order by o) from jsonb_array_elements(_after) with ordinality g(v, o)
                          where jsonb_array_length(v) >= 2), '[]'::jsonb);
    _moved := coalesce((select jsonb_agg(jsonb_build_object('id', x, 'from', _team_index(p_before, x, 2),
                                                            'to', _team_index(_groups, x, 2)) order by x collate "C")
                          from unnest(_all) x where _team_mates(p_before, x) <> _team_mates(_groups, x)), '[]'::jsonb);
    return jsonb_build_object('groups', _groups, 'moved', _moved, 'stayed', _stayed);
end;
$function$;

create or replace function public.change_groups(p_assessment_id uuid, p_groups jsonb, p_idempotency_key uuid default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'student_submit', 'pg_temp'
as $function$
-- Change Groups' save (artboard 58): the piece's groups as the teacher set them, except that a graded student stays
-- where they were. A group students made that the teacher changed is the teacher's now (state changed, its code
-- stops); one left as it was stays theirs. Each student's work stays theirs. Answers { result, groups, moved, stayed }.
declare
    _cached jsonb;
    _a      assessment%rowtype;
    _before jsonb;
    _plan   jsonb;
    _ids    text[];
    _t      record;
begin
    if (select auth.uid()) is null then raise exception 'not authenticated' using errcode = 'PT401'; end if;
    if not fv_owns_assessment(p_assessment_id) then raise exception 'assessment not found' using errcode = 'P0002'; end if;
    if jsonb_typeof(p_groups) is distinct from 'array'
       or exists (select 1 from jsonb_array_elements(p_groups) g where jsonb_typeof(g) <> 'array') then
        raise exception 'groups must be a list of lists of students' using errcode = '22023';
    end if;
    select * into _a from assessment where id = p_assessment_id;
    _ids := array(select distinct x from jsonb_array_elements(p_groups) g, unnest(_team_ids(g)) x);
    if exists (select 1 from unnest(_ids) x
                where not exists (select 1 from enrollment e where e.id::text = x and e.course_id = _a.course_id
                                   and e.withdrawn_at is null)) then
        raise exception 'student not found' using errcode = 'P0002';
    end if;
    -- The piece's row, then the class: the order every path takes them in.
    select * into _a from assessment where id = p_assessment_id for no key update;
    perform _grade_return_lock_first(_a.course_id);
    _cached := fv_idem_check(p_idempotency_key, 'change_groups');
    if _cached is not null then return _cached; end if;
    _before := _team_lists(_a.collab_mode, _a.collab_config);
    _plan := _team_plan(_before, p_groups,
                        array(select x from (select unnest(_team_ids(v)) x from jsonb_array_elements(_before) v
                                             union select unnest(_ids)) y
                               where case when exists (select 1 from enrollment e where e.id::text = y.x)
                                          then _team_graded(y.x::uuid, _a.id) else false end));
    -- Teams students made: kept where the teacher left the group as it was, the teacher's where not.
    for _t in select t.id, coalesce(t.synced, (select jsonb_agg(m.enrollment_id::text) from assessment_team_member m
                                                where m.team_id = t.id and m.left_at is null)) as members
                from assessment_team t where t.assessment_id = _a.id and t.state in ('asking', 'ok') loop
        if not exists (select 1 from jsonb_array_elements(_plan->'groups') g where _team_same(g, _t.members)) then
            update assessment_team set state = 'changed', synced = null, answered_at = coalesce(answered_at, now()) where id = _t.id;
            update assessment_team_member set left_at = now(), left_why = 'changed' where team_id = _t.id and left_at is null;
        end if;
    end loop;
    perform set_config('fv.team_sync', 'on', true);
    update assessment
       set collab_mode = case when jsonb_array_length(_plan->'groups') > 0 then 'groups' else 'none' end,
           collab_config = case when jsonb_array_length(_plan->'groups') > 0
                                then (coalesce(collab_config, '{}'::jsonb) - 'pairs') || jsonb_build_object('groups', _plan->'groups')
                                else null end,
           updated_at = now()
     where id = _a.id;
    perform set_config('fv.team_sync', '', true);
    _cached := jsonb_build_object('result', 'saved') || _plan;
    perform fv_idem_store(p_idempotency_key, 'change_groups', _cached);
    return _cached;
end;
$function$;

-- == 8. Who may call what ==
revoke all on function public._team_ids(jsonb), public._team_same(jsonb, jsonb), public._team_lists(text, jsonb),
    public._team_without(jsonb, text[]), public._team_sync(uuid), public._team_guard(),
    public._team_graded(uuid, uuid), public._team_mates(jsonb, text), public._team_index(jsonb, text, int),
    public._team_plan(jsonb, jsonb, text[]),
    student_submit._team_name(uuid), student_submit._team_members(uuid, text), student_submit._team_teacher_group(uuid, uuid),
    student_submit._team_piece(uuid, uuid), student_submit._team_sent(uuid, uuid), student_submit._team_state(uuid, uuid, jsonb),
    student_submit._team_begin(text, uuid, uuid, text, text, boolean), student_submit._team_answer(uuid, uuid, text, text, uuid),
    student_submit._team_refuse(text, text, text, uuid), student_submit._team_why_not(jsonb, uuid, uuid),
    student_submit._team_new(uuid, uuid, uuid, boolean), student_submit._team_out(uuid, uuid, text, uuid)
    from public, anon, authenticated, service_role;
revoke all on function student_submit.team(text, uuid, uuid, text), student_submit.team_start(text, uuid, uuid, text),
    student_submit.team_join(text, uuid, uuid, text, text), student_submit.team_leave(text, uuid, uuid, text),
    student_submit.team_remove(text, uuid, uuid, uuid, text)
    from public, anon, authenticated, service_role;
grant execute on function student_submit.team(text, uuid, uuid, text), student_submit.team_start(text, uuid, uuid, text),
    student_submit.team_join(text, uuid, uuid, text, text), student_submit.team_leave(text, uuid, uuid, text),
    student_submit.team_remove(text, uuid, uuid, uuid, text)
    to service_role;
revoke all on function public.list_team_requests(uuid), public.answer_team_request(uuid, text, timestamp with time zone, uuid),
    public.change_groups(uuid, jsonb, uuid) from public, anon, authenticated, service_role;
grant execute on function public.list_team_requests(uuid), public.answer_team_request(uuid, text, timestamp with time zone, uuid),
    public.change_groups(uuid, jsonb, uuid) to authenticated, service_role;
do $login$
begin
    -- The student-submit login (2026112402), where it exists: the six, as it was given the others.
    if exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
        grant execute on function student_submit.team(text, uuid, uuid, text), student_submit.team_start(text, uuid, uuid, text),
            student_submit.team_join(text, uuid, uuid, text, text), student_submit.team_leave(text, uuid, uuid, text),
            student_submit.team_remove(text, uuid, uuid, uuid, text)
            to fv_student_submit;
    end if;
end
$login$;

-- == 9. Everything came out as written ==
do $lastcheck$
begin
    if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname in ('public', 'student_submit')
           and (left(p.proname, 5) = '_team' or left(p.proname, 4) = 'team' or p.proname in ('list_team_requests', 'answer_team_request', 'change_groups'))
           and not (n.nspname = 'public' and p.proname like 'team%')) <> 30 then
        raise exception 'the functions did not come out as written. Nothing was changed.';
    end if;
    if has_function_privilege('anon', 'public.change_groups(uuid,jsonb,uuid)', 'execute')
       or has_function_privilege('authenticated', 'student_submit.team_join(text,uuid,uuid,text,text)', 'execute')
       or has_function_privilege('service_role', 'public._team_sync(uuid)', 'execute')
       or not has_function_privilege('service_role', 'student_submit.team_join(text,uuid,uuid,text,text)', 'execute')
       or not has_function_privilege('authenticated', 'public.answer_team_request(uuid,text,timestamp with time zone,uuid)', 'execute') then
        raise exception 'the grants did not come out as written. Nothing was changed.';
    end if;
    if not (select relrowsecurity from pg_class where oid = 'public.assessment_team'::regclass)
       or not (select relrowsecurity from pg_class where oid = 'public.assessment_team_member'::regclass)
       or not (select relrowsecurity from pg_class where oid = 'student_submit.team_try'::regclass)
       or has_table_privilege('authenticated', 'public.assessment_team', 'select')
       or has_table_privilege('anon', 'public.assessment_team_member', 'select')
       or not exists (select 1 from pg_trigger where tgrelid = 'public.assessment'::regclass and tgname = 'assessment_team_guard') then
        raise exception 'the tables or the trigger did not come out as written. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
