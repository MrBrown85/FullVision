/**
 * What is in the file Download Class Backup saves on the new layer (data-api/backup.ts, layer/backup.ts), which the live site
 * runs on. Its shape is its own, so there is no old answer to hold it to: each value is given here by hand and looked for in
 * the file. A part left out would be missed only on the day a class is restored. class-backup-kept-answers.test.js holds the
 * other file to the old computer app's, which was deleted (Dec 29, 2026).
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { giveOnDoor, openOnDoor } from './helpers/kept-class-on-door.js';
import { classBackup } from '../data-api/backup.ts';
import { layer } from '../data-api/parts.ts';

const url = new URL('./fixtures/old-answers/class-backup.json', import.meta.url);
const { now, classes } = JSON.parse(readFileSync(url, 'utf8'));
const { course, held, name } = classes['a Both class with everything in it'];
const CID = course.id;
const [AVA, BEN, CY] = held.students.map(({ id }) => id);
const [LAB, QUIZ, ESSAY] = held.assessments.map(({ id }) => id);
const [QUESTION] = held.rubrics[0].criteria;
const [ASKS] = held.learningMaps.sections;

const GIVEN = [
  { student: AVA, work: LAB, part: 'level', criterion: QUESTION.id, put: { level: 3, sign: 1 } },
  { student: AVA, work: LAB, part: 'line', criterion: QUESTION.id, put: 'Good notes.' },
  { student: AVA, work: LAB, part: 'beyond', criterion: QUESTION.id, put: 'Went further.' },
  { student: AVA, work: LAB, part: 'tick', checkbox: QUESTION.checks[0].id, put: true },
  { student: AVA, work: LAB, part: 'separate', criterion: QUESTION.id, put: true },
  { student: AVA, work: QUIZ, part: 'score', put: { points: 14.5, outOf: null } },
  { student: AVA, work: QUIZ, part: 'comment', put: 'Show the units.' },
  { student: AVA, work: QUIZ, part: 'note', put: 'Explained density.' },
  { student: BEN, work: QUIZ, part: 'score', put: { points: 12, outOf: 16 } },
  { student: BEN, work: LAB, part: 'status', put: 'late' },
  { student: BEN, work: ESSAY, part: 'level', competency: ASKS.id, put: { level: 4, sign: -1 } },
  { student: CY, work: QUIZ, part: 'status', put: 'missing' },
  { student: CY, work: ESSAY, part: 'status', put: 'excused' },
];
const SAID = [
  { thing: 'observation', student: BEN, words: 'Helped a new student.', type: 'strength', day: '2026-10-08' },
  { thing: 'report', student: AVA, report: 1, words: 'Ava asks good questions.', basis: 'grade', completes: 4 },
  { thing: 'progress', student: AVA, competency: ASKS.id, goal: 'Ask one question a day.' },
];

beforeEach(() => vi.useFakeTimers({ now: new Date(now), toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

it('holds every mark, comment and tick, the notes and report words, and what the class is graded by', async () => {
  await openOnDoor(course, { ...held, scores: {} });
  giveOnDoor(CID, GIVEN);
  const said = SAID.map(({ thing, ...fields }, at) => ({
    ...{ thing, fields, id: `00000000-0000-4000-8000-0000000009${10 + at}` },
  }));
  layer().things.make(CID, said);
  const saved = await classBackup(CID);
  expect(saved.name).toBe(name); // the class's own day, though it is past midnight in UTC
  const { things, marks } = JSON.parse(saved.text);

  const inFile = marks.flatMap(({ student, work, parts }) => parts.map(part => ({ student, work, ...part })));
  expect(inFile).toHaveLength(GIVEN.length);
  for (const one of GIVEN) expect(inFile).toContainEqual(expect.objectContaining(one));

  const fieldsOf = (thing, id) => things.find(each => each.thing === thing && each.id === id)?.fields;
  for (const { thing, id, fields } of said) expect(fieldsOf(thing, id)).toMatchObject(fields);
  expect(fieldsOf('class', CID)).toMatchObject({ name: course.name, gradingStyle: 'both' });
  for (const { id, name: called, weight } of held.categories)
    expect(fieldsOf('category', id)).toMatchObject({ name: called, weight });
  expect(fieldsOf('assessment', LAB)).toMatchObject({
    factor: 2,
    rubric: held.rubrics[0].id,
    eachStudent: [QUESTION.id],
  });
  expect(fieldsOf('assessment', QUIZ)).toMatchObject({ factor: 0.5, scoring: 'points', outOf: 20 });
  expect(things.filter(({ thing }) => thing === 'student').map(({ id }) => id)).toEqual([AVA, BEN, CY]);
});
