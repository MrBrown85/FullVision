/**
 * Grading a quiz through the door (data-api/quizQuestions.ts, quizGrading.ts, quizConfirm.ts) against today's card, on
 * Demo Mode's sample quizzes: the same answers fold into the same rows with the same points, a row's points and its Undo
 * save the same, and Confirm writes the same scores and no others.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseHTML } from 'linkedom';
import { appScript } from './helpers/app-source.js';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { noteChoice } from '../data-api/changes.ts';
import { confirmQuiz, readLastConfirm, readQuizPlan, undoConfirm, updateStudent } from '../data-api/quizConfirm.ts';
import { changeAnswer, giveAnswerPoints, quizPointsStepped, quizPointsTyped } from '../data-api/quizGrading.ts';
import {
  countAsRight,
  giveRowPoints,
  readQuizQuestions,
  rowBackToKey,
  setForEveryone,
  undoRowPoints,
} from '../data-api/quizQuestions.ts';
import { readQuestionResults } from '../data-api/quizResults.ts';
import { readQuiz } from '../data-api/quizzes.ts';

const CID = 'sci8';
const PLANT = 'sci8-quiz-plant-growth';
const real = { document: globalThis.document, isDemoMode: window.isDemoMode, CSS: globalThis.CSS };

/* One class for all: each test puts back what it did, but the last two. */
beforeAll(() => {
  globalThis.document = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
  globalThis.CSS = { escape: String };
  runInThisContext(appScript('teacher/quiz-card-grade.ts'), { filename: 'quiz-card-grade' });
  runInThisContext(appScript('teacher/class-results-quiz.ts'), { filename: 'class-results-quiz' });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(FROZEN_AT));
  loadDemoClass({ quizzes: true });
  applyDemoStudentPage();
  noteChoice();
});
afterAll(() => {
  vi.useRealTimers();
  Object.assign(globalThis, { document: real.document, CSS: real.CSS });
  window.isDemoMode = real.isDemoMode;
  localStorage.clear();
});

const quizzes = () => getAssessments(CID).filter(({ id }) => readQuiz(CID, id));
const model = aid => QuizModel.model(CID, aid);
const today = aid => QuizCardUpdate.quizPlan(model(aid));

/* A row as both say it. */
const todayRow = r => ({
  words: r.other ? '' : r.text,
  points: r.e,
  who: r.who.map(x => x.s.sid),
  canCount: !!r.accept,
  counted: (r.take ?? []).map(t => t.raw),
  others: (r.others ?? []).map(todayRow),
});
const doorRow = r => ({
  words: r.words,
  points: r.points,
  who: r.who.map(({ id }) => id),
  canCount: r.canCount,
  counted: [...r.counted],
  others: r.others.map(doorRow),
});

function sameRows(aid) {
  const m = model(aid);
  readQuizQuestions(CID, aid).forEach((question, i) => {
    const layout = QuizCardGroups.layout(m, QuizCardKit.keyOrder(m)[i]);
    const once = question.once.filter(row => !row.who[0].otherTry);
    expect({ rows: question.rows.map(doorRow), once: once.map(doorRow) }).toEqual({
      rows: layout.rows.map(todayRow),
      once: layout.once.map(todayRow),
    });
    expect([question.right, question.assessed, question.answered]).toEqual([
      layout.right,
      layout.done,
      layout.es.length,
    ]);
  });
}

