/**
 * A grade: which students' answers are one row in By Question, and what the row reads. A press on a row gives its points to
 * everyone in it, so two answers put together wrongly give a student another's mark.
 *
 * The rows of every kind of question, as the old computer app had them, are held already by the case "one answer written
 * many ways" in tests/quizzes-kept-answers-door.test.js. Here is what that case has not, worked out by hand from the old
 * app's own tests: a number as a fraction and with no unit (tests/quiz-number.test.js), Spelling where capitals matter and
 * accents don't (quiz-short.test.js, quiz-blanks.test.js), and a row under a teacher's change (quiz-card-fixes-c.test.js).
 */
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { useDoor } from './helpers/class-on-door.js';

const [CID, QUIZ] = ['kept-quizzes', 'rows'];
const STUDENTS = ['ada', 'bea', 'cy', 'dot', 'eve', 'fay', 'gil'];

let door;
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-18T12:00:00-07:00') });
  useDoor();
  door = {
    ...(await import('./helpers/kept-quiz-door.js')),
    ...(await import('../data-api/quizQuestions.ts')),
  };
});
afterAll(() => vi.useRealTimers());

/** One question of 2 points, and what each student said to it, in the class's order. */
async function rowsOf(question, said, { reviews = {}, given = {} } = {}) {
  const asked = { ...{ id: 'q', prompt: 'Ask', points: 2, competency: 't1' }, ...question };
  await door.openDoor({
    ...{ style: 'proficiency', returns: 'on_save', competencies: [['t1', 'Questioning']] },
    students: STUDENTS.map(id => [id, id, 'Abel']),
    work: [
      {
        ...{ id: QUIZ, title: 'Rows', date: '2026-11-10', scoring: 'points', outOf: 2, competencies: ['t1'] },
        ...{ questions: [asked], quiz: { tries: 1, counts: 'best', corrections: null } },
      },
    ],
    tries: said.map((answer, at) => {
      const student = STUDENTS[at];
      const own = { answers: { q: [answer, given[student] ?? null] }, reviews: { q: [reviews[student] ?? null] } };
      return { ...{ id: `${student}-1`, student, work: QUIZ, number: 1 }, ...own };
    }),
    marks: [],
  });
  const [{ rows, once }] = door.readQuizQuestions(CID, QUIZ);
  const says = ({ words, result, who, others }) => [
    ...[words, result, who.map(({ id }) => id).join(' ')],
    ...(others.length ? [others.map(says)] : []),
  ];
  return { rows: rows.map(says), once: once.map(says) };
}

it('a number with a unit is the same as a decimal, a fraction or a mixed number, but not with another unit or none', async () => {
  const question = {
    ...{ kind: 'number', body: { unit: 'cm', fractions: true } },
    key: { answer: 2.25, tolerance: 0, rules: { unit_required: true, missing_unit: 'wrong' } },
  };
  const apart = [
    ['2 1/4', 'wrong', 'fay'],
    ['2.25 mm', 'wrong', 'gil'],
  ];
  const said = ['2.25 cm', '9/4 cm', '2 1/4 cm', '2.5 cm', '2 1/2 cm', '2 1/4', '2.25 mm'];
  expect(await rowsOf(question, said)).toEqual({
    rows: [
      ['2.25 cm · 9/4 cm · 2 1/4 cm', 'right', 'ada bea cy'],
      ['2.5 cm · 2 1/2 cm', 'wrong', 'dot eve'],
      ['', 'wrong', 'fay gil', apart],
    ],
    once: [],
  });
});

const spelling = (caps, accents) => ({ ignore_caps: caps, ignore_spaces: true, ignore_accents: accents });

it('a Short Answer goes by its Spelling: capitals keep two apart where they matter', async () => {
  const key = { answer: ['Paris'], rules: { ...spelling(false, false), others: 'assess' } };
  expect(await rowsOf({ kind: 'short', key }, ['Paris', ' Paris ', 'paris', 'paris', 'PARIS'])).toEqual({
    rows: [
      ['Paris', 'right', 'ada bea'],
      ['paris', 'waiting', 'cy dot'],
    ],
    once: [['PARIS', 'waiting', 'eve']],
  });
});

it('Fill in the Blanks goes by its Spelling, blank by blank: accents put two together where they are ignored', async () => {
  const question = {
    ...{ kind: 'blanks', body: { parts: ['Le ', { id: 'x' }, ' et le ', { id: 'y' }] } },
    key: { answer: { x: ['café'], y: ['thé'] }, rules: spelling(true, true) },
  };
  // The words the other way round are the same two words in the wrong blanks.
  const said = [
    { x: 'café', y: 'thé' },
    { y: 'The', x: 'cafe' },
    { x: 'thé', y: 'café' },
    { x: 'the', y: 'Cafe' },
  ];
  expect((await rowsOf(question, said)).rows).toEqual([
    ['café / thé · cafe / The', 'right', 'ada bea'],
    ['thé / café · the / Cafe', 'wrong', 'cy dot'],
  ]);
});

const choices = ['c0', 'c1', 'c2'].map(id => ({ id, text: id.toUpperCase() }));
const pick = { kind: 'choice', choices, key: { answer: ['c0'] }, forEveryone: 'full_points' };

it('with full points for everyone, a row still reads as the key has it, whatever was done to its first student', async () => {
  const said = [['c1'], ['c1'], ['c0'], ['c0']];
  const changed = { reviews: { ada: 'right', cy: 'out' } };
  expect((await rowsOf(pick, said, changed)).rows).toEqual([
    ['C0', 'right', 'cy dot'],
    ['C1', 'wrong', 'ada bea'],
  ]);
});

it('a Short Answer given full points by hand stays apart from the right answers', async () => {
  const key = { answer: ['chlorophyll'], rules: { ...spelling(true, false), others: 'assess' } };
  const { rows, once } = await rowsOf({ kind: 'short', key }, ['chlorophyll', 'green stuff', 'Chlorophyll'], {
    given: { bea: 2 },
  });
  expect(rows).toEqual([['chlorophyll · Chlorophyll', 'right', 'ada cy']]);
  expect(once).toEqual([['green stuff', 'right', 'bea']]);
});
