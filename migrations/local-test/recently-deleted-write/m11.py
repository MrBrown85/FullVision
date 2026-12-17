H11 = '''
-- 2026121711_assessment_deleted_at.sql: an assessment can be hidden; the student page leaves a hidden one out
-- (2026-12-17). Not applied. Second of seven (docs/plans/recently-deleted-plan.md, sections 2 and 3).
--
-- == What broke, and why this file ==
-- A deleted assessment is gone at once, with every score, comment and piece of work under it. Colin, 2026-12-10:
-- teachers "need to be able to control-z to undo if they delete columns by accident", and a 30-day Recently
-- Deleted. A deleted assessment becomes hidden: assessment.deleted_at, as a class has. This file adds the columns
-- and makes the student page leave a hidden piece out. Nothing hides a piece until 2026121716, so applying this
-- changes nothing anyone sees.
--
-- == What it changes ==
-- 1. assessment.deleted_at (when it was hidden, the server's clock) and assessment.deleted_changed_at (when the
--    newest delete or restore of it was made), both null; a partial index on the hidden ones.
-- 2. student_submit._listed, the check that hides a Draft, also hides a hidden piece. Most student routes go
--    through it, directly or through _work_window and _quiz_window.
-- 3. The eight routes that reach a piece without it say not_found for a hidden one, as for a piece that does not
--    exist: quiz_fix, reply, revision_start, revision_finish, revision_unsend, seen, teacher_original_link and
--    rec_take_list. reply and revision_start start from 2026121702's text (Take Back), which must be applied first.
--    The helpers _grading_started, _group_members, _rec_returned, _returned_grade, _row_owner and
--    _team_teacher_group are left as they are: routes reach them only for a piece already checked, and
--    _grading_started also guards change_groups.
--
-- == What it does to existing rows ==
-- Nothing: two nullable columns with no default, so no rewrite.
--
-- == What applying it accepts ==
-- Nothing changes until 2026121716 hides a piece.
--
-- == The checks it makes first ==
-- PostgreSQL 17; every function it relies on and replaces is live's (with 2026121702 and 2026121710 applied) or,
-- on a second run, this file's; the running role owns them. Its last step checks the functions and the columns.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, version (17 only), search path. ASCII only.
--
-- == Locks ==
-- assessment's lock for an instant (two nullable columns), and the index is built under it: a few thousand rows.
--
-- == How to apply ==
-- After 2026121710, as its own migration named assessment_deleted_at. Undo: local-test/recently-deleted-11-undo.sql
-- (refuses while any piece is hidden).
--
-- One transaction: all or nothing. Safe to run twice.
'''
NF = "return jsonb_build_object('ok', false, 'error', 'not_found');"
lst = F('student_submit._listed').sub('''       and (p_assessment.date_assigned is null or p_assessment.date_assigned <= p_today)''',
    '''       and (p_assessment.date_assigned is null or p_assessment.date_assigned <= p_today)
       -- 2026121711: not in Recently Deleted
       and p_assessment.deleted_at is null''')
qf = F('student_submit.quiz_fix').sub("and exists (select 1 from assessment a where a.id = z.assessment_id and a.course_id = (_s->>'course_id')::uuid) for key share;",
    "and exists (select 1 from assessment a where a.id = z.assessment_id and a.course_id = (_s->>'course_id')::uuid\n                     and a.deleted_at is null) for key share;   -- 2026121711: not in Recently Deleted")
rp = F('student_submit.reply').sub('''    select * into _f from feedback_reflection
     where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id and course_id = (_in->>'course_id')::uuid
       for update;''', '''    -- 2026121711: a piece in Recently Deleted is not there
    if exists (select 1 from assessment a where a.id = p_assessment_id and a.deleted_at is not null) then
        %s
    end if;
    select * into _f from feedback_reflection
     where assessment_id = p_assessment_id and enrollment_id = p_enrollment_id and course_id = (_in->>'course_id')::uuid
       for update;''' % NF)
rs = F('student_submit.revision_start').sub("    select * into _a from assessment where id = p_assessment_id and course_id = _course.id;",
    "    -- 2026121711: not one in Recently Deleted\n    select * into _a from assessment where id = p_assessment_id and course_id = _course.id and deleted_at is null;")
rf = F('student_submit.revision_finish').sub('''    if (select a.students_send from assessment a where a.id = _sub.assessment_id) = 'nothing' then''',
    '''    -- 2026121711: a piece in Recently Deleted is not there
    if exists (select 1 from assessment a where a.id = _sub.assessment_id and a.deleted_at is not null) then
        %s
    end if;
    if (select a.students_send from assessment a where a.id = _sub.assessment_id) = 'nothing' then''' % NF)
ru = F('student_submit.revision_unsend').sub("    if not exists (select 1 from assessment a where a.id = p_assessment_id and a.course_id = _course) then",
    "    if not exists (select 1 from assessment a where a.id = p_assessment_id and a.course_id = _course\n                                                   and a.deleted_at is null) then   -- 2026121711")
sn = F('student_submit.seen').sub("       and a.score_mode <> 'dibels'\n", "       and a.score_mode <> 'dibels'\n       and a.deleted_at is null   -- 2026121711: not in Recently Deleted\n")
to = F('student_submit.teacher_original_link').sub("      join assessment a on a.id = s.assessment_id\n",
    "      join assessment a on a.id = s.assessment_id and a.deleted_at is null   -- 2026121711\n")
rt = F('student_submit.rec_take_list').sub("         where t.enrollment_id = p_enrollment_id and (p_assessment_id is null or t.assessment_id = p_assessment_id)), '[]'::jsonb));",
    "         where t.enrollment_id = p_enrollment_id and (p_assessment_id is null or t.assessment_id = p_assessment_id)\n           -- 2026121711: not a piece in Recently Deleted\n           and exists (select 1 from assessment a where a.id = t.assessment_id and a.deleted_at is null)), '[]'::jsonb));")
B11 = '''-- == 2. The two columns ==
alter table public.assessment add column if not exists deleted_at timestamptz;
alter table public.assessment add column if not exists deleted_changed_at timestamptz;
create index if not exists assessment_deleted_idx on public.assessment (deleted_at) where deleted_at is not null;

-- == 3. The student page: _listed, and the eight routes that reach a piece without it ==
''' + '\n'.join(f.sql() for f in (lst, qf, rp, rs, rf, ru, sn, to, rt))
X11 = cols_check('assessment', ['deleted_at', 'deleted_changed_at'], 'a new column is missing') + '''    if to_regclass('public.assessment_deleted_idx') is null then
        _bad := _bad || 'the index is missing'::text;
    end if;
'''
write('2026121711_assessment_deleted_at.sql', H11, B11, final_extra=X11)