describe('By Question', () => {
  it('folds the same answers into the same rows, with the same points', () => {
    expect(quizzes().length).toBeGreaterThan(5);
    for (const { id } of quizzes()) sameRows(id);
  });

  it('gives a row’s points to all but those with their own, and Undo puts every one back', async () => {
    const question = readQuizQuestions(CID, PLANT).find(({ rows }) =>
      rows.some(row => row.result === 'wrong' && row.who.length > 1 && !row.others.length),
    );
    const row = question.rows.find(each => each.result === 'wrong' && each.who.length > 1 && !each.others.length);
    const at = { classId: CID, assessmentId: PLANT, questionId: question.id, rowId: row.id };
    await changeAnswer({ ...at, attemptId: row.who[0].attemptId }, 'changed', 0);
    const reviews = () => row.who.map(({ attemptId }) => reviewOf(attemptId, question.id));
    const before = reviews();
    await giveRowPoints(at, 0.5);
    expect(reviews().map(({ reason, points }) => [reason, points])).toEqual([
      ['changed', 0],
      ...row.who.slice(1).map(() => ['answer', 0.5]),
    ]);
    sameRows(PLANT);
    await undoRowPoints(CID, PLANT);
    expect(reviews().map(({ reason, points }) => [reason, points])).toEqual(
      before.map(({ reason, points }) => [reason, points]),
    );
    await giveRowPoints(at, 0.5);
    await rowBackToKey({ ...at });
    expect(reviews().every(({ reason }) => !reason)).toBe(true);
  });

  it('counts an answer as right for everyone who gave it, and stops', async () => {
    const question = readQuizQuestions(CID, PLANT).find(({ rows }) => rows.some(row => row.canCount));
    const row = question.rows.find(each => each.canCount);
    const at = { classId: CID, assessmentId: PLANT, questionId: question.id, rowId: row.id };
    await countAsRight(at, true);
    const right = readQuizQuestions(CID, PLANT).find(({ id }) => id === question.id).rows[0];
    expect(right.who.map(({ id }) => id)).toEqual(expect.arrayContaining(row.who.map(({ id }) => id)));
    expect(right.counted).toEqual([row.words]);
    await countAsRight({ ...at, rowId: right.id }, false, row.words);
    sameRows(PLANT);
    expect(readQuizQuestions(CID, PLANT).find(({ id }) => id === question.id)).toEqual(question);
  });
});

const reviewOf = (attemptId, questionId) =>
  model(PLANT)
    .students.flatMap(({ row }) => row.tries)
    .find(each => each.attempt_id === attemptId)
    .reviews.find(each => each.question_id === questionId) ?? {};

/** Every student's scores in the class. A 0 on a competency is no score: an Undo leaves one, as today's does. */
const scores = () =>
  Object.fromEntries(
    Object.entries(JSON.parse(JSON.stringify(getScores(CID)))).map(([id, rows]) => [id, rows.filter(r => r.score > 0)]),
  );

/* Class Results' row for a question, as both say it. */
const todayResult = r => [r.n, r.tag, r.ps, r.right, r.partly, r.wrong, r.waiting, r.levels ?? [], r.pct, r.top];
const doorResult = r => [
  r.number,
  r.competency,
  r.passage,
  r.right,
  r.partly,
  r.wrong,
  r.waiting,
  r.levels.map(({ count }) => count),
  r.percent,
  r.mostWrong && { text: r.mostWrong.words, count: r.mostWrong.count },
];

it('counts each question’s results as today’s Class Results does, also with full points or dropped (Y1 Y2 Y3)', async () => {
  const same = id =>
    expect(readQuestionResults(CID, id).map(doorResult)).toEqual(ClassResultsQuiz.stats(model(id)).map(todayResult));
  for (const { id } of quizzes()) same(id);
  const at = { classId: CID, assessmentId: PLANT, questionId: readQuizQuestions(CID, PLANT)[3].id };
  for (const to of ['fullPoints', 'dropped', 'nothing']) {
    await setForEveryone(at, to);
    same(PLANT);
  }
});

it('names the same wrong answer on every look when two are picked equally: the first in the class’s order, as today', () => {
  const [{ id: question, choices, key }] = model(PLANT).questions;
  const [first, second] = choices.filter(({ id }) => !key.answer.includes(id));
  const sent = model(PLANT).students.filter(({ row }) => row.tries.length);
  const store = 'gb-quiz-tries-sci8';
  const was = localStorage.getItem(store);
  // Two pick the second wrong choice, then two the first. The rest are right.
  const picks = new Map(sent.map(({ sid }, at) => [sid, at < 2 ? second.id : at < 4 ? first.id : key.answer[0]]));
  const all = JSON.parse(was);
  for (const [sid, { tries }] of Object.entries(all[PLANT]))
    for (const { answers } of tries) answers.find(each => each.question_id === question).answer = [picks.get(sid)];
  const backwards = { ...all, [PLANT]: Object.fromEntries(Object.entries(all[PLANT]).reverse()) };
  for (const kept of [all, backwards]) {
    localStorage.setItem(store, JSON.stringify(kept));
    noteChoice();
    expect(readQuestionResults(CID, PLANT)[0].mostWrong).toEqual({ words: second.text, count: 2 });
    expect(ClassResultsQuiz.stats(model(PLANT))[0].top).toEqual({ text: second.text, count: 2 });
  }
  localStorage.setItem(store, was);
  noteChoice();
});

