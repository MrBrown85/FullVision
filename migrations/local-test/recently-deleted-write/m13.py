H13 = '''
-- 2026121714_hidden_from_lists.sql: the app's other reads leave out a hidden assessment (2026-12-17). Not applied.
-- Fifth of seven (docs/plans/recently-deleted-plan.md, section 3).
--
-- == What broke, and why this file ==
-- As 2026121712 and 13: once 2026121716 hides a deleted assessment, every list of a class's work, feedback,
-- recordings, returns, handouts, copies, quizzes, DIBELS and groups must leave it out. Most of these run as their
-- owner, so row security hides nothing.
--
-- == What it changes ==
-- list_course_submissions (and so list_course_submissions_since, which reads it), list_course_feedback,
-- list_course_recordings, list_course_grade_returns, list_course_resources, list_course_dibels and list_team_requests
-- leave out a hidden piece and every row of it. list_assessment_copies leaves out a hidden copy. Given a hidden
-- piece's id, list_assessment_markup, list_quiz, list_quiz_tries and list_quiz_pictures answer as for one that does
-- not exist (P0002), and list_quiz_written with nothing. get_submission_writing answers P0002 for work on one.
-- fv_status_counts, course_draft_count and _push_class_to_grade (the To Grade count) leave it out.
-- list_no_school_days leaves out a hidden piece's moves. fv_private.bulletin_json shows no linked piece while it is
-- hidden. list_course_grade_returns and
-- course_draft_count start from 2026121701's text (Take Back).
--
-- == What it does to existing rows ==
-- Nothing.
--
-- == What applying it accepts ==
-- Nothing changes until 2026121716 hides a piece.
--
-- == The checks it makes first ==
-- PostgreSQL 17; 2026121711 is applied; every function it replaces is live's or this file's; the running role owns
-- them.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, version (17 only), search path. ASCII only.
--
-- == Locks ==
-- None beyond replacing the functions.
--
-- == How to apply ==
-- After 2026121713, as its own migration named hidden_from_lists. Undo: local-test/recently-deleted-14-undo.sql.
--
-- One transaction: all or nothing. Safe to run twice.
'''
GONE = "or exists (select 1 from assessment hx where hx.id = p_assessment_id and hx.deleted_at is not null) then   -- 2026121714"
cs = F('public.list_course_submissions')
cs.sub("              from assessment a where a.course_id = p_course_id), '[]'::jsonb),",
       "              from assessment a where a.course_id = p_course_id and a.deleted_at is null), '[]'::jsonb),   -- 2026121714")
cs.sub("              from submission s where s.course_id = p_course_id and s.state = 'sent'), '[]'::jsonb),",
       "              from submission s where s.course_id = p_course_id and s.state = 'sent'\n               and %s), '[]'::jsonb)," % nh('s.assessment_id').replace('public.', ''))
cs.sub("             where s.course_id = p_course_id and s.state = 'sending' and s.sent_by = 'teacher'\n",
       "             where s.course_id = p_course_id and s.state = 'sending' and s.sent_by = 'teacher'\n               and %s\n" % nh('s.assessment_id').replace('public.', ''))
fb = F('public.list_course_feedback')
fb.sub("              from markup m join assessment a on a.id = m.assessment_id where m.course_id = p_course_id), '[]'::jsonb),",
       "              from markup m join assessment a on a.id = m.assessment_id and a.deleted_at is null   -- 2026121714\n             where m.course_id = p_course_id), '[]'::jsonb),")
fb.sub("              from revision_request r where r.course_id = p_course_id), '[]'::jsonb),",
       "              from revision_request r where r.course_id = p_course_id and %s), '[]'::jsonb)," % nh('r.assessment_id').replace('public.', ''))
fb.sub("             where f.course_id = p_course_id and c.reflect_on_feedback), '[]'::jsonb));",
       "             where f.course_id = p_course_id and c.reflect_on_feedback\n               and %s), '[]'::jsonb));" % nh('f.assessment_id').replace('public.', ''))
rc = F('public.list_course_recordings')
rc.sub("             where a.course_id = p_course_id\n               and (a.takes_recording",
       "             where a.course_id = p_course_id and a.deleted_at is null   -- 2026121714\n               and (a.takes_recording")
rc.sub("             where s.course_id = p_course_id and s.state = 'sent'), '[]'::jsonb),",
       "             where s.course_id = p_course_id and s.state = 'sent'\n               and %s), '[]'::jsonb)," % nh('s.assessment_id').replace('public.', ''))
rc.sub("             where s.course_id = p_course_id and s.state = 'sent'), '[]'::jsonb));",
       "             where s.course_id = p_course_id and s.state = 'sent'\n               and %s), '[]'::jsonb));" % nh('s.assessment_id').replace('public.', ''))
