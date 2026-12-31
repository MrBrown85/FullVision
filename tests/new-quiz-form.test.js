/**
 * A save that holds grades: a quiz on the new data layer, opened on the form and saved again (data-api/quizForm.ts). What a
 * teacher did to its questions after students answered stays: right for everyone or dropped, and the answers they counted
 * as right. The form shows none of it, so the quiz as it was kept, written out below, is the expected answer.
 */
import './setup.js';
import { expect, it } from 'vitest';
import { keptFrom, madeOf } from '../data-api/quizForm.ts';

const id = at => `00000000-0000-4000-8000-${String(at).padStart(12, '0')}`;
const [COMPETENCY, PASSAGE, PICTURE] = [id(1), id(2), id(3)];
const choice = (at, text) => ({ id: id(at), text });
const spelling = { ignore_caps: true, ignore_spaces: true, ignore_accents: false };
const question = (at, kind, answer, more = {}) => ({
  id: id(at),
  kind,
  prompt: `Question ${at}?`,
  points: 2,
  isMultiple: false,
  competency: COMPETENCY,
  passage: null,
  choices: null,
  body: null,
  answer,
  forEveryone: null,
  ...more,
});

const KEPT = {
  quiz: {
    shufflesQuestions: true,
    shufflesChoices: false,
    tries: 2,
    counts: 'latest',
    shows: 'right',
    showsTotal: true,
    afterDue: 'until',
    openUntil: '2026-12-18',
    corrections: 'nothing',
  },
  passages: [{ id: PASSAGE, title: 'The Fur Trade', words: 'Beaver hats were in fashion.' }],
  questions: [
    question(
      10,
      'choice',
      { answer: [id(11)], why: 'It pushes.' },
      {
        choices: [choice(11, 'Voltage'), choice(12, 'Resistance')],
        body: { picture: PICTURE },
        forEveryone: 'dropped',
      },
    ),
    question(20, 'true_false', { answer: false }, { forEveryone: 'full_points', passage: PASSAGE }),
    question(30, 'short', { answer: ['Ohm'], rules: { ...spelling, others: 'assess' }, accepted: ['Georg Ohm'] }),
    question(
      40,
      'number',
      { answer: 2.5, tolerance: 0.1, rules: { unit_required: true, missing_unit: 'wrong' }, accepted: ['2.7 A'] },
      { body: { unit: 'A', fractions: true } },
    ),
    question(
      50,
      'blanks',
      { answer: { [id(51)]: ['red', 'crimson'] }, rules: spelling, accepted: [{ [id(51)]: 'scarlet' }] },
      { body: { parts: ['The coat is ', { id: id(51) }, '.'] } },
    ),
    question(
      60,
      'match',
      { answer: { [id(61)]: id(63), [id(62)]: id(64) }, rules: { score: 'all' } },
      {
        body: { items: [choice(61, 'Cat'), choice(62, 'Dog')], reuse: false },
        choices: [choice(63, 'Kitten'), choice(64, 'Puppy'), choice(65, 'Foal')],
      },
    ),
    question(
      70,
      'order',
      { answer: [id(71), id(72), id(73)], rules: { score: 'steps' }, accepted: [[id(72), id(71), id(73)]] },
      { choices: [choice(71, 'First'), choice(72, 'Second'), choice(73, 'Third')] },
    ),
    question(80, 'text', null, { points: 0, body: { levels: ['Starts.', 'Partly.', 'Fully.', 'Deeply.'] } }),
  ],
};
/** As the server keeps it: with nothing in what holds nothing. */
const filled = value => JSON.parse(JSON.stringify(value, (_key, held) => (held === null ? undefined : held)));

it('keeps what the teacher did to each question when its quiz is opened and saved, changed or not', () => {
  const made = madeOf(KEPT);
  const saved = keptFrom('sci8', made, [COMPETENCY], KEPT.questions);
  const text = { ...KEPT.questions.at(-1), answer: { answer: null } };
  expect(filled(saved)).toEqual(filled({ ...KEPT, questions: [...KEPT.questions.slice(0, -1), text] }));

  const reworded = made.questions.map(each => ({ ...each, prompt: `${each.prompt} Say why.` }));
  const { questions } = keptFrom('sci8', { ...made, questions: reworded }, [COMPETENCY], KEPT.questions);
  expect(questions.map(({ prompt }) => prompt)).toEqual(KEPT.questions.map(({ prompt }) => `${prompt} Say why.`));
  expect(questions.map(({ forEveryone }) => forEveryone)).toEqual(['dropped', 'full_points', ...Array(6).fill(null)]);
  expect(questions.map(({ answer }) => answer.accepted ?? null)).toEqual(
    KEPT.questions.map(({ answer }) => answer?.accepted ?? null),
  );
});
