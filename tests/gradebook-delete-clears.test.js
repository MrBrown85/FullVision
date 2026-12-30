/**
 * Delete or Backspace on a chosen score in the Gradebook's Scores view clears it (Colin, 2026-11-01: "Delete clears"), for
 * the whole pair on pair work, and Undo puts it back. Nothing is cleared where the cell says why: rubric work, a reading
 * benchmark, and Missing or Excused work.
 */
import { beforeAll, expect, it } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const ID = 'delete-clears';
let act, marks;
beforeAll(async () => {
  useDoor();
  marks = await import('../data-api/marks.ts');
  act = await import('../features/gradebook/model/act.ts');
});

const work = (id, fields) => ['assessment', id, { title: id, assigned: '2026-10-05', ...fields }];
const ofBoth = (id, part) => ['ana', 'ben'].map(student => ({ student, work: id, ...part }));
const open = () =>
  openOnDoor({
    id: ID,
    fields: { name: 'Science 8', grade: '8', gradingStyle: 'both' },
    things: [
      ['competency', 'plan', { name: 'Planning', code: 'PC1', heading: 'Planning' }],
      ['competency', 'ask', { name: 'Questioning', code: 'QP1', heading: 'Questioning' }],
      ['rubric', 'rows', { name: 'Lab Rubric', style: 'standard' }],
      ['criterion', 'method', { rubric: 'rows', name: 'Method', competencies: ['plan'] }],
      ...studentNamed('ana', 'Ana', 'Birch'),
      ...studentNamed('ben', 'Ben', 'Cedar'),
      work('quiz', { scoring: 'points', outOf: 20, way: 'pair', groups: [['ana', 'ben']] }),
      work('levels', { scoring: 'levels', competencies: ['plan', 'ask'] }),
      work('done', { scoring: 'complete' }),
      work('missing', { scoring: 'points', outOf: 20 }),
      work('rubric', { scoring: 'levels', rubric: 'rows' }),
    ],
    marks: [
      ...ofBoth('quiz', { part: 'score', put: { points: 0, outOf: null } }),
      ...['plan', 'ask'].flatMap(competency =>
        ofBoth('levels', { part: 'level', competency, put: { level: 3, sign: 1 } }),
      ),
      ...ofBoth('done', { part: 'score', put: { complete: true } }),
      ...ofBoth('missing', { part: 'score', put: { points: 15, outOf: null } }),
      ...ofBoth('missing', { part: 'status', put: 'missing' }),
      ...ofBoth('rubric', { part: 'level', criterion: 'method', put: { level: 4, sign: 0 } }),
    ],
  });

const markOf = (student, id) => {
  const { points, complete, levels } = marks.readMark({ classId: ID, studentId: student, assessmentId: id });
  return { points, complete, levels: Object.values(levels).map(({ level, plusMinus }) => [level, plusMinus]) };
};
const press = (id, key) => act.keyPressed('scores', { classId: ID, studentId: 'ana', assessmentId: id }, null, key);
const NOTHING = { points: null, complete: null, levels: [] };

it.each([
  ['quiz', 'Delete', { ...NOTHING, points: 0 }, NOTHING], // Ben is Ana's partner on it
  ['levels', 'Backspace', { ...NOTHING, levels: [[3, 1], [3, 1]] }, null], // prettier-ignore
  ['done', 'Delete', { ...NOTHING, complete: true }, null],
])('clears %s with %s, and Undo puts it back', async (id, key, was, bens) => {
  await open();
  expect([markOf('ana', id), markOf('ben', id)]).toEqual([was, was]);
  const { told } = press(id, key);
  expect([markOf('ana', id), markOf('ben', id)]).toEqual([NOTHING, bens ?? was]);
  expect(told?.words).toBe('Score cleared for Ana Birch');
  act.toldBack(told);
  expect([markOf('ana', id), markOf('ben', id)]).toEqual([was, was]);
});

it.each([
  ['rubric', 'Scored on the rubric. Press Return to open it.'],
  ['missing', 'Marked Missing. Take it off in the cell menu to score this work.'],
])('clears nothing on %s work, and says why', async (id, words) => {
  await open();
  const was = markOf('ana', id);
  expect(press(id, 'Delete')).toMatchObject({ words, told: null });
  expect(markOf('ana', id)).toEqual(was);
});
