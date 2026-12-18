-- The rule of ../2026121801_mark_newer_wins.sql, case by case, on a throwaway copy of live's structure with the file
-- applied (sections/2026-12-18-mark-newer-wins.md). Never against gradebook-prod.
--
-- Load tests/db/helpers.sql and tests/db/seed.sql first, then this file. It seeds teachers A and B through the app's
-- own functions, then, acting as teacher A, plays each case and stops at the first that fails. Each case says what a
-- teacher would see. An age is how long ago the device says the change was made: 3600000 is an hour.
\set ON_ERROR_STOP on
select rls_test.seed_shared();
create temporary table ids as
select rls_test.seed('00000000-0000-4000-8000-00000000000a', 'alpha@example.test', 'Alpha') as a,
       rls_test.seed('00000000-0000-4000-8000-00000000000b', 'bravo@example.test', 'Bravo') as b;
grant select on ids to authenticated;

create function pg_temp.expect(p_case text, p_got anyelement, p_want anyelement) returns void language plpgsql as $$
begin
    if p_got is distinct from p_want then
        raise exception 'FAILED: % (got %, expected %)', p_case, p_got, p_want;
    end if;
    raise notice 'ok: %', p_case;
end $$;

-- The rule started `ago` before now.
create function pg_temp.since(p_ago interval) returns void language plpgsql as $$
begin
    perform set_config('role', 'postgres', true);
    update public.fv_newer_wins_marker set applied_at = now() - p_ago where name = 'marks';
    perform set_config('role', 'authenticated', true);
end $$;

-- Back to a cell's state before this file: no times of its own, its row last written `ago` before now.
create function pg_temp.aged(p_e uuid, p_a uuid, p_ago interval) returns void language plpgsql as $$
begin
    perform set_config('role', 'postgres', true);
    delete from public.mark_change where enrollment_id = p_e and assessment_id = p_a;
    update public.score set updated_at = now() - p_ago where enrollment_id = p_e and assessment_id = p_a;
    update public.rubric_score set updated_at = now() - p_ago where enrollment_id = p_e and assessment_id = p_a;
    update public.tag_score set updated_at = now() - p_ago where enrollment_id = p_e and assessment_id = p_a;
    -- ... and the rule started after it was written.
    update public.fv_newer_wins_marker set applied_at = now() where name = 'marks';
    perform set_config('role', 'authenticated', true);
end $$;

begin;
-- As teacher A, as the app signs in.
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-00000000000a', 'role', 'authenticated')::text, true);
do $cases$
declare
    a jsonb := (select a from ids);
    b jsonb := (select b from ids);
    e uuid := (a->>'enrollment');
    e2 uuid := (a->>'enrollment2');
    pts uuid := (a->>'assessment');
    prof uuid := (a->>'assessment_prof');
    rub uuid := (a->>'assessment_rubric');
    crit uuid := (a->>'criterion');
    chk uuid := (a->>'criterion_check');
    tg uuid := (a->>'tag');
    eb uuid := (b->>'enrollment');
    pb uuid := (b->>'assessment');
    _v numeric; _n int; _t timestamptz; _ok boolean;
    hour bigint := 3600000;
