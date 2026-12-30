/**
 * Edit a Copy on work already scored (data-api/rubricSave.ts): each level, comment and tick goes to the row of the copy it
 * came from, whatever order the copy's rows are in and whatever ids the server gives them, and other work on the first
 * rubric keeps its own. Worked by hand: a mark given on Plan is on the copy's Plan afterwards. It takes the place of one
 * case of the comparison with the old computer app, which was deleted (Dec 29, 2026).
 */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { settle } from './helpers/fake-supabase.js';
import { forgetKept, openKept, signedIn } from './helpers/kept-assessment-class.js';
import { readGrade } from '../data-api/grades.ts';
import { copyRubric, moveScoresTo } from '../data-api/rubricSave.ts';
import { readWholeRubric } from '../data-api/wholeRubric.ts';
import { openEdit, withDraft } from '../features/new-assessment/model/form.ts';
import { formSaved } from '../features/new-assessment/model/saving.ts';

const U = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const [CID, AVA, BEN, LAB, OTHER, RUBRIC] = [1, 11, 12, 31, 35, 71].map(U);
const [PLAN, LISTEN, FIRST, SECOND, ASKS] = [91, 92, 93, 94, 95].map(U);
const [T1, T2] = [41, 42].map(U);

const tag = (id, label) => ({ id, code: label, label, text: `I can ${label}` });
const row = (id, name, tagIds, checks) => ({ id, name, tagIds, levels: { 4: 'a', 3: 'b', 2: 'c', 1: 'd' }, checks });
const work = (id, title) => ({ id, title, date: '2026-10-05', tagIds: [T1, T2], categoryId: U(61), rubricId: RUBRIC });
const mark = (assessmentId, tagId, score, more) => ({ assessmentId, tagId, score, date: '2026-10-05', ...more });

const held = () => ({
  students: [
    { id: AVA, firstName: 'Ava', lastName: 'Lee' },
    { id: BEN, firstName: 'Ben', lastName: 'Lee' },
  ],
  categories: [{ id: U(61), name: 'Tests', weight: 100 }],
  learningMaps: {
    subjects: [],
    sections: [
      { id: U(51), name: 'Plan', tags: [tag(T1, 'Plan')] },
      { id: U(52), name: 'Listen', tags: [tag(T2, 'Listen')] },
    ],
    _customized: true,
    _version: 1,
    _flatVersion: 2,
  },
  rubrics: [
    {
      id: RUBRIC,
      name: 'Lab Report',
      style: 'advanced',
      criteria: [
        // Two boxes with the same words, which only their order tells apart.
        row(
          PLAN,
          'Plan',
          [T1],
          [
            { id: FIRST, level: 3, label: 'Has steps' },
            { id: SECOND, level: 3, label: 'Has steps' },
          ],
        ),
        row(LISTEN, 'Listen', [T2], [{ id: ASKS, level: 4, label: 'Asks' }]),
      ],
    },
  ],
  assessments: [work(LAB, 'Lab'), work(OTHER, 'Other')],
  scores: {
    [AVA]: [
      mark(LAB, PLAN, 3, { mod: 1, critNote: 'Clear steps.' }),
      mark(LAB, LISTEN, 2, { critBeyond: 'Asked twice.' }),
      mark(OTHER, PLAN, 4, { critNote: 'Kept.' }),
    ],
    [BEN]: [mark(LAB, LISTEN, 1)],
  },
  rubricChecks: { [`${AVA}:${LAB}`]: [SECOND], [`${BEN}:${LAB}`]: [ASKS], [`${AVA}:${OTHER}`]: [FIRST] },
});

/** A student's marks on a piece, by row id. */
const marksOf = (studentId, assessmentId) =>
  Object.fromEntries(
    getScores(CID)
      [studentId].filter(entry => entry.assessmentId === assessmentId)
      .map(({ tagId, score, mod = 0, critNote = '', critBeyond = '' }) => [tagId, [score, mod, critNote, critBeyond]]),
  );
const ticksOf = (studentId, assessmentId) => getRubricCheckIds(CID, studentId, assessmentId);