describe('Confirm', () => {
  it('would write what today’s would, for each quiz', () => {
    for (const { id } of quizzes()) {
      const [plan, was] = [readQuizPlan(CID, id, []), today(id)];
      expect(plan.confirm?.message ?? null).toEqual(was.confirm.cells.length ? was.confirm.ask.message : null);
      expect(plan.changed).toEqual(was.changed);
      expect(plan.moves.map(({ studentId, competencyId }) => `${studentId}|${competencyId ?? 'points'}`)).toEqual(
        was.update.cells.map(({ sid, key }) => `${sid}|${key}`),
      );
    }
  });

  it('writes the suggestions, one level moved by hand, and nothing over a level of the teacher’s; Undo puts all back', () => {
    const { confirm } = today(PLANT);
    const [cell] = confirm.cells;
    const other = confirm.cells.find(each => each !== cell);
    Grader.setLevel(CID, other.sid, PLANT, other.key, 1, 0);
    noteChoice();
    const before = scores();
    confirmQuiz(CID, PLANT, [`${cell.sid}|${cell.key}|5`]);
    const levelOf = ({ sid, key }) => {
      const { score, mod } = getScores(CID)[sid].find(e => e.assessmentId === PLANT && e.tagId === key);
      return [score, mod ?? 0];
    };
    expect(levelOf(cell)).toEqual([3, -1]);
    expect(levelOf(other)).toEqual([1, 0]);
    for (const each of confirm.cells.filter(c => c !== cell && c !== other))
      expect(levelOf(each)).toEqual([each.level, 0]);
    expect(readLastConfirm(CID, PLANT)).toEqual({ deed: 'confirmed', count: confirm.cells.length - 1 });
    undoConfirm(CID, PLANT);
    expect(scores()).toEqual(before);
    expect(readLastConfirm(CID, PLANT)).toBeNull();
  });

  it('a dropped question moves no confirmed score until it is used, and then that one alone', async () => {
    confirmQuiz(CID, PLANT, []);
    const before = scores();
    for (const { id } of readQuizQuestions(CID, PLANT).filter(({ right, assessed }) => right > 0 && right < assessed)) {
      await setForEveryone({ classId: CID, assessmentId: PLANT, questionId: id }, 'fullPoints');
      expect(scores()).toEqual(before);
    }
    const { moves } = readQuizPlan(CID, PLANT, []);
    expect(moves.length).toBeGreaterThan(1);
    const [{ studentId, competencyId }] = moves;
    updateStudent(CID, PLANT, studentId, competencyId);
    expect(readQuizPlan(CID, PLANT, []).moves).toHaveLength(moves.length - 1);
    expect(readLastConfirm(CID, PLANT)).toEqual({ deed: 'updated', count: 1 });
  });
});

it('keeps typed points to the half, between none and what the question is worth', async () => {
  expect(['1,3', '9', '-2', ''].map(typed => quizPointsTyped(typed, 2).points)).toEqual([1.5, 2, 0, null]);
  expect(quizPointsTyped('two', 2).isNumber).toBe(false);
  expect([quizPointsStepped('', 2, 1), quizPointsStepped('', 2, -1), quizPointsStepped('2', 2, 1)]).toEqual([
    0.5, 0, 2,
  ]);
  for (const { id } of readQuizQuestions(CID, PLANT))
    await setForEveryone({ classId: CID, assessmentId: PLANT, questionId: id }, 'nothing');
  const student = readQuiz(CID, PLANT).students.find(({ toAssess }) => toAssess);
  const toRead = ({ tries, firstTry }) => tries.find(({ number }) => number === firstTry).answers;
  const answer = toRead(student).find(({ id }) => id === student.toAssess.id);
  const at = { classId: CID, assessmentId: PLANT, attemptId: answer.work.attemptId, questionId: answer.id };
  await giveAnswerPoints(at, 1);
  const now = readQuiz(CID, PLANT).students.find(({ id }) => id === student.id);
  const all = now.tries.flatMap(({ answers }) => answers);
  expect(all.find(({ id, work }) => id === answer.id && work.attemptId === at.attemptId).work.given).toBe(1);
});
