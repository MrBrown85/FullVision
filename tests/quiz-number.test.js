/**
 * Number With a Unit (Quiz Answers Board, Stage 4, slice T5; docs/decisions/2026-12-05-quiz-type-storage.md, 6): a
 * number typed as text read the same way on both sides (shared/quiz-number.js), the body and rules as save_quiz checks
 * them (shared/data-quiz-kinds.js), Count As Right's form, how the student's page reads, draws and keeps it (the unit
 * beside the box, the "= 2.25" read-back, the keyboard), and Demo Mode's sample quizzes with their rows, the points
 * given by hand To Assess, and Class Results. The marking: tests/quiz-overrides-golden.test.js. The edge function:
 * tests/student-submit-quiz-routes.test.js. The Quiz Creator: tests/quiz-creator.test.js.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

const BODY = { unit: 'cups', fractions: true };
const read = (t, b = BODY) => quizNumberRead(t, b);

describe('a number typed as text', () => {
  it('reads a decimal point or comma, a fraction and a mixed number, with the unit after it', () => {
    expect(read('2.25 cups')).toEqual({ value: 2.25, unit: 'cups', fraction: false });
    expect(read('2,25 cups')).toEqual({ value: 2.25, unit: 'cups', fraction: false });
    expect(read('9/4cups')).toEqual({ value: 2.25, unit: 'cups', fraction: true });
    expect(read(' 2 1/4  Cups ')).toEqual({ value: 2.25, unit: 'Cups', fraction: true });
    expect(read('-2 1/4')).toEqual({ value: -2.25, unit: '', fraction: true });
    expect(read('.5')).toEqual({ value: 0.5, unit: '', fraction: false });
    expect(read('12.')).toEqual({ value: 12, unit: '', fraction: false });
    expect(read('-0')).toEqual({ value: 0, unit: '', fraction: false });
  });

  it('is not a number when the question does not take it', () => {
    for (const t of ['', 'cups', 'two cups', '2.2.5', '9/0', '2/', '1/2/3', '2 1/4/2', String(2e12)])
      expect(read(t), t).toBeNull();
    // Without Fractions a fraction is not one; without a unit, words after the number are not.
    expect(read('9/4', { unit: 'cups' })).toBeNull();
    expect(read('2.25 cups', { fractions: true })).toBeNull();
    expect(read('2.25', { fractions: true })).toEqual({ value: 2.25, unit: '', fraction: false });
    expect(read('1e3', { fractions: true })).toBeNull();
    expect(read('1'.repeat(101))).toBeNull();
  });

  it('with the unit hidden (Unit Required), any unit typed after the number is read', () => {
    expect(read('2.25 cups', { unit_hidden: true })).toEqual({ value: 2.25, unit: 'cups', fraction: false });
    expect(read('9/4 cm', { unit_hidden: true, fractions: true })).toEqual({ value: 2.25, unit: 'cm', fraction: true });
    expect(read('9/4 cm', { unit_hidden: true })).toBeNull();
  });

  it('the body a student is sent: with Unit Required no unit, and unit_hidden; every other body as it is', () => {
    const q = (body, rules) => ({ kind: 'number', body, key: { answer: 2.25, rules } });
    const required = { unit_required: true, missing_unit: 'assess' };
    expect(quizStudentBody(q({ unit: 'cups', fractions: true }, required))).toEqual({
      fractions: true,
      unit_hidden: true,
    });
    expect(quizStudentBody(q({ unit: 'cups' }, required))).toEqual({ unit_hidden: true });
    expect(quizStudentBody(q({ unit: 'cups' }, { unit_required: false, missing_unit: 'wrong' }))).toEqual({
      unit: 'cups',
    });
    expect(quizStudentBody(q({ unit: 'cups' }))).toEqual({ unit: 'cups' });
    expect(quizStudentBody(q({ fractions: true }, required))).toEqual({ fractions: true });
    expect(quizStudentBody(q(null, required))).toBeNull();
    const blanks = { kind: 'blanks', body: { parts: [], unit: 'x' }, key: { rules: required } };
    expect(quizStudentBody(blanks)).toBe(blanks.body);
  });

  it('a unit is compared with capitals, spaces and a closing full stop ignored', () => {
    expect(quizNumberUnit('Cups.')).toBe('cups');
    expect(quizNumberUnit('m / s')).toBe('m/s');
    expect(quizNumberUnit('mL')).not.toBe(quizNumberUnit('L'));
  });

  it('reads back "= 2.25" for a fraction, "Not a Number" for what is not one, nothing for a plain number', () => {
    expect(quizNumberReadBack('2 1/4', BODY)).toBe('= 2.25');
    // To two decimal places, as the board draws it.
    expect(quizNumberReadBack('1/3 cups', BODY)).toBe('= 0.33');
    expect(quizNumberReadBack('2/3', BODY)).toBe('= 0.67');
    expect(quizNumberReadBack('1/8', BODY)).toBe('= 0.13');
    expect(quizNumberReadBack('4/2', BODY)).toBe('= 2');
    expect(quizNumberReadBack('2.25', BODY)).toBe('');
    expect(quizNumberReadBack('  ', BODY)).toBe('');
    expect(quizNumberReadBack('two', BODY)).toBe('Not a Number');
    expect(quizNumberReadBack('9/4', { unit: 'cups' })).toBe('Not a Number');
  });

  it('a number’s fractions over 2 to 16, as Fractions Accepted takes them', () => {
    expect(quizNumberFractions(2.25)).toEqual({ improper: '9/4', mixed: '2 1/4' });
    expect(quizNumberFractions(0.5)).toEqual({ improper: '1/2', mixed: null });
    expect(quizNumberFractions(-1.5)).toEqual({ improper: '-3/2', mixed: '-1 1/2' });
    expect(quizNumberFractions(3)).toBeNull();
    expect(quizNumberFractions(0.123)).toBeNull();
  });

  it('as words: the text as typed, or the key’s number with its unit', () => {
    const q = { kind: 'number', body: { unit: 'cups' } };
    expect(quizNumberWords(q, '2 1/4')).toBe('2 1/4');
    expect(quizNumberWords(q, 2.25)).toBe('2.25 cups');
    expect(quizNumberWords({ kind: 'number' }, 12.5)).toBe('12.5');
    expect(QuizResults.parts.rightText({ ...q, key: { answer: 2.25, tolerance: 0.1 } })).toBe(
      '2.25 cups, give or take 0.1',
    );
  });
});

describe('the body and rules, as save_quiz checks them', () => {
  const quiz = x => ({
    updated_at: null,
    shuffle_questions: false,
    shuffle_choices: false,
    tries: 1,
    counts: 'best',
    shows: 'answers',
    add_total: false,
    after_due: 'keep',
    accept_until: null,
    questions: [
      {
        kind: 'number',
        prompt: 'How much flour do 3 batches use?',
        multiple: false,
        points: 1,
        tag_id: null,
        body: BODY,
        key: { answer: 2.25, tolerance: null, why: null, rules: { unit_required: true, missing_unit: 'assess' } },
        ...x,
      },
    ],
  });
  const detail = x => (QuizData.problem(quiz(x), []) || {}).detail || null;
  const key = rules => ({ answer: 2.25, tolerance: null, why: null, rules });

  it('takes a unit of 1 to 20 characters, Fractions as true, either or both; rules only with a unit', () => {
    expect(detail({})).toBeNull();
    expect(detail({ body: { unit: 'cups' } })).toBeNull();
    expect(detail({ body: { fractions: true }, key: key(undefined) })).toBeNull();
    expect(detail({ body: { unit: 'x'.repeat(20) } })).toBeNull();
    expect(detail({ body: undefined, key: key(undefined) })).toBeNull();
    expect(detail({ key: key({ unit_required: false, missing_unit: 'wrong' }) })).toBeNull();
  });

  it('refuses each wrong shape, naming the field', () => {
    const bodies = [{}, { unit: '' }, { unit: ' cups' }, { unit: 'x'.repeat(21) }, { fractions: false }, { more: 1 }];
    for (const body of bodies) expect(detail({ body }), JSON.stringify(body)).toBe('Question 1: body');
    const rules = [{}, { unit_required: 'yes', missing_unit: 'wrong' }, { unit_required: true, missing_unit: 'zero' }];
    for (const r of rules) expect(detail({ key: key(r) }), JSON.stringify(r)).toBe('Question 1: rules');
    expect(detail({ body: { fractions: true } })).toBe('Question 1: rules');
  });

  it('Count As Right takes a number, or one typed as text on a question with a body, trimmed', () => {
    const q = { kind: 'number', body: BODY };
    expect(_qoAcceptedForm(q, ' 2 1/4 cup ')).toBe('2 1/4 cup');
    expect(_qoAcceptedForm(q, 2.5)).toBe(2.5);
    expect(_qoAcceptedForm(q, 'two')).toBeNull();
    expect(_qoAcceptedForm({ kind: 'number' }, '2.25')).toBeNull();
  });
});

describe('a Number With a Unit on the student’s page', () => {
  for (const [file, name] of [
    ['s/quiz-model.js', 'StudentQuizModel'],
    ['s/question-kinds.js', 'StudentQuestionKinds'],
    ['s/quiz-view.js', 'StudentQuizView'],
  ])
    runInThisContext(readFileSync(file, 'utf8') + `\nglobalThis.${name} = ${name};`);
  const M = globalThis.StudentQuizModel;
  const raw = { id: 'q1', number: 1, kind: 'number', prompt: 'How much flour?', points: 1, multiple: false };
  const reply = (body, answers) => M.fromReply({ ok: true, questions: [{ ...raw, body }], answers: answers || {} });
  const draw = q => parseHTML(`<div id="app"><div data-qbox="q1">${StudentQuestionKinds.quizBody(q)}</div></div>`);

  it('reads its body; keeps the text as typed only when it reads as a number; a plain one keeps a number', () => {
    const m = reply(BODY, { q1: '2 1/4 cups' });
    expect(m.questions[0].body).toEqual(BODY);
    expect(m.answers.q1).toBe('2 1/4 cups');
    expect(reply(BODY, { q1: 'two cups' }).answers).toEqual({});
    expect(reply({ unit: ' cups ', fractions: 'yes', more: 1 }).questions[0].body).toEqual({ unit: 'cups' });
    const plain = reply(undefined, { q1: 12.5 });
    expect(plain.questions[0].body).toBeNull();
    expect(plain.answers.q1).toBe(12.5);
    expect(reply(null, { q1: '12.5' }).answers).toEqual({});
  });

  it('draws the box with the unit beside it, named by the prompt; Fractions opens the full keyboard', () => {
    const q = reply(BODY).questions[0];
    const { document } = draw(q);
    const box = document.querySelector('input[data-kind="number"]');
    expect(document.querySelector('label[for="q-q1"]').textContent).toBe('How much flour?');
    expect(box.getAttribute('inputmode')).toBe('text');
    expect(box.getAttribute('maxlength')).toBe('100');
    expect(box.getAttribute('aria-describedby')).toBe('q-q1-u');
    expect(document.getElementById('q-q1-u').textContent).toBe('cups');
    expect(document.getElementById('q-q1-hint').getAttribute('role')).toBe('status');
    // Every body opens the full keyboard with no capitals or corrections: a unit shown may be typed, one hidden
    // must be (an iPhone's decimal pad has no letters), and a fraction needs "/". With no body, as it always was.
    for (const body of [
      BODY,
      { unit: 'cm' },
      { unit_hidden: true },
      { unit_hidden: true, fractions: true },
      { fractions: true },
    ]) {
      const box = draw(reply(body).questions[0]).document.querySelector('input');
      expect(box.getAttribute('inputmode'), JSON.stringify(body)).toBe('text');
      expect(box.getAttribute('autocapitalize'), JSON.stringify(body)).toBe('off');
      expect(box.getAttribute('autocorrect'), JSON.stringify(body)).toBe('off');
    }
    const plain = draw(reply(undefined).questions[0]).document;
    expect(plain.querySelector('.sp-quiz-unit, .sp-quiz-read')).toBeNull();
    expect(plain.querySelector('input').getAttribute('maxlength')).toBe('24');
  });

  it('typed: the text is kept, and the read-back says "= 2.25" or "Not a Number" in amber', () => {
    const m = reply(BODY);
    const { document } = draw(m.questions[0]);
    const box = document.querySelector('input');
    const line = document.getElementById('q-q1-hint');
    box.value = ' 2 1/4 ';
    expect(StudentQuizView.typed(m, box)).toMatchObject({ value: '2 1/4', hint: '= 2.25' });
    expect(line.classList.contains('is-warn')).toBe(false);
    box.value = 'two';
    expect(StudentQuizView.typed(m, box)).toMatchObject({ value: null, hint: 'Not a Number' });
    expect(line.classList.contains('is-warn')).toBe(true);
    box.value = '2,25 cups';
    expect(StudentQuizView.typed(m, box)).toMatchObject({ value: '2,25 cups', hint: '' });
    expect(line.classList.contains('is-warn')).toBe(false);
  });

  it('Unit Required (2026120805): no unit beside the box, the full keyboard, and the unit typed is kept', () => {
    const m = reply({ unit_hidden: true }, { q1: '2.25 cups' });
    expect(m.questions[0].body).toEqual({ unit_hidden: true });
    expect(m.answers.q1).toBe('2.25 cups');
    const { document } = draw(m.questions[0]);
    const box = document.querySelector('input');
    expect(document.querySelector('.sp-quiz-unit')).toBeNull();
    expect(box.hasAttribute('aria-describedby')).toBe(false);
    expect(box.getAttribute('inputmode')).toBe('text');
    box.value = '2 cm';
    expect(StudentQuizView.typed(m, box)).toMatchObject({ value: '2 cm', hint: '' });
    // A unit beside a hidden one is never drawn; Fractions stays.
    expect(reply({ unit_hidden: true, unit: 'cups', fractions: true }).questions[0].body).toEqual({
      unit_hidden: true,
      fractions: true,
    });
  });

  it('drawn again from an answer: the text as typed and its read-back', () => {
    const q = reply(BODY).questions[0];
    const { document } = parseHTML(`<div>${StudentQuestionKinds.quizBody(q, '9/4 cups')}</div>`);
    expect(document.querySelector('input').getAttribute('value')).toBe('9/4 cups');
    expect(document.getElementById('q-q1-hint').textContent).toBe('= 2.25');
  });

  it('a returned one: your answer as typed, the right one with its unit, and one counted right', () => {
    const res = M.resultFrom({
      ok: true,
      returned: true,
      shows: 'answers',
      questions: [
        {
          ...raw,
          body: { unit: 'cups' },
          your_answer: '2.25',
          result: 'waiting',
          note: null,
          answer: 2.25,
          accepted: ['2.25 cup', 2.5, ['x']],
        },
      ],
    });
    const one = res.questions[0];
    expect(M.describe(one, one.yours)).toBe('2.25');
    expect(M.describe(one, one.answer)).toBe('2.25 cups');
    expect(one.accepted.map(a => M.describe(one, a))).toEqual(['2.25 cup', '2.5 cups']);
  });

  it('the sample is a mixed number with its unit, right', () => {
    const { question, key, answer } = StudentQuizNumber.SAMPLE;
    const marked = quizSuggestions(
      [{ ...question, tag_id: null, key: { ...key, rules: { unit_required: true, missing_unit: 'assess' } } }],
      null,
      [{ attempt_id: 't', try: 1, sent_at: 'x', reviews: [], answers: [{ question_id: 'dq10', answer }] }],
      { scoreMode: 'points', tries: 1, counts: 'best' },
    ).marked.questions.dq10;
    expect(marked).toEqual({ earned: 1, result: 'right' });
  });
});

describe('Demo Mode’s sample quiz with Numbers With a Unit', () => {
  const AID = 'sci8-quiz-measuring';
  let realOn;
  let wasDemo;
  let stubDocument;
  beforeAll(() => {
    // A real document, and the card loaded again so its listeners are on it.
    stubDocument = globalThis.document;
    globalThis.document = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
    globalThis.CSS = { escape: s => String(s) };
    runInThisContext(appSource('teacher/quiz-card-grade.js'), { filename: 'teacher/quiz-card-grade.js' });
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
  const results = () => {
    const m = QuizResults.model('sci8', AID);
    const ids = QuizData.get('sci8', AID).questions.map(x => x.id);
    return first => {
      const s = m.students.find(x => x.first === first).sug.counted.questions;
      return ids.slice(0, 2).map(id => s[id].result);
    };
  };

  it('is made with the switch on; the unit and Fractions as written, two answers To Assess', () => {
    const quiz = QuizData.get('sci8', AID);
    expect(quiz.questions.map(x => x.kind)).toEqual(['number', 'number', 'choice']);
    expect(quiz.questions.map(x => quizKeyProblem(x))).toEqual([null, null, null]);
    expect(quiz.questions[0].body).toEqual({ unit: 'cm', fractions: true });
    const got = results();
    expect(got('Cece')).toEqual(['right', 'right']);
    expect(got('Noor')).toEqual(['right', 'right']); // 9/4 cm, and 2,7 with a decimal comma
    expect(got('Sam')).toEqual(['waiting', 'right']); // 2 1/4 with no unit; 2.75 is within 0.05
    expect(got('Liam')).toEqual(['right', 'wrong']);
    expect(got('Mateo')).toEqual(['wrong', 'wrong']);
    expect(got('Priya')).toEqual(['waiting', 'right']); // 2.25 mm, another unit
  });

  it('By Question folds answers by what they read as; a waiting row’s points go by hand, as By Student gives them', async () => {
    const m = QuizResults.model('sci8', AID);
    const q = m.questions[0];
    const rows = QuizCardGroups.layout(m, q).rows;
    const right = rows.find(r => r.right);
    expect(right.who.map(x => x.s.first).sort()).toEqual(['Cece', 'Liam', 'Noor']);
    expect(QuizCardGroups.keyOf(q, { answer: '9/4 CM' })).toBe(QuizCardGroups.keyOf(q, { answer: '2.25 cm' }));
    expect(QuizCardGroups.keyOf(q, { answer: '2.25' })).not.toBe(QuizCardGroups.keyOf(q, { answer: '2.25 cm' }));
    expect(QuizCardGroups.formOf(q, { answer: '2 1/4' })).toBe('2 1/4');
    // Sam's 2 1/4 with no unit: given 1 point, by hand, and the row no longer waits.
    const sam = rows.flatMap(r => (r.other ? r.others : [r])).find(r => r.who.some(x => x.s.first === 'Sam'));
    expect(sam.who.map(x => x.s.first)).toEqual(['Sam']);
    await QuizCardOverride.points(m, q, sam.who, 1);
    const after = QuizResults.model('sci8', AID);
    const s = after.students.find(x => x.first === 'Sam');
    expect(s.sug.counted.questions[q.id]).toEqual({ earned: 1, result: 'right' });
    const kept = QuizTries.get('sci8', AID).students.find(x => x.enrollment_id === s.sid).tries[0].answers;
    expect(kept.find(a => a.question_id === q.id).given_points).toBe(1);
    // The box emptied takes the points away again.
    const now = QuizCardGroups.layout(after, q).rows.flatMap(r => (r.other ? r.others : [r]));
    await QuizCardOverride.points(after, q, now.find(r => r.who.some(x => x.s.first === 'Sam')).who, null);
    const again = QuizResults.model('sci8', AID).students.find(x => x.first === 'Sam');
    expect(again.sug.counted.questions[q.id].result).toBe('waiting');
  });

  it('By Student: a waiting one has its points box; one the key marked has Change Points', () => {
    const sid = QuizResults.model('sci8', AID).students.find(x => x.first === 'Priya').sid;
    const piece = getAssessments('sci8').find(a => a.id === AID);
    QuizCardGrade.state(AID) || QuizCardGrade.bodyHtml('sci8', piece);
    QuizCardGrade.state(AID).view = 'student';
    document.body.innerHTML = QuizCardGrade.bodyHtml(
      'sci8',
      getAssessments('sci8').find(a => a.id === AID),
    );
    document.querySelector('[data-qg="student"][data-sid="' + sid + '"]').click();
    const [cups, grew] = QuizData.get('sci8', AID).questions.map(x => x.id);
    expect(document.querySelector('.quiz-grade-pts-box[data-q="' + cups + '"]')).not.toBeNull();
    expect(document.querySelector('.quiz-grade-pts-box[data-q="' + grew + '"]')).toBeNull();
    expect(document.querySelector('[data-q="' + cups + '"][data-qq="edit"]')).toBeNull();
    expect(document.querySelector('[data-q="' + grew + '"][data-qq="edit"]')).not.toBeNull();
    expect(document.body.textContent).toContain('2.25 mm');
    expect(document.body.textContent).toContain('2.25 cm');
  });

  it('Class Results counts each and names the wrong answer given most', () => {
    const rows = ClassResultsQuiz.stats(QuizResults.model('sci8', AID));
    expect(rows.slice(0, 2).map(r => [r.right, r.partly, r.wrong, r.waiting])).toEqual([
      [3, 0, 1, 2],
      [4, 0, 2, 0],
    ]);
    expect(rows[1].top).toEqual({ text: '3 cm', count: 1 });
  });
});
