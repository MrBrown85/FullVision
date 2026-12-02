-- The proof for migrations/2026120206_student_page_row_owner.sql (G5 of group work graded two ways,
-- docs/plans/graded-for-plan.md): the student page says whose each row is, and nothing about anyone else.
--
-- Run from this folder on a throwaway database rebuilt from the repo, NEVER on gradebook-prod. It commits its seed
-- rows, applies the migration twice, runs the undo, and applies the migration again, so the database is spent:
--
--   DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db> node ../../scripts/db-rebuild.mjs
--   psql postgresql://postgres@127.0.0.1:<port>/<db> -v ON_ERROR_STOP=1 -f student-page-row-owner.sql
--
-- Every check raises an exception when it fails; the last line printed is "student page row owner: 9 of 9 ok".
--
-- The class: six students, e1 to e6, one signed-in device holding all six. r1 to r3 stand for row ids.
--   Split        Groups [e1 e2 e3] [e4 e5 e6]; eachStudent [r1]; apart e2 [r2], e4 [r3];
--                gradedSeparately [e3]; excludedStudents [e6]
--   Whole        Groups [e1 e2]; neither key
--   Solo         Individual, with both keys left in its collab_config
--   Points       Pairs [e1 e2], points work; eachStudent [r1]
--   Messy        Pairs [e1 e2]; eachStudent holds only a word and a number; apart e2 [R2 in capitals], keyed by
--                e2's id in capitals
\set ON_ERROR_STOP on

-- The page as live has it before the migration. migrations/baseline holds the page as it will be after the apply,
-- so a database rebuilt from it starts from there; the undo puts the live definition back first.
\i student-page-row-owner-undo.sql

begin;
insert into auth.users (id, email) values ('9b000000-0000-4000-8000-000000000001', 'g5@example.test');
select set_config('request.jwt.claim.sub', '9b000000-0000-4000-8000-000000000001', true);
set local role authenticated;
select bootstrap_teacher('g5@example.test', 'G5 Teacher');
select create_course(p_name => 'History 12', p_subjects => array['Social Studies'], p_idempotency_key => gen_random_uuid()) as cid \gset
select (create_student_and_enroll(:'cid', 'Ann', 'Tester', p_date_of_birth => date '2008-05-15', p_idempotency_key => gen_random_uuid()))->>'enrollment_id' as e1 \gset
select (create_student_and_enroll(:'cid', 'Ben', 'Tester', p_date_of_birth => date '2008-05-15', p_idempotency_key => gen_random_uuid()))->>'enrollment_id' as e2 \gset
select (create_student_and_enroll(:'cid', 'Cy', 'Tester', p_date_of_birth => date '2008-05-15', p_idempotency_key => gen_random_uuid()))->>'enrollment_id' as e3 \gset
select (create_student_and_enroll(:'cid', 'Di', 'Tester', p_date_of_birth => date '2008-05-15', p_idempotency_key => gen_random_uuid()))->>'enrollment_id' as e4 \gset
select (create_student_and_enroll(:'cid', 'Ed', 'Tester', p_date_of_birth => date '2008-05-15', p_idempotency_key => gen_random_uuid()))->>'enrollment_id' as e5 \gset
select (create_student_and_enroll(:'cid', 'Flo', 'Tester', p_date_of_birth => date '2008-05-15', p_idempotency_key => gen_random_uuid()))->>'enrollment_id' as e6 \gset
select create_assessment(:'cid', 'Split') as split \gset
select create_assessment(:'cid', 'Whole') as whole \gset
select create_assessment(:'cid', 'Solo') as solo \gset
select create_assessment(:'cid', 'Points', p_score_mode => 'points', p_max_points => 10) as points \gset
select create_assessment(:'cid', 'Messy') as messy \gset
\set r1 '11111111-1111-4111-8111-111111111111'
\set r2 '22222222-2222-4222-8222-222222222222'
\set r3 '33333333-3333-4333-8333-333333333333'
select save_collab(:'split', 'groups', jsonb_build_object(
    'groups', jsonb_build_array(jsonb_build_array(:'e1', :'e2', :'e3'), jsonb_build_array(:'e4', :'e5', :'e6')),
    'eachStudent', jsonb_build_array(:'r1'),
    'apart', jsonb_build_object(:'e2', jsonb_build_array(:'r2'), :'e4', jsonb_build_array(:'r3')),
    'gradedSeparately', jsonb_build_array(:'e3'),
    'excludedStudents', jsonb_build_array(:'e6')));
select save_collab(:'whole', 'groups', jsonb_build_object('groups', jsonb_build_array(jsonb_build_array(:'e1', :'e2'))));
select save_collab(:'points', 'pairs', jsonb_build_object(
    'pairs', jsonb_build_array(jsonb_build_array(:'e1', :'e2')), 'eachStudent', jsonb_build_array(:'r1')));
