/** Classes for tests/dashboard-same-as-today.test.js: everything that can move a figure at the top of the Dashboard. */
import * as fc from 'fast-check';

const TAGS = ['T1', 'T2', 'T3'];
/** The last was deleted, and work sent in on it is still there. */
export const PIECES = ['p0', 'p1', 'p2', 'gone'];
const isLevel = kind => kind === 'proficiency' || kind === 'rubric';

/** One student on one assessment. */
const cell = fc.record({
  level: fc.option(fc.integer({ min: 1, max: 4 }), { freq: 2 }),
  mod: fc.constantFrom(-1, 0, 1),
  part: fc.option(fc.double({ min: 0, max: 1, noNaN: true }), { freq: 2 }), // of the points; half or more is Complete
  ownTotal: fc.constantFrom(null, null, 16), // of the assessment's 20
  status: fc.constantFrom(null, null, null, 'NS', 'EXC', 'LATE'),
  hasNewComment: fc.constantFrom(false, false, false, true), // not returned yet
  // Days and minutes before late morning today, and whether the teacher added it.
  sent: fc.option(fc.record({ days: fc.nat(20), minutes: fc.nat(2), isAdded: fc.boolean(), isDated: fc.boolean() })),
});
const row = fc.array(cell, { minLength: PIECES.length, maxLength: PIECES.length });

const piece = fc.record({
  kind: fc.constantFrom('proficiency', 'proficiency', 'points', 'complete', 'rubric'),
  tagIds: fc.subarray(TAGS),
  category: fc.nat(2), // 0 is worth nothing, 2 is none
  isDraft: fc.constantFrom(false, false, false, true),
  isPair: fc.constantFrom(false, false, true),
});

export const madeUp = fc.record({
  gradingSystem: fc.constantFrom('proficiency', 'letter', 'both'),
  calcMethod: fc.constantFrom('average', 'median', 'mostRecent', 'highest', 'mode', 'decayingAvg'),
  courses: fc.constantFrom('one', 'two', 'two, equally'),
  terms: fc.constantFrom('none', 'under way', 'over'),
  pieces: fc.tuple(piece, piece, piece),
  cells: fc.oneof(
    { weight: 1, arbitrary: fc.constant([]) },
    { weight: 12, arbitrary: fc.array(row, { minLength: 1, maxLength: 3 }) },
  ),
  hasWithdrawn: fc.boolean(),
  override: fc.option(fc.integer({ min: 1, max: 4 })),
  hasQuiz: fc.constantFrom(false, false, true), // answers waiting on the last assessment
  takesWork: fc.constantFrom(true, true, true, true, false),
});

/** A student's scores on one assessment, on each thing it is scored by. A pair shares the first one's. */
function scoresOn({ kind, tagIds, isPair }, i, cells, s) {
  const { level, mod, part, ownTotal } = cells[isPair && s === 1 ? 0 : s][i];
  const share = { points: part === null ? null : Math.round(part * (ownTotal ?? 20) * 4) / 4 };
  const score = isLevel(kind) ? level : kind === 'points' ? share.points : part === null ? null : Number(part >= 0.5);
  if (score === null) return [];
  const keys = kind === 'rubric' ? TAGS.map(id => 'C' + id) : tagIds.length ? tagIds : [UNLINKED_TAG_ID];
  return keys.map(tagId => ({
    ...{ assessmentId: PIECES[i], tagId, score, date: '2026-10-01', type: 'summative', note: '' },
    mod: isLevel(kind) ? normalizeScoreMod(score, mod) : 0,
    ...(kind === 'points' && ownTotal && { outOf: ownTotal }),
  }));
}

const TERM = { ordinal: 1, label: 'Term 1', starts_on: '2020-09-01' };

