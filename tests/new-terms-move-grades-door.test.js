/**
 * A grade: whose grades new term dates would change, by name, on which report, from what to what, worked out by hand. A
 * teacher is asked with this list before the dates are saved; a grade it leaves out would change unseen. In one class, in two
 * saved at once, and with nothing changed when they say no. On the new layer the live site runs on. The old computer app's
 * answers are the same (tests/class-settings-terms-moves.test.js holds the older data layer to them).
 */
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

let app, parts;
beforeAll(async () => {
  useDoor();
  app = {
    ...(await import('../data-api/classes.ts')),
    ...(await import('../data-api/grades.ts')),
    ...(await import('../data-api/saveTerms.ts')),
    ...(await import('../features/class-settings/model/askTerms.ts')),
  };
});
beforeEach(() => vi.useFakeTimers({ now: new Date('2027-02-01T20:00:00Z'), toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

const term = (number, name, starts, ends) => ({ number, name, starts, ends });
const WERE = [term(1, 'Fall', '2026-09-08', '2026-11-27'), term(2, 'Winter', '2026-11-30', '2027-02-26')];
/** Fall now ends before the Nov 20 quiz, and Winter, the last, before the Jan 15 one: it is over. */
const NOW = [term(null, 'Fall', '2026-09-08', '2026-11-13'), term(null, 'Winter', '2026-11-16', '2027-01-08')];

const NAMES = { ana: 'Ana Abel', ben: 'Ben Byrne', cam: 'Cam Cole' };
/** Each student's scores out of 100 on the quizzes of Oct 5, Nov 20 and Jan 15. */
const classWith = (id, name, scores) => ({
  id,
  fields: { name, grade: '10', gradingStyle: 'letter', terms: WERE },
  things: [
    ['category', `${id}-quizzes`, { name: 'Quizzes', weight: 100 }],
    ...['2026-10-05', '2026-11-20', '2027-01-15'].map((assigned, at) => [
      'assessment',
      `${id}-${at}`,
      { title: `Quiz ${at + 1}`, assigned, category: `${id}-quizzes`, scoring: 'points', outOf: 100 },
    ]),
    ...Object.keys(scores).flatMap(who => studentNamed(`${id}-${who}`, ...NAMES[who].split(' '))),
  ],
  marks: Object.entries(scores).flatMap(([who, all]) =>
    all.flatMap((points, at) =>
      points === null
        ? []
        : [{ student: `${id}-${who}`, work: `${id}-${at}`, part: 'score', put: { points, outOf: null } }],
    ),
  ),
});
const MATH = classWith('math', 'Math 10', { ana: [90, 70, 60], ben: [null, 40, null], cam: [75, 75, 75] });
const ART = classWith('art', 'Art 10', { ana: [80, null, 60] });
const CALM = classWith('calm', 'PE 10', { cam: [75, 75, 75] });

const told = moves => moves.map(({ name, term: on, from, to }) => [name, on ?? 'so far', from, to]);
/** Ana: 90, 70 and 60 are 73%, 90 and 70 are 80%. Ben has the one 40: Insufficient Evidence until the course is over. */
const MATH_MOVES = [
  ['Ben Byrne', 'so far', 'IE 40%', 'F 40%'],
  ['Ana Abel', 1, 'B 80%', 'A 90%'],
  ['Ben Byrne', 1, 'IE 40%', ''],
  ['Ana Abel', 2, 'B 73%', 'B 80%'],
];
const gradesIn = ({ id }) => Object.keys(NAMES).map(who => app.readGrade(id, `${id}-${who}`)?.text ?? '');

it('names each student, the report, and the grade before and after', async () => {
  await openOnDoor(MATH);
  expect(told(app.movesOfTerms('math', NOW))).toEqual(MATH_MOVES);
  expect(app.askTerms(await app.planTerms('math', NOW, [])).words[0]).toBe('2 students’ grades would change.');
});

it('changes nothing until it is saved, and then those grades and no others', async () => {
  parts = await openOnDoor(MATH);
  const before = gradesIn(MATH);
  const waiting = (await parts.waiting('math')).length;
  const plan = await app.planTerms('math', NOW, []);
  expect(gradesIn(MATH)).toEqual(before);
  expect(await parts.waiting('math')).toHaveLength(waiting);

  expect(app.saveTerms(plan)).toEqual({ saved: ['math'], notSaved: [], askAgain: null });
  expect(app.readTerms('math').map(({ ends }) => ends)).toEqual(['2026-11-13', '2027-01-08']);
  expect(gradesIn(MATH)).toEqual(['B 73%', 'F 40%', 'B 75%']);
  // Put back, they are the same grades the other way round.
  expect(told(app.movesOfTerms('math', WERE))).toEqual(MATH_MOVES.map(([who, on, from, to]) => [who, on, to, from]));
});

it('in several classes at once, says each one’s own, and saves them all', async () => {
  await openOnDoor(MATH, ART, CALM);
  const plan = await app.planTerms('math', NOW, ['art', 'calm']);
  // Art: 80 and 60 are 70%. Up to January 8 there is only the 80.
  expect(plan.classes.map(({ classId, moves }) => [classId, told(moves)])).toEqual([
    ['math', MATH_MOVES],
    ['art', [['Ana Abel', 2, 'C+ 70%', 'B 80%']]],
    ['calm', []],
  ]);
  expect(app.saveTerms(plan).saved).toEqual(['math', 'art', 'calm']);
  for (const id of ['math', 'art', 'calm'])
    expect(app.readTerms(id).map(({ ends }) => ends)).toEqual(['2026-11-13', '2027-01-08']);
});
