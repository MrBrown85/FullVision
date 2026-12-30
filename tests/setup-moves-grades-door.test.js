/**
 * A grade: whose grades a new grade level, or a grading setup copied from another class, would change. A teacher is asked
 * with this list before either is saved; a grade it leaves out would change unseen. The list is held to what the save then
 * does, each grade read from layer/grades/ before and after it. On the new layer the live site runs on.
 */
import { beforeAll, expect, it } from 'vitest';
import { gradesOf } from '../layer/grades/for-class.ts';
import { overallShown } from '../layer/grades/overall.ts';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

let app;
beforeAll(async () => {
  useDoor();
  app = {
    ...(await import('../data-api/classDetails.ts')),
    ...(await import('../data-api/copySetup.ts')),
    ...(await import('../features/class-settings/model/copySetup.ts')),
  };
});

const NAMES = { ana: 'Ana Abel', bea: 'Bea Boyd', ben: 'Ben Byrne', cam: 'Cam Cole' };
const FALL = { number: 1, name: 'Fall', starts: '2026-09-08', ends: '2026-10-30' };
/** Each one's scores out of 40 on a quiz in the fall and a lab after it. Ben's are the same, and Cam has none. */
const SCORES = { ana: [31, 24], bea: [33, 26], ben: [32, 32], cam: [] };
const classOf = (id, fields, [quizzes, labs]) => ({
  id,
  fields: { name: id, gradingStyle: 'letter', terms: [FALL], ...fields },
  things: [
    ['category', `${id}-0`, { name: 'Quizzes', weight: quizzes }],
    ['category', `${id}-1`, { name: 'Labs', weight: labs }],
    ['competency', `${id}-skill`, { name: 'Skill' }],
    ...['2026-10-05', '2026-11-20'].map((assigned, at) => [
      'assessment',
      `${id}-work-${at}`,
      {
        ...{ title: `Work ${at}`, assigned, category: `${id}-${at}`, scoring: 'points', outOf: 40 },
        competencies: [`${id}-skill`],
      },
    ]),
    ...Object.keys(NAMES).flatMap(who => studentNamed(who, ...NAMES[who].split(' '))),
  ],
  marks: Object.entries(SCORES).flatMap(([student, all]) =>
    all.map((points, at) => ({ student, work: `${id}-work-${at}`, part: 'score', put: { points, outOf: null } })),
  ),
});

/** Every grade as the class is now: for the year so far, and on the fall report. */
const gradesIn = (parts, id) =>
  [null, FALL.number].flatMap(term => {
    const grades = gradesOf(parts, id, { which: 'all', until: term && FALL.ends });
    return Object.keys(NAMES).map(who => ({ who, term, text: overallShown(grades, who).text }));
  });
/** Those a save changed, as the list has them. */
async function changedBy(parts, id, save) {
  const before = gradesIn(parts, id);
  await save();
  return gradesIn(parts, id).flatMap(({ who, term, text }, at) =>
    text === before[at].text ? [] : [{ studentId: who, name: NAMES[who], term, from: before[at].text, to: text }],
  );
}
const whoIn = moves => moves.map(({ name, term }) => [name, term]);

it('a new grade level names each student whose grade it changes, and no one else', async () => {
  const parts = await openOnDoor(classOf('sci', { grade: '9' }, [70, 30]));
  const asked = app.movesOfGradeLevel('sci', ' 10 ');
  // Grade 10 shows a whole %. Ben's 80% is one already.
  expect(whoIn(asked)).toEqual([
    ['Ana Abel', null],
    ['Bea Boyd', null],
    ['Ana Abel', 1],
    ['Bea Boyd', 1],
  ]);
  expect(asked).toEqual(await changedBy(parts, 'sci', () => app.saveClassDetail('sci', 'grade', ' 10 ')));
});

it.each([
  ['the same % is shown at both', { grade: '10' }],
  ['the teacher has chosen how the % is shown', { grade: '9', roundPercent: false }],
])('a new grade level names no one when %s, and no grade changes', async (_why, fields) => {
  const parts = await openOnDoor(classOf('sci', fields, [70, 30]));
  expect(app.movesOfGradeLevel('sci', '11')).toEqual([]);
  expect(await changedBy(parts, 'sci', () => app.saveClassDetail('sci', 'grade', '11'))).toEqual([]);
});

/** The usual scale, with Proficient from this percent. */
const scaleWith = proficient => ({
  boundaries: [86, proficient, 50, 0].map((min, at) => ({ min, proficiency: 4 - at })),
  percents: { 1: 25, 2: 50, 3: 75, 4: 100 },
  labels: null,
});
const copyOf = parts => app.copyOf(app.planCopy('from', 'to', parts));

/** Ana and Bea did less well on the lab than on the quiz. In the fall there is only the quiz. */
const BOTH = [
  ['Ana Abel', null],
  ['Bea Boyd', null],
];

it.each([
  ['the weights', 'categories', {}, [40, 60]],
  ['the calculation method', 'calcMethod', { method: 'highest' }, [60, 40]],
  // Both labs, 60% and 65%, become Proficient.
  ['the grading scale', 'gradingScale', { scale: scaleWith(55) }, [60, 40]],
])('copying %s names each student whose grade it changes, and no one else', async (_what, part, fields, weights) => {
  const style = { gradingStyle: 'both' };
  const parts = await openOnDoor(classOf('from', { ...style, ...fields }, weights), classOf('to', style, [60, 40]));
  const copy = copyOf(['categories', 'calcMethod', 'gradingScale']);
  expect(copy.parts).toEqual([part]);
  const asked = app.movesOfCopy(copy);
  expect(whoIn(asked)).toEqual(BOTH);
  expect(asked).toEqual(await changedBy(parts, 'to', () => app.copySetup(copy)));
});

it('a copied setup names no one when the weights are the same, and no grade changes', async () => {
  const parts = await openOnDoor(classOf('from', { method: 'mode' }, [60, 40]), classOf('to', {}, [60, 40]));
  const copy = copyOf(['categories', 'calcMethod', 'gradingScale']);
  expect(copy.parts).toEqual(['calcMethod']);
  expect(app.movesOfCopy(copy)).toEqual([]);
  expect(await changedBy(parts, 'to', () => app.copySetup(copy))).toEqual([]);
});

it('a new grading system copied with new weights: names those the weights change, and not everyone', async () => {
  const from = classOf('from', { gradingStyle: 'both' }, [40, 60]);
  const parts = await openOnDoor(from, classOf('to', {}, [60, 40]));
  const [both, style] = [copyOf(['gradingSystem', 'categories']), copyOf(['gradingSystem'])];
  expect(app.movesOfCopy(style)).toEqual([]);
  const asked = app.movesOfCopy(both);
  expect(whoIn(asked)).toEqual(BOTH);
  const shown = await changedBy(parts, 'to', () => app.copySetup(style));
  expect(whoIn(shown)).toContainEqual(['Ben Byrne', null]); // shown another way, the grade the same
  expect(asked).toEqual(await changedBy(parts, 'to', () => app.copySetup(both)));
});
