/**
 * The Gradebook's Export in a Letter or Both class: a student's Final % when their only grade is a level the teacher set by
 * hand, and the average of a levels column where everyone who counts is Missing. The answers are the old app's own file, and
 * for the second Colin's decision of 2026-11-03: "a Letter class has no 0.0 level".
 */
import { beforeAll, expect, it } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

let readFigures;
beforeAll(async () => {
  useDoor();
  ({ readFigures } = await import('../data-api/figures.ts'));
});

const classIn = (style, marks) => ({
  id: `export-${style}`,
  fields: { name: 'Science 9', grade: '9', gradingStyle: style },
  things: [
    ['competency', 'plan', { name: 'Planning', code: 'PC1', heading: 'Planning' }],
    ...studentNamed('ana', 'Ana', 'Birch'),
    ...studentNamed('ben', 'Ben', 'Cedar'),
    ['assessment', 'lab', { title: 'Lab', scoring: 'levels', assigned: '2026-10-05', competencies: ['plan'] }],
  ],
  marks,
});

// A whole 3 is 75% on the usual scale.
it.each(['letter', 'both'])(
  'a level set by hand has its Final percent in a %s class, and still no letter',
  async style => {
    const made = classIn(style, []);
    const { progress } = await openOnDoor(made);
    progress.setLevel(made.id, { student: 'ana', competency: 'plan' }, { level: 3, reason: 'Seen in class.' });
    const { students } = readFigures(made.id);
    expect(students.map(({ finalPercent, letter }) => [finalPercent, letter])).toEqual([
      ['75%', ''],
      ['', ''],
    ]);
  },
);

it.each([
  ['letter', '0%'],
  ['both', ''],
])('a column where everyone is Missing, in a %s class: "%s"', async (style, average) => {
  const missing = ['ana', 'ben'].map(student => ({ student, work: 'lab', part: 'status', put: 'missing' }));
  const made = classIn(style, missing);
  await openOnDoor(made);
  expect(readFigures(made.id).averages).toEqual({ lab: average });
});
