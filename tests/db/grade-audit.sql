-- The grade audit written by the database (migrations/2026121004_grade_audit_by_trigger.sql) and the history of
-- rubric levels, competency levels and ticks (migrations/2026121005_mark_audit.sql), tested as teacher A on the seeded
-- class (tests/db/run.mjs runs it inside a transaction it rolls back).
--
-- Each step runs one statement as a role, then counts score_audit, term_rating_audit and mark_audit rows as the
-- owner. The answer is one object per step: what was wanted, what came back (rows written, or the error that refused
-- it).

-- One statement as a role: {"rows": [score_audit, term_rating_audit, mark_audit] written, "state": the error's code
-- or null}.
create function rls_test.audit_step(p_sql text, p_role text, p_uid uuid) returns jsonb
language plpgsql
as $$
declare
    _s0 bigint := (select count(*) from public.score_audit);
    _t0 bigint := (select count(*) from public.term_rating_audit);
    _m0 bigint := (select count(*) from public.mark_audit);
    _state text;
begin
    begin
        perform set_config('request.jwt.claims', coalesce(json_build_object('sub', p_uid, 'role', p_role)::text, ''), true);
        perform set_config('role', p_role, true);
        execute p_sql;
    exception when others then
        get stacked diagnostics _state = returned_sqlstate;
    end;
    perform set_config('role', 'none', true);
    perform set_config('request.jwt.claims', '', true);
    return jsonb_build_object('rows', jsonb_build_array((select count(*) from public.score_audit) - _s0,
                                                        (select count(*) from public.term_rating_audit) - _t0,
                                                        (select count(*) from public.mark_audit) - _m0),
                              'state', _state);
end;
$$;

create function rls_test.grade_audit(p jsonb, p_a uuid) returns jsonb
language plpgsql
as $$
declare
    e1 uuid := p->>'enrollment';   e2 uuid := p->>'enrollment2';  c uuid := p->>'course';
    pts uuid := p->>'assessment';  prof uuid := p->>'assessment_prof';  rub uuid := p->>'assessment_rubric';
    tr uuid := p->>'term_rating';  sec uuid := p->>'section';  tg uuid := p->>'tag';
    crit uuid := p->>'criterion';  chk uuid := p->>'criterion_check';
    _steps jsonb;
    _s jsonb;
    _r jsonb;
    _out jsonb := '[]';
