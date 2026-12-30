/**
 * Who can see what: on Assignments with one student picked, Return gives a quiz grade though an answer is still to assess, and
 * asks first, in the Grader's words. It said nothing, and gave nothing. On the new layer the live site runs on.
 */
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { useDoor } from './helpers/class-on-door.js';

const [CID, QUIZ] = ['kept-quizzes', 'light-check'];
const CHOICES = ['c0', 'c1'].map(id => ({ id, text: id }));
const COUNTED = { prompt: 'Which?', points: 1, competency: 't1', kind: 'choice', choices: CHOICES };
const WRITTEN = { prompt: 'Why?', points: 2, competency: 't1', kind: 'text' };
const questions = [
  { ...COUNTED, id: 'which', key: { answer: ['c0'] } },
  { ...WRITTEN, id: 'why', key: { answer: null } },
];
const sent = (student, why) => ({
  ...{ id: `${student}-1`, student, work: QUIZ, number: 1 },
  answers: { which: [['c0']], why: ['Because.', why] },
});

let door;
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-18T12:00:00-07:00') });
  useDoor();
  door = {
    ...(await import('./helpers/kept-quiz-door.js')),
    ...(await import('../data-api/fills.ts')),
    ...(await import('../data-api/returns.ts')),
    ...(await import('../features/assignments/model/returning.ts')),
    ...(await import('../features/grader/model/returning.ts')),
  };
});
afterAll(() => vi.useRealTimers());

/** Ava's answers are all assessed, and one of Cara's isn't. Both have a grade, and neither has been given it. */
beforeEach(async () => {
  await door.openDoor({
    ...{ style: 'proficiency', returns: 'on_return', sendWork: true, competencies: [['t1', 'Questioning']] },
    students: ['Ava', 'Cara'].map(name => [name.toLowerCase(), name, 'Abel']),
    work: [
      {
        ...{ id: QUIZ, title: 'Light Check', date: '2026-11-10', scoring: 'levels', competencies: ['t1'], questions },
        quiz: { tries: 1, counts: 'best', corrections: null },
      },
    ],
    ...{ tries: [sent('ava', 2), sent('cara', null)], marks: [] },
  });
  door.setEveryone(CID, QUIZ, { level: 3, plusMinus: 0 });
});

const standsOf = student => door.readReturnState(CID, student, QUIZ).stands;
const graderAsks = studentId => {
  const place = { classId: CID, assessmentId: QUIZ, studentId, order: [], byGroup: true, opened: null, isFirst: false };
  return door.returnChose(place, 'return').question;
};

it('asks what the Grader asks, and Yes gives the grade', () => {
  const { canReturn, question } = door.readOneReturn(CID, QUIZ, 'cara');
  expect(canReturn).toBe(true);
  expect(question?.message).toBe('Cara has an answer still to assess.');
  expect(question).toEqual(graderAsks('cara'));
  expect(standsOf('cara')).toBe('draft');
  door.oneReturned(CID, QUIZ, 'cara');
  expect(standsOf('cara')).toBe('returned');
  expect(standsOf('ava')).toBe('draft');
});

it('asks nothing of a grade with every answer assessed', () => {
  expect(door.readOneReturn(CID, QUIZ, 'ava')).toMatchObject({ canReturn: true, question: null });
  door.oneReturned(CID, QUIZ, 'ava');
  expect([standsOf('ava'), standsOf('cara')]).toEqual(['returned', 'draft']);
});
