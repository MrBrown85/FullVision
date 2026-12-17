H12 = '''
-- 2026121712_hidden_from_class_load.sql: the class a teacher loads leaves out a hidden assessment (2026-12-17).
-- Not applied. Third of seven (docs/plans/recently-deleted-plan.md, section 3).
--
-- == What broke, and why this file ==
-- Once 2026121716 hides a deleted assessment instead of deleting it, every read that lists a class's pieces must
-- leave it out, with what hangs on it. Most read functions run as their owner, so row security hides nothing.
-- This file: the class bundle (about 30 KB alone), and get_gradebook. 2026121713 and 14 do the other reads.
--
-- == What it changes ==
-- get_class_bundle: a hidden piece is left out, so its scores, levels, ticks, prints, tags and quiz counts go with
-- it; so are the observations linked to it (and their count), report comments' mentions of it and of those
-- observations, and the three newest observations of each student. It gains recently_deleted: how many pieces the
-- class's Recently Deleted holds.
-- get_gradebook: the same.
--
-- == What it does to existing rows ==
-- Nothing.
--
-- == What applying it accepts ==
-- Nothing changes until 2026121716 hides a piece.
--
-- == The checks it makes first ==
-- PostgreSQL 17; 2026121711 is applied (its _listed); every function it replaces is live's or this file's; the
-- running role owns them.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, version (17 only), search path. ASCII only.
--
-- == Locks ==
-- None beyond replacing the functions.
--
-- == How to apply ==
-- After 2026121711, as its own migration named hidden_from_class_load. Undo: local-test/recently-deleted-12-undo.sql.
--
-- One transaction: all or nothing. Safe to run twice.
'''

H12b = '''
-- 2026121713_hidden_from_class_reads.sql: the reads beside the class bundle leave out a hidden assessment
-- (2026-12-17). Not applied. Fourth of seven (docs/plans/recently-deleted-plan.md, section 3).
--
-- == What broke, and why this file ==
-- As 2026121712, for the reads the app makes beside the class bundle.
--
-- == What it changes ==
-- get_observations: observations linked to a hidden piece are left out, and their count. get_learning_map and
-- get_student_profile: a hidden piece's competency levels and coverage are left out. list_course_student_profiles:
-- its three newest observations leave out those linked to a hidden piece. get_assessment_detail: a hidden piece
-- answers as one that does not exist. get_withdrawn_student_records: a withdrawn student's marks on a hidden piece,
-- and observations linked to it, are left out.
--
-- == What it does to existing rows ==
-- Nothing.
--
-- == What applying it accepts ==
-- Nothing changes until 2026121716 hides a piece.
--
-- == The checks it makes first ==
-- PostgreSQL 17; 2026121712 is applied; every function it replaces is live's or this file's; the running role owns
-- them.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, version (17 only), search path. ASCII only (an arrow in one comment of
-- get_student_profile is written ->).
--
-- == Locks ==
-- None beyond replacing the functions.
--
-- == How to apply ==
-- After 2026121712, as its own migration named hidden_from_class_reads. Undo: local-test/recently-deleted-13-undo.sql.
--
-- One transaction: all or nothing. Safe to run twice.
'''
def nh(col):   # the piece a row names is not in Recently Deleted
    return 'not exists (select 1 from public.assessment hx where hx.id = %s and hx.deleted_at is not null)' % col
def nho(col):  # the observation a row names is not linked to a piece in Recently Deleted
    return ('not exists (select 1 from public.observation ho join public.assessment hx on hx.id = ho.assessment_id\n'
            '                                                            where ho.id = %s and hx.deleted_at is not null)' % col)
cb = F('public.get_class_bundle')
cb.sub('''          from public.assessment a where a.course_id = p_course_id
    ),''', '''          from public.assessment a where a.course_id = p_course_id
           and a.deleted_at is null   -- 2026121712: not in Recently Deleted
    ),''')
cb.sub('''        select o.* from public.observation o where o.course_id = p_course_id and o.follow_up_of is null
         order by o.created_at desc limit 500''', '''        select o.* from public.observation o where o.course_id = p_course_id and o.follow_up_of is null
           and %s   -- 2026121712
         order by o.created_at desc limit 500''' % nh('o.assessment_id'))
cb.sub("        'total', (select count(*) from public.observation o where o.course_id = p_course_id and o.follow_up_of is null),",
       "        'total', (select count(*) from public.observation o where o.course_id = p_course_id and o.follow_up_of is null\n                     and %s)," % nh('o.assessment_id'))
cb.sub('''             where o.course_id = p_course_id and os.enrollment_id in (select id from enr)''',
       '''             where o.course_id = p_course_id and os.enrollment_id in (select id from enr)
               and %s   -- 2026121712''' % nh('o.assessment_id'))
