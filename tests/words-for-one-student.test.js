/**
 * A comment written for one student alone stays with that student, also when Individual work is made pair or group work
 * again, and never reaches the others or goes home to them. The group's next grade still reaches everyone, and so does a
 * comment written for the group from then on (docs/decisions/2026-12-29-a-comment-for-one-student-stays-theirs.md).
 */
import { beforeAll, expect, it } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const [ID, LAB] = ['pairs', 'lab'];
let edit, typed, marks, marking, groupRows, undo, blanks, parts;
beforeAll(async () => {
  useDoor();
  edit = await import('../data-api/assessmentEdit.ts');
  typed = await import('../data-api/typed.ts');
  marks = await import('../data-api/marks.ts');
  marking = await import('../data-api/marking.ts');
  groupRows = await import('../data-api/groupRows.ts');
  undo = await import('../data-api/undo.ts');
  blanks = await import('../door/fill.ts');
});

const cell = studentId => ({ classId: ID, studentId, assessmentId: LAB });
const ANA = cell('ana');
const BEN = cell('ben');
const CAL = cell('cal');
const open = fields =>
  openOnDoor({
    id: ID,
    fields: { name: 'Science 8', grade: '8', gradingStyle: 'both', studentPage: true, returns: 'on_return' },
    things: [
      ['competency', 'plan', { name: 'Planning', code: 'PC1', heading: 'Planning' }],
      ['competency', 'ask', { name: 'Asking', code: 'QP1', heading: 'Asking' }],
      ...studentNamed('ana', 'Ana', 'Birch'),
      ...studentNamed('ben', 'Ben', 'Cedar'),
      ...studentNamed('cal', 'Cal', 'Dogwood'),
      ['assessment', LAB, { title: 'Lab', scoring: 'levels', assigned: '2026-10-05', ...fields }],
    ],
  });
const LEVELS = { competencies: ['plan', 'ask'] };

/** The form's Student Work or Scoring, changed and saved. */
function save({ together, ...fields }) {
  const { work } = edit.readOpened(ID, LAB);
  const now = { ...work, ...fields, together: { ...work.together, ...together } };
  expect(edit.saveEdit(ID, { id: LAB, was: work, now })).toBe('saved');
}
const inPairs = () => save({ together: { way: 'pair', pairs: [['ana', 'ben']] } });
const alone = () => save({ together: { way: 'individual' } });
const comments = () => [ANA, BEN].map(each => marks.readMark(each).comment);
const lines = () => [ANA, BEN].map(at => marking.readMarked(ID, at.studentId, LAB).comments.plan?.comment ?? '');
const levels = row => [ANA, BEN].map(each => marks.readMark(each).levels[row]?.level ?? null);
const apart = () => groupRows.readGroupOf(ID, 'ana', LAB).separate;

it('written while the work was Individual, on the whole work and on a row', async () => {
  parts = await open(LEVELS);
  typed.typeComment(ANA, 'See me, Ana.');
  marking.giveRowComment(ANA, 'plan', 'comment', 'Ana, plan first.');
  typed.typeRowLevel(ANA, 'plan', 4);
  inPairs();
  typed.typeRowLevel(ANA, 'ask', 3);
  expect(levels('ask')).toEqual([3, 3]);
  expect(comments()).toEqual(['See me, Ana.', '']);
  expect(lines()).toEqual(['Ana, plan first.', '']);
  // What goes home.
  parts.changes.add(
    ID,
    ['ana', 'ben'].map(student => ({ student, work: LAB, part: 'return', put: true })),
  );
  const given = student => JSON.stringify(parts.changes.read(ID, `${student}/${LAB}`).returned.given);
  expect(given('ana')).toContain('See me, Ana.');
  expect(given('ben')).toContain('"level":3');
  expect(given('ben')).not.toContain('Ana');
  // From Ben's side it is the same.
  typed.typeRowLevel(BEN, 'ask', 2);
  expect([levels('ask'), comments(), apart()]).toEqual([[2, 2], ['See me, Ana.', ''], []]);
  // Written for the pair now, both have it, and Undo gives Ana hers back.
  typed.typeComment(BEN, 'Good pair work.');
  marking.giveRowComment(BEN, 'plan', 'comment', 'Both of you plan well.');
  expect(comments()).toEqual(['Good pair work.', 'Good pair work.']);
  expect(lines()).toEqual(['Both of you plan well.', 'Both of you plan well.']);
  undo.undoLast(ID);
  undo.undoLast(ID);
  expect([comments(), lines()]).toEqual([
    ['See me, Ana.', ''],
    ['Ana, plan first.', ''],
  ]);
  typed.typeRowLevel(BEN, 'ask', 4);
  expect(comments()).toEqual(['See me, Ana.', '']);
});

