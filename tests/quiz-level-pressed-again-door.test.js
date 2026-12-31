/**
 * A grade: on a quiz's page, a press on the level or the mark a student already has takes it off, and they have no grade on
 * it: not a 0, and not Incomplete. On the new layer the live site runs on. The browser test that held it runs on the old
 * layer alone (e2e/new-quizzes.spec.js, "a click of its own on … already saved clears it").
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { studentNamed } from './helpers/class-on-door.js';
import { draw, takeAway, usePage } from './helpers/live-page.js';
import { startLive, useLive } from './helpers/live-start.js';

let app;
beforeAll(async () => {
  usePage();
  useLive();
  app = {
    ...(await import('react')),
    ...(await import('../data-api/grades.ts')),
    ...(await import('../features/quizzes/web/Grade.tsx')),
    ...(await import('../features/quizzes/web/useGrading.ts')),
    ...(await import('../features/quizzes/web/useQuiz.ts')),
    ...(await import('../data-api/classGrades.ts')),
    ...(await import('../data-api/sending.ts')),
  };
});
afterEach(takeAway);

const QUIZ = 'plates';
const nothing = () => undefined;

/** The quiz's page, at the grade of Ash, who never sent it. */
async function openQuiz(id, scoring) {
  const own = { title: 'Plate Quiz', kind: 'quiz', assigned: '2026-11-01', scoring, competencies: ['plan'] };
  const { server, started } = await startLive([
    {
      id,
      fields: { name: 'Science 8', grade: '8', gradingStyle: 'proficiency', method: 'average' },
      things: [
        ...studentNamed('ash', 'Ash', 'Lake'),
        ['competency', 'plan', { name: 'Planning', words: '' }],
        ['assessment', QUIZ, { ...own, quiz: { tries: 1, counts: 'best', shows: 'answers', corrections: 'nothing' } }],
        ['question', 'q', { work: QUIZ, kind: 'short', prompt: 'Why?', points: 2, answer: {}, competency: 'plan' }],
      ],
    },
  ]);
  await started;
  const Card = ({ quiz }) => {
    const grading = app.useGrading({ classId: id, assessmentId: QUIZ, title: '', quiz, ask: nothing, go: nothing });
    return grading && app.createElement(app.Grade, { grading, student: quiz.students[0], onAssess: nothing });
  };
  const Page = () => {
    const { quiz } = app.useQuiz(id, QUIZ);
    return quiz && app.createElement(Card, { quiz });
  };
  await draw(app.createElement(Page));
  const button = name => [...document.querySelectorAll('button')].find(each => each.textContent === name);
  await vi.waitFor(() => expect(button('Complete') ?? button('Proficient')).toBeDefined());
  return {
    press: name => button(name).dispatchEvent(new Event('click', { bubbles: true })),
    /** Ash's grade on it, as another device is given it. */
    kept: async () => {
      await app.sendNow(id);
      const { marks } = await server.read(id);
      return marks.flatMap(({ parts }) => parts.flatMap(({ put }) => put ?? []));
    },
    overall: () => app.classGrades(id).overall('ash'),
  };
}

it('a level pressed again comes off, and the student has no grade', async () => {
  const { press, kept, overall } = await openQuiz('pressed-level', 'levels');
  press('Proficient');
  expect(await kept()).toEqual([{ level: 3, sign: 0 }]);
  expect(overall()).toBe(3);
  press('Proficient');
  expect(await kept()).toEqual([]);
  expect(overall()).toBe(0);
});

it('Complete pressed again comes off, and is not Incomplete', async () => {
  const { press, kept } = await openQuiz('pressed-complete', 'complete');
  press('Complete');
  expect(await kept()).toEqual([{ complete: true }]);
  press('Complete');
  expect(await kept()).toEqual([]);
});
