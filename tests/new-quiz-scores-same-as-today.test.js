/**
 * What a quiz's answers come to, from the new grade code (layer/grades/quiz-scores.ts) and from today's (shared/calc.ts), on
 * made-up quizzes: every answer's mark, every try's, and the scores Confirm would write.
 * FC_RUNS and FC_SEED: how many, and which.
 */
import './setup.js';
import { expect, it } from 'vitest';
import { dice } from './helpers/odd-graded-class.js';
import { asCalcReads, oddQuiz } from './helpers/odd-quiz.js';
import * as calc from '../shared/calc.ts';
import { partsRight, spelled } from '../layer/grades/quiz-key.ts';
import { canAskByLevel, pointsToGive, resultOf } from '../layer/grades/quiz.ts';
import { suggest } from '../layer/grades/quiz-scores.ts';
import { scaleFrom } from '../layer/grades/scale.ts';

const RUNS = Number(process.env.FC_RUNS || 1500);
const SEED = Number(process.env.FC_SEED || 20261227);

/* ── Both answers, in one shape ── */

function todays(quiz) {
  const { asked, sent, set, scale } = asCalcReads(quiz);
  const { scoring } = quiz.piece;
  const now = calc.quizSuggestions(asked, null, sent, set, scale);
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
