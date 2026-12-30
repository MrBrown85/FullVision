/* The class with drafts.
   Never returned: for every second student everything dated after July,
   and for every student the last two pieces of the year. One of those
   students' labs (an Advanced Rubric) also has a draft Overall Comment,
   criterion comment, Note for the Report and tick.
   Changed since they were returned: another student's quiz, their
   Complete/Incomplete piece and their lab. The working copy holds the
   new score, comment and ticks; the returned set holds what the student
   was given. */
export function classWithDrafts(cid, working, ticks) {
  const assessments = getAssessments(cid);
  const late = new Set(assessments.filter(a => a.date > '2026-10-28').map(a => a.id));
  const afterJuly = new Set(assessments.filter(a => a.date > '2026-07-31').map(a => a.id));
  expect(late.size).toBeGreaterThan(0);
  expect(afterJuly.size).toBeGreaterThan(late.size);
  const drafts = {};
  getStudents(cid).forEach((s, i) => (drafts[s.id] = i % 2 ? afterJuly : late));
  // The marked draft: a rubric piece dated after July, for a student whose later work is all draft.
  const student = getStudents(cid).find(
    (s, i) => i % 2 && (working[s.id] || []).some(e => afterJuly.has(e.assessmentId)),
  );
  const advanced = a => !!a.rubricId && rubricStyle(getRubricById(cid, a.rubricId)) === 'advanced';
  const lab = assessments.find(
    a =>
      advanced(a) &&
      afterJuly.has(a.id) &&
      (working[student.id] || []).some(e => e.assessmentId === a.id && e.score > 0),
  );
  expect(lab, 'a scored Advanced Rubric piece among the drafts').toBeTruthy();
  const scores = structuredClone(working);
  scores[student.id].forEach(e => {
    if (e.assessmentId !== lab.id) return;
    e.note = 'ZZDRAFT overall comment.';
    e.critNote = 'ZZDRAFT criterion comment.';
    e.reportNote = 'ZZDRAFT note for the report';
  });
  const rubric = getRubricById(cid, lab.rubricId);
  const checks = structuredClone(ticks);
  const someCheck = (rubric.criteria || []).flatMap(c => c.checks || [])[0];
  expect(someCheck, 'the lab has checkboxes').toBeTruthy();
  checks[student.id + ':' + lab.id] = [someCheck.id];
  // What students have been given: the working copy without the drafts.
  const returned = {};
  Object.keys(scores).forEach(sid => {
    returned[sid] = structuredClone(scores[sid]).filter(e => !(drafts[sid] && drafts[sid].has(e.assessmentId)));
  });
  const returnedTicks = {};
  Object.keys(checks).forEach(key => {
    const [sid, aid] = key.split(':');
    if (!(drafts[sid] && drafts[sid].has(aid))) returnedTicks[key] = checks[key];
  });
  // Changed since they were returned.
  const other = getStudents(cid).find((s, i) => !(i % 2));
  const given = a =>
    !late.has(a.id) &&
    (returned[other.id] || []).some(e => e.assessmentId === a.id && e.score != null && e.score !== '');
  const quiz = assessments.find(a => isPointsScored(a) && !isCompletionScored(a) && given(a));
  const check = assessments.find(a => isCompletionScored(a) && given(a));
  const lab2 = assessments.find(a => advanced(a) && given(a));
  expect(quiz && check && lab2, 'a returned quiz, Complete/Incomplete piece and lab').toBeTruthy();
  const change = (a, now, was) => {
    scores[other.id].filter(e => e.assessmentId === a.id).forEach(now);
    returned[other.id].filter(e => e.assessmentId === a.id).forEach(was);
  };
  change(
    quiz,
    e => Object.assign(e, { score: Number(e.score) > 0 ? 0 : 1, note: 'ZZDRAFT changed quiz comment.' }),
    e => Object.assign(e, { note: 'Returned quiz comment.' }),
  );
  change(
    check,
    e => Object.assign(e, { score: Number(e.score) > 0 ? 0 : 1, note: 'ZZDRAFT changed check comment.' }),
    e => Object.assign(e, { note: 'Returned check comment.' }),
  );
  change(
    lab2,
    e => Object.assign(e, { score: e.score >= 4 ? 2 : 4, critNote: 'ZZDRAFT changed criterion comment.' }),
    e => Object.assign(e, { critNote: 'Returned criterion comment.' }),
  );
  const key2 = other.id + ':' + lab2.id;
  const was = (checks[key2] || []).slice();
  const every = (getRubricById(cid, lab2.rubricId).criteria || []).flatMap(c => (c.checks || []).map(x => x.id));
  returnedTicks[key2] = was;
  // The draft ticks are the ones that were not ticked before.
  checks[key2] = every.filter(id => was.indexOf(id) < 0);
  expect(checks[key2].length && was.length, 'ticks before and after').toBeTruthy();
  return { scores, checks, returned, returnedTicks, student, lab, tick: someCheck, other, quiz, check, lab2 };
}
