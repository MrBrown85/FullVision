/**
 * What a quiz's answers come to, from the new grade code (layer/grades/quiz-scores.ts) and from today's (shared/calc.ts), on
 * made-up quizzes: every answer's mark, every try's, and the scores Confirm would write.
 * FC_RUNS and FC_SEED: how many, and which.
 */
import './setup.js';
import { expect, it } from 'vitest';
import { dice } from './helpers/odd-graded-class.js';
import * as calc from '../shared/calc.ts';
import { partsRight, spelled } from '../layer/grades/quiz-key.ts';
import { canAskByLevel, droppedPoints, pointsToGive, resultOf } from '../layer/grades/quiz.ts';
import { suggest } from '../layer/grades/quiz-scores.ts';
import { scaleFrom } from '../layer/grades/scale.ts';

const RUNS = Number(process.env.FC_RUNS || 1500);
const SEED = Number(process.env.FC_SEED || 20261227);

const flip = d => d.chance(50);
const WORDS = ['Élan vital', 'elan vital', ' Élan  vital ', 'élan vital', 'mitosis', 'Mitosis', ''];
const TYPED = [
  '2.25',
  '2,25 cups',
  '9/4',
  '2 1/4 Cups.',
  '2 1/4',
  '-9/4',
  '2.3 cups',
  '2.25 mL',
  '.5',
  'two',
  '9/0',
  '3 4',
];
/* What a student may correct: database/functions/student-quizzed.sql, quiz_fixable. */
const FIXED = ['choice', 'true_false', 'number', 'short'];
const IDS = ['a', 'b', 'c', 'd'];
const spelling = d => ({ ignore_spaces: flip(d), ignore_caps: flip(d), ignore_accents: flip(d) });
const shuffled = (d, ids) => ids.map(id => [d.below(99), id]).sort(([a], [b]) => a - b).map(([, id]) => id); // prettier-ignore
const some = (d, make, n) => (flip(d) ? Array.from({ length: 1 + d.below(n) }, make) : undefined);
const each = (d, make) => Object.fromEntries(IDS.filter(() => d.chance(85)).map(id => [id, make(id)]));

/* Each kind: what it shows, its key's rules, and an answer, one the key might hold too. */
const KINDS = {
  choice: d => ({ say: () => shuffled(d, d.of([['a'], ['b'], ['a', 'b'], ['a', 'c']])) }),
  true_false: d => ({ say: () => flip(d) }),
  text: d => ({ body: flip(d) ? { levels: ['1', '2', '3', '4'] } : null, say: () => d.of(WORDS) || ' ' }),
  short: d => ({
    rules: { ...spelling(d), others: d.of(['wrong', 'assess']) },
    say: () => d.of(WORDS) || ' ',
    list: true,
  }),
  number: d => {
    if (d.chance(40)) return { say: () => d.of([2, 2.35, 2.25, 2.3, 2.5]), key: 2.25 };
    const body = { ...(d.chance(70) && { unit: 'cups' }), fractions: d.chance(70) };
    const rules = { unit_required: flip(d), missing_unit: d.of(['assess', 'wrong']) };
    return { body, rules, say: () => d.of(TYPED), key: 2.25 };
  },
  blanks: d => ({
    body: { parts: ['The ', ...IDS.slice(0, 3).map(id => ({ id })), ' end'] },
    rules: spelling(d),
    say: () => each(d, () => d.of(WORDS)),
    key: each(d, () => (flip(d) ? [d.of(WORDS), d.of(WORDS)] : d.of(WORDS))),
  }),
  match: d => ({
    body: { items: IDS.slice(0, 3).map(id => ({ id, text: id })) },
    rules: { score: d.of(['all', 'each']) },
    say: () => each(d, id => (flip(d) ? id : d.of(IDS))),
  }),
  order: d => ({ rules: { score: d.of(['all', 'each']) }, say: () => shuffled(d, IDS), key: IDS }),
};

