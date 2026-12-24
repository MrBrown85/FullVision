/**
 * The four counts on a card of the rebuilt Assignments page (data-api/classAssignments.ts, features/assignments/) against
 * today's page (teacher/assign-dibels.ts, assign-show.ts, assign-returns.ts) on classes fast-check makes up: Missing, To
 * Grade, To Return and Returned must be the same number on every card, before and after a real save. FC_RUNS sets how
 * many. The rest of the card is tests/assignments-list-same-as-today.test.js. It goes when the old page does.
 */
import './setup.js';
import * as fc from 'fast-check';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { showTerm } from '../data-api/classes.ts';
import { NOTHING_ASKED } from '../features/assignments/model/asked.ts';
import { readWorkList } from '../features/assignments/model/list.ts';
import { clearClass, closePages, openAssignments, seedClass } from './helpers/pin-save-paths.js';

const RUNS = Number(process.env.FC_RUNS) || 150;
const TAGS = ['T1', 'T2'];
const NOW = '2026-11-05T18:00:00Z';
const often = fc.constantFrom(true, true, true, false);
const seldom = fc.constantFrom(false, false, false, true);

/** One student on one piece of work. */
const mark = fc.record({
  level: fc.option(fc.integer({ min: 1, max: 4 })),
  mod: fc.constantFrom(-1, 0, 1),
  part: fc.option(fc.double({ min: 0, max: 1, noNaN: true })),
  ownTotal: fc.constantFrom(null, null, 16),
  status: fc.constantFrom(null, null, null, 'NS', 'EXC', 'LATE'),
  hasComment: seldom,
  sent: fc.constantFrom('no', 'photos', 'photos', 'on paper'),
  grade: fc.constantFrom('older', 'draft', 'draft', 'returned', 'returned', 'taken back'), // 'older': from before Return
  quiz: fc.constantFrom('none', 'waiting', 'waiting', 'to assess'),
});

const piece = fc.record({
  kind: fc.constantFrom('proficiency', 'proficiency', 'points', 'complete', 'rubric', 'dibels'),
  together: fc.constantFrom('no', 'no', 'pair', 'group'),
  sends: fc.constantFrom('photos', 'photos', 'off'),
  isQuiz: seldom,
  isDraft: seldom,
  category: fc.nat(2), // 0 is worth nothing, 2 is none
  marks: fc.array(mark, { minLength: 5, maxLength: 5 }),
});

const FIRST = 's0';
/** What a teacher does once the page is open. */
const CHANGES = {
  status: cid => setAssignmentStatus(cid, FIRST, 'a0', 'NS'),
  level: cid => Grader.setLevel(cid, FIRST, 'a0', 'T1', 2, 0),
  comment: cid => Grader.setOverallComment(cid, FIRST, 'a0', 'Label the axes.'),
  return: (cid, ids) => Grader.returnGrades(cid, 'a0', ids),
  withdrawal: cid => withdrawStudent(cid, FIRST),
};

const madeUpClass = fc.record({
  size: fc.constantFrom(0, 1, 3, 5, 5, 5),
  gradingSystem: fc.constantFrom('proficiency', 'letter', 'both'),
  calcMethod: fc.constantFrom('average', 'median', 'mostRecent', 'highest', 'mode', 'decayingAvg'),
  courses: fc.constantFrom(1, 2),
  hasCategories: fc.boolean(),
  studentPage: often,
  sendWork: often,
  returns: fc.constantFrom('on_save', 'on_return', 'on_return'),
  term: fc.constantFrom(null, 1),
  pieces: fc.array(piece, { minLength: 1, maxLength: 5 }),
  change: fc.constantFrom(...Object.keys(CHANGES)),
  isNewReadFirst: fc.boolean(),
});

const idsOf = ({ size }) => Array.from({ length: size }, (_, i) => 's' + i);
const kindOf = ({ kind }) => (kind === 'rubric' ? 'proficiency' : kind);

