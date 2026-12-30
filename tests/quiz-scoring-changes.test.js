/**
 * A grade and a save: a quiz changed between Points and Complete/Incomplete, on the new data layer as the pages ask it.
 * docs/decisions/2026-12-29-scores-when-the-scoring-changes.md: points above 0 are Complete, a Complete is no points, and
 * changing it back brings the first scores back.
 */
import { beforeEach, expect, it } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

useDoor();
const { confirmQuiz, readQuizPlan, updateQuiz } = await import('../data-api/quizConfirm.ts');
const { noteChoice } = await import('../data-api/changes.ts');
const { readMark } = await import('../data-api/marks.ts');
const { typeComplete } = await import('../data-api/typed.ts');
const { withdraw } = await import('../data-api/enrolment.ts');
const { withdrawnRecords } = await import('../data-api/withdrawnRecords.ts');

const [CLASS, QUIZ, SHOWN, AVERAGE] = ['kite-class', 'kite-quiz', 'kite-shown', 'kite-average'];
const cell = { classId: CLASS, studentId: 'wren', assessmentId: QUIZ };
const quiz = {
  ...{ tries: 1, counts: 'best', shows: 'answers', showsTotal: false, afterDue: 'stop', openUntil: null },
  ...{ shufflesQuestions: false, shufflesChoices: false, corrections: null },
};
/** Wren has the first question right, for 3 points, and the second wrong. */
const things = [
  ...studentNamed('wren', 'Wren', 'Alder'),
  ['assessment', QUIZ, { title: 'Kites', kind: 'quiz', scoring: 'points', outOf: 5, assigned: '2026-12-01', quiz }],
  ['question', SHOWN, { work: QUIZ, kind: 'true_false', prompt: 'It flew.', points: 3, answer: { answer: true } }],
  ['question', AVERAGE, { work: QUIZ, kind: 'number', prompt: 'How high?', points: 2, answer: { answer: 12 } }],
];
const sent = {
  ...{ student: 'wren', work: QUIZ, place: 1, sentAt: '2026-12-02T18:00:00Z' },
  asked: { seed: 'one', questions: [SHOWN, AVERAGE], choices: {} },
};

let parts;
async function openWith(answers) {
  const fields = { name: 'Kites 8', grade: '8', gradesShowAs: 'both', studentPage: true, returns: 'on_return' };
  parts = await openOnDoor({ id: CLASS, fields, things: [...things, ['try', 'wren-try', { ...sent, answers }]] });
}
beforeEach(() => openWith({ [SHOWN]: true, [AVERAGE]: 40 }));
const scoredBy = (scoring, outOf = null) => {
  parts.things.set(CLASS, 'assessment', QUIZ, { scoring, outOf });
  noteChoice();
};
const plan = () => readQuizPlan(CLASS, QUIZ, []);
const moves = () => plan().moves.map(({ from, to }) => `${from} to ${to}`);

it.each([
  ['by hand', () => typeComplete(cell, true)],
  ['by Confirm', () => confirmQuiz(CLASS, QUIZ, [])],
])('Confirm gives the points of a quiz where a Complete was given %s before it was changed to Points', (_, give) => {
  scoredBy('complete');
  give();
  expect(readMark(cell).complete).toBe(true);
  scoredBy('points', 5);
  expect(readMark(cell).points).toBeNull();
  expect([plan().confirm?.students, moves()]).toEqual([1, []]);
  confirmQuiz(CLASS, QUIZ, []);
  expect(readMark(cell).points).toBe(3);
  expect([plan().confirm, moves()]).toEqual([null, []]);
});

it('Update writes nothing over confirmed points that read as the same Complete, and they come back with Points', () => {
  confirmQuiz(CLASS, QUIZ, []);
  expect(readMark(cell).points).toBe(3);
  scoredBy('complete');
  expect([plan().confirm, moves(), plan().changed]).toEqual([null, [], []]);
  updateQuiz(CLASS, QUIZ);
  scoredBy('points', 5);
  expect(readMark(cell).points).toBe(3);
});

it('Update still moves a confirmed score that reads as something else now', async () => {
  await openWith({ [SHOWN]: true }); // one left blank is Incomplete
  confirmQuiz(CLASS, QUIZ, []);
  scoredBy('complete');
  expect(moves()).toEqual(['Complete to Incomplete']);
  updateQuiz(CLASS, QUIZ);
  expect([readMark(cell).complete, moves()]).toEqual([false, []]);
});

it('Download Records for a withdrawn student has each score as the class reads it', async () => {
  confirmQuiz(CLASS, QUIZ, []);
  scoredBy('complete');
  withdraw(CLASS, 'wren');
  const line = async () =>
    (await withdrawnRecords(CLASS, 'wren')).text.split('\n').find(each => each.includes('Kites'));
  expect((await line()).split(',')[4]).toBe('"Complete"');
  scoredBy('points', 5);
  expect((await line()).split(',')[4]).toBe('"3 / 5"');
});

it('and no score for a Complete on work that is scored in points now', async () => {
  scoredBy('complete');
  typeComplete(cell, true);
  scoredBy('points', 5);
  withdraw(CLASS, 'wren');
  expect((await withdrawnRecords(CLASS, 'wren')).text).not.toContain('omplete');
});
