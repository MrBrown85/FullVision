/**
 * Short Answer (Quiz Answers Board, Stage 4, slice T1; docs/decisions/2026-12-05-quiz-type-storage.md, 2):
 * how calc.js marks one by its Spelling switches and Other Answers, given points and Count As Right; the
 * key's check (shared/data-quiz-kinds.js) and Count As Right's form; what the edge function sends a student
 * once returned (never the rules) and how the page reads it; and Demo Mode's sample quiz. The student's box:
 * tests/quiz-student.test.js.
 */
import './setup.js';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { resultReply } from '../supabase/functions/student-submit/quiz-routes.ts';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

const RULES = { ignore_caps: true, ignore_spaces: true, ignore_accents: false, others: 'assess' };
const short = (answer, rules, more) => ({
  id: 's1',
  kind: 'short',
  tag_id: null,
  points: 2,
  key: { answer, tolerance: null, why: null, rules: { ...RULES, ...rules }, ...more },
});
const mark = (q, answer, given_points) =>
  quizSuggestions(
    [q],
    null,
    [
      {
        attempt_id: 'a1',
        try: 1,
        sent_at: '2026-12-05T10:00:00Z',
        answers: answer === undefined ? [] : [{ question_id: q.id, answer, given_points: given_points ?? null }],
      },
    ],
    { tries: 1, counts: 'best', scoring: 'points', tagIds: [] },
  ).marked.questions[q.id];

describe('calc.js marks a Short Answer', () => {
  it('right when spelled as an accepted answer, as the Spelling switches read it', () => {
    const q = short(['carbon dioxide', 'CO2']);
    expect(mark(q, 'carbon dioxide')).toEqual({ earned: 2, result: 'right' });
    expect(mark(q, '  Carbon   Dioxide ')).toEqual({ earned: 2, result: 'right' });
    expect(mark(q, 'co2')).toEqual({ earned: 2, result: 'right' });
    const exact = short(['Montréal'], { ignore_caps: false, ignore_spaces: false });
    expect(mark(exact, 'Montréal').result).toBe('right');
    expect(mark(exact, 'montréal').result).toBe('waiting');
    expect(mark(exact, 'Montréal ').result).toBe('waiting');
    expect(mark(exact, 'Montreal').result).toBe('waiting');
    // Accents count unless Ignore Accents is on; a decomposed é is the same letter either way.
    expect(mark(exact, 'Montréal').result).toBe('right');
    expect(mark(short(['Montréal'], { ignore_accents: true }), 'montreal').result).toBe('right');
  });

  it('one the key does not take is To Assess, or Wrong when Other Answers says so', () => {
    expect(mark(short(['chlorophyll']), 'chlorophyl')).toEqual({ earned: 0, result: 'waiting' });
    expect(mark(short(['chlorophyll'], { others: 'wrong' }), 'chlorophyl')).toEqual({ earned: 0, result: 'wrong' });
    expect(mark(short(['chlorophyll']), undefined)).toEqual({ earned: 0, result: 'wrong' });
  });

  it('points given by hand count as a Text answer’s do, and a Count As Right answer by its Spelling', () => {
    const q = short(['chlorophyll']);
    expect(mark(q, 'chlorophyl', 1)).toEqual({ earned: 1, result: 'partly' });
    expect(mark(q, 'chlorophyl', 0)).toEqual({ earned: 0, result: 'wrong' });
    expect(mark(q, 'chlorophyll', 0)).toEqual({ earned: 0, result: 'wrong' });
    const counted = short(['chlorophyll'], { others: 'wrong' }, { accepted: ['chlorophyl'] });
    expect(mark(counted, 'Chlorophyl ').result).toBe('right');
  });

  it('Test an Answer asks the same marking', () => {
    const key = { answer: ['chlorophyll'], rules: RULES };
    expect(quizShortResult(key, 'CHLOROPHYLL')).toBe('right');
    expect(quizShortResult(key, 'chloroplast')).toBe('waiting');
    expect(quizShortResult({ ...key, rules: { ...RULES, others: 'wrong' } }, 'chloroplast')).toBe('wrong');
  });
});