function makeSettings(cid, { gradingSystem, calcMethod, courses, terms }) {
  COURSES[cid] = { id: cid, name: 'Science 10', gradingSystem, calcMethod };
  _cache.learningMaps[cid] = {
    _customized: true,
    subjects: ['SCI', 'SOC'].map(id => ({ id, name: id })),
    sections: TAGS.map((id, i) => ({
      ...{ id: 'sec' + id, subject: i && courses !== 'one' ? 'SOC' : 'SCI', name: id },
      tags: [{ id, code: id, label: id }],
    })),
  };
  _cache.categories[cid] = [0, 60].map((weight, i) => ({
    id: 'c' + i,
    name: 'Category ' + i,
    weight,
    displayOrder: i,
  }));
  _cache.courseConfigs[cid] = {
    ...{ calcMethod, student_page_enabled: true, return_grades: 'on_return' },
    coursesCountEqually: courses === 'two, equally',
    reportingTerms: terms === 'none' ? [] : [{ ...TERM, ends_on: terms === 'over' ? '2021-01-31' : '2099-01-31' }],
  };
  const criteria = TAGS.map((id, i) => ({ id: 'C' + id, name: id, competencyId: id, tagIds: [id], displayOrder: i }));
  _cache.rubrics[cid] = [{ id: 'R1', name: 'Lab', criteria }];
}

/** What was sent in, late morning on its day. */
function makeWork(cid, { cells, takesWork }) {
  const morning = Date.parse(courseToday(cid) + 'T18:00:00Z');
  const submissions = cells.flatMap((row, s) =>
    row.flatMap(({ sent }, i) => {
      if (!sent) return [];
      const at = new Date(morning - sent.days * 86400000 - sent.minutes * 60000).toISOString();
      return [
        {
          ...{ id: `s${s}-${i}`, enrollment_id: `s${s}`, assessment_id: PIECES[i] },
          ...{ version: 1, state: 'sent', sent_by: sent.isAdded ? 'teacher' : 'student', files: [] },
          ...(sent.isDated ? { sent_at: at } : { created_at: at }),
        },
      ];
    }),
  );
  const assessments = PIECES.map(id => ({ id, students_send: 'photos' }));
  saveDemoStudentWork(cid, { course: { send_work: takesWork }, assessments, submissions });
}

export function make(cid, made) {
  const { pieces, cells, override, hasWithdrawn } = made;
  makeSettings(cid, made);
  // Two share a last name.
  _cache.students[cid] = cells.map((_, s) => ({ id: `s${s}`, firstName: 'Student', lastName: 'N' + (s >> 1) }));
  _cache.assessments[cid] = pieces.map(({ kind, tagIds, category, isDraft, isPair }, i) => ({
    ...{ id: PIECES[i], title: `Work ${2 - i}`, date: '2026-10-01', isDraft },
    ...{ scoreMode: kind === 'rubric' ? 'proficiency' : kind, maxPoints: kind === 'complete' ? 1 : 20 },
    ...{ tagIds: kind === 'rubric' ? TAGS : tagIds, categoryId: category < 2 ? 'c' + category : null },
    ...(kind === 'rubric' && { rubricId: 'R1' }),
    ...(isPair && cells.length > 1 && { collaboration: 'pair', pairs: [['s0', 's1']] }),
  }));
  _cache.statuses[cid] = {};
  _cache.scores[cid] = {};
  cells.forEach((row, s) => {
    row.forEach(({ status }, i) => status && i < 3 && (_cache.statuses[cid][`s${s}:${PIECES[i]}`] = status));
    _cache.scores[cid]['s' + s] = pieces.flatMap((one, i) => scoresOn(one, i, cells, s));
  });
  _cache.overrides[cid] =
    override && cells.length ? { s0: { secT1: { level: override, reason: 'Seen in class.' } } } : {};
  clearProfCache();
  makeWork(cid, made);
  cells.forEach((row, s) =>
    row.forEach(({ hasNewComment }, i) => {
      if (hasNewComment && i < 3) Grader.setOverallComment(cid, 's' + s, PIECES[i], 'Seen.');
    }),
  );
  if (hasWithdrawn && cells.length > 1) withdrawStudent(cid, 's1');
}

