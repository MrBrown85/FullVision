/**
 * Pair or group work with a row graded for each student, made Individual and then pair or group work again. Individual work
 * keeps no rows of its own (the old app, teacher/assign-form-each-save.ts), so the row is the pair's: the form shows it so,
 * and a level given to one is their partner's too.
 */
import { beforeAll, expect, it } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const [ID, LAB] = ['pairs', 'lab'];
let edit, each, typed, marks;
beforeAll(async () => {
  useDoor();
  edit = await import('../data-api/assessmentEdit.ts');
  each = await import('../data-api/eachStudent.ts');
  typed = await import('../data-api/typed.ts');
  marks = await import('../data-api/marks.ts');
});

const PAIR = { way: 'pair', groups: [['ana', 'ben']], eachStudent: ['plan'] };
const open = together =>
  openOnDoor({
    id: ID,
    fields: { name: 'Science 8', grade: '8', gradingStyle: 'both' },
    things: [
      ['competency', 'plan', { name: 'Planning', code: 'PC1', heading: 'Planning' }],
      ...studentNamed('ana', 'Ana', 'Birch'),
      ...studentNamed('ben', 'Ben', 'Cedar'),
      [
        'assessment',
        LAB,
        { title: 'Lab', scoring: 'levels', assigned: '2026-10-05', competencies: ['plan'], ...together },
      ],
    ],
  });

/** The form's Student Work, changed and saved. */
function save(together) {
  const { work } = edit.readOpened(ID, LAB);
  const now = { ...work, together: { ...work.together, ...together } };
  expect(edit.saveEdit(ID, { id: LAB, was: work, now })).toBe('saved');
}
const levelOf = studentId => marks.readMark({ classId: ID, studentId, assessmentId: LAB }).levels.plan?.level ?? null;
const inPairs = { way: 'pair', pairs: [['ana', 'ben']] };

it.each([
  ['made Individual here', PAIR, () => save({ way: 'individual' })],
  ['Individual since before, its row left on it', { ...PAIR, way: 'alone', groups: [] }, () => {}],
])('a row is the pair’s again: %s', async (_, together, madeIndividual) => {
  await open(together);
  madeIndividual();
  save(inPairs);
  expect(each.readEachRows(ID, LAB).rows).toEqual([]);
  typed.typeRowLevel({ classId: ID, studentId: 'ana', assessmentId: LAB }, 'plan', 3);
  expect([levelOf('ana'), levelOf('ben')]).toEqual([3, 3]);
});

it('a change of pairs leaves the row graded for each student', async () => {
  await open(PAIR);
  save({ way: 'group', groups: [['ana', 'ben']] });
  expect(each.readEachRows(ID, LAB).rows).toEqual(['plan']);
  typed.typeRowLevel({ classId: ID, studentId: 'ana', assessmentId: LAB }, 'plan', 3);
  expect([levelOf('ana'), levelOf('ben')]).toEqual([3, null]);
});