/** A student's scores on one piece, on each thing it is scored by. */
function scoresOn({ kind }, { level, mod, part, ownTotal, hasComment }, i) {
  const points = part === null ? null : Math.round(part * (ownTotal ?? 20) * 4) / 4;
  const score = { points, complete: part === null ? null : Number(part >= 0.5) }[kind];
  const value = kind === 'points' || kind === 'complete' ? score : level;
  const note = hasComment ? 'Well argued.' : '';
  if (value === null && !note) return [];
  const keys = kind === 'rubric' ? TAGS.map(id => 'C' + id) : kind === 'dibels' ? ['overall'] : TAGS;
  const isLevel = kind !== 'points' && kind !== 'complete';
  return keys.map(tagId => ({
    ...{ assessmentId: 'a' + i, tagId, score: value, mod: isLevel && value ? normalizeScoreMod(value, mod) : 0 },
    ...(kind === 'points' && ownTotal && { outOf: ownTotal }),
    ...{ date: '2026-10-01', type: 'summative', note },
  }));
}

/** The first two as a pair, or the first three as a group, in a class with enough. */
function groupsOf({ together }, { size }) {
  if (together === 'pair' && size > 1) return { collaboration: 'pair', pairs: [['s0', 's1']] };
  if (together === 'group' && size > 2) return { collaboration: 'group', groups: [['s0', 's1', 's2']] };
  return {};
}

/** What the class holds of each grade: a draft has never gone back; one taken back waits, with a grade or without. */
function returnsOf(cells) {
  const rows = {};
  for (const { one, i, sid, mark } of cells) {
    const row = {
      draft: scoresOn(one, mark, i).length > 0 && { is_draft: true },
      returned: { is_draft: false, returned_at: NOW },
      'taken back': { is_draft: scoresOn(one, mark, i).length > 0, taken_back_at: NOW },
    }[mark.grade];
    if (row) (rows['a' + i] ??= {})[sid] = row;
  }
  return rows;
}

function seed(cid, made) {
  const ids = idsOf(made);
  const cells = made.pieces.flatMap((one, i) => ids.map((sid, s) => ({ one, i, sid, mark: one.marks[s] })));
  const statuses = cells.filter(({ mark }) => mark.status).map(({ i, sid, mark }) => [`${sid}:a${i}`, mark.status]);
  seedClass(cid, {
    students: ids.map((id, i) => ({ id, firstName: 'Ana', lastName: i < 2 ? 'Lee' : 'Ruiz' + i })),
    learningMaps: {
      subjects: ['SCI', 'SOC'].map(id => ({ id, name: id })),
      sections: TAGS.map((id, i) => ({
        ...{ id: 'sec' + id, name: id, subject: i && made.courses === 2 ? 'SOC' : 'SCI' },
        tags: [{ id, code: id, label: id }],
      })),
      ...{ _customized: true, _version: 1, _flatVersion: 2 },
    },
    categories: made.hasCategories
      ? [0, 60].map((weight, i) => ({ id: 'c' + i, name: 'Cat ' + i, weight, displayOrder: i }))
      : [],
    rubrics: [
      { id: 'R1', name: 'Lab', criteria: TAGS.map(id => ({ id: 'C' + id, name: id, tagIds: [id], levels: {} })) },
    ],
    assessments: made.pieces.map((one, i) => ({
      ...{ id: 'a' + i, title: 'Work ' + i, date: '2026-10-0' + (i + 1), scoreMode: kindOf(one), isDraft: one.isDraft },
      ...{ maxPoints: one.kind === 'complete' ? 1 : 20, tagIds: one.kind === 'dibels' ? [] : TAGS },
      ...(one.kind === 'rubric' && { rubricId: 'R1' }),
      ...(one.category < 2 && { categoryId: 'c' + one.category }),
      ...groupsOf(one, made),
    })),
    scores: Object.fromEntries(
      ids.map((sid, s) => [sid, made.pieces.flatMap((one, i) => scoresOn(one, one.marks[s], i))]),
    ),
    statuses: Object.fromEntries(statuses),
    courseConfigs: {
      ...{ calcMethod: made.calcMethod, student_page_enabled: made.studentPage, return_grades: made.returns },
      reportingTerms: [{ ordinal: 1, label: 'Term 1', starts_on: '2020-09-01', ends_on: '2021-01-31' }],
    },
  });
  Object.assign(COURSES[cid], { gradingSystem: made.gradingSystem, calcMethod: made.calcMethod });
  saveDemoStudentWork(cid, {
    course: { send_work: made.sendWork },
    assessments: made.pieces.map(({ sends, isQuiz, together }, i) => ({
      ...{ id: 'a' + i, students_send: isQuiz ? 'nothing' : sends, group_work: together === 'no' ? 'each' : 'group' },
    })),
    submissions: cells
      .filter(({ one, mark }) => mark.sent !== 'no' && !one.isQuiz)
      .map(({ i, sid, mark }) => ({
        ...{ id: `w-${i}-${sid}`, assessment_id: 'a' + i, enrollment_id: sid, version: 1, state: 'sent', files: [] },
        ...{ sent_by: 'student', on_paper: mark.sent === 'on paper', sent_at: NOW, created_at: NOW },
      })),
  });
  // The build switches a quiz's card needs.
  for (const name of ['quizzes', 'quizCard']) localStorage.setItem('fv-build-' + name, '1');
  // Kept too by a class whose student page has since been turned off.
  if (made.returns === 'on_return') _saveGradeReturns(cid, returnsOf(cells));
  showTerm(cid, made.term);
}