describe('the key, as save_quiz checks it', () => {
  const quiz = q => ({
    updated_at: null,
    shuffle_questions: false,
    shuffle_choices: false,
    tries: 1,
    counts: 'best',
    shows: 'answers',
    add_total: false,
    after_due: 'keep',
    accept_until: null,
    questions: [{ kind: 'short', prompt: 'The green pigment?', multiple: false, points: 1, tag_id: null, ...q }],
  });
  const problem = key => QuizData.problem(quiz({ key: { tolerance: null, why: null, ...key } }), []);

  it('takes 1 to 20 accepted answers, each written once, and the four rules', () => {
    expect(problem({ answer: ['chlorophyll', 'Chlorophyll'], rules: RULES })).toBeNull();
    const twenty = Array.from({ length: 20 }, (_, i) => 'a' + i);
    expect(problem({ answer: twenty, rules: RULES })).toBeNull();
    expect(problem({ answer: ['é'.repeat(200)], rules: RULES })).toBeNull();
  });

  it('refuses each wrong shape, naming the field', () => {
    const detail = key => (problem(key) || {}).detail;
    const twentyOne = Array.from({ length: 21 }, (_, i) => 'a' + i);
    for (const answer of [[], ['x', 'x'], [' x'], [''], [3], 'x', twentyOne, ['é'.repeat(201)]]) {
      expect(detail({ answer, rules: RULES })).toBe('Question 1: answer');
    }
    for (const rules of [
      null,
      { ...RULES, others: 'right' },
      { ...RULES, ignore_caps: 1 },
      { ...RULES, extra: true },
    ]) {
      expect(detail({ answer: ['x'], rules })).toBe('Question 1: rules');
    }
    const choice = quiz({
      kind: 'choice',
      choices: [
        { id: '11111111-1111-4111-8111-111111111111', text: 'A' },
        { id: '22222222-2222-4222-8222-222222222222', text: 'B' },
      ],
      key: { answer: ['11111111-1111-4111-8111-111111111111'], tolerance: null, why: null, rules: RULES },
    });
    expect(QuizData.problem(choice, []).detail).toBe('Question 1: rules');
  });

  // Trimmed as set_quiz_accepted trims it (fv_private.quiz_answer_of), no-break spaces too (migration 2026120702).
  it('Count As Right takes the answer as the student wrote it, trimmed as the server trims it', () => {
    expect(_qoAcceptedForm({ kind: 'short' }, 'Chlorophyl ')).toBe('Chlorophyl');
    expect(_qoAcceptedForm({ kind: 'short' }, '\u00a0Chloro phyl\u202f')).toBe('Chloro phyl');
    expect(_qoAcceptedForm({ kind: 'short' }, '')).toBeNull();
    expect(_qoAcceptedForm({ kind: 'short' }, ' \u00a0 ')).toBeNull();
    expect(_qoAcceptedForm({ kind: 'short' }, ['x'])).toBeNull();
    expect(_qoAcceptedForm({ kind: 'short' }, 'é'.repeat(201))).toBeNull();
  });
});

describe('a returned Short Answer, as the edge function sends it', () => {
  const returned = shows =>
    resultReply({
      returned: true,
      shows,
      total: { earned: 1, possible: 1 },
      questions: [
        {
          id: '91919191-0000-4000-8000-000000000001',
          number: 1,
          kind: 'short',
          prompt: 'The green pigment?',
          points: 1,
          multiple: false,
          choices: null,
          your_answer: 'chlorophyl',
          result: 'right',
          note: null,
          answer: ['chlorophyll', 'Chlorophyll'],
          why: null,
          accepted: ['chlorophyl', ['not', 'one'], 3],
          rules: RULES,
        },
      ],
    }).questions[0];

  it('carries the accepted answers and those counted right, and never the rules', () => {
    const one = returned('answers');
    expect(one).toMatchObject({ kind: 'short', your_answer: 'chlorophyl', answer: ['chlorophyll', 'Chlorophyll'] });
    expect(one.accepted).toEqual(['chlorophyl']);
    expect(JSON.stringify(returned('answers'))).not.toContain('ignore_caps');
    expect(returned('right').answer).toBeUndefined();
  });
});

describe('a returned Short Answer on the student’s page', () => {
  runInThisContext(readFileSync('s/quiz-model.js', 'utf8') + '\nglobalThis.StudentQuizModel = StudentQuizModel;');
  const M = globalThis.StudentQuizModel;
  const q = {
    id: 'q1',
    number: 1,
    kind: 'short',
    prompt: 'The green pigment?',
    points: 1,
    multiple: false,
    choices: null,
  };

  it('reads its right answers and the ones counted right', () => {
    const res = M.resultFrom({
      ok: true,
      returned: true,
      shows: 'answers',
      total: { earned: 0, possible: 1 },
      questions: [
        {
          ...q,
          your_answer: 'chlorofil',
          result: 'wrong',
          note: null,
          answer: ['chlorophyll', 'CHL'],
          accepted: ['chlorophyl'],
        },
      ],
    });
    const one = res.questions[0];
    expect(M.describe(one, one.yours)).toBe('chlorofil');
    expect(M.describe(one, one.answer)).toBe('chlorophyll; CHL');
    expect(one.accepted.map(a => M.describe(one, a))).toEqual(['chlorophyl']);
  });
});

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
    runInThisContext(readFileSync('teacher/quiz-card-grade.js', 'utf-8'), { filename: 'teacher/quiz-card-grade.js' });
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
