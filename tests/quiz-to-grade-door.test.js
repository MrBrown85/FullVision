/**
 * A grade: who a quiz leaves in To Grade, on the live site's data layer (data-api/quizWaiting.ts). A quiz waits for a student
 * until every answer they sent is assessed and the try that counts is confirmed as it is marked now
 * (docs/decisions/2026-12-05-quiz-board-calls.md, call 2). One left out is work the teacher never hears of.
 *
 * The answers are the old computer app's: tests/quiz-to-grade.test.js and quiz-to-grade-review.test.js, which went with it.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { useDoor } from './helpers/class-on-door.js';

const [CID, QUIZ] = ['kept-quizzes', 'light-check'];
const NAMES = ['Ava', 'Ben', 'Cara', 'Dev', 'Eli', 'Gus'];
const STUDENTS = NAMES.map(name => name.toLowerCase());

let door;
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-18T12:00:00-07:00') });
  useDoor();
  door = {
    ...(await import('./helpers/kept-quiz-door.js')),
    ...(await import('../data-api/inbox.ts')),
    ...(await import('../data-api/quizConfirm.ts')),
    ...(await import('../data-api/quizGrading.ts')),
    ...(await import('../data-api/returns.ts')),
    ...(await import('../data-api/waiting.ts')),
  };
});
afterAll(() => vi.useRealTimers());

const choices = ['c0', 'c1', 'c2'].map(id => ({ id, text: `Choice ${id}` }));
const asked = { prompt: 'Which?', points: 1, competency: 't1' };
const questions = [
  ...['q1', 'q2', 'q3'].map(id => ({ ...asked, id, kind: 'choice', choices, key: { answer: ['c0'] } })),
  { ...asked, id: 'why', kind: 'text', points: 2, key: { answer: null } },
];
/** A student's try, all three choices right. `why`: the points for the written answer, null while it is to assess. */
const sent = (student, why, number = 1) => ({
  ...{ id: `${student}-${number}`, student, work: QUIZ, number },
  answers: { q1: [['c0']], q2: [['c0']], q3: [['c0']], why: ['Because.', why] },
});

const open = ({ tries, counts }, sentIn, marks = []) =>
  door.openDoor({
    ...{ style: 'proficiency', returns: 'on_return', sendWork: true, competencies: [['t1', 'Questioning']] },
    students: NAMES.map(name => [name.toLowerCase(), name, 'Abel']),
    work: [
      {
        ...{ id: QUIZ, title: 'Light Check', date: '2026-11-10', scoring: 'levels', competencies: ['t1'] },
        ...{ questions, quiz: { tries, counts, corrections: null } },
      },
    ],
    tries: sentIn,
    marks: marks.map(([student, status]) => ({ student, work: QUIZ, status })),
  });

/** Who is in To Grade. The Inbox's pile says the same number. */
function toGrade() {
  const { students, total } = door.readWaiting(CID, STUDENTS, [QUIZ]).toGrade;
  const stacks = door.readInbox(CID).stacks.map(stack => [stack.toGrade, stack.quiz?.toAssess]);
  expect(stacks.map(([count]) => count)).toEqual(students.length ? [total] : []);
  return [students, stacks[0]?.[1] ?? 0];
}
const confirm = () => door.confirmQuiz(CID, QUIZ, []);
const assess = (attemptId, points) =>
  door.giveAnswerPoints({ classId: CID, assessmentId: QUIZ, attemptId, questionId: 'why' }, points);

describe('one try', () => {
  const ONE = { tries: 1, counts: 'best' };
  const all = [sent('ava', 2), sent('ben', null), sent('cara', 1), sent('dev', 1), sent('eli', 1)];
  const marks = [
    ['cara', 'missing'],
    ['dev', 'excused'],
  ];

  it('waits until it is assessed and confirmed, and again after Undo; never for one Missing or Excused', async () => {
    await open(ONE, all, marks);
    expect(toGrade()).toEqual([['ava', 'ben', 'eli'], 1]);
    confirm();
    // Ben's written answer still waits, so Confirm gave him nothing.
    expect(toGrade()).toEqual([['ben'], 1]);
    door.undoConfirm(CID, QUIZ);
    expect(toGrade()).toEqual([['ava', 'ben', 'eli'], 1]);
    confirm();
    await assess('ben-1', 1);
    expect(toGrade()).toEqual([['ben'], 0]); // assessed, not confirmed
    confirm();
    expect(toGrade()).toEqual([[], 0]);
  });

  it('waits again once a confirmed answer is given other points', async () => {
    await open(ONE, [sent('ava', 2), sent('eli', 1)]);
    confirm();
    expect(toGrade()).toEqual([[], 0]);
    await assess('eli-1', 2);
    expect(toGrade()).toEqual([['eli'], 0]);
  });
});

describe('a second try', () => {
  const LATEST = { tries: 0, counts: 'latest' };

  it('Latest: one marked just as the first was still waits, until it is taken with Update', async () => {
    await open(LATEST, [sent('ava', 2)]);
    confirm();
    expect(toGrade()).toEqual([[], 0]);
    await door.sendTry(sent('ava', 2, 2));
    await assess('ava-2', 2);
    expect(toGrade()).toEqual([['ava'], 0]);
    // Her level stands, so only how the answers are marked is taken (tests/quiz-card-update.test.js).
    expect(door.updateQuiz(CID, QUIZ)).toMatchObject({ students: 1, hasMoved: false });
    expect(toGrade()).toEqual([[], 0]);
  });

  it('Best: an answer to assess on the first try holds the student', async () => {
    await open({ tries: 2, counts: 'best' }, [sent('ava', null), sent('ava', 2, 2)]);
    expect(toGrade()).toEqual([['ava'], 1]);
    await assess('ava-1', 1);
    expect(toGrade()).toEqual([['ava'], 0]);
    confirm();
    expect(toGrade()).toEqual([[], 0]);
  });

  it('Latest: an answer to assess on an earlier try holds the student, whatever the later one was given', async () => {
    await open(LATEST, [sent('ava', null), sent('ava', 2, 2)]);
    confirm();
    expect(toGrade()).toEqual([['ava'], 1]);
  });

  it('comes back to To Grade over a grade already returned, for that student alone', async () => {
    await open(LATEST, [sent('ava', 2), sent('ben', 2)]);
    confirm();
    door.returnGrades(CID, QUIZ, ['ava', 'ben']);
    expect(door.readWaiting(CID, STUDENTS, [QUIZ]).toReturn.students).toEqual([]);
    expect(toGrade()).toEqual([[], 0]);
    await door.sendTry(sent('ava', null, 2));
    expect(toGrade()).toEqual([['ava'], 1]);
  });
});