select save_collab(:'messy', 'pairs', jsonb_build_object(
    'pairs', jsonb_build_array(jsonb_build_array(:'e1', :'e2')),
    'eachStudent', jsonb_build_array('not-a-row', 5),
    'apart', jsonb_build_object(upper(:'e2'), jsonb_build_array(upper(:'r2')))));
reset role;
-- Individual work keeps nothing through save_collab, so the keys are written straight in: the page must ignore them.
update assessment set collab_mode = 'none', collab_config = jsonb_build_object(
    'eachStudent', jsonb_build_array(:'r1'), 'apart', jsonb_build_object(:'e1', jsonb_build_array(:'r2')))
 where id = :'solo';
update course set student_page_enabled = true where id = :'cid';
insert into student_card (enrollment_id, works_until, code_hmac, key_id, seq)
select e.id, current_date + 30, md5(e.id::text) || md5(e.id::text || 'x'), '0000000a', 1
  from enrollment e where e.course_id = :'cid';
insert into student_submit.device_session (token_hash, expires_at)
values (repeat('ab', 32), now() + interval '1 hour');
insert into student_submit.device_session_enrollment (session_id, enrollment_id, card_id)
select d.id, k.enrollment_id, k.id
  from student_submit.device_session d, student_card k join enrollment e on e.id = k.enrollment_id
 where d.token_hash = repeat('ab', 32) and e.course_id = :'cid';

create table public.g5_proof_ids (name text primary key, id uuid not null);
insert into public.g5_proof_ids values
    ('e1', :'e1'), ('e2', :'e2'), ('e3', :'e3'), ('e4', :'e4'), ('e5', :'e5'), ('e6', :'e6'),
    ('split', :'split'), ('whole', :'whole'), ('solo', :'solo'), ('points', :'points'), ('messy', :'messy');

-- Each student's page before the migration.
create table public.g5_before as
select i.name, student_submit.page(repeat('ab', 32), i.id, null) as page
  from public.g5_proof_ids i where i.name like 'e_';
commit;

do $$
begin
    if exists (select 1 from public.g5_before where page->>'ok' is distinct from 'true'
                                                 or jsonb_array_length(page->'assessments') <> 5) then
        raise exception 'the seed is wrong: a page did not open with five pieces';
    end if;
end $$;

-- What a page says about one piece, after: its row_owner, or null when there is none.
create function pg_temp.owner_of(p_student text, p_piece text) returns jsonb language sql as $f$
    select x->'row_owner'
      from jsonb_array_elements(student_submit.page(repeat('ab', 32), (select id from public.g5_proof_ids where name = p_student), null)->'assessments') x
     where (x->>'id')::uuid = (select id from public.g5_proof_ids where name = p_piece);
$f$;
-- Each page now, with every row_owner taken out, beside the page before.
create function pg_temp.same_as_before() returns boolean language sql as $f$
    select bool_and(b.page::text = (
               select jsonb_set(n.page, '{assessments}', (
                          select jsonb_agg(x - 'row_owner' order by o) from jsonb_array_elements(n.page->'assessments') with ordinality t(x, o)))::text
                 from (select student_submit.page(repeat('ab', 32), i.id, null) as page) n))
      from public.g5_before b join public.g5_proof_ids i on i.name = b.name;
$f$;

\i ../2026120206_student_page_row_owner.sql

do $$
declare
    r1 text := '11111111-1111-4111-8111-111111111111';
    r2 text := '22222222-2222-4222-8222-222222222222';
    r3 text := '33333333-3333-4333-8333-333333333333';
