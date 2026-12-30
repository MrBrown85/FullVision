/**
 * Confirm on the golden class of tests/fixtures/old-answers/quizzes-golden-class.json, with the answers worked by hand. Run
 * on both data layers, as tests/helpers/kept-quiz-checks.js is.
 *
 * The points quiz is out of 8, Two Tries, Best: Ava 8, Ben 4 (5 is typed by his teacher), Eli's Text answer waits, Fay 6
 * and then 3. The levels quiz counts the Latest: Ava has 2 of 3 on one competency and 3 of 3 on the other, 5 of 6.
 */
import { expect, it } from 'vitest';
import { confirmQuiz, readQuizPlan, undoConfirm } from '../../data-api/quizConfirm.ts';
import { countAsRight, readQuizQuestions } from '../../data-api/quizQuestions.ts';
import { CID, levelFrom } from './kept-quiz-class.js';
import { keptAnswers } from './kept-quiz-checks.js';

const golden = style => keptAnswers('quizzes-golden-class').find(({ told }) => told.style === style);
const cellOf = (studentId, assessmentId) => ({ classId: CID, studentId, assessmentId });
const asLevel = text => ({ level: levelFrom(text).level, plusMinus: levelFrom(text).sign });
const isSaved = answer => expect(answer).toEqual({ saved: true });

/** Types, in the class as it was, each score Confirm wrote. */
function typeAll(app, { told, old }) {
  const had = (student, work) => told.marks.find(m => m.student === student && m.work === work) ?? {};
  for (const [work, { confirm }] of Object.entries(old.work))
    for (const [student, { points, ...scores }] of Object.entries(confirm.marks)) {
      const cell = cellOf(student, work);
      if (points !== undefined && had(student, work).points === undefined) isSaved(app.setPoints(cell, points));
      if (points === undefined)
        for (const [competency, level] of Object.entries(scores).filter(([key]) => key !== 'kept'))
          if (!had(student, work).levels?.[competency]) isSaved(app.setLevel(cell, competency, asLevel(level)));
    }
}

function gradesAreAsTyped(app) {
  it.each(['proficiency', 'letter', 'both'])(
    'after Confirm every grade in a class on %s is what the same scores typed by hand give',
    async style => {
      const { told, old } = golden(style);
      await app.open(told);
      typeAll(app, { told, old });
      expect(app.gradesOf(told)).toEqual(old.work.latest.confirm.grades);
    },
  );
}

function theTeachersOwnStay(app) {
  it('a score changed by hand after Confirm stays when a better try comes in, and so does how the first was marked', async () => {
    const { told } = golden('proficiency');
    const points = told.work.find(({ id }) => id === 'points');
    await app.open(told);
    confirmQuiz(CID, 'points', []);
    expect((await app.marksOn(told, points)).fay).toEqual({ points: 6, kept: 'try 1: 6 / 8' });
    isSaved(app.setPoints(cellOf('fay', 'points'), 7));
    const right = { p1: [['c0']], p2: [['c1']], p3: ['Because the light changed.', 2], p4: [['c0']] }; // 2 + 3 + 2 + 1 = 8
    await app.sendTry({ id: 'fay-3', student: 'fay', work: 'points', number: 3, answers: right });
    const { confirm, moves, changed } = readQuizPlan(CID, 'points', []);
    expect([confirm, moves, changed]).toEqual([null, [], ['fay']]);
    confirmQuiz(CID, 'points', []);
    expect((await app.marksOn(told, points)).fay).toEqual({ points: 7, kept: 'try 1: 6 / 8' });
  });

  it('one whose answer waits gets no score and no marking; one whose every score is the teacher’s gets the marking alone', async () => {
    const { told } = golden('proficiency');
    const [points, latest] = ['points', 'latest'].map(id => told.work.find(each => each.id === id));
    await app.open(told);
    confirmQuiz(CID, 'points', []);
    expect(await app.marksOn(told, points)).not.toHaveProperty('eli');
    isSaved(app.setLevel(cellOf('ava', 'latest'), 't1', asLevel('2')));
    isSaved(app.setLevel(cellOf('ava', 'latest'), 't2', asLevel('4')));
    confirmQuiz(CID, 'latest', []);
    expect((await app.marksOn(told, latest)).ava).toEqual({ t1: '2', t2: '4', kept: 'try 1: 5 / 6' });
  });
}

function whatIsWritten(app) {
  it('a level moved before Confirm is the one written, and one of the teacher’s own stays; Undo takes back the first alone', async () => {
    const { told } = golden('proficiency');
    const comp = told.work.find(({ id }) => id === 'comp');
    await app.open(told);
    const before = await app.marksOn(told, comp);
    expect(before).toEqual({ ben: { t1: '2' } });
    confirmQuiz(CID, 'comp', ['ava|t1|5']); // 5 is Proficient −
    const { ava, ben } = await app.marksOn(told, comp);
    expect([ava.t1, ben.t1]).toEqual(['3-', '2']);
    undoConfirm(CID, 'comp');
    expect(await app.marksOn(told, comp)).toEqual(before);
  });

  it('with a question left out for one student, their score is kept out of their own total, and Undo takes both back', async () => {
    const { told } = keptAnswers('quizzes').find(each => each.told.name === 'own total');
    const [quiz] = told.work;
    await app.open(told);
    confirmQuiz(CID, quiz.id, []);
    const { liam, ines } = await app.marksOn(told, quiz);
    // Out of 13, less Question 3 (1), which is dropped for everyone: 4 + 4 + 3 + 1 = 12, and no total of his own.
    expect(liam).toEqual({ points: 12, kept: 'try 1: 12 / 12' });
    // Less Question 5 (1) too, for Ines alone, and Question 4 is given 2 of its 3: 4 + 4 + 2 = 10, out of 11.
    expect(ines).toEqual({ points: 10, outOf: 11, kept: 'try 1: 10 / 11' });
    // 10 / 11 is 90.9%.
    expect(app.gradesOf(told).ines[2]).toBe(90.9);
    undoConfirm(CID, quiz.id);
    expect(await app.marksOn(told, quiz)).toEqual({});
  });
}

function whatIsCounted(app) {
  it('Count As Right keeps the answer itself: a choice’s choices in one order, a number, True; a written answer is never kept', async () => {
    const { told } = keptAnswers('quizzes').find(each => each.told.name === 'one answer written many ways');
    const [{ id: assessmentId }] = told.work;
    await app.open(told);
    const count = async (questionId, words) => {
      const { rows, once } = readQuizQuestions(CID, assessmentId).find(({ id }) => id === questionId);
      const row = [...rows, ...once].find(each => each.words === words);
      await countAsRight({ classId: CID, assessmentId, questionId, rowId: row.id }, true);
      return app.acceptedOn(questionId);
    };
    expect(await count('q3', 'Choice 0; Choice 2')).toEqual([['c0', 'c2']]); // one of the two picked c2 first
    expect(await count('q4', '7')).toEqual([7]);
    expect(await count('q9', 'True')).toEqual([true]);
    expect(await count('q1', 'été · Été')).toEqual([]);
  });
}

export function holdByHand(app) {
  gradesAreAsTyped(app);
  theTeachersOwnStay(app);
  whatIsWritten(app);
  whatIsCounted(app);
}