function questionOf(d, i) {
  const kind = d.of(Object.keys(KINDS));
  const { body = null, rules, say, key, list } = KINDS[kind](d);
  const answer = {
    answer: kind === 'text' ? null : (key ?? (list ? [say(), say()] : say())),
    accepted: some(d, say, 2),
    tolerance: kind === 'number' ? d.of([null, 0.1, 0.25]) : null,
    rules,
  };
  const forEveryone = d.of([null, null, null, null, null, 'dropped', 'full_points']);
  const about = { points: d.of([1, 1, 2, 3, 0.5, 2.5]), competency: d.of(['c1', 'c1', 'c1', 'c2', null]) };
  return { id: `q${i}`, kind, body, answer, forEveryone, ...about, say };
}

const reviewOf = d => d.of([{ reason: 'right' }, { reason: 'out' }, { reason: 'changed', points: d.of([0, 0.5, 1, 9]) }, { reason: 'answer', points: d.of([0, 0.5, 1]) }]); // prettier-ignore

/* What a teacher did to one answer. */
const handled = (d, { kind, body }, about) => [
  ...(body?.levels && d.chance(70) ? [{ part: 'assessed', ...about, put: { level: 1 + d.below(4) } }] : []),
  ...(!body?.levels && ['text', 'short', 'number'].includes(kind) && d.chance(kind === 'text' ? 80 : 20)
    ? [{ part: 'assessed', ...about, put: { points: d.of([0, 0.5, 1, 2]) } }]
    : []),
  ...(d.chance(15) ? [{ part: 'review', ...about, put: reviewOf(d) }] : []),
];

function oddQuiz(d) {
  const questions = Array.from({ length: 1 + d.below(9) }, (_, i) => questionOf(d, i));
  const tries = Array.from({ length: d.below(4) }, (_, i) => ({
    id: `t${i}`,
    place: i + 1,
    sentAt: i < 2 || flip(d) ? `2026-12-0${i + 1}T10:00:00Z` : null,
    answers: Object.fromEntries(questions.filter(() => d.chance(85)).map(({ id, say }) => [id, say()])),
    fixes: Object.fromEntries(
      questions
        .filter(({ kind }) => FIXED.includes(kind) && d.chance(40))
        .map(({ id, say }) => [id, { answer: say() }]),
    ),
  }));
  const parts = tries.flatMap(({ id, answers }) =>
    questions.flatMap(q =>
      handled(d, q, { try: id, question: q.id }).filter(({ part }) => part === 'review' || q.id in answers),
    ),
  );
  const settings = { tries: d.of([0, 1, 2]), counts: d.of(['best', 'latest']), corrections: d.of([null, 'nothing', 'half', 'all']) }; // prettier-ignore
  const outOf = Math.max(1, questions.reduce((all, { points }) => all + points, 0) + d.of([0, 0, 0, 1]) - droppedPoints(questions)); // prettier-ignore
  const piece = { scoring: d.of(['levels', 'levels', 'points', 'complete']), outOf, competencies: ['c1', 'c2'] };
  return { questions, tries, parts, settings, piece, boundaries: [86, 73, 50, 0].map((min, i) => ({ min, proficiency: 4 - i })) }; // prettier-ignore
}

/* ── Both answers, in one shape ── */

