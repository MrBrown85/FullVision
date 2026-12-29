/** Tests of the old computer app (teacher/), from tests/quiz-passage.test.js. They go with it. */
import { appScript } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

describe('Demo Mode’s sample quiz with a Passage', () => {
  const AID = 'sci8-quiz-bean-trial';
  let realOn;
  let wasDemo;
  let stubDocument;
  beforeAll(() => {
    stubDocument = globalThis.document;
    globalThis.document = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
    globalThis.CSS = { escape: s => String(s) };
    for (const f of ['teacher/quiz-card-grade.ts', 'teacher/quiz-card-question.ts'])
      runInThisContext(appScript(f), { filename: f });
    wasDemo = window.isDemoMode;
    realOn = BuildFlags.on;
    BuildFlags.on = name => ['quizzes', 'quizCard', 'quizTypes'].includes(name) || realOn(name);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    loadDemoClass({ quizzes: true });
    saveReturnSettings('sci8', { student_page_enabled: true });
  });
  afterAll(() => {
    globalThis.document = stubDocument;
    delete globalThis.CSS;
    vi.useRealTimers();
    BuildFlags.on = realOn;
    window.isDemoMode = wasDemo;
    CURRICULUM_INDEX = null;
    localStorage.clear();
    clearProfCache();
  });

  it('is made with the switch on: three questions under the passage, one under none, each try in the teacher’s order', () => {
    const quiz = QuizData.get('sci8', AID);
    expect(quiz.passages.map(p => p.title)).toEqual(['The Bean Plant Trial']);
    const id = quiz.passages[0].id;
    expect(quiz.questions.map(q => q.passage_id)).toEqual([id, id, id, null]);
    expect(quizPassagesProblem({ passages: quiz.passages, questions: quiz.questions })).toBeNull();
    const sent = QuizTries.get('sci8', AID).students.filter(s => (s.tries || []).length);
    expect(sent).toHaveLength(6);
    sent.forEach(s => expect(s.tries[0].question_order.questions).toEqual(quiz.questions.map(q => q.id)));
  });

  it('the passage scores nothing: the total is its questions’ points, and the text answers wait', () => {
    const m = QuizResults.model('sci8', AID);
    const cece = m.students.find(x => x.first === 'Cece').sug.counted;
    expect(cece.possible).toBe(5);
    const [, , text] = m.questions;
    expect(cece.questions[text.id].result).toBe('waiting');
  });

  it('By Question shows the passage the open question sits under, its text on Show Passage', async () => {
    const piece = getAssessments('sci8').find(a => a.id === AID);
    QuizCardGrade.state(AID) || QuizCardGrade.bodyHtml('sci8', piece);
    QuizCardGrade.state(AID).view = 'question';
    document.body.innerHTML = QuizCardGrade.bodyHtml('sci8', piece);
    const ps = document.querySelector('.qq-ps');
    expect(ps.querySelector('.qq-ps-h').textContent).toBe('The Bean Plant Trial');
    const btn = ps.querySelector('[data-qq="passage"]');
    expect(btn.textContent).toBe('Show Passage');
    expect(btn.querySelector('svg')).not.toBeNull();
    expect(document.getElementById(btn.getAttribute('aria-controls')).hidden).toBe(true);
    // The fourth question is under no passage.
    document.querySelector('[data-qq="question"][data-n="3"]').click();
    await new Promise(r => setTimeout(r, 0));
    expect(document.querySelector('.qq-ps')).toBeNull();
  });

  it('Class Results names the passage above its questions and in each one’s label', () => {
    const m = QuizResults.model('sci8', AID);
    const rows = ClassResultsQuiz.stats(m);
    expect(rows.map(r => r.ps)).toEqual(['The Bean Plant Trial', 'The Bean Plant Trial', 'The Bean Plant Trial', '']);
    const html = ClassResultsQuiz.html(
      'sci8',
      getAssessments('sci8').find(a => a.id === AID),
    );
    const doc = parseHTML('<div>' + html + '</div>').document;
    expect(doc.querySelectorAll('.crq-ps')).toHaveLength(1);
    expect(doc.querySelector('.crq-ps').textContent).toBe('The Bean Plant Trial');
    const labels = Array.from(doc.querySelectorAll('.crq-row')).map(b => b.getAttribute('aria-label'));
    expect(labels[0]).toMatch(/^Question 1, under the passage The Bean Plant Trial, Both trays/);
    expect(labels[3]).toMatch(/^Question 4, Which unit/);
  });
});