let session = null;
beforeEach(() => {
  session = signedIn();
  openKept({ id: CID, name: 'Science 8', gradeLevel: '8', gradingSystem: 'both' }, held());
});
afterEach(() => {
  forgetKept(CID);
  session.signOut();
});

const isOtherUntouched = () => {
  expect(marksOf(AVA, OTHER)).toEqual({ [PLAN]: [4, 0, 'Kept.', ''] });
  expect(ticksOf(AVA, OTHER)).toEqual([FIRST]);
};

it('moves each mark, comment and tick to the row it came from, by the ids the server gave the copy (T24)', async () => {
  const { rubric, from } = copyRubric(readWholeRubric(CID, RUBRIC), 'Lab Report · Lab');
  const kept = { ...rubric, rows: [...rubric.rows].reverse() }; // the teacher put Listen first
  // As the server names them: Listen, then Plan and its two boxes in their order.
  const [listen, plan] = kept.rows;
  const saved = {
    ...kept,
    id: U(171),
    rows: [
      { ...listen, id: U(192), boxes: [{ ...listen.boxes[0], id: U(195) }] },
      { ...plan, id: U(191), boxes: plan.boxes.map((box, at) => ({ ...box, id: U(193 + at) })) },
    ],
  };
  moveScoresTo(CID, LAB, { rubric: kept, from }, saved);
  await settle();
  expect(marksOf(AVA, LAB)).toEqual({ [U(191)]: [3, 1, 'Clear steps.', ''], [U(192)]: [2, 0, '', 'Asked twice.'] });
  expect(marksOf(BEN, LAB)).toEqual({ [U(192)]: [1, 0, '', ''] });
  expect([ticksOf(AVA, LAB), ticksOf(BEN, LAB)]).toEqual([[U(194)], [U(195)]]);
  isOtherUntouched();
  const [[name, asked], ...more] = session.sent();
  expect([name, more]).toEqual(['move_rubric_scores', []]);
  expect(asked).toMatchObject({ p_assessment_id: LAB });
  expect(JSON.stringify(asked)).toContain(U(191));
});

it('moves nothing when the copy has not reached the server, so no mark is on a row the server never had', () => {
  const copy = copyRubric(readWholeRubric(CID, RUBRIC), 'Lab Report · Lab');
  const before = structuredClone(getScores(CID));
  moveScoresTo(CID, LAB, copy, {
    ...copy.rubric,
    rows: copy.rubric.rows.map((each, at) => ({ ...each, id: `c${at}` })),
  });
  expect(getScores(CID)).toEqual(before);
  expect(session.sent()).toEqual([]);
});

it('saves the form with a copy whose rows were moved, and every grade stays as it was', async () => {
  window.isDemoMode = () => true;
  _useSupabase = false;
  const grades = () => [AVA, BEN].map(id => readGrade(CID, id).text);
  const before = grades();
  expect(before.every(Boolean)).toBe(true);
  const copy = copyRubric(readWholeRubric(CID, RUBRIC), 'Lab Report · Lab');
  const rubric = { ...copy.rubric, rows: [...copy.rubric.rows].reverse() };
  const form = openEdit(CID, LAB);
  const made = { rubric, from: copy.from, keepsEach: true };
  const answer = await formSaved(withDraft(form, { ...form.draft, made, rubricId: rubric.id }), 'save');
  expect(answer.stop).toBeNull();
  const [{ rubricId }] = getAssessments(CID);
  const now = getRubrics(CID).find(({ id }) => id === rubricId);
  expect(now.name).toBe('Lab Report · Lab');
  const idOf = name => now.criteria.find(each => each.name === name).id;
  expect(marksOf(AVA, LAB)).toEqual({
    [idOf('Plan')]: [3, 1, 'Clear steps.', ''],
    [idOf('Listen')]: [2, 0, '', 'Asked twice.'],
  });
  expect(marksOf(BEN, LAB)).toEqual({ [idOf('Listen')]: [1, 0, '', ''] });
  expect(ticksOf(AVA, LAB)).toEqual([now.criteria.find(({ name }) => name === 'Plan').checks[1].id]);
  isOtherUntouched();
  expect(grades()).toEqual(before);
});