it('a student who joins a pair that has a comment takes it with the next grade', async () => {
  await open({ ...LEVELS, way: 'pair', groups: [['ana', 'ben']] });
  typed.typeComment(ANA, 'Good pair work.');
  typed.typeComment(CAL, 'Cal, start here.');
  save({ together: { way: 'group', groups: [['ana', 'ben', 'cal']] } });
  typed.typeRowLevel(ANA, 'plan', 3);
  expect(marks.readMark(CAL)).toMatchObject({ comment: 'Cal, start here.', levels: { plan: { level: 3 } } });
  expect(comments()).toEqual(['Good pair work.', 'Good pair work.']);
  typed.typeComment(CAL, '');
  marks.setComment(BEN, 'All three of you.');
  save({ together: { way: 'group', groups: [['ana', 'ben']] } });
  typed.clearScore(CAL);
  marks.setComment(CAL, '');
  save({ together: { way: 'group', groups: [['ana', 'ben', 'cal']] } });
  typed.typeRowLevel(ANA, 'plan', 2);
  expect(marks.readMark(CAL)).toMatchObject({ comment: 'All three of you.', levels: { plan: { level: 2 } } });
});

it('what the pair both have is still the pair’s once they are back together', async () => {
  await open({ ...LEVELS, way: 'pair', groups: [['ana', 'ben']] });
  typed.typeComment(ANA, 'Good pair work.');
  marking.giveRowComment(ANA, 'plan', 'comment', 'Plan together.');
  alone();
  marking.giveRowComment(BEN, 'plan', 'comment', 'Ben, plan first.');
  inPairs();
  typed.typeRowLevel(ANA, 'plan', 3);
  expect([levels('plan'), apart()]).toEqual([[3, 3], []]);
  expect([comments(), lines()]).toEqual([
    ['Good pair work.', 'Good pair work.'],
    ['Plan together.', 'Ben, plan first.'],
  ]);
});

it('Missing or Excused, off and on, and with the pair’s own comment there', async () => {
  await open({ ...LEVELS, way: 'pair', groups: [['ana', 'ben']] });
  typed.typeRowLevel(ANA, 'plan', 3);
  typed.typeComment(ANA, 'Good pair work.');
  for (const [status, words] of [
    ['missing', 'See me, Ana.'],
    ['excused', 'Get well, Ana.'],
  ]) {
    marks.setStatus(ANA, status);
    marks.setComment(ANA, words);
    marks.setStatus(ANA, null);
    expect([levels('plan'), comments()]).toEqual([
      [3, 3],
      [words, 'Good pair work.'],
    ]);
  }
  typed.typeRowLevel(BEN, 'plan', 2);
  expect([levels('plan'), comments(), apart()]).toEqual([[2, 2], ['Get well, Ana.', 'Good pair work.'], []]);
  // With both out, Ana is the last to hold the pair's grade. Ben takes that with the pair's comment, not hers.
  marks.setStatus(BEN, 'missing');
  marks.setStatus(ANA, 'missing');
  marks.setStatus(BEN, null);
  expect(levels('plan')[1]).toBe(2);
  expect(comments()).toEqual(['Get well, Ana.', 'Good pair work.']);
});

it('Mark Blank Cells passes over the one it was written for', async () => {
  await open(LEVELS);
  typed.typeComment(ANA, 'See me, Ana.');
  inPairs();
  expect([ANA, BEN].map(blanks.kindOf)).toEqual([null, 'blank']);
});

it('Graded Separately and back takes the pair’s in place of hers, and Undo gives hers back', async () => {
  await open({ ...LEVELS, way: 'pair', groups: [['ana', 'ben']] });
  typed.typeRowLevel(ANA, 'plan', 3);
  groupRows.gradeSeparately(ANA);
  typed.typeComment(ANA, 'See me, Ana.');
  typed.typeRowLevel(BEN, 'plan', 2);
  expect(comments()).toEqual(['See me, Ana.', '']);
  groupRows.backToGroup(ANA);
  expect([levels('plan'), comments()]).toEqual([
    [2, 2],
    ['', ''],
  ]);
  undo.undoLast(ID);
  expect([levels('plan'), comments()]).toEqual([
    [3, 2],
    ['See me, Ana.', ''],
  ]);
});

/* A score from before the scoring changed doesn't show, so it is no grade of the student's own
   (docs/decisions/2026-12-29-scores-when-the-scoring-changes.md). */
it('an Incomplete that no longer shows doesn’t keep a student out of the pair’s score', async () => {
  await open({ scoring: 'complete' });
  typed.typeComplete(ANA, true);
  typed.typeComplete(BEN, false);
  save({ scoring: 'points', outOf: 80 });
  inPairs();
  const read = what => [ANA, BEN].map(each => marks.readMark(each)[what]);
  expect(read('points')).toEqual([null, null]);
  // Undone, or not graded, the first marks come back with the scoring.
  typed.typePoints(ANA, 60);
  expect([read('points'), apart()]).toEqual([[60, 60], []]);
  undo.undoLast(ID);
  save({ scoring: 'complete', outOf: null });
  expect(read('complete')).toEqual([true, false]);
});

it('a level that no longer shows is kept under the pair’s score', async () => {
  await open(LEVELS);
  typed.typeRowLevel(BEN, 'plan', 2);
  save({ scoring: 'points', outOf: 20 });
  inPairs();
  typed.typePoints(ANA, 15);
  expect([ANA, BEN].map(each => marks.readMark(each).points)).toEqual([15, 15]);
  alone();
  save({ scoring: 'competencies', outOf: null });
  expect(levels('plan')).toEqual([null, 2]);
});
