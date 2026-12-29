/** Tests of the old computer app (teacher/), from tests/quiz-short-answer.test.js. They go with it. */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

const RULES = { ignore_caps: true, ignore_spaces: true, ignore_accents: false, others: 'assess' };

describe('Demo Mode’s sample quiz with Short Answers', () => {
  const AID = 'sci8-quiz-plant-words';
  let realOn;
  let wasDemo;
  let stubDocument;
  beforeAll(() => {
    // A real document, and the card loaded again so its listeners are on it.
    stubDocument = globalThis.document;
    globalThis.document = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
    globalThis.CSS = { escape: s => String(s) };
    runInThisContext(appSource('teacher/quiz-card-grade.ts'), { filename: 'teacher/quiz-card-grade.ts' });
    wasDemo = window.isDemoMode;
    realOn = BuildFlags.on;
    BuildFlags.on = name => ['quizzes', 'quizCard', 'quizTypes'].includes(name) || realOn(name);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    loadDemoClass({ quizzes: true });
    saveReturnSettings('sci8', { student_page_enabled: true });
    saveReturnSettings('sci8', { return_grades: 'on_return' });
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

  it('is made with the switch on, and marks each answer by its key', () => {
    const quiz = QuizData.get('sci8', AID);
    expect(quiz.questions.map(x => x.kind)).toEqual(['short', 'short', 'choice']);
    expect(quiz.questions[1].key).toMatchObject({ answer: ['carbon dioxide', 'CO2'], rules: { others: 'wrong' } });
    const m = QuizResults.model('sci8', AID);
    const [pigment, gas] = quiz.questions.map(x => x.id);
    const got = first => {
      const s = m.students.find(x => x.first === first).sug.counted.questions;
      return [s[pigment].result, s[gas].result];
    };
    expect(got('Liam')).toEqual(['right', 'right']);
    expect(got('Noor')).toEqual(['waiting', 'right']);
    expect(got('Sam')).toEqual(['waiting', 'wrong']);
    expect(got('Priya')).toEqual(['right', 'wrong']);
  });

  it('By Question folds its answers as its Spelling reads them', () => {
    const m = QuizResults.model('sci8', AID);
    const rows = QuizCardGroups.layout(m, m.questions[0]).rows;
    const right = rows.find(r => r.who.every(x => x.r.result === 'right'));
    expect(right.who.map(x => x.a.answer).sort()).toEqual([' chlorophyll ', 'Chlorophyll', 'Chlorophyll']);
    const q = { kind: 'short', key: { rules: { ...RULES, ignore_caps: false } } };
    expect(QuizCardGroups.keyOf(q, { answer: 'Paris ' })).toBe(QuizCardGroups.keyOf(q, { answer: 'Paris' }));
    expect(QuizCardGroups.keyOf(q, { answer: 'paris' })).not.toBe(QuizCardGroups.keyOf(q, { answer: 'Paris' }));
    expect(QuizCardGroups.formOf(q, { answer: 'Paris ' })).toBe('Paris ');
  });

  it('By Question: a Short Answer given once stands apart with its own points box, never in Other Answers', async () => {
    const m = QuizResults.model('sci8', AID);
    const q = m.questions[0];
    const l = QuizCardGroups.layout(m, q);
    expect(l.rows.some(r => r.other)).toBe(false);
    expect(l.once.length).toBeGreaterThan(0);
    expect(l.once.every(r => r.who.length === 1)).toBe(true);
    // Every answer is in one row or in Answers Given Once.
    const sent = m.students.filter(s => s.sug.tries.length && s.status !== 'EXC').length;
    expect(l.rows.concat(l.once).reduce((n, r) => n + r.who.length, 0)).toBe(sent);
    // Drawn as a Text answer given once is: the student, the points box and Count As Right.
    QuizCardGrade.state(AID) ||
      QuizCardGrade.bodyHtml(
        'sci8',
        getAssessments('sci8').find(a => a.id === AID),
      );
    QuizCardGrade.state(AID).view = 'question';
    document.body.innerHTML = QuizCardGrade.bodyHtml(
      'sci8',
      getAssessments('sci8').find(a => a.id === AID),
    );
    const rows = document.querySelectorAll('.qq-col > .qq-colrow');
    expect(rows.length).toBe(l.once.length);
    expect(rows[0].querySelector('.quiz-grade-pts-box')).not.toBeNull();
    const waiting = l.once.find(r => r.e == null);
    if (waiting) expect(document.querySelector('.qq-colrow.quiz-grade-ask')).not.toBeNull();
    expect(document.querySelector('.qq-colrow [data-qq="accept"]')).not.toBeNull();
    // Assessed, it stays where it is.
    const one = l.once[0];
    await QuizCardOverride.points(m, q, one.who, 1);
    const after = QuizCardGroups.layout(QuizResults.model('sci8', AID), q);
    expect(after.once.map(r => r.id)).toContain(one.id);
    await QuizCardOverride.points(QuizResults.model('sci8', AID), q, one.who, null);
    QuizCardGrade.state(AID).view = 'student';
  });

  it('By Student: one To Assess is given points as a Text answer is; one the key marked has Change Points', () => {
    const sid = QuizResults.model('sci8', AID).students.find(x => x.first === 'Noor').sid;
    document.body.innerHTML = QuizCardGrade.bodyHtml(
      'sci8',
      getAssessments('sci8').find(a => a.id === AID),
    );
    document.querySelector('[data-qg="student"][data-sid="' + sid + '"]').click();
    const [pigment, gas] = QuizData.get('sci8', AID).questions.map(x => x.id);
    expect(document.querySelector('.quiz-grade-pts-box[data-q="' + pigment + '"]')).not.toBeNull();
    expect(document.querySelector('.quiz-grade-pts-box[data-q="' + gas + '"]')).toBeNull();
    expect(document.querySelector('[data-q="' + pigment + '"][data-qq="edit"]')).toBeNull();
    expect(document.querySelector('[data-q="' + gas + '"][data-qq="edit"]')).not.toBeNull();
  });
});