/** Quiz answers waiting come from the server; here a piece that is a quiz has some. */
const quizzes = { ...window.GraderQuiz };
const answersOf = made => ({
  ...quizzes,
  work(_, aid) {
    const one = made.pieces[Number(aid.slice(1))];
    if (!one?.isQuiz || !made.studentPage) return null;
    const having = (...states) => idsOf(made).filter((_, s) => states.includes(one.marks[s].quiz));
    const asked = ids => Object.fromEntries(ids.map(sid => [sid, true]));
    // A written answer not assessed yet is waiting too, and nothing on it can be returned.
    const [sids, assessing] = [having('waiting', 'to assess'), having('to assess')];
    const counts = { sent: sids.length, toAssess: assessing.length, at: NOW, from: NOW };
    return { waiting: asked(sids), assessing: asked(assessing), sids, ...counts };
  },
});

const CHIPS = { missing: 'missing', toGrade: 'to-grade', toReturn: 'to-return', returned: 'returned' };
const wordsOf = texts => texts.map(said => said.trim().toLowerCase());

/** The counts on each card, by its id, in words: { a0: ['2 missing', '1 to grade'] }. */
function today() {
  const cards = [...document.querySelectorAll('.assess-card')];
  const chips = Object.values(CHIPS).map(name => '.assess-' + name);
  return Object.fromEntries(
    cards.map(card => [
      card.id.slice(3),
      wordsOf(chips.flatMap(chip => [...card.querySelectorAll('.assess-meta ' + chip)].map(el => el.textContent))),
    ]),
  );
}
function rebuilt(cid) {
  const { loose } = readWorkList(cid, NOTHING_ASKED);
  return Object.fromEntries(loose.map(({ id, counts }) => [id, wordsOf(counts.map(({ name }) => name))]));
}

/** Whether one student's work on one piece is so. */
const some = isSo => (drawn, made) =>
  made.pieces.some((one, i) => idsOf(made).some((_, s) => isSo(one, one.marks[s], drawn['a' + i], made)));
const isScored = (one, { hasComment, ...mark }) => scoresOn(one, { ...mark, hasComment: false }, 0).length > 0;