gr = F('public.list_course_grade_returns')
gr.sub("              join assessment a on a.id = g.assessment_id\n", "              join assessment a on a.id = g.assessment_id and a.deleted_at is null   -- 2026121714\n")
rs_ = F('public.list_course_resources')
rs_.sub("         where r.course_id = p_course_id\n", "         where r.course_id = p_course_id\n           and %s   -- 2026121714\n" % nh('r.assessment_id').replace('public.', ''))
ac = F('public.list_assessment_copies')
ac.sub("       and a.copy_group = p_copy_group\n", "       and a.copy_group = p_copy_group\n       and a.deleted_at is null   -- 2026121714\n")
mk = F('public.list_assessment_markup')
mk.sub("    if not fv_owns_assessment(p_assessment_id) then", "    if not fv_owns_assessment(p_assessment_id)\n       " + GONE)
lq = F('public.list_quiz')
lq.sub("    if not fv_owns_assessment(p_assessment_id) then raise", "    if not fv_owns_assessment(p_assessment_id)\n       " + GONE + "\n        raise")
lt = F('public.list_quiz_tries')
lt.sub("    if not fv_owns_assessment(p_assessment_id) then raise", "    if not fv_owns_assessment(p_assessment_id)\n       " + GONE + "\n        raise")
lpic = F('public.list_quiz_pictures')
lpic.sub("    if not fv_owns_assessment(p_assessment_id) then", "    if not fv_owns_assessment(p_assessment_id)\n       " + GONE)
lw = F('public.list_quiz_written')
lw.sub("     where w.assessment_id = p_assessment_id and w.mark is not null;",
       "     where w.assessment_id = p_assessment_id and w.mark is not null\n       and %s;   -- 2026121714" % nh('w.assessment_id').replace('public.', ''))
dib = F('public.list_course_dibels')
dib.sub("    join enrollment e on e.id = d.enrollment_id\n", "    join enrollment e on e.id = d.enrollment_id\n    join assessment a on a.id = d.assessment_id and a.deleted_at is null   -- 2026121714\n")
tr_ = F('public.list_team_requests')
tr_.sub("         where t.course_id = p_course_id and t.state in ('asking', 'ok')), '[]'::jsonb));",
        "         where t.course_id = p_course_id and t.state in ('asking', 'ok')\n           and %s), '[]'::jsonb));   -- 2026121714" % nh('t.assessment_id').replace('public.', ''))
sw = F('public.get_submission_writing')
sw.sub("      join assessment a on a.id = s.assessment_id\n", "      join assessment a on a.id = s.assessment_id and a.deleted_at is null   -- 2026121714\n")
sc_ = F('public.fv_status_counts')
sc_.sub("    for a in select id from assessment where course_id = p_course_id loop",
        "    for a in select id from assessment where course_id = p_course_id and deleted_at is null loop   -- 2026121714")
dc = F('public.course_draft_count')
dc.sub("      join assessment a on a.id = g.assessment_id\n", "      join assessment a on a.id = g.assessment_id and a.deleted_at is null   -- 2026121714\n")
pg_ = F('public._push_class_to_grade')
pg_.sub("             where a.score_mode <> 'dibels' and (p_assessment_id is null or a.id = p_assessment_id)),",
        "             where a.score_mode <> 'dibels' and (p_assessment_id is null or a.id = p_assessment_id)\n               and a.deleted_at is null),   -- 2026121714: not in Recently Deleted")
ns = F('public.list_no_school_days')
ns.sub("    select coalesce(jsonb_object_agg(to_char(d.day, 'YYYY-MM-DD'), d.moves), '{}'::jsonb)",
       """    -- 2026121714: a move of a piece in Recently Deleted is left out (it is kept, and shown again after a restore).
    select coalesce(jsonb_object_agg(to_char(d.day, 'YYYY-MM-DD'), coalesce((
               select jsonb_agg(x.move order by x.n) from jsonb_array_elements(d.moves) with ordinality as x(move, n)
                where not exists (select 1 from assessment hx where hx.id::text = x.move->>'aid' and hx.deleted_at is not null)),
               '[]'::jsonb)), '{}'::jsonb)""")
bj = F('fv_private.bulletin_json')
bj.sub("       'assessment_id', b.assessment_id, 'reactions_on'",
       "       -- 2026121714: no linked piece while it is in Recently Deleted\n       'assessment_id', (select x.id from assessment x where x.id = b.assessment_id and x.deleted_at is null), 'reactions_on'")
B13 = '-- == 2. The lists ==\n' + '\n'.join(f.sql() for f in (cs, fb, rc, gr, rs_, ac, mk, lq, lt, lpic, lw, dib, tr_, sw, sc_, dc, pg_, ns, bj))
write('2026121714_hidden_from_lists.sql', H13, B13)