begin
    -- 1. A linked member: the Each Student rows, and the rows they alone are apart on, in uuid order.
    if pg_temp.owner_of('e1', 'split') is distinct from jsonb_build_object('mine', jsonb_build_array(r1)) then
        raise exception '1. e1 on Split: %', pg_temp.owner_of('e1', 'split');
    end if;
    if pg_temp.owner_of('e2', 'split') is distinct from jsonb_build_object('mine', jsonb_build_array(r1, r2)) then
        raise exception '1. e2 on Split: %', pg_temp.owner_of('e2', 'split');
    end if;
    if pg_temp.owner_of('e4', 'split') is distinct from jsonb_build_object('mine', jsonb_build_array(r1, r3)) then
        raise exception '1. e4 on Split: %', pg_temp.owner_of('e4', 'split');
    end if;
    raise notice '1 ok: a linked member gets eachStudent and their own apart rows';
    -- 2. A group-mate's apart rows never appear: e1 and e5 see neither r2 nor r3, e2 not r3, e4 not r2.
    if pg_temp.owner_of('e5', 'split') is distinct from jsonb_build_object('mine', jsonb_build_array(r1)) then
        raise exception '2. e5 on Split: %', pg_temp.owner_of('e5', 'split');
    end if;
    if exists (select 1 from public.g5_proof_ids i where i.name like 'e_'
                  and student_submit.page(repeat('ab', 32), i.id, null)::text like '%' || r3 || '%' and i.name <> 'e4')
       or exists (select 1 from public.g5_proof_ids i where i.name like 'e_'
                  and student_submit.page(repeat('ab', 32), i.id, null)::text like '%' || r2 || '%' and i.name <> 'e2') then
        raise exception '2. a row someone else is apart on reached another student';
    end if;
    raise notice '2 ok: no group-mate''s apart rows on any other page';
    -- 3. Graded Separately and excluded: no field.
    if pg_temp.owner_of('e3', 'split') is not null or pg_temp.owner_of('e6', 'split') is not null then
        raise exception '3. e3 or e6 on Split got a row_owner';
    end if;
    raise notice '3 ok: graded separately and excluded get no field';
    -- 4. Individual, points, and a group piece with neither key: no field for anyone.
    if exists (select 1 from public.g5_proof_ids s, public.g5_proof_ids p
                where s.name like 'e_' and p.name in ('solo', 'points', 'whole')
                  and pg_temp.owner_of(s.name, p.name) is not null) then
        raise exception '4. Solo, Points or Whole sent a row_owner';
    end if;
    raise notice '4 ok: Individual, points and neither key send nothing';
    -- 5. Ids are matched without regard to case and sent lower-case; what is not a row id is left out, and a list
    --    left empty sends nothing.
    if pg_temp.owner_of('e2', 'messy') is distinct from jsonb_build_object('mine', jsonb_build_array(r2)) then
        raise exception '5. e2 on Messy: %', pg_temp.owner_of('e2', 'messy');
    end if;
    if pg_temp.owner_of('e1', 'messy') is not null then
        raise exception '5. e1 on Messy: %', pg_temp.owner_of('e1', 'messy');
    end if;
    raise notice '5 ok: ids matched in any case, sent lower-case, junk left out';
    -- 6. Everything else on every page is byte for byte what it was.
    if not pg_temp.same_as_before() then
        raise exception '6. a page changed beyond row_owner';
    end if;
    raise notice '6 ok: every page is as before apart from row_owner';
end $$;

-- 7. The grants: page still runs only for service_role; the new function for nobody but its owner.
do $$
begin
    if has_function_privilege('anon', 'student_submit.page(text,uuid,text)', 'execute')
       or has_function_privilege('authenticated', 'student_submit.page(text,uuid,text)', 'execute')
       or not has_function_privilege('service_role', 'student_submit.page(text,uuid,text)', 'execute') then
        raise exception '7. student_submit.page''s grants changed';
    end if;
    if has_function_privilege('anon', 'student_submit._row_owner(uuid,uuid)', 'execute')
       or has_function_privilege('authenticated', 'student_submit._row_owner(uuid,uuid)', 'execute')
       or has_function_privilege('service_role', 'student_submit._row_owner(uuid,uuid)', 'execute') then
        raise exception '7. student_submit._row_owner can be run by a client role';
    end if;
    if (select p.prosecdef and p.provolatile = 's' and p.proconfig = array['search_path=public, student_submit, pg_temp']
          from pg_proc p where p.oid = 'student_submit.page(text,uuid,text)'::regprocedure) is not true then
        raise exception '7. student_submit.page is no longer STABLE SECURITY DEFINER with its search_path: %',
            (select p.proconfig from pg_proc p where p.oid = 'student_submit.page(text,uuid,text)'::regprocedure);
    end if;
    raise notice '7 ok: grants, security and search_path as before';
end $$;

-- 8. A second run changes nothing.
\i ../2026120206_student_page_row_owner.sql
do $$
begin
    if pg_temp.owner_of('e2', 'split') is distinct from jsonb_build_object('mine', jsonb_build_array(
           '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222')) or not pg_temp.same_as_before() then
        raise exception '8. the second run changed something';
    end if;
    raise notice '8 ok: safe to run twice';
end $$;

-- 9. The undo puts the live page back: its fingerprint, every page exactly as before, and the new function gone.
\i student-page-row-owner-undo.sql
\i student-page-row-owner-undo.sql
do $$
begin
    if md5(pg_get_functiondef('student_submit.page(text,uuid,text)'::regprocedure)) <> '0caa34be2c4c9f26f36a6776664d1bfa' then
        raise exception '9. the undo left another page definition';
    end if;
    if to_regprocedure('student_submit._row_owner(uuid,uuid)') is not null then
        raise exception '9. the undo left _row_owner';
    end if;
    if exists (select 1 from public.g5_before b join public.g5_proof_ids i on i.name = b.name
                where b.page::text <> student_submit.page(repeat('ab', 32), i.id, null)::text) then
        raise exception '9. a page differs from before after the undo';
    end if;
    raise notice '9 ok: the undo restores the live page, twice';
end $$;

select 'student page row owner: 9 of 9 ok' as result;