begin
    -- [label, sql, role, score_audit rows, term_rating_audit rows, error code]. Rows: one per real change, none for a
    -- no-op. A score deleted (Clear Row, Clear Column, a piece deleted for good) is logged old -> nothing and keeps its
    -- history (2026121710).
    _steps := jsonb_build_array(
        -- Straight to the tables, as /rest/v1/score and /rest/v1/term_rating would.
        jsonb_build_array('direct: insert a score with a value', format('insert into public.score (enrollment_id, assessment_id, value) values (%L, %L, 3)', e2, rub), 'authenticated', 1, 0, null),
        jsonb_build_array('direct: update its value', format('update public.score set value = 4 where enrollment_id = %L and assessment_id = %L', e2, rub), 'authenticated', 1, 0, null),
        jsonb_build_array('direct: update it to the same value', format('update public.score set value = 4 where enrollment_id = %L and assessment_id = %L', e2, rub), 'authenticated', 0, 0, null),
        jsonb_build_array('direct: update its comment only', format('update public.score set comment = %L where enrollment_id = %L and assessment_id = %L', 'Alpha words', e2, rub), 'authenticated', 0, 0, null),
        jsonb_build_array('direct: update a term rating''s narrative', format('update public.term_rating set narrative_html = %L where id = %L', 'Alpha changed', tr), 'authenticated', 0, 1, null),
        jsonb_build_array('direct: update a term rating''s updated_at only', format('update public.term_rating set updated_at = now() where id = %L', tr), 'authenticated', 0, 0, null),
        jsonb_build_array('direct: insert a term rating with lates', format('insert into public.term_rating (enrollment_id, term, lates) values (%L, 4, 2)', e2), 'authenticated', 0, 1, null),
        -- No one may write an audit row of their own.
        jsonb_build_array('helper _score_audit_diff', format('select public._score_audit_diff(%L, 1, 99, null, null)', p->>'score'), 'authenticated', 0, 0, '42883'),
        jsonb_build_array('helper _term_rating_audit_field', format('select public._term_rating_audit_field(%L, %L, %L, %L)', tr, 'narrative_html', 'made', 'up'), 'authenticated', 0, 0, '42883'),
        jsonb_build_array('fv_private.term_rating_audit_field', format('select fv_private.term_rating_audit_field(%L, %L, %L, %L)', tr, 'narrative_html', 'made', 'up'), 'authenticated', 0, 0, '42501'),
        jsonb_build_array('fv_private.score_audit_row', 'select fv_private.score_audit_row()', 'authenticated', 0, 0, '42501'),
        jsonb_build_array('fv_private.term_rating_audit_row', 'select fv_private.term_rating_audit_row()', 'authenticated', 0, 0, '42501'),
        jsonb_build_array('insert into score_audit', format('insert into public.score_audit (score_id, new_value) values (%L, 1)', p->>'score'), 'authenticated', 0, 0, '42501'),
        jsonb_build_array('insert into term_rating_audit', format('insert into public.term_rating_audit (term_rating_id, field_changed) values (%L, %L)', tr, 'x'), 'authenticated', 0, 0, '42501'),
        -- The seven functions.
        jsonb_build_array('upsert_score new', format('select public.upsert_score(%L, %L, 5)', e2, pts), 'authenticated', 1, 0, null),
        jsonb_build_array('upsert_score same', format('select public.upsert_score(%L, %L, 5)', e2, pts), 'authenticated', 0, 0, null),
        jsonb_build_array('upsert_score change', format('select public.upsert_score(%L, %L, 7)', e2, pts), 'authenticated', 1, 0, null),
        jsonb_build_array('upsert_score modifier only', format('select public.upsert_score(%L, %L, 7, 1::smallint)', e2, pts), 'authenticated', 0, 0, null),
        jsonb_build_array('set_score_status new', format('select public.set_score_status(%L, %L, %L)', e2, prof, 'LATE'), 'authenticated', 1, 0, null),
        jsonb_build_array('set_score_status same', format('select public.set_score_status(%L, %L, %L)', e2, prof, 'LATE'), 'authenticated', 0, 0, null),
        jsonb_build_array('set_score_status change', format('select public.set_score_status(%L, %L, %L)', e2, prof, 'EXC'), 'authenticated', 1, 0, null),
        jsonb_build_array('clear_score (row kept for its comment)', format('select public.clear_score(%L, %L)', e1, pts), 'authenticated', 1, 0, null),
        jsonb_build_array('clear_score again', format('select public.clear_score(%L, %L)', e1, pts), 'authenticated', 0, 0, null),
        jsonb_build_array('clear_row_scores: one row for each score it deletes', format('select public.clear_row_scores(%L, %L)', e2, c), 'authenticated', 3, 0, null),
        jsonb_build_array('upsert_score before the column is cleared', format('select public.upsert_score(%L, %L, 3)', e2, pts), 'authenticated', 1, 0, null),
        jsonb_build_array('clear_column_scores: one row for the score it clears', format('select public.clear_column_scores(%L)', pts), 'authenticated', 1, 0, null),
        jsonb_build_array('save_term_attendance new', format('select public.save_term_attendance(%L, 1, 3, 0)', e2), 'authenticated', 0, 2, null),
        jsonb_build_array('save_term_attendance same', format('select public.save_term_attendance(%L, 1, 3, 0)', e2), 'authenticated', 0, 0, null),
        jsonb_build_array('save_term_attendance change', format('select public.save_term_attendance(%L, 1, 4, 0)', e2), 'authenticated', 0, 1, null),
        jsonb_build_array('save_term_rating: narrative, a dimension and a strength', format('select public.save_term_rating(%L, 1, %L::jsonb)', e2,
            jsonb_build_object('narrative_html', 'Alpha grew', 'dimensions', jsonb_build_array(jsonb_build_object('section_id', sec, 'rating', 2)), 'strength_tags', jsonb_build_array(tg))), 'authenticated', 0, 3, null),
        jsonb_build_array('save_term_rating the same', format('select public.save_term_rating(%L, 1, %L::jsonb)', e2,
            jsonb_build_object('narrative_html', 'Alpha grew', 'dimensions', jsonb_build_array(jsonb_build_object('section_id', sec, 'rating', 2)), 'strength_tags', jsonb_build_array(tg))), 'authenticated', 0, 0, null),
        jsonb_build_array('save_term_rating new, no social traits', format('select public.save_term_rating(%L, 3, %L::jsonb)', e2,
            jsonb_build_object('narrative_html', 'Alpha T3')), 'authenticated', 0, 1, null),
        -- Rubric levels, competency levels and ticks (2026121005): the seventh number is mark_audit rows (0 above).
        -- One per change of level, modifier or tick; a cleared mark writes level -> null and keeps its history.
        jsonb_build_array('mark: upsert_rubric_score new', format('select public.upsert_rubric_score(%L, %L, %L, 3)', e2, rub, crit), 'authenticated', 0, 0, null, 1),
        jsonb_build_array('mark: upsert_rubric_score same', format('select public.upsert_rubric_score(%L, %L, %L, 3)', e2, rub, crit), 'authenticated', 0, 0, null, 0),
        jsonb_build_array('mark: upsert_rubric_score comment only', format('select public.upsert_rubric_score(%L, %L, %L, 3, 0::smallint, %L)', e2, rub, crit, 'Alpha words'), 'authenticated', 0, 0, null, 0),
        jsonb_build_array('mark: upsert_rubric_score modifier only', format('select public.upsert_rubric_score(%L, %L, %L, 3, 1::smallint)', e2, rub, crit), 'authenticated', 0, 0, null, 1),
        jsonb_build_array('mark: upsert_rubric_score cleared, kept for its comment', format('select public.upsert_rubric_score(%L, %L, %L, null)', e2, rub, crit), 'authenticated', 0, 0, null, 1),
        jsonb_build_array('mark: upsert_tag_score new', format('select public.upsert_tag_score(%L, %L, %L, 2)', e2, prof, tg), 'authenticated', 0, 0, null, 1),
        jsonb_build_array('mark: set_rubric_check on', format('select public.set_rubric_check(%L, %L, %L, true)', e2, rub, chk), 'authenticated', 0, 0, null, 1),
        jsonb_build_array('mark: set_rubric_check on again', format('select public.set_rubric_check(%L, %L, %L, true)', e2, rub, chk), 'authenticated', 0, 0, null, 0),
        jsonb_build_array('mark: set_rubric_check off', format('select public.set_rubric_check(%L, %L, %L, false)', e2, rub, chk), 'authenticated', 0, 0, null, 1),
        jsonb_build_array('mark: direct update of a level', format('update public.rubric_score set value = 4 where enrollment_id = %L and assessment_id = %L', e1, rub), 'authenticated', 0, 0, null, 1),
        -- A move to another student: the old cell cleared and the new one set.
        jsonb_build_array('mark: a tick moved to another student', format('update public.rubric_check_score set enrollment_id = %L where enrollment_id = %L and assessment_id = %L', e2, e1, rub), 'authenticated', 0, 0, null, 2),
        jsonb_build_array('mark: clear_column_scores (one level, one row with none)', format('select public.clear_column_scores(%L)', rub), 'authenticated', 0, 0, null, 1),
        jsonb_build_array('mark: direct delete of a competency level', format('delete from public.tag_score where enrollment_id = %L and assessment_id = %L', e1, prof), 'authenticated', 0, 0, null, 1),
        -- Deleted, a piece only goes to Recently Deleted: nothing under it changes (2026121716).
        jsonb_build_array('mark: delete_assessment hides, nothing logged', format('select public.delete_assessment(%L)', rub), 'authenticated', 0, 0, null, 0),
        -- Deleted for good: each mark it held is logged removed, and its history is kept (the one tick left).
        jsonb_build_array('mark: delete_assessment_forever', format('select public.delete_assessment_forever(%L, (select deleted_at from public.assessment where id = %L))', rub, rub), 'authenticated', 0, 0, null, 1),
        jsonb_build_array('mark: insert into mark_audit', format('insert into public.mark_audit (kind, enrollment_id, assessment_id, course_id, target_id, new_value) values (%L, %L, %L, %L, %L, 1)', 'rubric', e1, rub, c, crit), 'authenticated', 0, 0, '42501', 0),
        jsonb_build_array('mark: fv_private.mark_audit_row', 'select fv_private.mark_audit_row()', 'authenticated', 0, 0, '42501', 0)
    );
    for _s in select * from jsonb_array_elements(_steps) loop
        _r := rls_test.audit_step(_s->>1, _s->>2, p_a);
        _out := _out || jsonb_build_object('step', _s->>0,
            'want', jsonb_build_object('rows', jsonb_build_array(_s->3, _s->4, coalesce(_s->6, '0')), 'state', _s->5), 'got', _r);
    end loop;
    return _out;
end;
$$;
