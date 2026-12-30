/**
 * Holds the new app's quizzes to what the old computer app said of the same made-up classes, kept in
 * tests/fixtures/old-answers/. Run on both data layers: tests/quizzes-kept-answers.test.js and quizzes-kept-answers-door.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  confirmQuiz,
  readLastConfirm,
  readQuizPlan,
  undoConfirm,
  updateQuiz,
  updateStudent,
} from '../../data-api/quizConfirm.ts';
import { changeAnswer } from '../../data-api/quizGrading.ts';
import {
  countAsRight,
  giveRowPoints,
  readQuizQuestions,
  rowBackToKey,
  setForEveryone,
  undoRowPoints,
} from '../../data-api/quizQuestions.ts';
import { readQuiz } from '../../data-api/quizzes.ts';
import { CID } from './kept-quiz-class.js';
import { questionSays, studentSays, suggestionSays } from './kept-quiz-said.js';

export const keptAnswers = name =>
  JSON.parse(readFileSync(new URL(`../fixtures/old-answers/${name}.json`, import.meta.url), 'utf8'));

const quizzesIn = ({ work }) => work.filter(({ quiz }) => quiz);
const TO = { full_points: 'fullPoints', dropped: 'dropped' };

function planSays({ confirm, changed, moves }) {
  return {
    asks: confirm && [confirm.title, confirm.message, confirm.yes, confirm.students],
    changed,
    moves: moves.map(({ studentId, competencyId, from, to }) =>
      [studentId, competencyId ?? 'points', from, to].join(' | '),
    ),
  };
}

function cardsAre(old, id) {
  const quiz = readQuiz(CID, id);
  expect(quiz.students.map(student => student.id)).toEqual(Object.keys(old));
  for (const student of quiz.students) {
    const { withNothingSaved, ...card } = old[student.id];
    expect(studentSays(quiz, student), student.id).toEqual(card);
    if (withNothingSaved && (student.levels.length || student.complete || student.score?.suggested))
      expect(suggestionSays(student), student.id).toEqual(withNothingSaved);
  }
}

/** Takes the first student's moves by themselves: theirs alone change. */
async function updateOne({ told, piece, app }, confirmed, marks) {
  const [{ studentId }] = readQuizPlan(CID, piece.id, []).moves;
  updateStudent(CID, piece.id, studentId, null);
  expect(await app.marksOn(told, piece)).toEqual({ ...confirmed, [studentId]: marks[studentId] });
}

/** What a question given to everyone, or dropped, does to scores already confirmed: nothing until it is taken. */
async function changesAre({ told, old, piece, app }) {
  for (const [questionId, { to, marks, grades, ...plan }] of Object.entries(old.later ?? {})) {
    await app.open(told);
    confirmQuiz(CID, piece.id, []);
    const confirmed = await app.marksOn(told, piece);
    await setForEveryone({ classId: CID, assessmentId: piece.id, questionId }, TO[to]);
    expect(planSays(readQuizPlan(CID, piece.id, []))).toEqual(plan);
    expect(await app.marksOn(told, piece)).toEqual(confirmed);
    await updateOne({ told, piece, app }, confirmed, marks);
    updateQuiz(CID, piece.id);
    expect(await app.marksOn(told, piece)).toEqual(marks);
    if (told.work.length === 1) expect(app.gradesOf(told)).toEqual(grades);
  }
}

async function confirmIs({ told, old: { before, work }, app }) {
  await app.open(told);
  expect(app.gradesOf(told)).toEqual(before);
  const all = quizzesIn(told);
  const had = [];
  for (const { id, ...piece } of all) {
    const { asks, changed, moves, marks, grades } = work[id].confirm;
    had.push(await app.marksOn(told, { id, ...piece }));
    expect(planSays(readQuizPlan(CID, id, []))).toEqual({ asks, changed, moves });
    confirmQuiz(CID, id, []);
    expect(await app.marksOn(told, { id, ...piece })).toEqual(marks);
    expect(app.gradesOf(told)).toEqual(grades);
    if (asks) expect(readLastConfirm(CID, id).deed).toBe('confirmed');
  }
  for (const { id } of [...all].reverse()) undoConfirm(CID, id);
  expect(app.gradesOf(told)).toEqual(before);
  for (const [at, piece] of all.entries()) expect(await app.marksOn(told, piece)).toEqual(had[at]);
}

/* ── A row's points, and Count As Right ── */

const rowsOf = ({ rows, once }) => [...rows, ...once].flatMap(row => [row, ...row.others]);
const PRESSES = {
  own: (at, { student, points }, { who }) =>
    changeAnswer({ ...at, attemptId: who.find(({ id }) => id === student).attemptId }, 'changed', points),
  points: (at, { points }) => giveRowPoints(at, points),
  undo: ({ classId, assessmentId }) => undoRowPoints(classId, assessmentId),
  back: at => rowBackToKey(at),
  count: at => countAsRight(at, true),
  stop: (at, { words }) => countAsRight(at, false, words),
};

/** The points each student has on a question. Null while they wait. */
const pointsOn = (id, questionId) =>
  Object.fromEntries(
    readQuiz(CID, id).students.map(({ id: student, tries, firstTry }) => {
      const { answers } = tries.find(({ number }) => number === firstTry);
      const { result, points } = answers.find(each => each.id === questionId).mark;
      return [student, result === 'waiting' ? null : Number(points.split(' / ')[0])];
    }),
  );

async function pressesAre(presses, id) {
  const question = questionId => readQuizQuestions(CID, id).find(each => each.id === questionId);
  for (const press of presses) {
    const rows = rowsOf(question(press.question));
    const isIt = row =>
      press.press === 'own'
        ? row.who.some(({ id: student }) => student === press.student)
        : row.words === press.words || row.counted.includes(press.words);
    const row = rows.find(isIt);
    const at = { classId: CID, assessmentId: id, questionId: press.question, rowId: row?.id };
    await PRESSES[press.press](at, press, row);
    const did = `${press.press} ${press.words}`;
    expect(questionSays(question(press.question)), did).toEqual(press.says);
    expect(pointsOn(id, press.question), did).toEqual(press.each);
  }
}

/** `app`: how a layer opens a class, and reads back what each student has on a quiz and what it comes to. */
export function holdToOldAnswers(name, app) {
  describe.each(keptAnswers(name).map(each => [each.told.name, each]))('%s', (_, { told, old }) => {
    it('each student’s total, levels, score, tries and answers read as on the old card', async () => {
      await app.open(told);
      for (const { id } of quizzesIn(told)) cardsAre(old.work[id].students, id);
    });
    it('the same answers are one row, with the same points, and Count As Right is offered for the same', async () => {
      await app.open(told);
      for (const { id } of quizzesIn(told))
        expect(readQuizQuestions(CID, id).map(questionSays)).toEqual(old.work[id].questions);
    });
    it('Confirm writes the same scores, leaves out the same students and gives the same grades; Undo puts all back', () =>
      confirmIs({ told, old, app }));
    it('a question given to everyone or dropped moves the same confirmed scores, and only once it is taken', async () => {
      for (const piece of quizzesIn(told)) await changesAre({ told, old: old.work[piece.id].confirm, piece, app });
    });
  });
  for (const { told, old } of keptAnswers(name).filter(each => each.old.presses))
    it('points for a row pass by those with their own; Undo, Back to the Key and Count As Right do as they did', async () => {
      await app.open(told);
      await pressesAre(old.presses, quizzesIn(told)[0].id);
    });
}
