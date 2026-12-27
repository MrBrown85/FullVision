// A grade: a class as another device hears of it, from the server, with every answer worked by hand. That the rules are
// today's app's is tests/new-grades-same-as-today.test.js.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { isSame } from '../../layer/change.ts';
import { quizFor } from '../../layer/grades/for-class.ts';
import { suggest } from '../../layer/grades/quiz-scores.ts';
import { server } from './server.mjs';
import { addClass, addTeacher, stored } from './world.mjs';
import { workApp } from './work-app.mjs';

let stop = () => {};
let mine, laptop, phone;
before(() => {
  stop = server.start();
});
after(() => stop());
test.beforeEach(async () => {
  mine = await addClass(await addTeacher());
  [laptop, phone] = [await workApp(mine), await workApp(mine)];
});

const question = fields => ({
  ...{ id: randomUUID(), passage: null, competency: null, prompt: 'Why?', isMultiple: false },
  ...{ choices: null, body: null, forEveryone: null, ...fields },
});
const trueOrFalse = (points, forEveryone = null) =>
  question({ kind: 'true_false', points, answer: { answer: true }, forEveryone });
const settings = {
  ...{ tries: 1, counts: 'latest', shows: 'grade', showsTotal: false, afterDue: 'stop', openUntil: null },
  ...{ corrections: null, shufflesQuestions: false, shufflesChoices: false },
};
const quizOf = questions => ({ questions, passages: [] });
const arrive = async () => {
  await laptop.app.send();
  await phone.app.send();
};

/* Science 11, letters and levels. Tests are 60% and count every point; Homework is 40% and averages each piece's percent. */
async function science11() {
  const [tests, homework] = [randomUUID(), randomUUID()];
  laptop.things.set(mine.id, 'class', mine.id, {
    ...{ grade: 'Grade 11', gradingStyle: 'both', studentPage: true, returns: 'on_return' },
    terms: [{ number: 1, name: 'Term 1', starts: '2026-09-08', ends: '2026-11-27' }],
  });
  laptop.things.make(mine.id, [
    { thing: 'category', id: tests, fields: { name: 'Tests', weight: 60, counting: 'points' } },
    { thing: 'category', id: homework, fields: { name: 'Homework', weight: 40, counting: 'percent' } },
  ]);
  const make = (title, puts, quiz) =>
    laptop.work.make(mine.id, { title, scoring: 'points', assigned: '2026-10-05', ...puts }, quiz).id;
  const about = { category: tests, competencies: [mine.competency] };
  const work = {
    first: make('Test 1', { ...about, outOf: 10 }),
    // Out of 22, less the 2-point question dropped for everyone: 20.
    second: make(
      'Test 2',
      { ...about, outOf: 22, quiz: settings },
      quizOf([trueOrFalse(20), trueOrFalse(2, 'dropped')]),
    ),
    third: make('Homework 1', { category: homework, outOf: 10 }),
    fourth: make('Homework 2', { category: homework, outOf: 10, factor: 3 }),
  };
  const score = (id, points, outOf = null) =>
    laptop.marks.give(mine.id, [{ student: mine.ada, work: id, part: 'score', put: { points, outOf } }]);
  score(work.first, 8, 9);
  score(work.second, 10);
  score(work.third, 5);
  score(work.fourth, 9);
  await arrive();
  return { ...work, score };
}

// Tests: 8 of her 9 and 10 of 20 is 18 of 29, 62.07%. Homework: 50% once and 90% three times is 80%.
// 60% of 62.07 and 40% of 80 is 69.24%. Grade 11 shows a whole percent: 69%, a C+.
// The competency: 8 of 9 is 88.9%, Extending; 10 of 20 is 50%, Developing. Their average is 3.0.
test('a course grade and a level, on a device that only heard of the class from the server', async () => {
  await science11();
  const grades = phone.grades();
  assert.deepEqual([grades.course(mine.ada).percent, grades.course(mine.ada).letter], [69, 'C+']);
  assert.equal(grades.overall(mine.ada), 3);
  assert.deepEqual([grades.course(mine.ben).percent, grades.overall(mine.ben)], [null, 0]);
});

// Returned: 8 of 9 is 89%, an A. The 2 typed over it since is the teacher's alone.
test('returned grades are of what was given to the student, never a Draft over it', async () => {
  const { first, score } = await science11();
  laptop.returns.give(mine.id, first, [mine.ada]);
  await arrive();
  score(first, 2, 9);
  await arrive();
  const { percent, letter } = phone.grades({ which: 'returned', until: null }).course(mine.ada);
  assert.deepEqual([percent, letter], [89, 'A']);
});

test('a level set by hand counts from the day it was set, and an earlier report keeps the one worked out', async () => {
  await science11();
  const place = { student: mine.ada, competency: mine.competency };
  laptop.progress.setLevel(mine.id, place, { level: 2, reason: 'Her conference' });
  await arrive();
  assert.equal(phone.grades().overall(mine.ada), 2);
  assert.equal(phone.grades({ which: 'all', until: '2026-11-27' }).overall(mine.ada), 3);
});

// 3 of 3 points, with the 2-point question dropped for everyone.
test('a quiz’s answers, marked by its key, are the score Confirm saves', async () => {
  const [right, dropped] = [trueOrFalse(3), trueOrFalse(2, 'dropped')];
  laptop.work.set(mine.id, mine.quiz, { outOf: 5, quiz: settings }, quizOf([right, dropped]));
  await arrive();
  await server.addTry(mine, { id: randomUUID(), student: mine.ada, place: 1, answers: { [right.id]: true, [dropped.id]: false } }); // prettier-ignore
  await phone.app.send();
  const cell = { student: mine.ada, work: mine.quiz };
  const quiz = quizFor(phone.grades(), phone.work, mine.id, mine.quiz);
  const { counted, scores } = suggest(quiz, phone.tries.of(mine.id, cell), { parts: {} });
  phone.tries.confirm(
    mine.id,
    mine.quiz,
    [{ student: mine.ada, try: counted.try, marked: counted, scores }],
    'confirm',
  );
  await phone.app.send();
  assert.ok(isSame(await stored(mine, mine.ada, 'score', { work: mine.quiz }), { points: 3, outOf: null }));
  assert.equal(phone.grades().pointsOn(mine.ada, quiz.piece).possible, 3);
});