cb.sub('''               'mention_assessments', coalesce((select jsonb_agg(x.assessment_id) from public.term_rating_assessment x
                                                 where x.term_rating_id = tr.id), '[]'::jsonb),
               'mention_observations', coalesce((select jsonb_agg(x.observation_id) from public.term_rating_observation x
                                                  where x.term_rating_id = tr.id), '[]'::jsonb)''',
       '''               -- 2026121712: a mention of a piece in Recently Deleted, or of an observation linked to one, is kept
               -- (fv_private.term_rating_lists) and not sent
               'mention_assessments', coalesce((select jsonb_agg(x.assessment_id) from public.term_rating_assessment x
                                                 where x.term_rating_id = tr.id and %s), '[]'::jsonb),
               'mention_observations', coalesce((select jsonb_agg(x.observation_id) from public.term_rating_observation x
                                                  where x.term_rating_id = tr.id and %s), '[]'::jsonb)''' % (nh('x.assessment_id'), nho('x.observation_id')))
cb.sub("""        'withdrawn_students', _withdrawn
    );""", """        'withdrawn_students', _withdrawn,
        -- 2026121712: how many pieces the class's Recently Deleted holds
        'recently_deleted', (select count(*) from public.assessment a where a.course_id = p_course_id and a.deleted_at is not null)
    );""")
gb = F('public.get_gradebook')
gb.sub('''      into assessments
      from assessment a where a.course_id = p_course_id;''', '''      into assessments
      from assessment a where a.course_id = p_course_id and a.deleted_at is null;   -- 2026121712''')
gb.sub('''           and a.course_id = p_course_id
    )''', '''           and a.course_id = p_course_id and a.deleted_at is null
    )''')
go = F('public.get_observations')
go.sub('''         and o.follow_up_of is null
''', '''         and o.follow_up_of is null
         and %s   -- 2026121712
''' % nh('o.assessment_id'), 2)
lm = F('public.get_learning_map')
lm.sub('''        join active_enr e on e.id = ts.enrollment_id
''', '''        join active_enr e on e.id = ts.enrollment_id
        join assessment a on a.id = ts.assessment_id and a.deleted_at is null   -- 2026121712
''')
lm.sub('''       where a.course_id = p_course_id
       group by at.tag_id''', '''       where a.course_id = p_course_id and a.deleted_at is null
       group by at.tag_id''')
sp = F('public.get_student_profile')
sp.text = sp.text.replace(chr(8594), '->')
sp.sub('''       where ts.enrollment_id = p_enrollment_id
''', '''       where ts.enrollment_id = p_enrollment_id
         and %s   -- 2026121712
''' % nh('ts.assessment_id'))
sp.sub("               where at.tag_id = t.id and a.course_id = enr.course_id) as coverage_count",
       "               where at.tag_id = t.id and a.course_id = enr.course_id and a.deleted_at is null) as coverage_count")
lp = F('public.list_course_student_profiles')
lp.sub('''                 where o.course_id = e.course_id
                   and os.enrollment_id = e.id''', '''                 where o.course_id = e.course_id
                   and os.enrollment_id = e.id
                   and %s   -- 2026121712''' % nh('o.assessment_id'))
ad = F('public.get_assessment_detail')
ad.sub("    select * into _a from assessment where id = p_assessment_id;",
       "    -- 2026121712: a piece in Recently Deleted answers as one that does not exist\n    select * into _a from assessment where id = p_assessment_id and deleted_at is null;")
wr = F('public.get_withdrawn_student_records')
wr.sub("        join public.assessment a on a.id = sc.assessment_id\n", "        join public.assessment a on a.id = sc.assessment_id and a.deleted_at is null   -- 2026121712\n")
wr.sub("        join public.assessment a on a.id = ts.assessment_id\n", "        join public.assessment a on a.id = ts.assessment_id and a.deleted_at is null\n")
wr.sub("        join public.assessment a on a.id = rs.assessment_id\n", "        join public.assessment a on a.id = rs.assessment_id and a.deleted_at is null\n")
wr.sub("       where os.enrollment_id = p_enrollment_id), '[]'::jsonb)\n  );",
       "       where os.enrollment_id = p_enrollment_id\n         and %s), '[]'::jsonb)\n  );" % nh('o.assessment_id'))
B12 = '-- == 2. The class bundle ==\n' + '\n'.join(f.sql() for f in (cb, gb))
write('2026121712_hidden_from_class_load.sql', H12, B12)
B12b = '-- == 2. What the app reads beside the class bundle ==\n' + '\n'.join(f.sql() for f in (go, lm, sp, lp, ad, wr))
write('2026121713_hidden_from_class_reads.sql', H12b, B12b)
