/**
 * What a teacher gives a student's quiz answer is kept as given, on Demo Mode's sample quizzes: a comment for Only Me
 * never reaches the student, one written for a row leaves a student's own alone, and one competency's update is that one.
 */
import { CID, useDemoClass } from './helpers/demo-class.js';
import { expect, it } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { confirmQuiz, readQuizPlan, updateQuiz, updateStudent } from '../data-api/quizConfirm.ts';
import { changeAnswer, commentOnAnswer, giveAnswerLevel } from '../data-api/quizGrading.ts';
import { commentOnRow, readQuizQuestions, setForEveryone } from '../data-api/quizQuestions.ts';
import { readQuiz } from '../data-api/quizzes.ts';

useDemoClass();
const PLANT = 'sci8-quiz-plant-growth';
const EXPLAIN = 'sci8-quiz-growth-explain';
const at = (assessmentId, attemptId, questionId) => ({ classId: CID, assessmentId, attemptId, questionId });
const triesIn = aid => QuizModel.model(CID, aid).students.flatMap(({ row }) => row?.tries ?? []);
const reviewOf = (attemptId, questionId) =>
  triesIn(PLANT)
    .find(each => each.attempt_id === attemptId)
    .reviews.find(each => each.question_id === questionId) ?? {};

/** An answer several students gave alike. */
const sharedRow = () => {
  for (const question of readQuizQuestions(CID, PLANT))
    for (const row of question.rows) if (row.who.length > 2 && !row.others.length) return { question, row };
  return null;
};

it('keeps a comment for Only Me from the student, on one answer and on a row (P8)', async () => {
  const { question, row } = sharedRow();
  const [one, ...others] = row.who.map(({ attemptId }) => attemptId);
  await commentOnAnswer(at(PLANT, one, question.id), { text: 'Ask about home', onlyMe: true });
  expect(reviewOf(one, question.id)).toMatchObject({ note: 'Ask about home', note_only_me: true });
  const on = { classId: CID, assessmentId: PLANT, questionId: question.id, rowId: row.id };
  await commentOnRow(on, { text: 'Guessing?', onlyMe: true });
  expect(reviewOf(one, question.id).note).toBe('Ask about home');
  for (const attemptId of others)
    expect(reviewOf(attemptId, question.id)).toMatchObject({ note: 'Guessing?', note_only_me: true });
});

it('keeps the level given to a written answer, and an answer that doesn’t count for a student (P3 X5)', async () => {
  const question = readQuizQuestions(CID, EXPLAIN).find(({ isByLevel }) => isByLevel);
  const [sent] = triesIn(EXPLAIN);
  await giveAnswerLevel(at(EXPLAIN, sent.attempt_id, question.id), 3);
  const given = triesIn(EXPLAIN).find(each => each.attempt_id === sent.attempt_id);
  expect(given.answers.find(each => each.question_id === question.id).given_level).toBe(3);
  const shared = sharedRow();
  const [{ attemptId }] = shared.row.who;
  await changeAnswer(at(PLANT, attemptId, shared.question.id), 'out');
  expect(reviewOf(attemptId, shared.question.id).reason).toBe('out');
});

it('uses one competency’s new level alone, then updates the rest and returns them (U3 U5)', async () => {
  confirmQuiz(CID, PLANT, []);
  noteChoice();
  for (const { id } of readQuizQuestions(CID, PLANT))
    await setForEveryone({ classId: CID, assessmentId: PLANT, questionId: id }, 'fullPoints');
  const { moves } = readQuizPlan(CID, PLANT, []);
  const two = moves.find(({ studentId }, i) => moves.some((each, j) => j !== i && each.studentId === studentId));
  updateStudent(CID, PLANT, two.studentId, two.competencyId);
  noteChoice();
  expect(readQuizPlan(CID, PLANT, []).moves).toHaveLength(moves.length - 1);
  expect(updateQuiz(CID, PLANT).returned).toBeGreaterThan(0);
  noteChoice();
  const sent = readQuiz(CID, PLANT).students.filter(({ tries, isSetAside }) => tries.length && !isSetAside);
  const stands = sent.map(({ id }) => GradeState.stateOf(CID, id, PLANT));
  expect(stands).toContain(GradeState.RETURNED);
  expect(stands).not.toContain(GradeState.DRAFT);
});