begin
    perform set_config('role', 'authenticated', true);
    perform pg_temp.since(interval '1 day');

    -- 1. Points: the laptop's change an hour old reaches the server after the phone's from now.
    perform public.upsert_score(e, pts, 7, p_made_ms_ago => 0);            -- the phone, now
    perform public.upsert_score(e, pts, 4, p_made_ms_ago => hour);         -- the laptop, from an hour ago
    perform pg_temp.expect('an older points mark sent last keeps the newer', (select value from score where enrollment_id = e and assessment_id = pts), 7::numeric);
    perform public.upsert_score(e, pts, 5, p_made_ms_ago => 0);
    perform pg_temp.expect('a newer points mark replaces it', (select value from score where enrollment_id = e and assessment_id = pts), 5::numeric);
    perform public.upsert_score(p_enrollment_id => e, p_assessment_id => pts, p_value => 6);
    perform pg_temp.expect('the released app (no age) saves as made now', (select value from score where enrollment_id = e and assessment_id = pts), 6::numeric);
    _t := (select updated_at from score where enrollment_id = e and assessment_id = pts);
    perform pg_temp.expect('an older save answers with the row''s id, as if saved',
        public.upsert_score(e, pts, 1, p_made_ms_ago => hour), (select id from score where enrollment_id = e and assessment_id = pts));
    perform pg_temp.expect('an older save changes no row (no history, no version)', (select updated_at from score where enrollment_id = e and assessment_id = pts), _t);

    -- 2. A mark saved before this file has no time of its own: its row's.
    perform pg_temp.aged(e, pts, interval '2 hours');
    perform public.upsert_score(e, pts, 3, p_made_ms_ago => 3 * hour);
    perform pg_temp.expect('a change older than a mark from before the file is not saved', (select value from score where enrollment_id = e and assessment_id = pts), 6::numeric);
    perform public.upsert_score(e, pts, 3, p_made_ms_ago => hour);
    perform pg_temp.expect('a change newer than it is saved', (select value from score where enrollment_id = e and assessment_id = pts), 3::numeric);

    -- 3. A status saved now does not make the score look newer than it is.
    perform pg_temp.aged(e, pts, interval '2 hours');
    perform public.set_score_status(e, pts, 'LATE', p_made_ms_ago => 0);
    perform public.upsert_score(e, pts, 9, p_made_ms_ago => hour);
    perform pg_temp.expect('Late saved now; a mark made an hour ago, after the old one, is still saved', (select value from score where enrollment_id = e and assessment_id = pts), 9::numeric);
    perform public.set_score_status(e, pts, null, p_made_ms_ago => hour);
    perform pg_temp.expect('taking Late off an hour ago, after it was set now, is not saved', (select status from score where enrollment_id = e and assessment_id = pts), 'LATE'::text);
    perform public.set_score_status(e, pts, null, p_made_ms_ago => 0);
    perform pg_temp.expect('taking it off now is', (select status from score where enrollment_id = e and assessment_id = pts), null::text);

    perform pg_temp.since(interval '1 day');

    -- 4. The Overall Comment.
    perform public.save_score_comment(e, pts, 'Alpha newer', p_made_ms_ago => 0);
    perform public.save_score_comment(e, pts, 'Alpha older', p_made_ms_ago => hour);
    perform pg_temp.expect('an older comment does not replace a newer one', (select comment from score where enrollment_id = e and assessment_id = pts), 'Alpha newer'::text);

    -- 5. A competency's level, and the comment on it.
    perform public.upsert_tag_score(e, prof, tg, 4, 0::smallint, null, p_made_ms_ago => 0);
    perform public.upsert_tag_score(e, prof, tg, 2, 0::smallint, null, p_made_ms_ago => hour);
    perform pg_temp.expect('an older competency level keeps the newer', (select value from tag_score where enrollment_id = e and assessment_id = prof and tag_id = tg), 4);
    perform public.upsert_tag_score(e, prof, tg, 0, 0::smallint, '', p_made_ms_ago => 0);
    perform pg_temp.expect('a cleared competency leaves no row', (select count(*)::int from tag_score where enrollment_id = e and assessment_id = prof and tag_id = tg), 0);
    perform public.upsert_tag_score(e, prof, tg, 3, 0::smallint, null, p_made_ms_ago => hour);
    perform pg_temp.expect('an older level sent after the clear does not bring it back', (select count(*)::int from tag_score where enrollment_id = e and assessment_id = prof and tag_id = tg), 0);

    -- 6. A rubric criterion, and Clear on the cell.
    perform public.upsert_rubric_score(e, rub, crit, 4, 0::smallint, p_made_ms_ago => 0);
    perform public.upsert_rubric_score(e, rub, crit, 1, 0::smallint, p_made_ms_ago => hour);
    perform pg_temp.expect('an older criterion level keeps the newer', (select value from rubric_score where enrollment_id = e and assessment_id = rub and criterion_id = crit), 4);
    perform public.clear_score(e, rub, p_made_ms_ago => 2 * hour);
    perform pg_temp.expect('a Clear made before the newer level leaves it', (select value from rubric_score where enrollment_id = e and assessment_id = rub and criterion_id = crit), 4);
    perform public.clear_score(e, rub, p_made_ms_ago => 0);
    perform pg_temp.expect('a Clear made after it clears it', (select count(*)::int from rubric_score where enrollment_id = e and assessment_id = rub and criterion_id = crit and value is not null), 0);
    perform public.upsert_rubric_score(e, rub, crit, 2, 0::smallint, p_made_ms_ago => hour);
    perform pg_temp.expect('an older level sent after the Clear does not bring it back', (select count(*)::int from rubric_score where enrollment_id = e and assessment_id = rub and criterion_id = crit and value is not null), 0);
    perform public.upsert_rubric_score(e, rub, crit, 2, 0::smallint, p_made_ms_ago => 0);
    perform pg_temp.expect('a level made after the Clear is saved', (select value from rubric_score where enrollment_id = e and assessment_id = rub and criterion_id = crit), 2);

    -- 7. A rubric check box.
    perform public.set_rubric_check(e, rub, chk, true, p_made_ms_ago => 0);
    perform pg_temp.expect('an older untick answers that the box is ticked', public.set_rubric_check(e, rub, chk, false, p_made_ms_ago => hour), true);
    perform pg_temp.expect('and leaves it ticked', (select count(*)::int from rubric_check_score where enrollment_id = e and assessment_id = rub and check_id = chk), 1);
    perform public.set_rubric_check(e, rub, chk, false, p_made_ms_ago => 0);
    perform public.set_rubric_check(e, rub, chk, true, p_made_ms_ago => hour);
    perform pg_temp.expect('an older tick sent after a newer untick stays unticked', (select count(*)::int from rubric_check_score where enrollment_id = e and assessment_id = rub and check_id = chk), 0);

    -- 8. Clear Row and Clear Column count as made when they arrive.
    perform public.upsert_score(e2, pts, 8, p_made_ms_ago => 0);
    perform public.clear_row_scores(e2, (a->>'course')::uuid);
    perform public.upsert_score(e2, pts, 2, p_made_ms_ago => hour);
    perform pg_temp.expect('a mark made before a Clear Row and sent after it stays cleared', (select count(*)::int from score where enrollment_id = e2 and assessment_id = pts), 0);
    perform public.upsert_score(e2, pts, 2, p_made_ms_ago => 0);
    perform pg_temp.expect('a mark made after it is saved', (select value from score where enrollment_id = e2 and assessment_id = pts), 2::numeric);
    perform public.clear_column_scores(pts);
    perform public.upsert_score(e, pts, 5, p_made_ms_ago => hour);
    perform public.set_score_status(e, pts, 'NS', p_made_ms_ago => hour);
    perform pg_temp.expect('a mark and a status made before a Clear Column stay cleared', (select count(*)::int from score where assessment_id = pts), 0);

    -- 9. Points work saved through upsert_tag_score carries its age to upsert_score.
    perform public.upsert_score(e, pts, 7, p_made_ms_ago => 0);
    perform public.upsert_tag_score(e, pts, tg, 3, 0::smallint, null, p_made_ms_ago => hour);
    perform pg_temp.expect('an older points mark through upsert_tag_score keeps the newer', (select value from score where enrollment_id = e and assessment_id = pts), 7::numeric);

    -- 10. Review of Dec 18. A part's row made by a save of another part: each part keeps its own change.
    perform pg_temp.aged(e2, prof, interval '0');  -- a fresh cell: no Clear from the cases above covers it
    perform pg_temp.since(interval '1 day');
    perform public.set_score_status(e2, prof, 'LATE', p_made_ms_ago => 0);            -- the phone, now, makes the row
    perform public.upsert_score(e2, prof, 3, p_made_ms_ago => hour);                  -- the laptop's level from an hour ago
    perform pg_temp.expect('Late on the phone and a level on the laptop: the level stays', (select value from score where enrollment_id = e2 and assessment_id = prof), 3::numeric);
    perform pg_temp.expect('and Late stays', (select status from score where enrollment_id = e2 and assessment_id = prof), 'LATE'::text);
    perform public.save_score_comment(e2, prof, 'Alpha laptop', p_made_ms_ago => 2 * hour);
    perform pg_temp.expect('and an Overall Comment from two hours ago is saved too', (select comment from score where enrollment_id = e2 and assessment_id = prof), 'Alpha laptop'::text);
    -- A Clear Row made offline, then a mark made after it on the same device: both go, and the mark stays.
    perform public.clear_row_scores(e2, (a->>'course')::uuid, p_made_ms_ago => hour);
    perform pg_temp.expect('an offline Clear Row clears what was older (the comment)', (select comment from score where enrollment_id = e2 and assessment_id = prof), null::text);
    perform pg_temp.expect('and keeps what was newer (Late)', (select status from score where enrollment_id = e2 and assessment_id = prof), 'LATE'::text);
    perform public.upsert_score(e2, prof, 2, p_made_ms_ago => hour / 2);
    perform pg_temp.expect('a mark made after the offline Clear Row and sent after it stays', (select value from score where enrollment_id = e2 and assessment_id = prof), 2::numeric);
    -- A Clear Column made offline an hour ago leaves a mark another device made since, and clears the rest.
    perform public.upsert_score(e, pts, 8, p_made_ms_ago => 0);
    perform public.upsert_score(e2, pts, 4, p_made_ms_ago => 0);
    perform pg_temp.aged(e2, pts, interval '2 hours');
    perform pg_temp.since(interval '1 day');
    perform public.clear_column_scores(pts, p_made_ms_ago => hour);
    perform pg_temp.expect('a newer mark stays through an older Clear Column', (select value from score where enrollment_id = e and assessment_id = pts), 8::numeric);
    perform pg_temp.expect('the other student''s older mark goes', (select count(*)::int from score where enrollment_id = e2 and assessment_id = pts), 0);
    -- A points save through upsert_tag_score that is refused deletes no competency row.
    perform set_config('role', 'postgres', true);
    insert into tag_score (enrollment_id, assessment_id, tag_id, value, modifier) values (e, pts, tg, 2, 0);
    perform set_config('role', 'authenticated', true);
    perform public.upsert_tag_score(e, pts, tg, 1, 0::smallint, null, p_made_ms_ago => 2 * hour);
    perform pg_temp.expect('an older points save through upsert_tag_score deletes nothing', (select count(*)::int from tag_score where enrollment_id = e and assessment_id = pts), 1);
    -- No age (the released app): a Clear Column clears everything, as before.
    perform public.clear_column_scores(p_assessment_id => pts);
    perform pg_temp.expect('a Clear Column with no age clears the column, as before', (select count(*)::int from score where assessment_id = pts), 0);

    -- 11. Another teacher's marks: as before this file.
    perform public.clear_score(eb, pb, p_made_ms_ago => 0);
    begin
        perform public.set_rubric_check(eb, (b->>'assessment_rubric')::uuid, (b->>'criterion_check')::uuid, false);
        raise exception 'FAILED: A unticked a box on B''s student';
    exception when invalid_parameter_value then
        raise notice 'ok: A unticking a box on B''s student is refused, as before (the rubric is not A''s)';
    end;
    perform public.clear_row_scores(eb, (b->>'course')::uuid);
    perform public.clear_column_scores(pb);
    perform pg_temp.expect('A keeps no time for B''s marks', (select count(*)::int from mark_change where enrollment_id = eb), 0);
    begin
        perform public.upsert_score(eb, pb, 1, p_made_ms_ago => 0);
        raise exception 'FAILED: A saved a mark on B''s student';
    exception when insufficient_privilege then
        raise notice 'ok: A saving a mark on B''s student is refused, as before';
    end;
    begin
        perform public.set_score_status(eb, pb, 'NS');
        raise exception 'FAILED: A set a status on B''s student';
    exception when insufficient_privilege then
        raise notice 'ok: A setting a status on B''s student is refused, as before';
    end;

    -- 12. A visitor sees nothing.
    perform set_config('role', 'anon', true);
    begin
        perform 1 from mark_change limit 1;
        raise exception 'FAILED: a visitor read mark_change';
    exception when insufficient_privilege then
        raise notice 'ok: a visitor cannot read the times';
    end;
end
$cases$;
rollback;

-- B's marks, as postgres: untouched by A's calls (each ran in A's transaction, rolled back above, and refused anyway).
select pg_temp.expect('B''s rows are as seeded', (select count(*)::int from public.score s join public.enrollment en on en.id = s.enrollment_id
    join public.course c on c.id = en.course_id where c.teacher_id = '00000000-0000-4000-8000-00000000000b' and s.value is not null) > 0, true);
