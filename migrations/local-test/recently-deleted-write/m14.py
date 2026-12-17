H14 = '''
-- 2026121715_writes_leave_hidden_whole.sql: writes that reach a whole class leave a hidden assessment as it is
-- (2026-12-17). Not applied. Sixth of seven (docs/plans/recently-deleted-plan.md, section 2).
--
-- == What broke, and why this file ==
-- A piece in Recently Deleted must come back whole with Restore. Three writes would damage it without naming it,
-- and three more would count it:
--   clear_row_scores (Clear Row) deletes a student's marks on every piece of the class. Its Undo puts back only
--   what the screen had, so a hidden piece's marks would be lost.
--   fv_private.term_rating_lists replaces a report comment's mentions with the list the app sends, which lacks a
--   hidden piece: saving the comment would drop the mention for good.
--   fv_private.bulletin_patched: a bulletin loaded before its piece was deleted is saved with assessment_id null
--   (the piece is no longer among the choices), which would drop its link.
--   delete_category and save_categories refuse while any piece uses the category, hidden ones included.
--   duplicate_assessment would copy a hidden piece.
--
-- == What it changes ==
-- clear_row_scores takes only pieces not hidden. term_rating_lists keeps the mentions of hidden pieces, and of
-- observations linked to them, and its history compares the lists without them. bulletin_patched keeps a link to a
-- hidden piece when a patch sends null, unless the same patch makes the bulletin an announcement. delete_category
-- and save_categories count pieces not hidden (a hidden piece's category is then set to none, as any piece's is).
-- duplicate_assessment refuses a hidden piece (P0002). duplicate_course copies no assessment, so it is unchanged.
--
-- == What it does to existing rows ==
-- Nothing.
--
-- == What applying it accepts ==
-- Nothing changes until 2026121716 hides a piece.
--
-- == The checks it makes first ==
-- PostgreSQL 17; 2026121714 is applied; every function it replaces is live's or this file's; the running role owns
-- them.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, version (17 only), search path. ASCII only.
--
-- == Locks ==
-- None beyond replacing the functions.
--
-- == How to apply ==
-- After 2026121714, as its own migration named writes_leave_hidden_whole. Undo:
-- local-test/recently-deleted-15-undo.sql.
--
-- One transaction: all or nothing. Safe to run twice.
'''
cr = F('public.clear_row_scores')
cr.sub("       and assessment_id in (select id from assessment where course_id = p_course_id);",
       "       and assessment_id in (select id from assessment where course_id = p_course_id and deleted_at is null);", 3)
cr.sub("    perform fv_private.class_lock_first(array[p_course_id]);\n",
       "    perform fv_private.class_lock_first(array[p_course_id]);\n    -- 2026121715: a piece in Recently Deleted keeps its marks, to come back whole.\n")
tl = F('fv_private.term_rating_lists')
KA = nh('term_rating_assessment.assessment_id').replace('public.', '')
tl.sub("(select string_agg(assessment_id::text, ',' order by assessment_id) from term_rating_assessment where term_rating_id = p_tr_id),",
       "(select string_agg(assessment_id::text, ',' order by assessment_id) from term_rating_assessment\n              where term_rating_id = p_tr_id and %s)," % KA)
tl.sub("        delete from term_rating_assessment where term_rating_id = p_tr_id;\n",
       "        -- 2026121715: a mention of a piece in Recently Deleted is kept (the app's list lacks it).\n        delete from term_rating_assessment where term_rating_id = p_tr_id and %s;\n" % KA)
KO = nho('term_rating_observation.observation_id').replace('public.', '')
tl.sub("(select string_agg(observation_id::text, ',' order by observation_id) from term_rating_observation where term_rating_id = p_tr_id),",
       "(select string_agg(observation_id::text, ',' order by observation_id) from term_rating_observation\n              where term_rating_id = p_tr_id and %s)," % KO)
tl.sub("        delete from term_rating_observation where term_rating_id = p_tr_id;\n",
       "        -- 2026121715: and so is one of an observation linked to such a piece.\n        delete from term_rating_observation where term_rating_id = p_tr_id and %s;\n" % KO)
bp = F('fv_private.bulletin_patched')
bp.sub("        else p_b.assessment_id := _t::uuid;\n",
       """        else
          -- 2026121715: a bulletin loaded before its piece went to Recently Deleted is saved with no piece chosen;
          -- the link is kept, unless the same patch makes it an announcement.
          if _t is null and (_p->>'kind') is distinct from 'announcement'
             and exists (select 1 from assessment x where x.id = p_b.assessment_id and x.deleted_at is not null) then
            null;
          else
            p_b.assessment_id := _t::uuid;
          end if;
""")
dcat = F('public.delete_category')
dcat.sub("       and exists (select 1 from assessment where category_id = p_id)\n",
         "       and exists (select 1 from assessment where category_id = p_id and deleted_at is null)   -- 2026121715\n")
scat = F('public.save_categories')
scat.sub("           and exists (select 1 from assessment a where a.category_id = c.id)\n",
         "           and exists (select 1 from assessment a where a.category_id = c.id and a.deleted_at is null)   -- 2026121715\n")
da = F('public.duplicate_assessment')
da.sub("     where id = p_src_id;\n    if _course is null then raise",
       "     where id = p_src_id and deleted_at is null;   -- 2026121715: not one in Recently Deleted\n    if _course is null then raise")
B14 = '-- == 2. The writes ==\n' + '\n'.join(f.sql() for f in (cr, tl, bp, dcat, scat, da))
write('2026121715_writes_leave_hidden_whole.sql', H14, B14)
