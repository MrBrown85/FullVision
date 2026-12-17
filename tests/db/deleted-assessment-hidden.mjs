/*
 * Recently Deleted (migrations 2026121711 to 16): a piece in Recently Deleted is in no answer a teacher's function
 * gives. Run by tests/db/run.mjs after the function tests, on the same seeded database.
 *
 * Teacher A's four pieces are hidden (deleted_at set as postgres): the points quiz, which has scores, a quiz, a sent
 * try, a returned grade, a report comment's mention and a copy group; the proficiency piece, with a competency level,
 * an observation linked to it, work sent, Mark Up, a reflection, a revision, a group, a take, a handout, a draft return
 * and, here, the class's bulletin linked to it; the rubric piece, with levels, a tick and a print; the DIBELS piece,
 * with a benchmark. Then every function a teacher may run (read from the catalog, as section 2 of run.mjs builds its
 * calls) is called with A's own ids. It fails if a hidden piece's id, or the linked observation's, is in any answer or
 * error, unless the function is named in WRITES (it acts on the piece it is given and says so) or EXEMPT below with
 * the reason. Each call is rolled back; the pieces are shown again at the end.
 *
 * The student page's routes are proved by tests/db/student-routes.mjs (its Recently Deleted journey).
 */

/* Functions given a hidden piece's id that act on it and may name it back: a write to a piece in Recently Deleted
   lands, hidden, and comes back with a restore (docs/plans/recently-deleted-plan.md, section 2). */
export const WRITES = {
  restore_assessment: 'Restore: the point is that it acts on a hidden piece.',
  delete_assessment: 'Delete: hides it.',
  delete_assessment_forever: 'Delete Forever: acts only on a hidden piece.',
  list_deleted_assessments: 'Recently Deleted itself: lists the hidden pieces.',
  update_assessment: 'An edit lands on the hidden piece.',
  return_grades: 'A Return lands on the hidden piece and answers with what it returned.',
  return_work: 'As return_grades.',
  return_for_revision: 'As return_grades.',
  take_back_return: 'A Take Back lands on the hidden piece.',
  save_quiz: 'A quiz saved from a tab still open lands on the hidden piece.',
  add_assessment_link: 'A handout link added from a tab still open lands on the hidden piece.',
  start_handout_upload: 'As add_assessment_link, for a handout file.',
  start_work_upload: "A page of a student's work added by the teacher lands on the hidden piece.",
  set_assessment_student_work: 'A setting saved from a tab still open lands on the hidden piece.',
  set_assessment_recording: 'As set_assessment_student_work.',
  start_quiz_picture_upload: 'A picture added to its quiz lands on the hidden piece.',
  finish_quiz_picture_upload: 'As start_quiz_picture_upload.',
  set_quiz_picture_description: 'As start_quiz_picture_upload.',
  set_revision_request: 'A revision request changed from a tab still open: it answers with its piece.',
  cancel_revision: 'As set_revision_request.',
};

/* Functions the app does not call, so a hidden piece in their answer is never shown (the plan, section 2). */
export const EXEMPT = {
  get_class_dashboard: 'The app no longer calls it.',
  get_report: 'The app no longer calls it.',
  get_term_rating: 'The app no longer calls it.',
};

export function testDeletedHidden({ fns, ids, planCall, callSql, attempt, psql, say, fail, AS }) {
  const a = ids.a;
  const pieces = [a.assessment, a.assessment_prof, a.assessment_rubric, a.assessment_dibels].filter(Boolean);
  const hidden = [...pieces, a.observation].filter(Boolean);
  const list = `array[${pieces.map(p => `'${p}'::uuid`).join(', ')}]`;
  psql(
    `update public.bulletin set assessment_id = '${a.assessment_prof}' where course_id = '${a.course}';\n` +
      `update public.assessment set deleted_at = now(), deleted_changed_at = now() where id = any (${list});\n`,
  );
  try {
    const callable = fns.filter(
      f => f.auth && f.schema !== 'student_submit' && !/^(trigger|event_trigger)$/.test(f.returns),
    );
    const cases = callable.map(f => ({ id: f.sig, ...AS.a, sql: callSql(f, planCall(f), a), mode: 'value' }));
    const results = attempt(cases);
    const showed = [];
    const exempted = [];
    for (const r of results) {
      const f = callable.find(x => x.sig === r.id);
      const text = `${r.value || ''} ${r.message || ''}`;
      const named = hidden.filter(h => text.includes(h));
      if (!named.length) continue;
      if (WRITES[f.name] || EXEMPT[f.name]) {
        exempted.push(f.name);
        continue;
      }
      showed.push(f.sig);
      fail(
        'recently deleted',
        `${f.sig}, called by teacher A with A's own ids, gave back ${named.length === 1 ? 'a piece in Recently Deleted (or its linked observation)' : 'pieces in Recently Deleted'}: ${named.join(', ')}. Leave it out, or name the function in WRITES or EXEMPT in tests/db/deleted-assessment-hidden.mjs with the reason.`,
      );
    }
    for (const name of [...Object.keys(WRITES), ...Object.keys(EXEMPT)])
      if (!callable.some(f => f.name === name))
        fail('recently deleted', `${name} is named in deleted-assessment-hidden.mjs but a teacher may not run it`);
    say(
      `Recently Deleted: ${pieces.length} of teacher A's pieces hidden; ${callable.length} functions called with A's own ids; ` +
        `${showed.length} gave one back; ${new Set(exempted).size} named as writes or not called by the app.`,
    );
    return { called: callable.length, showed, exempted: [...new Set(exempted)] };
  } finally {
    psql(
      `update public.assessment set deleted_at = null, deleted_changed_at = null where id = any (${list});\n` +
        `update public.bulletin set assessment_id = null where course_id = '${a.course}';\n`,
    );
  }
}
