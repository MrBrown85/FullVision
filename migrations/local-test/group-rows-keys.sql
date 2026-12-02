-- Group work graded two ways, G1 (docs/plans/graded-for-plan.md): the two new collab_config keys, eachStudent and
-- apart, ride in the jsonb with no migration. This proves the four paths that write collab_config on the server keep
-- keys they do not know: save_collab, the assessment_team_guard trigger (_team_guard), _team_sync and change_groups.
-- One transaction, rolled back. Run on a database rebuilt from the repo (scripts/db-rebuild.mjs), never on
-- gradebook-prod:
--
--   psql postgresql://postgres@127.0.0.1:<port>/<db> -v ON_ERROR_STOP=1 -f group-rows-keys.sql
--
-- Every check raises an exception when it fails; the last line printed is "group rows keys: 4 of 4 ok".
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values ('9a000000-0000-4000-8000-000000000001', 'rows@example.test');
select set_config('request.jwt.claim.sub', '9a000000-0000-4000-8000-000000000001', true);
set local role authenticated;
select bootstrap_teacher('rows@example.test', 'Rows Teacher');
select create_course(p_name => 'History 12', p_subjects => array['Social Studies'], p_idempotency_key => gen_random_uuid()) as cid \gset
select (create_student_and_enroll(:'cid', 'Ann', 'Tester', p_date_of_birth => date '2008-05-15', p_idempotency_key => gen_random_uuid()))->>'enrollment_id' as e1 \gset
select (create_student_and_enroll(:'cid', 'Ben', 'Tester', p_date_of_birth => date '2008-05-15', p_idempotency_key => gen_random_uuid()))->>'enrollment_id' as e2 \gset
select (create_student_and_enroll(:'cid', 'Cy', 'Tester', p_date_of_birth => date '2008-05-15', p_idempotency_key => gen_random_uuid()))->>'enrollment_id' as e3 \gset
select (create_student_and_enroll(:'cid', 'Di', 'Tester', p_date_of_birth => date '2008-05-15', p_idempotency_key => gen_random_uuid()))->>'enrollment_id' as e4 \gset
select create_assessment(:'cid', 'Jigsaw') as aid \gset

-- 1. save_collab stores the config it is given, unknown keys and all.
select save_collab(:'aid', 'groups', jsonb_build_object(
    'groups', jsonb_build_array(jsonb_build_array(:'e1', :'e2')),
    'eachStudent', jsonb_build_array('crit-notes'),
    'apart', jsonb_build_object(:'e2', jsonb_build_array('crit-sim'))));
do $$
declare c jsonb := (select collab_config from assessment where title = 'Jigsaw');
begin
    if c->'eachStudent' is distinct from '["crit-notes"]'::jsonb or c->'apart' is null then
        raise exception 'save_collab dropped a key: %', c;
    end if;
end $$;

-- 2. The guard: a group students made that a save leaves out is put back, and the save's other keys stay.
reset role;
insert into assessment_team (assessment_id, course_id, code, state, started_by, synced)
values (:'aid', :'cid', 'BCDF', 'ok', :'e3', jsonb_build_array(:'e3', :'e4'));
insert into assessment_team_member (team_id, assessment_id, course_id, enrollment_id)
select t.id, :'aid', :'cid', x from assessment_team t, unnest(array[:'e3', :'e4']::uuid[]) x where t.code = 'BCDF';
set local role authenticated;
select save_collab(:'aid', 'groups', jsonb_build_object(
    'groups', jsonb_build_array(jsonb_build_array(:'e1', :'e2')),
    'eachStudent', jsonb_build_array('crit-notes'),
    'apart', jsonb_build_object(:'e2', jsonb_build_array('crit-sim'))));
do $$
declare c jsonb := (select collab_config from assessment where title = 'Jigsaw');
begin
    if jsonb_array_length(c->'groups') <> 2 then raise exception 'the guard did not put the team back: %', c; end if;
    if c->'eachStudent' is distinct from '["crit-notes"]'::jsonb or c->'apart' is null then
        raise exception 'the guard dropped a key: %', c;
    end if;
end $$;

-- 3. _team_sync: a member leaves the students' group and its list is written again; the other keys stay.
reset role;
update assessment_team_member set left_at = now(), left_why = 'left' where enrollment_id = :'e4';
select _team_sync(:'aid');
do $$
declare c jsonb := (select collab_config from assessment where title = 'Jigsaw');
begin
    if c->'eachStudent' is distinct from '["crit-notes"]'::jsonb or c->'apart' is null then
        raise exception '_team_sync dropped a key: %', c;
    end if;
    if jsonb_array_length(c->'groups') <> 1 then raise exception '_team_sync did not write the groups: %', c; end if;
end $$;

-- 4. change_groups: the teacher's Change Groups writes the groups; the other keys stay.
set local role authenticated;
select change_groups(:'aid', jsonb_build_array(jsonb_build_array(:'e1', :'e2', :'e3')), gen_random_uuid());
do $$
declare c jsonb := (select collab_config from assessment where title = 'Jigsaw');
begin
    if jsonb_array_length(c->'groups') <> 1 or jsonb_array_length(c->'groups'->0) <> 3 then
        raise exception 'change_groups did not write the groups: %', c;
    end if;
    if c->'eachStudent' is distinct from '["crit-notes"]'::jsonb or c->'apart' is null then
        raise exception 'change_groups dropped a key: %', c;
    end if;
end $$;

select 'group rows keys: 4 of 4 ok' as result;
rollback;