/** What the made-up classes must reach between them, or the test proves less than it says. */
const REACHED = {
  ...Object.fromEntries(
    ['missing', 'to grade', 'to return', 'returned'].map(count => [
      'a card with ' + count,
      drawn =>
        Object.values(drawn)
          .flat()
          .some(said => said.endsWith(' ' + count)),
    ]),
  ),
  'all four on one card': drawn => Object.values(drawn).some(said => said.length === 4),
  'an empty class': (_, { size }) => size === 0,
  'a class of one': (_, { size }) => size === 1,
  'no student page': (_, { studentPage }) => !studentPage,
  'a draft in a class with its page since turned off': (_, made) =>
    !made.studentPage &&
    made.returns === 'on_return' &&
    some((one, mark) => one.kind !== 'dibels' && mark.grade === 'draft' && isScored(one, mark))([], made),
  'Send Work off': (_, { sendWork }) => !sendWork,
  'a term left in view': (_, { term }) => term === 1,
  'two courses': (_, { courses }) => courses === 2,
  'no categories': (_, { hasCategories }) => !hasCategories,
  'today’s page read first': (_, { isNewReadFirst }) => !isNewReadFirst,
  ...Object.fromEntries(
    ['proficiency', 'letter', 'both'].map(style => ['style ' + style, (_, made) => made.gradingSystem === style]),
  ),
  ...Object.fromEntries(
    ['NS', 'EXC', 'LATE'].flatMap(status => [
      [status + ' with a score', some((one, mark) => mark.status === status && isScored(one, mark))],
      [status + ' with none', some((one, mark) => mark.status === status && !isScored(one, mark))],
    ]),
  ),
  ...Object.fromEntries(
    ['proficiency', 'points', 'complete', 'rubric', 'dibels'].map(kind => [
      'work in and scored by ' + kind,
      some((one, mark) => one.kind === kind && mark.sent !== 'no' && isScored(one, mark)),
    ]),
  ),
  'a comment and no score on work in': some(
    (one, mark) => mark.hasComment && mark.sent !== 'no' && !isScored(one, mark),
  ),
  'work in on paper': some((one, mark, said) => mark.sent === 'on paper' && said.join().includes('to grade')),
  'a draft with a mark': some((one, mark) => one.isDraft && isScored(one, mark)),
  'a group’s work to grade': some(
    (one, mark, said, { size }) => one.together === 'group' && size > 2 && said.join().includes('to grade'),
  ),
  'a pair’s work to grade': some(
    (one, mark, said, { size }) => one.together === 'pair' && size > 1 && said.join().includes('to grade'),
  ),
  'a quiz answer to assess': some((one, mark) => one.isQuiz && mark.quiz === 'to assess'),
  'a quiz’s only draft held back by an answer to assess': (drawn, made) =>
    made.studentPage &&
    made.returns === 'on_return' &&
    made.pieces.some((one, i) => {
      const drafts = one.marks.slice(0, made.size).filter(mark => mark.grade === 'draft' && isScored(one, mark));
      const isHeld = drafts.length > 0 && drafts.every(({ quiz, status }) => quiz === 'to assess' && !status);
      return one.isQuiz && one.kind !== 'dibels' && isHeld && !drawn['a' + i].join().includes('to return');
    }),
};

let classes = 0;
let cid;
const reached = new Set();
const was = { isDemoMode: globalThis.isDemoMode };
beforeAll(() => {
  globalThis.isDemoMode = () => true;
});
function leave() {
  closePages();
  window.GraderQuiz = quizzes;
  clearClass(cid);
  localStorage.clear();
}
afterEach(leave);
afterAll(() => {
  globalThis.isDemoMode = was.isDemoMode;
});

const same = fc.asyncProperty(madeUpClass, async made => {
  leave();
  cid = 'cnt' + classes++; // a new class each time: nothing kept from the last one
  window.GraderQuiz = answersOf(made);
  let first = null;
  if (made.isNewReadFirst) {
    seed(cid, made);
    first = rebuilt(cid);
  }
  openAssignments(() => seed(cid, made), cid); // which empties the page's storage first
  const drawn = today();
  expect(Object.keys(drawn).sort(), 'today’s page drew every card').toEqual(made.pieces.map((_, i) => 'a' + i));
  if (first) expect(first).toEqual(drawn);
  expect(rebuilt(cid)).toEqual(drawn);
  for (const [name, isIn] of Object.entries(REACHED)) if (isIn(drawn, made)) reached.add(name);
  if (!made.size) return;
  await null; // what a page has read is dropped at the end of a turn
  CHANGES[made.change](cid, idsOf(made));
  await null;
  const after = rebuilt(cid); // the new page is told nothing by hand
  window.PageAssignments.render();
  expect(after).toEqual(today());
  if (JSON.stringify(after) !== JSON.stringify(drawn)) reached.add('after a change: ' + made.change);
});

const WANTED = [...Object.keys(REACHED), ...Object.keys(CHANGES).map(name => 'after a change: ' + name)];
const unreached = () => WANTED.filter(name => !reached.has(name));

it(
  `counts what today's page does on ${RUNS} made-up classes (D14 D16)`,
  { timeout: 60000 + (RUNS + 1000) * 300 },
  async () => {
    await fc.assert(same, { numRuns: RUNS });
    // Chance can leave a rare case out: more classes, until every one has been made.
    for (let more = 0; more < 10 && unreached().length; more++) await fc.assert(same, { numRuns: 100 });
    expect(unreached()).toEqual([]);
  },
);
