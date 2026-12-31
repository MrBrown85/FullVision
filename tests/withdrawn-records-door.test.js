/**
 * Grades: Download Records, the copy a teacher keeps of a withdrawn student before deleting them for good
 * (data-api/withdrawnRecords.ts), says each score as the Gradebook does. On the live layer; the old app's was
 * tests/withdrawn-records-download.test.js. The scores are written out by hand.
 */
import { beforeAll, expect, it } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

let door;
beforeAll(async () => {
  useDoor();
  door = {
    ...(await import('../data-api/enrolment.ts')),
    ...(await import('../data-api/withdrawnRecords.ts')),
  };
});

const CLASS = 'withdrawn-records';
const work = (id, title, day, more) => ['assessment', id, { title, assigned: `2026-10-0${day}`, ...more }];
const points = outOf => ({ scoring: 'points', outOf });
const on = (id, part, put, more) => ({ student: 'ash', work: id, part, put, ...more });

/** The file's lines, each as its cells. */
async function records() {
  const { text } = await door.withdrawnRecords(CLASS, 'ash');
  const [, ...lines] = text.split('\n').map(line => line.slice(1, -1).split('","'));
  return lines;
}

it('says each score as it counts: out of the student’s own total, less a dropped question, and by each piece of one name', async () => {
  await openOnDoor({
    id: CLASS,
    fields: { name: 'Science 8', grade: '8' },
    things: [
      ['competency', 'ask', { name: 'Questioning' }],
      ...studentNamed('ash', 'Ash', 'Lake'),
      work('quiz', 'Quiz', 1, points(10)),
      work('own', 'Own Total', 2, points(13)),
      work('dropped', 'Dropped', 3, { ...points(13), quiz: {} }),
      // Two of one name, a question dropped from the second alone.
      work('retake', 'Retake', 4, points(10)),
      work('again', 'Retake', 5, { ...points(10), quiz: {} }),
      work('done', 'Writing Sample', 6, { scoring: 'complete' }),
      work('undone', 'Exit Slip', 7, { scoring: 'complete' }),
      work('lab', 'Lab', 8, { scoring: 'levels', competencies: ['ask'] }),
      [
        'question',
        'dropped-one',
        { work: 'dropped', kind: 'short', prompt: 'Q1', points: 1, answer: {}, forEveryone: 'dropped' },
      ],
      [
        'question',
        'retake-one',
        { work: 'again', kind: 'short', prompt: 'Q1', points: 2, answer: {}, forEveryone: 'dropped' },
      ],
    ],
    marks: [
      on('quiz', 'score', { points: 8, outOf: null }),
      on('own', 'score', { points: 8, outOf: 11 }),
      on('dropped', 'score', { points: 8, outOf: null }),
      on('retake', 'score', { points: 7, outOf: null }),
      on('again', 'score', { points: 7, outOf: null }),
      on('done', 'score', { complete: true }),
      on('undone', 'score', { complete: false }),
      on('lab', 'level', { level: 3, sign: 1 }, { competency: 'ask' }),
    ],
  });
  expect(door.withdraw(CLASS, 'ash')).toBe(true);
  expect((await records()).map(([, , title, , score]) => [title, score])).toEqual([
    ['Quiz', '8 / 10'],
    ['Own Total', '8 / 11'],
    ['Dropped', '8 / 12'],
    ['Retake', '7 / 10'],
    ['Retake', '7 / 8'],
    ['Writing Sample', 'Complete'],
    ['Exit Slip', 'Incomplete'],
    ['Lab', '3+'],
  ]);
});
