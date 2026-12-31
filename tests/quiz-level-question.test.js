/**
 * Text Assessed by Level (Quiz Answers Board, Stage 4, slice T8; docs/decisions/2026-12-08-quiz-text-by-level.md),
 * everywhere but the grade rules (tests/quiz-level.test.js): the body as save_quiz checks it, the Quiz Creator's
 * Text question (Long Answer, Assessed By, the Descriptors from the competency's wording, what it saves), the
 * student's page (the box, Levels, the returned level), and Demo Mode's sample quiz in the card (the four levels By
 * Student and By Question, saved at once, the suggestion following) and in Class Results. The edge function:
 * tests/student-submit-quiz-routes.test.js. The migration: migrations/local-test/quiz_level.py.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { describe, expect, it } from 'vitest';

const LEVELS = ['Is beginning to.', 'Partly.', 'Consistently.', 'With depth.'];

describe('the student’s Text question', () => {
  for (const [file, name] of [
    ['s/quiz-model.ts', 'StudentQuizModel'],
    ['s/question-kinds.ts', 'StudentQuestionKinds'],
    ['s/quiz-view.ts', 'StudentQuizView'],
  ])
    runInThisContext(appSource(file) + `\nglobalThis.${name} = ${name};`);
  const M = globalThis.StudentQuizModel;
  const raw = { id: 'q1', number: 1, kind: 'text', prompt: 'Explain the pattern.', points: 0, multiple: false };
  const reply = body => M.fromReply({ ok: true, questions: [{ ...raw, body }], answers: {} });
  const draw = q => parseHTML(`<div id="app">${StudentQuestionKinds.quizBody(q)}</div>`).document;

  it('reads Long Answer and the descriptors; a plain Text question is as it was', () => {
    expect(reply({ long: false }).questions[0].body).toEqual({ long: false, levels: null });
    expect(reply({ levels: LEVELS, rules: 1 }).questions[0].body).toEqual({ long: true, levels: LEVELS });
    expect(reply({ levels: LEVELS.slice(0, 3) }).questions[0].body).toBeNull();
    expect(reply(undefined).questions[0].body).toBeNull();
  });

  it('a tall box, one line with Long Answer off, and Levels shut under a question by level', () => {
    expect(draw(reply(undefined).questions[0]).querySelector('textarea')).not.toBeNull();
    expect(draw(reply(undefined).questions[0]).querySelector('[data-act="quiz-levels"]')).toBeNull();
    const short = draw(reply({ long: false }).questions[0]);
    expect(short.querySelector('textarea')).toBeNull();
    expect(short.querySelector('input[data-kind="text"]')).not.toBeNull();
    const d = draw(reply({ levels: LEVELS }).questions[0]);
    const btn = d.querySelector('[data-act="quiz-levels"]');
    expect(btn.textContent).toBe('Levels');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(d.getElementById(btn.getAttribute('aria-controls')).hasAttribute('hidden')).toBe(true);
    expect([...d.querySelectorAll('.sp-quiz-lv-list li')].map(li => li.textContent)).toEqual([
      'Emerging' + LEVELS[0],
      'Developing' + LEVELS[1],
      'Proficient' + LEVELS[2],
      'Extending' + LEVELS[3],
    ]);
  });

  it('returned: its level with result level, 1 to 4 only, named and described', () => {
    const res = l =>
      M.resultFrom({
        ok: true,
        returned: true,
        shows: 'right',
        questions: [{ ...raw, body: { levels: LEVELS }, your_answer: 'More light.', result: 'level', level: l }],
      }).questions[0];
    expect(res(3).level).toBe(3);
    expect(res(5).level).toBe(0);
    expect(res('3').level).toBe(0);
    const line = parseHTML('<div>' + StudentQuizLevel.line(res(3)) + '</div>').document;
    expect(line.querySelector('.sp-quiz-lv').textContent).toBe('Proficient');
    expect(line.querySelector('.sp-quiz-ra-lvd').textContent).toBe(LEVELS[2]);
    expect(StudentQuizLevel.mark(res(3))).toEqual({ word: 'Proficient', mark: '', cls: 'l3' });
    expect(StudentQuizLevel.line({ ...res(3), level: 0 })).toBe('');
  });
});