/** What a teacher, or a student, does while the page is open. */
export const CHANGES = {
  status: cid => setAssignmentStatus(cid, 's0', 'p0', 'NS'),
  score: cid => upsertScore(cid, 's0', 'p1', 'T1', 1, '2026-10-01', 'summative', ''),
  comment: cid => Grader.setOverallComment(cid, 's0', 'p1', 'Seen.'),
  return: cid => Grader.returnGrades(cid, 'p1', ['s0', 's1', 's2']),
  level: cid => saveOverrides(cid, { s0: { secT1: { level: 4, reason: 'Seen in class.' } } }),
  withdrawal: cid => withdrawStudent(cid, 's0'),
  style: cid =>
    updateCourse(cid, { gradingSystem: COURSES[cid].gradingSystem === 'letter' ? 'proficiency' : 'letter' }),
};

const hasScore =
  is =>
  ({ pieces, cells }) =>
    pieces.some((one, i) => cells.some((_, s) => is(one, scoresOn(one, i, cells, s), cells[s][i], s)));
const grades = cid => getStudents(cid).map(({ id }) => getCourseLetterData(cid, id)?.S);
const average = cid =>
  _classGradeMeans(
    cid,
    getStudents(cid).map(({ id }) => id),
  ).prof;

/** What the classes must show between them, or the test proves less than it says. */
export const REACHED = {
  ...Object.fromEntries(
    ['proficiency', 'letter', 'both'].map(style => [
      'a grade in a class of ' + style,
      (made, cid, [{ value }]) => made.gradingSystem === style && value !== '—',
    ]),
  ),
  ...Object.fromEntries(
    ['average', 'median', 'mostRecent', 'highest', 'mode', 'decayingAvg'].map(how => [
      how,
      made => made.calcMethod === how,
    ]),
  ),
  ...Object.fromEntries(['one', 'two', 'two, equally'].map(how => ['courses: ' + how, made => made.courses === how])),
  ...Object.fromEntries(
    ['points', 'complete', 'rubric'].map(kind => [kind, hasScore((one, scores) => one.kind === kind && scores.length)]),
  ),
  'a + or −': hasScore((one, scores) => scores.some(({ mod }) => mod)),
  'a total of their own': hasScore((one, scores) => scores.some(({ outOf }) => outOf)),
  '0%': hasScore(({ kind }, scores) => kind === 'points' && scores.some(({ score }) => score === 0)),
  'a score in no category': hasScore(({ category }, scores) => category === 2 && scores.length),
  'a draft with a score': hasScore(({ isDraft }, scores) => isDraft && scores.length),
  'a pair’s score': hasScore(({ isPair }, scores, _, s) => isPair && s === 1 && scores.length),
  ...Object.fromEntries(
    ['NS', 'EXC', 'LATE'].flatMap(is => [
      [is + ' with a score', hasScore((one, scores, { status }) => status === is && scores.length)],
      [is + ' alone', hasScore((one, scores, { status }) => status === is && !scores.length)],
    ]),
  ),
  'a student with nothing': (made, cid) =>
    getStudents(cid).some(
      ({ id }) => !getScores(cid)[id]?.length && !PIECES.some(aid => getAssignmentStatus(cid, id, aid)),
    ),
  'no students': ({ cells }) => !cells.length,
  'a class of one': ({ cells }) => cells.length === 1,
  'a withdrawn student': ({ cells, hasWithdrawn }) => hasWithdrawn && cells.length > 1,
  'a level set by hand': ({ cells, override }) => override && cells.length,
  'an average that rounds up to Proficient': (made, cid) => average(cid) >= 2.5 && average(cid) < 3,
  'IE while the course runs': (made, cid) => made.terms === 'under way' && grades(cid).includes('IE'),
  'F once it is over': (made, cid) => made.terms === 'over' && grades(cid).includes('F'),
  'quiz answers waiting': ({ hasQuiz, takesWork, cells }) => hasQuiz && takesWork && cells.length,
  'no work taken': (made, cid, [, toGrade]) => !toGrade,
  'work to grade': (made, cid, [, toGrade]) => Number(toGrade?.value) > 0,
  'a week old': (made, cid, [, toGrade]) => toGrade?.isOld,
  'a group': (made, cid, [, toGrade]) => /Group/.test(toGrade?.line),
  'all caught up': (made, cid, [, toGrade]) => /^All Caught Up/.test(toGrade?.line),
  'missing and late': (made, cid, [, , missing]) => /Missing · .*Late/.test(missing.line),
};
