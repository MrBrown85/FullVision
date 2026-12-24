/**
 * Making a quiz through the door (data-api/quizMade.ts, quizMadeSave.ts, quizMaking.ts): a saved quiz opened and saved
 * again is the same quiz, whatever kinds of question it has, and one changed somewhere else is never written over.
 */
import './setup.js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { clearClass, seedClass, serverSaysStudentPageOn, signIn, U } from './helpers/pin-save-paths.js';
import { noteChoice } from '../data-api/changes.ts';
import { loadEveryQuiz } from '../data-api/quizLoads.ts';
import {
  newerQuiz,
  offersNewQuiz,
  openQuiz,
  quizSetsPoints,
  saveMadeQuiz,
  scoresMoved,
  studentsWhoAnswered,
} from '../data-api/quizMaking.ts';

const CID = 'sci8';
const wasDemo = window.isDemoMode;

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(FROZEN_AT));
  loadDemoClass({ quizzes: true });
  applyDemoStudentPage();
  noteChoice();
});
afterAll(() => {
  vi.useRealTimers();
  window.isDemoMode = wasDemo;
  localStorage.clear();
});

const quizzes = () => getAssessments(CID).filter(({ id }) => QuizData.get(CID, id)?.quiz);
/* When it was saved apart, and a key the server keeps with nothing in it. */
const saved = id => {
  const { quiz, questions, passages } = JSON.parse(JSON.stringify(QuizData.get(CID, id)));
  delete quiz.updated_at;
  return { quiz, questions, passages };
};

it('saves every kind of question as it was opened', async () => {
  const kinds = new Set();
  for (const { id } of quizzes()) {
    const before = saved(id);
    const { quiz, savedAt } = await openQuiz(CID, id);
    const at = saveMadeQuiz(CID, id, quiz, savedAt);
    expect(at).not.toBe(savedAt);
    expect(saved(id)).toEqual(before);
    for (const { kind } of quiz.questions) kinds.add(kind);
  }
  expect(kinds.size).toBe(8);
});

it('never writes over a quiz changed somewhere else', async () => {
  const [{ id }] = quizzes();
  const opened = await openQuiz(CID, id);
  const [first, ...rest] = opened.quiz.questions;
  saveMadeQuiz(CID, id, { ...opened.quiz, questions: [{ ...first, prompt: 'Theirs' }, ...rest] }, opened.savedAt);
  const newer = newerQuiz(CID, id, opened);
  expect([newer.isStale, newer.theirs.questions[0].prompt]).toEqual([true, 'Theirs']);
  saveMadeQuiz(CID, id, { ...opened.quiz, questions: [{ ...first, prompt: 'Mine' }, ...rest] }, opened.savedAt);
  expect(QuizData.get(CID, id).questions[0].prompt).toBe('Theirs');
  // Keep Mine: made from theirs now.
  saveMadeQuiz(CID, id, { ...opened.quiz, questions: [{ ...first, prompt: 'Mine' }, ...rest] }, newer.theirsAt);
  expect(QuizData.get(CID, id).questions[0].prompt).toBe('Mine');
});

it('counts the students whose total a new key moves', async () => {
  const id = 'sci8-quiz-plant-growth';
  const { quiz } = await openQuiz(CID, id);
  const [first, ...rest] = quiz.questions;
  const wrong = first.choices.find(choice => !first.right.includes(choice.id));
  const answered = studentsWhoAnswered(CID, id, first.id);
  expect(answered).toBeGreaterThan(5);
  expect(scoresMoved(CID, id, quiz.questions, quiz.questions)).toBe(0);
  const moved = scoresMoved(CID, id, quiz.questions, [{ ...first, right: [wrong.id] }, ...rest]);
  expect(moved).toBeGreaterThan(5);
});

describe('signed in', () => {
  const [CLASS, PIECE] = [U(1), U(34)];
  const student = { id: U(11), firstName: 'Ada', lastName: 'Lee' };
  const mine = {
    updated_at: '2026-11-18T17:00:00+00:00',
    ...QuizData.defaults(),
    questions: [{ kind: 'text', prompt: 'Mine', multiple: false, points: 1, tag_id: null, key: { answer: null } }],
  };
  const keep = message =>
    localStorage.setItem(
      'gb-quiz-unsent-' + CLASS,
      JSON.stringify({ k: { aid: PIECE, payload: mine, message, at: mine.updated_at, held: true } }),
    );
  const answer = (piece, probe = 'P0002') =>
    session.fake.on('list_quiz', ({ p_assessment_id: id }) =>
      id === PIECE ? piece : { data: null, error: { code: probe, message: 'none' } },
    );
  let session;
  beforeEach(() => {
    window.isDemoMode = () => false;
    session = signIn();
    seedClass(CLASS, {
      students: [student],
      assessments: [{ id: PIECE, title: 'Quiz', scoreMode: 'points', maxPoints: 10, tagIds: [], date: '2026-11-01' }],
      courseConfigs: { student_page_enabled: true },
    });
    serverSaysStudentPageOn(CLASS, true);
    _classFresh[CLASS] = true;
    delete _quizProbe[CLASS];
    noteChoice();
  });
  afterEach(() => {
    serverSaysStudentPageOn(CLASS, false);
    delete _classFresh[CLASS];
    clearClass(CLASS);
    session.signOut();
  });

  it('opens with the questions kept here when the server can’t be read, and goes on from the quiz they were made on (L6)', async () => {
    answer({ data: null, error: { code: '08000', message: 'network' } });
    await QuizData.probe(CLASS);
    expect(await openQuiz(CLASS, PIECE)).toBeNull();
    keep('');
    const opened = await openQuiz(CLASS, PIECE);
    expect(opened.quiz.questions.map(({ prompt }) => prompt)).toEqual(['Mine']);
    expect(opened).toMatchObject({ isSaved: true, savedAt: mine.updated_at, isStale: false });
    expect(opened.said).toBe('These questions are kept on this computer and are not saved yet.');
  });

  it('says a refused save was not saved, then why, with the teacher’s questions (L5)', async () => {
    const { questions, ...quiz } = mine;
    answer({ data: { quiz, questions: [{ ...questions[0], id: U(9), prompt: 'Theirs' }], archived: [] }, error: null });
    await QuizData.probe(CLASS);
    keep('A quiz can have up to 100 questions.');
    const { quiz: shown, said, isStale } = await openQuiz(CLASS, PIECE);
    expect([shown.questions[0].prompt, isStale]).toEqual(['Mine', false]);
    expect(said).toBe('Your last change to this quiz was not saved. A quiz can have up to 100 questions.');
  });

  it('offers New Quiz while the server can keep one, and asks one that couldn’t be reached again (A15)', async () => {
    const offered = async probe => {
      answer(null, probe);
      await loadEveryQuiz(CLASS);
      return offersNewQuiz(CLASS);
    };
    expect(offersNewQuiz(CLASS)).toBe(true);
    expect([await offered('08000'), await offered('P0002')]).toEqual([false, true]);
    delete _quizProbe[CLASS];
    expect(await offered('PGRST202')).toBe(false);
  });

  it('sets Max Points only while the piece is known to have no scores (B7)', () => {
    expect([quizSetsPoints(CLASS, null), quizSetsPoints(CLASS, PIECE)]).toEqual([true, true]);
    saveScores(CLASS, { [student.id]: [{ id: U(5), assessmentId: PIECE, score: 8, date: '2026-11-01' }] });
    expect(quizSetsPoints(CLASS, PIECE)).toBe(false);
    delete _classFresh[CLASS];
    expect(quizSetsPoints(CLASS, null)).toBe(false);
  });
});
