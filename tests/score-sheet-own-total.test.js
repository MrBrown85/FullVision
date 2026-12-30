/**
 * The printed score sheet of a student with a points total of their own: 2 of their own 16, on work out of 20, is 2 / 16 and
 * 13%, as their report says, never 2 / 20 and 10%.
 */
import { beforeAll, expect, it } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

let readSheets;
beforeAll(async () => {
  useDoor();
  ({ readSheets } = await import('../data-api/rubricSheets.ts'));
});

it('prints a student’s score out of their own total, and everyone else’s out of the work’s', async () => {
  const id = 'own-total';
  const score = (student, points, outOf) => ({ student, work: 'quiz', part: 'score', put: { points, outOf } });
  await openOnDoor({
    id,
    fields: { name: 'Science 9', grade: '9', gradingStyle: 'both' },
    things: [
      ...studentNamed('ana', 'Ana', 'Birch'),
      ...studentNamed('ben', 'Ben', 'Cedar'),
      ['assessment', 'quiz', { title: 'Quiz', scoring: 'points', outOf: 20, assigned: '2026-10-05' }],
    ],
    marks: [score('ana', 2, 16), score('ben', 2, null)],
  });
  expect(readSheets(id, 'quiz', ['ana', 'ben'], 'preferred').map(({ mark }) => mark)).toEqual([
    { text: '2 / 16', word: '13%' }, // 12.5
    { text: '2 / 20', word: '10%' },
  ]);
});