function todays({ questions, tries, parts, settings, piece, boundaries }) {
  const did = (part, id, question) =>
    parts.find(each => each.part === part && each.try === id && each.question === question)?.put;
  const sent = tries.map(({ id, place, sentAt, answers, fixes }) => ({
    attempt_id: id,
    try: place,
    sent_at: sentAt,
    answers: questions.flatMap(({ id: question_id }) => {
      const { points, level } = did('assessed', id, question_id) ?? {};
      if (!(question_id in answers)) return [];
      return [{ question_id, answer: answers[question_id], given_points: points, given_level: level }];
    }),
    reviews: questions.map(({ id: question_id }) => ({ question_id, ...did('review', id, question_id) })),
    fixes: Object.entries(fixes).map(([question_id, { answer }]) => ({ question_id, answer })),
  }));
  const asked = questions.map(({ id, kind, body, answer, forEveryone, points, competency }) => ({
    ...{ id, kind, body, points, key: answer, for_everyone: forEveryone, tag_id: competency },
  }));
  const back = settings.corrections === 'nothing' ? 'none' : settings.corrections;
  const { scoring, outOf: maxPoints, competencies: tagIds } = piece;
  const set = { ...settings, back, maxPoints, tagIds, scoring: scoring === 'levels' ? 'competencies' : scoring };
  const now = calc.quizSuggestions(asked, null, sent, set, { boundaries });
  const levels = now.waiting ? [] : now.competencies.filter(({ state }) => state === 'level');
  const score = scoring === 'complete' ? { complete: now.complete } : { points: now.score, outOf: now.outOf };
  return {
    tries: now.tries.map(({ attempt_id, earned, possible, questions: marks, fixed, waiting, blank }) => ({
      ...{ try: attempt_id, earned, possible, questions: marks, waiting, blank },
      fixed: Object.fromEntries(Object.entries(fixed).map(([id, how]) => [id, how === 'back'])),
    })),
    counted: now.counted?.attempt_id ?? null,
    waiting: now.waiting,
    state: now.total.state === 'level' ? 'scored' : now.total.state,
    level: now.total.level,
    competencies:
      scoring === 'levels'
        ? now.competencies.map(c => [
            c.tagId,
            c.questions,
            c.state === 'level' ? 'scored' : c.state,
            c.level,
            calc.quizCompetencyEvidence(c),
          ])
        : [],
    scores:
      scoring === 'levels'
        ? levels.map(({ tagId, level }) => ({ part: 'level', competency: tagId, put: { level, sign: 0 } }))
        : now.score === null
          ? []
          : [{ part: 'score', put: score }],
  };
}

function newer({ questions, tries, parts, settings, piece, boundaries }) {
  const quiz = { settings, questions, piece, scale: scaleFrom({ boundaries }) };
  const { counted, competencies, ...rest } = suggest(quiz, tries, { parts: Object.fromEntries(parts.entries()) });
  const shown = competencies.map(({ competency, questions: many, state, level, points, levels }) => [
    ...[competency, many, state, level, { points, levels }],
  ]);
  return { ...rest, counted: counted?.try ?? null, competencies: shown };
}

/* What the grading screens ask beside the scores. */
const PARTS = { blanks: calc.quizBlanksRight, match: calc.quizMatchRight, order: calc.quizOrderRight };
const todaysAsides = ({ questions, tries: [sent] }) =>
  questions.map(({ id, kind, body, answer, points }) => [
    PARTS[kind]?.({ body }, sent?.answers[id], answer).ids ?? null,
    kind === 'short' ? calc.quizSpelled(answer.answer[0], answer.rules) : null,
    [0.3, 1.25, 9].map(typed => calc.quizGivenPoints(typed, String(points))),
    [0, 0.5, points].map(earned => calc.quizResult(earned, points)),
  ]);
const newAsides = ({ questions, tries: [sent] }) =>
  questions.map(question => [
    partsRight(question, sent?.answers[question.id])?.right ?? null,
    question.kind === 'short' ? spelled(question.answer.answer[0], question) : null,
    [0.3, 1.25, 9].map(typed => pointsToGive(typed, question.points)),
    [0, 0.5, question.points].map(earned => resultOf(earned, question.points)),
  ]);

it('a quiz’s answers come to the same marks and the same scores as in today’s app', () => {
  const d = dice(SEED);
  for (const style of ['proficiency', 'letter', 'both'])
    for (const [scoring, today] of [
      ['levels', 'competencies'],
      ['points', 'points'],
      ['complete', 'complete'],
    ])
      // prettier-ignore
      expect(canAskByLevel(scoring, style)).toBe(calc.quizLevelOffered(today, style));
  for (let run = 0; run < RUNS; run++) {
    const quiz = oddQuiz(d);
    expect(newer(quiz), JSON.stringify({ run, ...quiz.piece })).toEqual(todays(quiz));
    expect(newAsides(quiz)).toEqual(todaysAsides(quiz));
  }
});
