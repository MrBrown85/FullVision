/**
 * The Quiz card on the assessment form (teacher/quiz-builder.js, slice Q2b
 * of docs/plans/quizzes-plan.md; board "Quizzes Artboard", Board 1).
 *
 * With the switch on: They Answer a Quiz on the Student Work card, the card's
 *    model (each kind, the key, points, a competency, validation), the
 *    round trip through save and reopen, Points kept equal to the quiz's
 *    total, Students Send kept at Nothing, the scoring a new quiz starts on,
 *    and that Duplicate does not carry a quiz.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  U,
  seedClass,
  clearClass,
  click,
  fire,
  key,
  tick,
  openAssignments,
  closePages,
} from './helpers/pin-save-paths.js';

const CID = U(1);
const AVA = U(11);
const T1 = U(41);
const T2 = U(42);
const ESSAY = U(31);
const POINTS = U(32);

function seedWith(config, extra) {
  return () => {
    seedClass(CID, {
      students: [{ id: AVA, firstName: 'Ava', lastName: 'Adams' }],
      learningMaps: {
        subjects: [],
        sections: [
          { id: U(51), name: 'Question', tags: [{ id: T1, label: 'Questioning', code: 'QP1', text: 'Ask questions' }] },
          {
            id: U(52),
            name: 'Patterns',
            tags: [{ id: T2, label: 'Data Patterns', code: 'PA4', text: 'Find patterns' }],
          },
        ],
        _customized: true,
        _version: 1,
        _flatVersion: 2,
      },
      assessments: [
        { id: ESSAY, title: 'Essay', tagIds: [T1], date: '2026-10-10', type: 'summative' },
        { id: POINTS, title: 'Points Check', scoreMode: 'points', maxPoints: 10, tagIds: [T1], date: '2026-10-11' },
      ],
      courseConfigs: config || {},
      ...(extra || {}),
    });
    // The page's mount clears localStorage: the switch is set after it.
    if (SWITCH_ON) localStorage.setItem('fv-build-quizzes', '1');
    // Today's Quiz card, which a device can still choose (the redrawn one is tests/quiz-creator.test.js's).
    localStorage.setItem('fv-build-quizCreator2', '0');
  };
}
let SWITCH_ON = false;

const settled = () => new Promise(r => setTimeout(r, 10));
// A week after a day, as the Student Work card's Until starts.
const _weekAfterForTest = day => new Date(Date.parse(day + 'T12:00:00Z') + 7 * 86400000).toISOString().slice(0, 10);
const form = () => document.getElementById('new-assess-form');

async function openNew(seed) {
  openAssignments(seed, CID);
  await settled();
  click(document.querySelector('[data-action="showNewForm"]'));
  await settled();
}
describe('with the quizzes switch on, in Demo Mode', () => {
  let wasDemo;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T18:00:00.000Z'));
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => true;
    localStorage.clear();
    localStorage.setItem('fv-build-quizzes', '1');
    SWITCH_ON = true;
  });
  afterEach(() => {
    closePages();
    clearClass(CID);
    vi.useRealTimers();
    window.isDemoMode = wasDemo;
    localStorage.clear();
    SWITCH_ON = false;
  });

  const page = { student_page_enabled: true, return_grades: 'on_return' };
  const mount = () => document.getElementById('quiz-mount');
  /* New Quiz's choice on the open form, as QuizBuilder.startNew makes it (teacher/page-assignments.js, newQuiz): the
     quiz answer left the Student Work card (docs/plans/student-work-card-plan.md, call 3). */
  const pickQuiz = () => {
    if (document.querySelector('.af-card-work')) AssignFormWork._setFormWork('students_send', 'quiz');
    else QuizBuilder.takeAnswer('quiz', null, () => {});
  };
  const model = () => QuizBuilder._model();
  const q = i => model().qs[i];
  const edit = k => mount().querySelector('.quiz-edit[data-k="' + k + '"]');
  const type = (el, text) => {
    el.value = text;
    fire(el, 'input');
  };
  // linkedom's <select> has no value setter: the option is marked instead.
  const pick = (sel, value) => {
    sel.querySelectorAll('option').forEach(o => {
      if (o.getAttribute('value') === value) o.setAttribute('selected', '');
      else o.removeAttribute('selected');
    });
    fire(sel, 'change');
  };
  const choose = el => {
    el.checked = true;
    fire(el, 'change');
  };

  // The saved piece's form again, on the same page (a new page would clear Demo Mode's store).
  async function reopen(aid) {
    click(document.querySelector('[data-action="editAssess"][data-aid="' + aid + '"]'));
    await settled();
  }

  async function newQuiz(seed) {
    await openNew(seed || seedWith(page));
    const title = form().querySelector('#af-title');
    title.value = 'Food Webs Check';
    fire(title, 'input');
    tick(form().querySelector('.af-tag-cb[value="' + T1 + '"]'), true);
    tick(form().querySelector('.af-tag-cb[value="' + T2 + '"]'), true);
    await settled();
    pickQuiz();
    await settled();
  }

  /* Writes one question of every kind through the card, as a teacher does. */
  function writeQuiz() {
    // 1: Choice, the question They Answer a Quiz started with.
    let e = edit(q(0).k);
    type(e.querySelector('.quiz-prompt'), 'Which is a producer?');
    const texts = () => edit(q(0).k).querySelectorAll('.quiz-choice-text');
    type(texts()[0], 'Grass');
    key(texts()[0], 'Enter');
    type(texts()[1], 'Hawk');
    type(texts()[2], 'Fox');
    choose(edit(q(0).k).querySelectorAll('.quiz-key')[0]);
    // 2: True or False.
    click(mount().querySelector('[data-quiz-act="add"]'));
    e = edit(q(1).k);
    pick(e.querySelector('.rb-kind'), 'true_false');
    type(edit(q(1).k).querySelector('.quiz-prompt'), 'A hawk is a producer.');
    choose(edit(q(1).k).querySelector('[data-quiz-tf="False"]'));
    // 3: Number, within 0.1.
    click(mount().querySelector('[data-quiz-act="add"]'));
    e = edit(q(2).k);
    pick(e.querySelector('.rb-kind'), 'number');
    e = edit(q(2).k);
    type(e.querySelector('.quiz-prompt'), 'Average height at week 4, in cm?');
    type(e.querySelector('[data-quiz-f="answer"]'), '12.5');
    type(e.querySelector('[data-quiz-f="within"]'), '0.1');
    type(e.querySelector('[data-quiz-f="points"]'), '2');
    const tag = e.querySelector('[data-quiz-f="tag"]');
    pick(tag, '');
    // 4: Text.
    click(mount().querySelector('[data-quiz-act="add"]'));
    e = edit(q(3).k);
    pick(e.querySelector('.rb-kind'), 'text');
    type(edit(q(3).k).querySelector('.quiz-prompt'), 'What would you test next?');
  }

  it('with Send Work off: no Student Work card and no quiz answer; New Quiz makes the form a quiz', async () => {
    await openNew(seedWith(page));
    expect(form().querySelector('.af-card-work')).toBeNull();
    expect(mount().querySelector('.quiz-work')).toBeNull();
    expect(mount().querySelector('[data-quiz-act="answer"]')).toBeNull();
    expect(mount().querySelector('.quiz-card')).toBeNull();
    pickQuiz();
    await settled();
    expect(mount().querySelector('.quiz-card')).not.toBeNull();
    // Once a student has answered a question, Remove Quiz is not offered: the server keeps a started quiz.
    QuizBuilder._model().qs[0].answered = true;
    click(mount().querySelector('[data-quiz-act="preview"]'));
    click(mount().querySelector('[data-quiz-act="preview"]'));
    expect(mount().querySelector('.quiz-card')).not.toBeNull();
    expect(mount().querySelector('.quiz-remove')).toBeNull();
    QuizBuilder._model().qs[0].answered = false;
    click(mount().querySelector('[data-quiz-act="preview"]'));
    click(mount().querySelector('[data-quiz-act="preview"]'));
    // Before any answer, Remove Quiz on the card takes it off again.
    expect(mount().querySelector('.quiz-remove').textContent).toBe('Remove Quiz');
    click(mount().querySelector('.quiz-remove'));
    await settled();
    expect(mount().querySelector('.quiz-card')).toBeNull();
  });

  it('with Send Work on: no quiz answer on the card; a quiz hides the card and Students Send stays Nothing', async () => {
    await openNew(() => {
      seedWith(page)();
      setCourseSendWork(CID, { send_work: true });
    });
    const answers = () => Array.from(form().querySelectorAll('[data-field="students_send"]'));
    expect(answers().map(b => b.textContent)).toEqual(['No', 'Yes']);
    click(form().querySelector('[data-field="students_send"][data-value="yes"]'));
    pickQuiz();
    await settled();
    expect(mount().querySelector('.quiz-card')).not.toBeNull();
    // The Student Work card is out of view while the piece is a quiz.
    expect(form().querySelector('.af-card-work').hidden).toBe(true);
    expect(form().querySelectorAll('.af-card-work .af-sw-row').length).toBe(0);
    const title = form().querySelector('#af-title');
    title.value = 'Quick Check';
    fire(title, 'input');
    tick(form().querySelector('.af-tag-cb[value="' + T1 + '"]'), true);
    type(edit(q(0).k).querySelector('.quiz-prompt'), 'Which is a producer?');
    const texts = edit(q(0).k).querySelectorAll('.quiz-choice-text');
    type(texts[0], 'Grass');
    type(texts[1], 'Hawk');
    choose(edit(q(0).k).querySelectorAll('.quiz-key')[0]);
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    const made = getAssessments(CID).find(a => a.title === 'Quick Check');
    expect(made).toBeTruthy();
    expect(getAssessmentStudentWork(CID, made.id).students_send).toBe('nothing');
    expect(QuizData.get(CID, made.id).questions).toHaveLength(1);
  });

  it('a new quiz starts on Competencies in a Proficiency class', async () => {
    await newQuiz();
    expect(form().querySelector('#af-scoremode').value).toBe('competencies');
  });

  it('a new quiz starts on Points in a Letter class', async () => {
    await newQuiz(() => {
      seedWith(page)();
      COURSES[CID].gradingSystem = 'letter';
    });
    expect(form().querySelector('#af-scoremode').value).toBe('points');
  });

  it('Rubric: the card says why in a sentence, and the save stops', async () => {
    await newQuiz();
    writeQuiz();
    click(form().querySelector('.af-scoremode-btn[data-mode="proficiency"]'));
    await settled();
    expect(mount().querySelector('#quiz-why').textContent).toBe(
      'A quiz is scored by Competencies, Points or Complete/Incomplete. Choose one under Scoring, or another answer above.',
    );
    const n = getAssessments(CID).length;
    expect(QuizBuilder.formOk()).toBe(false);
    expect(getAssessments(CID)).toHaveLength(n);
  });

  // The card grades a Complete/Incomplete quiz (quiz board G3), so the Quiz card saves one (G8: the Growth Journal
  // sample could not be saved from its edit form).
  it('Complete/Incomplete: nothing stops the save, and the quiz is saved with the piece', async () => {
    await newQuiz();
    writeQuiz();
    click(form().querySelector('.af-scoremode-btn[data-mode="complete"]'));
    await settled();
    expect(mount().querySelector('#quiz-why')).toBeNull();
    expect(QuizBuilder.formOk()).toBe(true);
    const title = form().querySelector('#af-title');
    title.value = 'Journal Check';
    fire(title, 'input');
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    const made = getAssessments(CID).find(a => a.title === 'Journal Check');
    expect(made && made.scoreMode).toBe('complete');
    expect(QuizData.get(CID, made.id).questions.length).toBeGreaterThan(0);
  });

  it('each kind, its key, points and a competency go into the payload as the contract sets it', async () => {
    await newQuiz();
    writeQuiz();
    const p = QuizBuilder._payload();
    expect(p).toMatchObject({
      shuffle_questions: true,
      shuffle_choices: true,
      tries: 1,
      counts: 'best',
      shows: 'answers',
      add_total: false,
      // A new quiz closes on the due date (the board).
      after_due: 'stop',
      accept_until: null,
    });
    const [choice, tf, num, text] = p.questions;
    expect(choice).toMatchObject({ kind: 'choice', prompt: 'Which is a producer?', multiple: false, points: 1 });
    expect(choice.choices.map(c => c.text)).toEqual(['Grass', 'Hawk', 'Fox']);
    choice.choices.forEach(c => expect(c.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab]/));
    expect(choice.key).toEqual({ answer: [choice.choices[0].id], tolerance: null, why: null });
    // A new question starts on the competency with the fewest questions.
    expect([T1, T2]).toContain(choice.tag_id);
    expect(tf).toMatchObject({ kind: 'true_false', key: { answer: false, tolerance: null, why: null } });
    expect(num).toMatchObject({ kind: 'number', points: 2, tag_id: null, key: { answer: 12.5, tolerance: 0.1 } });
    expect(text).toMatchObject({ kind: 'text', key: { answer: null, tolerance: null, why: null } });
    expect(QuizData.problem(p, [T1, T2])).toBeNull();
  });

  it('Multiple Answers: every right answer, sorted as the server sorts, with no hint line', async () => {
    await newQuiz();
    writeQuiz();
    click(mount().querySelector('.quiz-row[data-k="' + q(0).k + '"]'));
    click(edit(q(0).k).querySelector('[data-quiz-act="multiple"]'));
    expect(edit(q(0).k).querySelector('.cm-hint')).toBeNull();
    const boxes = edit(q(0).k).querySelectorAll('.quiz-key');
    expect(boxes[0].type).toBe('checkbox');
    choose(boxes[1]);
    const c = QuizBuilder._payload().questions[0];
    expect(c.multiple).toBe(true);
    expect(c.key.answer).toEqual([c.choices[0].id, c.choices[1].id].sort());
  });

  it('validation: a Choice with no right answer, a Number with no answer, no words, points out of range', async () => {
    await newQuiz();
    const Q = {
      k: 'x',
      kind: 'choice',
      prompt: '',
      choices: [
        { id: 'a', text: 'A' },
        { id: 'b', text: '' },
      ],
      multiple: false,
      points: '1.5',
      answer: [],
      within: '',
      why: '',
    };
    expect(QuizBuilder._problems(Q)).toEqual([
      { field: 'prompt', text: 'Write the question.' },
      { field: 'choices', text: 'Write each choice, or remove the empty one.' },
      { field: 'answer', text: 'Choose the right answer.' },
      { field: 'points', text: 'Points are a whole number from 0 to 100.' },
    ]);
    const N = { ...Q, kind: 'number', prompt: 'How tall?', answer: '', points: '101' };
    expect(QuizBuilder._problems(N)).toEqual([
      { field: 'answer', text: 'Write the right answer.' },
      { field: 'points', text: 'Points are a whole number from 0 to 100.' },
    ]);
    expect(QuizBuilder._problems({ ...N, answer: 'twelve', points: '0' })).toEqual([
      { field: 'answer', text: 'The right answer is a number, like 12.5.' },
    ]);
    expect(QuizBuilder._problems({ ...N, answer: '-3.5', within: '-1', points: '100' })).toEqual([
      { field: 'within', text: 'Within is a number of 0 or more. Leave it blank for exactly.' },
    ]);
    expect(QuizBuilder._problems({ ...Q, kind: 'true_false', prompt: 'x', points: '2', answer: null })).toEqual([
      { field: 'answer', text: 'Choose True or False.' },
    ]);
  });

  it('a save with a Choice that has no right answer stops at it, says so beside it, and saves nothing', async () => {
    await newQuiz();
    type(edit(q(0).k).querySelector('.quiz-prompt'), 'Which is a producer?');
    const texts = edit(q(0).k).querySelectorAll('.quiz-choice-text');
    type(texts[0], 'Grass');
    type(texts[1], 'Hawk');
    const n = getAssessments(CID).length;
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    expect(getAssessments(CID)).toHaveLength(n);
    const e = edit(q(0).k);
    expect(e.querySelector('.quiz-err').textContent).toBe('Choose the right answer.');
    expect(e.querySelector('.quiz-key').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(e.querySelector('.quiz-key'));
    // No banner: the sentence is beside the choices, nowhere else.
    expect(document.querySelectorAll('.quiz-err')).toHaveLength(1);
  });

  it('the round trip: saved, closed and opened again, every field is as written', async () => {
    await newQuiz();
    writeQuiz();
    click(mount().querySelector('[data-quiz-act="set"][data-quiz-set="tries"][data-value="2"]'));
    click(mount().querySelector('[data-quiz-act="set"][data-quiz-set="counts"][data-value="latest"]'));
    click(mount().querySelector('[data-quiz-act="toggle"][data-quiz-set="shuffle_choices"]'));
    click(mount().querySelector('[data-quiz-act="toggle"][data-quiz-set="add_total"]'));
    choose(mount().querySelector('[data-quiz-sees="right"]'));
    const sent = QuizBuilder._payload();
    expect(sent.updated_at).toBeNull();
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    const made = getAssessments(CID).find(a => a.title === 'Food Webs Check');
    expect(made).toBeTruthy();
    await reopen(made.id);
    expect(QuizBuilder.picked()).toBe(true);
    expect(QuizBuilder.snapshot()).toBe('');
    const back = QuizBuilder._payload();
    back.questions.forEach(x => delete x.id);
    // The updated_at the save answered, exactly as it was answered.
    expect(typeof back.updated_at).toBe('string');
    expect(back.updated_at).toBe(QuizData.get(CID, made.id).quiz.updated_at);
    expect({ ...back, updated_at: null }).toEqual(sent);
    expect(back).toMatchObject({ tries: 2, counts: 'latest', shuffle_choices: false, add_total: true, shows: 'right' });
    expect(mount().querySelector('#quiz-head').textContent).toBe('Quiz · 4 Questions · 5 Points');
  });

  it('When It Closes: the Student Work card’s own question, and the line under it follows the choice', async () => {
    await newQuiz();
    writeQuiz();
    const settings = () => mount().querySelector('#quiz-settings');
    const due = form().querySelector('#af-due').value;
    expect(due).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const row = settings().querySelector('[data-work-row="quiz_after_due"]');
    expect(row.querySelector('.af-work-q').textContent).toBe('Can Students Send After ' + formatShortDate(due) + '?');
    const choices = Array.from(row.querySelectorAll('[data-action="quizAfterDue"]'));
    // A quiz answer has no late mark: its first answer is Yes.
    expect(choices.map(b => b.textContent)).toEqual(['Yes', 'Until ' + formatShortDate(_weekAfterForTest(due)), 'No']);
    expect(row.querySelector('[aria-checked="true"]').dataset.value).toBe('stop');
    const line = () => settings().querySelector('#quiz-closes').textContent;
    expect(line()).toBe('It closes on the due date unless you keep it open.');
    click(settings().querySelector('[data-action="quizAfterDue"][data-value="keep"]'));
    expect(line()).toBe('It stays open after the due date.');
    expect(QuizBuilder._payload()).toMatchObject({ after_due: 'keep', accept_until: null });
    click(settings().querySelector('[data-action="quizAfterDue"][data-value="until"]'));
    const last = _weekAfterForTest(due);
    expect(settings().querySelector('#quiz-accept-until').value).toBe(last);
    expect(line()).toBe('It stays open until ' + formatShortDate(last) + '.');
    expect(QuizBuilder._payload()).toMatchObject({ after_due: 'until', accept_until: last });
    // The Student Work card's own question is untouched by the quiz's.
    expect(form().querySelector('#af-accept-until')).toBeNull();
  });

  it('Until End of Term is not offered on the Quiz card, and a quiz that holds it keeps it', async () => {
    await newQuiz();
    writeQuiz();
    const due = form().querySelector('#af-due').value;
    const values = () => Array.from(mount().querySelectorAll('[data-action="quizAfterDue"]')).map(b => b.dataset.value);
    const line = () => mount().querySelector('#quiz-closes').textContent;
    // A term holds the due date: the form's own row would offer the choice; the card's side has no room for four.
    const ends = _weekAfterForTest(_weekAfterForTest(due));
    expect(
      saveReportingTerms(CID, [{ ordinal: 1, label: 'Term 1', starts_on: '2000-01-01', ends_on: ends }]),
    ).toBeNull();
    expect(afterDueChoices(CID, due, 'keep', ends).map(c => c.value)).toEqual(['keep', 'term', 'until', 'stop']);
    click(mount().querySelector('[data-action="quizAfterDue"][data-value="keep"]'));
    expect(values()).toEqual(['keep', 'until', 'stop']);
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    const made = getAssessments(CID).find(a => a.title === 'Food Webs Check');
    // The quiz set to it some other way (the server takes it since 2026120204).
    await reopen(made.id);
    const held = QuizBuilder._payload();
    const set = Object.assign(held, { after_due: 'term', accept_until: null });
    expect(QuizData.save(CID, made.id, set, made.tagIds || []).ok).toBe(true);
    await reopen(made.id);
    expect(values()).toEqual(['keep', 'until', 'stop']);
    expect(mount().querySelector('[data-action="quizAfterDue"][aria-checked="true"]')).toBeNull();
    expect(line()).toBe('It stays open until ' + formatShortDate(ends) + ', when the term ends.');
    expect(mount().querySelector('.af-work-term-day')).toBeNull();
    // Saved again untouched, it is still Until End of Term; another answer chosen replaces it.
    expect(QuizBuilder._payload()).toMatchObject({ after_due: 'term', accept_until: null });
    click(mount().querySelector('[data-action="quizAfterDue"][data-value="stop"]'));
    expect(QuizBuilder._payload()).toMatchObject({ after_due: 'stop', accept_until: null });
  });

  it.each([
    ['stop', null],
    ['keep', null],
    ['until', '2026-12-04'],
  ])('%s round-trips through save and reopen', async (when, day) => {
    await newQuiz();
    writeQuiz();
    click(mount().querySelector('[data-action="quizAfterDue"][data-value="' + when + '"]'));
    if (day) {
      const box = mount().querySelector('#quiz-accept-until');
      box.value = day;
      fire(box, 'change');
    }
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    const made = getAssessments(CID).find(a => a.title === 'Food Webs Check');
    expect(QuizData.get(CID, made.id).quiz).toMatchObject({ after_due: when, accept_until: day });
    await reopen(made.id);
    expect(QuizBuilder._payload()).toMatchObject({ after_due: when, accept_until: day });
    expect(mount().querySelector('[data-action="quizAfterDue"][aria-checked="true"]').dataset.value).toBe(when);
  });

  it('Until with no Last Day is stopped by the form, with a sentence beside the date box', async () => {
    await newQuiz();
    writeQuiz();
    click(mount().querySelector('[data-action="quizAfterDue"][data-value="until"]'));
    const box = mount().querySelector('#quiz-accept-until');
    box.value = '';
    fire(box, 'change');
    const n = getAssessments(CID).length;
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    expect(getAssessments(CID)).toHaveLength(n);
    expect(mount().querySelector('#quiz-until-err').textContent).toBe('Choose the last day it stays open.');
    expect(document.activeElement).toBe(mount().querySelector('#quiz-accept-until'));
  });

  it('with no due date the question is not asked, as on the Student Work card, and the line says it stays open', async () => {
    await newQuiz();
    writeQuiz();
    const due = form().querySelector('#af-due');
    due.value = '';
    fire(due, 'change');
    await settled();
    expect(mount().querySelector('[data-work-row="quiz_after_due"]')).toBeNull();
    expect(mount().querySelector('#quiz-closes').textContent).toBe('It has no due date, so it stays open.');
    // The choice is kept and sent as it stands: the contract reads Stop with no due date as open.
    expect(QuizBuilder._payload()).toMatchObject({ after_due: 'stop', accept_until: null });
  });

  it('on Points the piece’s Max Points is the quiz’s total, and follows the questions', async () => {
    await newQuiz();
    writeQuiz();
    click(form().querySelector('.af-scoremode-btn[data-mode="points"]'));
    await settled();
    const box = form().querySelector('#af-maxpoints');
    expect(box.value).toBe('5');
    expect(box.readOnly).toBe(true);
    // The Text question is still open from writing it.
    type(edit(q(3).k).querySelector('[data-quiz-f="points"]'), '5');
    expect(box.value).toBe('9');
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    expect(getAssessments(CID).find(a => a.title === 'Food Webs Check')).toMatchObject({
      scoreMode: 'points',
      maxPoints: 9,
    });
  });

  it('Evidence by Competency counts each one’s questions and says how many more a suggestion needs', async () => {
    await newQuiz();
    writeQuiz();
    const ev = mount().querySelector('#quiz-evidence').textContent;
    expect(ev).toContain('Evidence by Competency');
    expect(ev).toMatch(/more questions? and this quiz can suggest a level here\./);
    expect(ev).toContain('No Competency');
    // Three on one: its line goes.
    model().qs.forEach(x => (x.tag = T1));
    click(mount().querySelector('[data-quiz-act="preview"]'));
    click(mount().querySelector('[data-quiz-act="preview"]'));
    const rows = Array.from(mount().querySelectorAll('.quiz-ev-row')).map(r => r.textContent);
    expect(rows[0]).toBe('QP1 Questioning4 questions · 5 points');
    expect(rows[1]).toBe('PA4 Data PatternsNo questions yet3 more questions and this quiz can suggest a level here.');
  });

  it('Copy, Move and Delete, and where the focus goes after each', async () => {
    await newQuiz();
    writeQuiz();
    const keys = () => model().qs.map(x => x.k);
    const [a, b, c, d] = keys();
    click(mount().querySelector('.quiz-row[data-k="' + b + '"]'));
    click(edit(b).querySelector('[data-action="quizCopy"]'));
    const copy = model().open;
    expect(keys()).toEqual([a, b, copy, c, d]);
    expect(document.activeElement).toBe(edit(copy).querySelector('.quiz-prompt'));
    expect(q(2).prompt).toBe('A hawk is a producer.');
    click(edit(copy).querySelector('[data-action="quizUp"]'));
    click(edit(copy).querySelector('[data-action="quizUp"]'));
    expect(keys()).toEqual([copy, a, b, c, d]);
    // At the top Move Up is off, so the focus moves to Move Down.
    expect(document.activeElement).toBe(edit(copy).querySelector('[data-action="quizDown"]'));
    // A question with words asks first; the focus goes to the next question.
    click(edit(copy).querySelector('[data-action="quizDelete"]'));
    expect(document.getElementById('confirm-title').textContent).toBe('Delete This Question?');
    document.getElementById('confirm-ok-btn').onclick();
    expect(keys()).toEqual([a, b, c, d]);
    expect(document.activeElement).toBe(mount().querySelector('.quiz-row[data-k="' + a + '"]'));
    // A blank one goes at once.
    click(mount().querySelector('[data-quiz-act="add"]'));
    const blank = model().open;
    click(edit(blank).querySelector('[data-action="quizDelete"]'));
    expect(document.getElementById('confirm-title')).toBeNull();
    expect(keys()).toEqual([a, b, c, d]);
  });

  it('Preview as a Student draws the questions as a student sees them, and no right answer', async () => {
    await newQuiz();
    writeQuiz();
    click(mount().querySelector('[data-quiz-act="preview"]'));
    const pv = mount().querySelector('.quiz-preview');
    expect(pv.textContent).toContain('1. Which is a producer?');
    expect(pv.textContent).toContain('Students type a number');
    expect(pv.querySelectorAll('input, select, textarea')).toHaveLength(0);
    expect(pv.innerHTML).not.toContain('12.5');
    expect(pv.innerHTML).not.toContain('checked');
  });

  it('Tries: Counts only with more than one, and no hint line', async () => {
    await newQuiz();
    const settings = () => mount().querySelector('#quiz-settings').textContent;
    expect(mount().querySelector('[data-quiz-set="counts"]')).toBeNull();
    click(mount().querySelector('[data-quiz-set="tries"][data-value="u"]'));
    expect(mount().querySelectorAll('[data-quiz-set="counts"]')).toHaveLength(2);
    expect(settings()).not.toContain('reopen');
    expect(QuizBuilder._payload().tries).toBe(0);
  });

  it('Duplicate carries the quiz (Q7): questions, key and settings, as new questions of its own', async () => {
    await newQuiz();
    writeQuiz();
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    const made = getAssessments(CID).find(a => a.title === 'Food Webs Check');
    click(document.querySelector('[data-action="dupeAssess"][data-aid="' + made.id + '"]'));
    await settled();
    const dupe = getAssessments(CID).find(a => a.title === 'Food Webs Check (Copy)');
    expect(dupe).toBeTruthy();
    const was = QuizData.get(CID, made.id);
    const got = QuizData.get(CID, dupe.id);
    expect(got.quiz).toMatchObject({ tries: was.quiz.tries, shows: was.quiz.shows, counts: was.quiz.counts });
    expect(got.questions.map(q => [q.kind, q.prompt, q.points, q.key])).toEqual(
      was.questions.map(q => [q.kind, q.prompt, q.points, q.key]),
    );
    expect(got.questions.length).toBeGreaterThan(0);
    got.questions.forEach(q => expect(was.questions.map(w => w.id)).not.toContain(q.id));
    // Student Work is not carried: the copy starts at Nothing.
    expect(getAssessmentStudentWork(CID, dupe.id).students_send).toBe('nothing');
  });

  /* Saved somewhere else (a second tab) after this form read it: the save is
     refused, and the next time the form opens the teacher's questions are
     there with the sentence and the two choices. */
  async function staleQuiz() {
    await newQuiz();
    writeQuiz();
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    const made = getAssessments(CID).find(a => a.title === 'Food Webs Check');
    await reopen(made.id);
    // Another tab saves it with Two tries.
    const theirs = QuizData.get(CID, made.id);
    const other = QuizBuilder._payload();
    other.tries = 2;
    expect(QuizData.save(CID, made.id, { ...other, updated_at: theirs.quiz.updated_at }, [T1, T2]).ok).toBe(true);
    // This tab changes a prompt and saves from its older read: known at once, so the form stays open.
    click(mount().querySelector('.quiz-row[data-k="' + q(0).k + '"]'));
    type(edit(q(0).k).querySelector('.quiz-prompt'), 'Which of these is a producer?');
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    expect(QuizData.get(CID, made.id).questions[0].prompt).toBe('Which is a producer?');
    expect(form().style.display).not.toBe('none');
    return made;
  }

  it('a stale save keeps the edits and offers Keep Mine or Use the Other One', async () => {
    await staleQuiz();
    expect(mount().querySelector('#quiz-stale-msg').textContent).toBe(
      'This quiz was changed somewhere else, in another tab or on another device, so your changes below were not saved.',
    );
    expect(Array.from(mount().querySelectorAll('.quiz-stale-acts .btn')).map(b => b.textContent)).toEqual([
      'Keep Mine',
      'Use the Other One',
    ]);
    expect(q(0).prompt).toBe('Which of these is a producer?');
    expect(QuizBuilder._payload().tries).toBe(1);
    // The form's own Save waits for the choice.
    const n = getAssessments(CID).length;
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    expect(document.activeElement).toBe(mount().querySelector('[data-quiz-act="keepMine"]'));
    expect(getAssessments(CID)).toHaveLength(n);
  });

  it('Keep Mine asks first, then the form’s Save sends the teacher’s questions with the updated_at the other one has', async () => {
    const made = await staleQuiz();
    const theirs = QuizData.get(CID, made.id).quiz.updated_at;
    click(mount().querySelector('[data-quiz-act="keepMine"]'));
    expect(document.getElementById('confirm-title').textContent).toBe('Keep Your Questions?');
    document.getElementById('confirm-ok-btn').onclick();
    // Nothing is saved apart from the form's Save.
    expect(QuizData.get(CID, made.id).questions[0].prompt).toBe('Which is a producer?');
    expect(QuizBuilder._payload().updated_at).toBe(theirs);
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    const now = QuizData.get(CID, made.id);
    expect(now.questions[0].prompt).toBe('Which of these is a producer?');
    expect(now.quiz.tries).toBe(1);
    expect(now.quiz.updated_at).not.toBe(theirs);
    expect(QuizData.unsent(CID, made.id)).toBeNull();
  });

  it('Keep Mine then Cancel saves nothing', async () => {
    const made = await staleQuiz();
    click(mount().querySelector('[data-quiz-act="keepMine"]'));
    document.getElementById('confirm-ok-btn').onclick();
    expect(mount().querySelector('#quiz-stale-msg')).toBeNull();
    const before = JSON.stringify(QuizData.get(CID, made.id));
    click(form().querySelector('[data-action="cancelAssessForm"]'));
    const ok = document.getElementById('confirm-ok-btn');
    if (ok) ok.onclick();
    await settled();
    expect(JSON.stringify(QuizData.get(CID, made.id))).toBe(before);
  });

  it('the card sends back a microsecond updated_at exactly as it was read', async () => {
    await newQuiz();
    writeQuiz();
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    const made = getAssessments(CID).find(a => a.title === 'Food Webs Check');
    const AT = '2026-11-18T09:15:29.123456+00:00';
    const store = JSON.parse(localStorage.getItem('gb-quizzes-' + CID));
    store.quizzes[made.id].quiz.updated_at = AT;
    localStorage.setItem('gb-quizzes-' + CID, JSON.stringify(store));
    await reopen(made.id);
    expect(QuizBuilder._payload().updated_at).toBe(AT);
    click(mount().querySelector('[data-quiz-act="set"][data-quiz-set="tries"][data-value="2"]'));
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    expect(QuizData.unsent(CID, made.id)).toBeNull();
    expect(QuizData.get(CID, made.id).quiz.tries).toBe(2);
  });

  it('Use the Other One puts what was saved somewhere else in the card', async () => {
    const made = await staleQuiz();
    click(mount().querySelector('[data-quiz-act="useOther"]'));
    expect(q(0).prompt).toBe('Which is a producer?');
    expect(QuizBuilder._payload()).toMatchObject({ tries: 2, updated_at: QuizData.get(CID, made.id).quiz.updated_at });
    expect(QuizData.unsent(CID, made.id)).toBeNull();
    expect(QuizBuilder.snapshot()).toBe('');
  });

  it('the form refuses what a teacher would call empty: ASCII, no-break, ideographic and zero-width spaces', async () => {
    await newQuiz();
    const base = {
      k: 'x',
      kind: 'true_false',
      choices: [],
      multiple: false,
      points: '1',
      answer: true,
      within: '',
      why: '',
    };
    for (const blank of [' \t\n\r\f\v', '\u00a0', '\u3000', '\u200b', '\ufeff', ' \u00a0\u2060 ']) {
      expect(QuizBuilder._problems({ ...base, prompt: blank }), JSON.stringify(blank)).toEqual([
        { field: 'prompt', text: 'Write the question.' },
      ]);
    }
    // Sent trimmed the same way.
    expect(QuizBuilder._problems({ ...base, prompt: '\u00a0Is a hawk a producer?\u3000' })).toEqual([]);
  });

  it('taking a saved quiz off asks first, then removes it on save', async () => {
    await newQuiz();
    writeQuiz();
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    const made = getAssessments(CID).find(a => a.title === 'Food Webs Check');
    await reopen(made.id);
    click(mount().querySelector('[data-quiz-act="answer"][data-value="nothing"]'));
    expect(document.getElementById('confirm-title').textContent).toBe('Take the Quiz Off?');
    document.getElementById('confirm-ok-btn').onclick();
    await settled();
    expect(mount().querySelector('.quiz-card')).toBeNull();
    click(form().querySelector('.af-actions .btn-primary'));
    await settled();
    expect(QuizData.get(CID, made.id).quiz).toBeNull();
  });
});
