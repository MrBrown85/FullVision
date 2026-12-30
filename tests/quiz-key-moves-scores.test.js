/**
 * A grade and a save: a teacher changes the key or the points of a question students have answered. Done says how many
 * scores change, and that many do: each confirmed score stays until Update, then is what the new key gives.
 *
 * The changes and how many each moves are the old Quiz Creator's (tests/quiz-creator.test.js); the points are worked out by
 * hand here. A Warm Up question everyone has right gives each student 1 point more.
 */
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { useDoor } from './helpers/class-on-door.js';

const [CID, QUIZ] = ['kept-quizzes', 'key-check'];
const STUDENTS = ['ava', 'ben', 'cal'];

let app;
const failed = vi.fn();
beforeAll(async () => {
  vi.stubGlobal('reportError', failed); // the browser's own
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-18T12:00:00-07:00') });
  useDoor();
  app = {
    ...(await import('./helpers/kept-quiz-door.js')),
    ...(await import('../data-api/quizConfirm.ts')),
    ...(await import('../data-api/quizMaking.ts')),
    ...(await import('../features/quizzes/model/making.ts')),
  };
});
afterAll(() => {
  expect(failed).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const listOf = (...ids) => ids.map(id => ({ id, text: `Item ${id}` }));
const spelling = { ignore_caps: true, ignore_spaces: true, ignore_accents: false };
const blanks = { kind: 'blanks', points: 2, body: { parts: ['By ', { id: 'x' }, ' in the ', { id: 'y' }] } };
const pairs = { items: ['x', 'y', 'z'].map(id => ({ id, text: `Pair ${id}` })), reuse: false };
const inOrder = (key, [one, two, three, four]) => ({ ...key, choices: [one, two, four, three] });

/** What is asked, what each student said, what the teacher changes, and the points of each before and after. */
const CHANGES = [
  {
    name: 'another choice is right', // 2 points: Ava loses them, Ben gains them, Cal has neither choice
    question: { kind: 'choice', points: 2, choices: listOf('a', 'b', 'c'), key: { answer: ['a'] } },
    said: [['a'], ['b'], ['c']],
    change: made => ({ ...made, right: ['b'] }),
    says: 'Question 2 key changed. 2 scores change.',
    points: [
      [3, 1, 1],
      [1, 3, 1],
    ],
  },
  {
    name: 'the question is worth 4 points in place of 2', // those who have it right gain 2
    question: { kind: 'choice', points: 2, choices: listOf('a', 'b', 'c'), key: { answer: ['a'] } },
    said: [['a'], ['b'], ['a']],
    change: made => ({ ...made, points: '4' }),
    says: 'Question 2 points changed. 2 scores change.',
    points: [
      [3, 1, 3],
      [5, 1, 5],
    ],
  },
  {
    name: 'Fill in the Blanks also accepts another word', // a point for each blank
    question: { ...blanks, key: { answer: { x: ['photosynthesis'], y: ['chloroplasts'] }, rules: spelling } },
    said: [
      { x: 'photosynthesis', y: 'chloroplast' },
      { x: 'photosynthesis', y: 'chloroplasts' },
      { x: 'light', y: 'leaf' },
    ],
    change: made => {
      const [first, second] = made.blanks.blanks;
      return { ...made, blanks: { ...made.blanks, blanks: [first, { ...second, also: 'chloroplast' }] } };
    },
    says: 'Question 2 key changed. 1 score changes.',
    points: [
      [2, 3, 1],
      [3, 3, 1],
    ],
  },
  {
    name: 'Matching goes from a share for each pair to all or nothing', // Ava has two pairs of three
    question: {
      ...{ kind: 'match', points: 3, choices: listOf('m1', 'm2', 'm3', 'm4'), body: pairs },
      key: { answer: { x: 'm1', y: 'm2', z: 'm3' }, rules: { score: 'each' } },
    },
    said: [
      { x: 'm1', y: 'm2', z: 'm4' },
      { x: 'm1', y: 'm2', z: 'm3' },
      { x: 'm2', y: 'm1', z: 'm4' },
    ],
    change: made => ({ ...made, matching: { ...made.matching, isEach: false } }),
    says: 'Question 2 key changed. 1 score changes.',
    points: [
      [3, 4, 1],
      [1, 4, 1],
    ],
  },
  {
    // A point for each neighbouring pair kept in order. The last two swap: Ava's order is the right one now, and Ben, who
    // had the old one, keeps only the first pair.
    name: 'two items of an Ordering change places',
    question: {
      ...{ kind: 'order', points: 3, choices: listOf('s1', 's2', 's3', 's4') },
      key: { answer: ['s1', 's2', 's3', 's4'], rules: { score: 'steps' } },
    },
    said: [['s1', 's2', 's4', 's3'], ['s1', 's2', 's3', 's4'], null],
    change: made => inOrder(made, made.choices),
    says: 'Question 2 key changed. 2 scores change.',
    points: [
      [2, 4, 1],
      [4, 2, 1],
    ],
  },
  {
    name: 'a Number needs its unit', // Ava gave none
    question: {
      ...{ kind: 'number', points: 2, body: { unit: 'cups', fractions: true } },
      key: { answer: 2.25, tolerance: null, rules: { unit_required: false, missing_unit: 'assess' } },
    },
    said: ['2 1/4', '2.25 cups', '7 cups'],
    change: made => ({ ...made, number: { ...made.number, needsUnit: true, missingUnit: 'wrong' } }),
    says: 'Question 2 key changed. 1 score changes.',
    points: [
      [3, 3, 1],
      [1, 3, 1],
    ],
  },
  {
    name: 'another choice is right that nobody picked',
    question: { kind: 'choice', points: 2, choices: listOf('a', 'b', 'c'), key: { answer: ['a'] } },
    said: [['b'], ['b'], ['b']],
    change: made => ({ ...made, right: ['c'] }),
    says: 'Question 2 key changed. No scores change.',
    points: [
      [1, 1, 1],
      [1, 1, 1],
    ],
  },
];

const warmUp = { id: 'warm-up', kind: 'true_false', prompt: 'Ready?', points: 1, key: { answer: true } };
const toldOf = ({ question, said }) => ({
  ...{ style: 'proficiency', returns: 'on_save', competencies: [], marks: [] },
  students: STUDENTS.map(id => [id, id, 'Abel']),
  work: [
    {
      ...{ id: QUIZ, title: 'Key Check', date: '2026-11-10', scoring: 'points', outOf: 10, competencies: [] },
      quiz: { tries: 1, counts: 'best', corrections: null },
      questions: [warmUp, { id: 'asked', prompt: 'Ask', ...question }],
    },
  ],
  tries: said.map((answer, at) => ({
    ...{ id: `${STUDENTS[at]}-1`, student: STUDENTS[at], work: QUIZ, number: 1 },
    answers: { 'warm-up': [true], asked: [answer] },
  })),
});

/** Opens the question, changes it, and presses Done, as the form does. */
async function changed(change) {
  const { quiz, savedAt, answered } = await app.openQuiz(CID, QUIZ);
  const on = {
    ...{ classId: CID, scoring: 'points', competencyIds: [], isAlone: true, due: '' },
    answered: quiz.questions.filter(({ id }) => answered.includes(id)),
  };
  const asked = quiz.questions[1];
  const open = app.changeQuestion(app.opened(app.makingOf(quiz), asked.key), change(asked));
  return { making: app.closed(open, on, QUIZ), savedAt };
}

it.each(CHANGES)('says how many scores move, and moves those: $name', async told => {
  const [before, after] = told.points;
  const quiz = toldOf(told);
  await app.openDoor(quiz);
  app.confirmQuiz(CID, QUIZ, []);
  const scores = async () => {
    const marks = await app.marksOnServer(quiz, quiz.work[0]);
    return STUDENTS.map(id => marks[id].points);
  };
  expect(await scores()).toEqual(before);

  const { making, savedAt } = await changed(told.change);
  expect(making.undo.words).toBe(told.says);
  app.saveMadeQuiz(CID, QUIZ, making.quiz, savedAt);
  expect(await scores()).toEqual(before);
  app.updateQuiz(CID, QUIZ);
  expect(await scores()).toEqual(after);
});
