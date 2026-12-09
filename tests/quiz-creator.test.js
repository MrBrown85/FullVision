/**
 * The Quiz Creator, redrawn (docs/plans/quiz-board-build-plan.md, Stage 2,
 * slice C1; board Creator2), behind the quizCreator2 build switch.
 *
 * The Quiz card's tests (tests/quiz-builder.test.js) ported to the new
 * screen: each kind written through its own controls and sent as the
 * contract sets it, Multiple Answers, a save stopped beside what is wrong,
 * the round trip, Copy, Move and Remove with where the focus goes, Preview
 * as a Student, Remove Quiz, and Max Points following the questions. Then
 * what is new: the type and Competency menus, the Points stepper, Type and
 * Choices Locked, a key change on Done with its Undo naming how many scores
 * change, removing an answered question asking first, and Escape.
 * With the switch off the card is today's (tests/quiz-builder.test.js).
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
const BEN = U(12);
const T1 = U(41);
const T2 = U(42);

let FLAGS = [];
function seed() {
  seedClass(CID, {
    students: [
      { id: AVA, firstName: 'Ava', lastName: 'Adams' },
      { id: BEN, firstName: 'Ben', lastName: 'Bell' },
    ],
    learningMaps: {
      subjects: [],
      sections: [
        { id: U(51), name: 'Question', tags: [{ id: T1, label: 'Questioning', code: 'QP1', text: 'Ask questions' }] },
        { id: U(52), name: 'Patterns', tags: [{ id: T2, label: 'Data Patterns', code: 'PA4', text: 'Find patterns' }] },
      ],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    assessments: [{ id: U(31), title: 'Essay', tagIds: [T1], date: '2026-10-10', type: 'summative' }],
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
  // The page's mount clears localStorage: the switches are set after it.
  // '!name': the switch turned off on this device.
  FLAGS.forEach(f => localStorage.setItem('fv-build-' + f.replace('!', ''), f[0] === '!' ? '0' : '1'));
}

const settled = () => new Promise(r => setTimeout(r, 10));
const form = () => document.getElementById('new-assess-form');
const mount = () => document.getElementById('quiz-mount');
const model = () => QuizBuilder._model();
const q = i => model().qs[i];
const edit = k => mount().querySelector('.quiz-edit[data-k="' + k + '"]');
const open = () => mount().querySelector('.quiz-edit');
const type = (el, text) => {
  el.value = text;
  fire(el, 'input');
};
const save = async () => {
  click(form().querySelector('.af-actions .btn-primary'));
  await settled();
};
/* A menu's button, then its item: as a teacher picks a type or a competency. */
const pickFrom = (btn, value) => {
  click(btn);
  const item = mount().querySelector('.qz-menu [data-v="' + value + '"]');
  expect(item, 'menu item ' + value).not.toBeNull();
  click(item);
};
const kind = (k, v) => pickFrom(edit(k).querySelector('.qz-type'), v);
const tagOf = (k, v) => pickFrom(edit(k).querySelector('.qz-tag'), v);
const add = v => click(mount().querySelector('.qz-add [data-qc="add"][data-v="' + v + '"]'));
const made = () => getAssessments(CID).find(a => a.title === 'Food Webs Check');
async function reopen(aid) {
  click(document.querySelector('[data-action="editAssess"][data-aid="' + aid + '"]'));
  await settled();
}

async function newQuiz() {
  openAssignments(seed, CID);
  await settled();
  click(document.querySelector('[data-action="showNewForm"]'));
  await settled();
  const title = form().querySelector('#af-title');
  title.value = 'Food Webs Check';
  fire(title, 'input');
  tick(form().querySelector('.af-tag-cb[value="' + T1 + '"]'), true);
  tick(form().querySelector('.af-tag-cb[value="' + T2 + '"]'), true);
  await settled();
  if (document.querySelector('.af-card-work')) AssignFormWork._setFormWork('students_send', 'quiz');
  else QuizBuilder.takeAnswer('quiz', null, () => {});
  await settled();
}

/* One question of every kind, through the new controls. */
function writeQuiz() {
  // 1: Choice, the question the quiz starts with.
  let e = edit(q(0).k);
  type(e.querySelector('.quiz-prompt'), 'Which is a producer?');
  const texts = () => edit(q(0).k).querySelectorAll('.quiz-choice-text');
  type(texts()[0], 'Grass');
  key(texts()[0], 'Enter');
  type(texts()[1], 'Hawk');
  type(texts()[2], 'Fox');
  click(edit(q(0).k).querySelectorAll('.quiz-key')[0]);
  // 2: True or False.
  add('true_false');
  type(edit(q(1).k).querySelector('.quiz-prompt'), 'A hawk is a producer.');
  click(edit(q(1).k).querySelector('[data-quiz-tf="False"]'));
  // 3: Number, within 0.1, two points by the stepper, on no competency.
  add('choice');
  kind(q(2).k, 'number');
  e = edit(q(2).k);
  type(e.querySelector('.quiz-prompt'), 'Average height at week 4, in cm?');
  type(e.querySelector('[data-quiz-f="answer"]'), '12.5');
  type(e.querySelector('[data-quiz-f="within"]'), '0.1');
  click(edit(q(2).k).querySelector('[data-qc="step"][data-v="1"]'));
  tagOf(q(2).k, '');
  // 4: Text.
  add('text');
  type(edit(q(3).k).querySelector('.quiz-prompt'), 'What would you test next?');
}

/* Sent tries in Demo Mode's store, as list_quiz_tries keeps them: each student's answers by question. */
function sendTries(aid, bySid) {
  const all = JSON.parse(localStorage.getItem('gb-quiz-tries-' + CID) || '{}');
  all[aid] = {};
  Object.entries(bySid).forEach(([sid, answers], i) => {
    all[aid][sid] = {
      tries: [{ try: 1, attempt_id: U(900 + i), sent_at: '2026-11-17T10:00:00Z', answers: answers }],
    };
  });
  localStorage.setItem('gb-quiz-tries-' + CID, JSON.stringify(all));
}

/* A saved quiz Ava and Ben have answered: Ava right on Question 1 (Grass), Ben wrong (Hawk), unless told what each picked. */
async function answeredQuiz(picks = ['grass', 'hawk']) {
  await newQuiz();
  writeQuiz();
  await save();
  const a = made();
  const saved = QuizData.get(CID, a.id).questions;
  const [grass, hawk, fox] = saved[0].choices.map(c => c.id);
  const ids = { grass, hawk, fox };
  sendTries(a.id, {
    [AVA]: [{ question_id: saved[0].id, answer: [ids[picks[0]]] }],
    [BEN]: [{ question_id: saved[0].id, answer: [ids[picks[1]]] }],
  });
  await reopen(a.id);
  return { a, saved, grass, hawk, fox };
}

describe('the Quiz Creator, with quizCreator2 on, in Demo Mode', () => {
  let wasDemo;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T18:00:00.000Z'));
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => true;
    localStorage.clear();
    FLAGS = ['quizzes', 'quizCreator2'];
  });
  afterEach(() => {
    closePages();
    clearClass(CID);
    vi.useRealTimers();
    window.isDemoMode = wasDemo;
    localStorage.clear();
    FLAGS = [];
  });

  it('draws the redrawn card in place of today’s, with the first question open', async () => {
    await newQuiz();
    expect(mount().querySelector('.qz')).not.toBeNull();
    expect(mount().querySelector('.quiz-card')).toBeNull();
    expect(mount().querySelector('.qz-title').textContent).toBe('Quiz');
    expect(mount().querySelector('#quiz-head').textContent).toBe('1 Question, 1 Point');
    expect(open().querySelector('.qz-edit-label').textContent).toBe('Question 1');
    expect(open().querySelector('.qz-type .qz-mb-text').textContent).toBe('Choice');
    // Add Question: every kind, the two used most first, each with its icon (quizTypes is on).
    const adds = Array.from(mount().querySelectorAll('.qz-add [data-qc="add"]'));
    expect(adds.map(b => b.textContent)).toEqual([
      'Choice',
      'Short Answer',
      'True or False',
      'Number',
      'Text',
      'Fill in the Blanks',
      'Matching',
      'Ordering',
    ]);
    adds.forEach(b => expect(b.querySelector('svg')).not.toBeNull());
    // No grey helper sentences in the editor.
    expect(open().querySelector('.cm-hint')).toBeNull();
    expect(open().textContent).toContain('Explanation');
    expect(open().textContent).not.toContain('Why');
  });

  it('each box is named by words in the text’s colour beside or above it, never by grey words inside it', async () => {
    await newQuiz();
    writeQuiz();
    const show = k => edit(k) || click(mount().querySelector('.quiz-row[data-k="' + k + '"]'));
    for (const [i, kind] of ['choice', 'true_false', 'number', 'text'].entries()) {
      show(q(i).k);
      const e = edit(q(i).k);
      expect(q(i).kind).toBe(kind);
      expect(e.querySelectorAll('[placeholder]')).toHaveLength(0);
      // The question's box: the label Question above it; its name for a screen reader still says which question.
      const prompt = e.querySelector('.quiz-prompt');
      expect(prompt.closest('label').querySelector('.qz-label').textContent).toBe('Question');
      expect(prompt.getAttribute('aria-label')).toBe('Question ' + (i + 1));
    }
    // A choice's box: its letter beside it, a label for the box; its name still Choice A, B, C.
    show(q(0).k);
    const boxes = Array.from(edit(q(0).k).querySelectorAll('.quiz-choice-text'));
    expect(boxes.map(b => b.getAttribute('aria-label'))).toEqual(['Choice A', 'Choice B', 'Choice C']);
    expect(boxes.map(b => mount().querySelector('label[for="' + b.id + '"]').textContent)).toEqual(['A', 'B', 'C']);
    expect(new Set(boxes.map(b => b.id)).size).toBe(3);
    // Nothing anywhere in the Creator, the side column and Preview as a Student included.
    expect(mount().querySelectorAll('[placeholder]')).toHaveLength(0);
    click(mount().querySelector('[data-qc="preview"]'));
    expect(mount().querySelector('.qz-pv')).not.toBeNull();
    expect(mount().querySelectorAll('[placeholder]')).toHaveLength(0);
  });

  it('each kind, its key, points and a competency go into the payload as the contract sets it', async () => {
    await newQuiz();
    writeQuiz();
    const p = QuizBuilder._payload();
    const [choice, tf, num, text] = p.questions;
    expect(choice).toMatchObject({ kind: 'choice', prompt: 'Which is a producer?', multiple: false, points: 1 });
    expect(choice.choices.map(c => c.text)).toEqual(['Grass', 'Hawk', 'Fox']);
    expect(choice.key).toEqual({ answer: [choice.choices[0].id], tolerance: null, why: null });
    expect([T1, T2]).toContain(choice.tag_id);
    expect(tf).toMatchObject({ kind: 'true_false', key: { answer: false, tolerance: null, why: null } });
    expect(num).toMatchObject({ kind: 'number', points: 2, tag_id: null, key: { answer: 12.5, tolerance: 0.1 } });
    expect(text).toMatchObject({ kind: 'text', key: { answer: null, tolerance: null, why: null } });
    expect(QuizData.problem(p, [T1, T2])).toBeNull();
    // The open Text question has no Explanation: nothing is shown with a Text answer.
    expect(edit(q(3).k).querySelector('[data-quiz-f="why"]')).toBeNull();
  });

  it('the Number range follows the typing, in the teacher’s figures', async () => {
    await newQuiz();
    add('number');
    const e = edit(q(1).k);
    const range = () => mount().querySelector('#quiz-range-' + q(1).k).textContent;
    expect(range()).toBe('');
    type(e.querySelector('[data-quiz-f="answer"]'), '12.5');
    expect(range()).toBe('Accepts 12.5 Only');
    type(e.querySelector('[data-quiz-f="within"]'), '0.1');
    expect(range()).toBe('Accepts 12.4 to 12.6');
  });

  it('Single Answer / Multiple Answers: square marks, every right answer, sorted as the server sorts', async () => {
    await newQuiz();
    writeQuiz();
    click(mount().querySelector('.quiz-row[data-k="' + q(0).k + '"]'));
    click(edit(q(0).k).querySelector('[data-qc="several"][data-v="1"]'));
    expect(document.activeElement).toBe(edit(q(0).k).querySelector('[data-qc="several"][data-v="1"]'));
    const marks = () => edit(q(0).k).querySelectorAll('.quiz-key');
    expect(marks()[0].getAttribute('role')).toBe('checkbox');
    expect(marks()[0].classList.contains('is-box')).toBe(true);
    click(marks()[1]);
    expect(marks()[1].getAttribute('aria-checked')).toBe('true');
    expect(edit(q(0).k).querySelectorAll('.qz-right')).toHaveLength(2);
    const c = QuizBuilder._payload().questions[0];
    expect(c.multiple).toBe(true);
    expect(c.key.answer).toEqual([c.choices[0].id, c.choices[1].id].sort());
    // Back to Single Answer: the first right answer stays.
    click(edit(q(0).k).querySelector('[data-qc="several"][data-v="0"]'));
    expect(QuizBuilder._payload().questions[0].key.answer).toEqual([c.choices[0].id]);
    expect(marks()[0].getAttribute('role')).toBe('radio');
  });

  it('a save with a Choice that has no right answer stops at it, says so beside it, and saves nothing', async () => {
    await newQuiz();
    type(edit(q(0).k).querySelector('.quiz-prompt'), 'Which is a producer?');
    const texts = edit(q(0).k).querySelectorAll('.quiz-choice-text');
    type(texts[0], 'Grass');
    type(texts[1], 'Hawk');
    const n = getAssessments(CID).length;
    await save();
    expect(getAssessments(CID)).toHaveLength(n);
    const e = edit(q(0).k);
    expect(e.querySelector('.quiz-err').textContent).toBe('Choose the right answer.');
    expect(e.querySelector('.quiz-key').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(e.querySelector('.quiz-key'));
    expect(document.querySelectorAll('.quiz-err')).toHaveLength(1);
  });

  it('the round trip: saved, closed and opened again, every field is as written', async () => {
    await newQuiz();
    writeQuiz();
    click(mount().querySelector('.qz-set-row[data-v="tries"]'));
    click(mount().querySelector('[data-quiz-act="set"][data-quiz-set="tries"][data-value="2"]'));
    const sent = QuizBuilder._payload();
    await save();
    await reopen(made().id);
    expect(QuizBuilder.picked()).toBe(true);
    expect(QuizBuilder.snapshot()).toBe('');
    const back = QuizBuilder._payload();
    back.questions.forEach(x => delete x.id);
    expect({ ...back, updated_at: null }).toEqual(sent);
    expect(back.tries).toBe(2);
    expect(mount().querySelector('#quiz-head').textContent).toBe('4 Questions, 5 Points');
    // Closed rows: number, words, competency and points.
    const rows = Array.from(mount().querySelectorAll('.qz-row-main')).map(r => [
      r.querySelector('.qz-num').textContent,
      r.querySelector('.qz-prompt-text').textContent,
      r.querySelector('.qz-comp').textContent,
      r.querySelector('.qz-pts').textContent,
    ]);
    expect(rows[2]).toEqual(['3', 'Average height at week 4, in cm?', 'No Competency', '2 Points']);
    expect(rows[1][3]).toBe('1 Point');
  });

  it('the type menu: an icon on each item, the one in use ticked, Escape closes it and the focus goes back', async () => {
    await newQuiz();
    const btn = () => open().querySelector('.qz-type');
    click(btn());
    const items = Array.from(mount().querySelectorAll('.qz-menu [role="menuitemradio"]'));
    // In the Add Question bar's order: Choice and Short Answer first.
    expect(items.map(i => i.textContent)).toEqual([
      'Choice',
      'Short Answer',
      'True or False',
      'Number',
      'Text',
      'Fill in the Blanks',
      'Matching',
      'Ordering',
    ]);
    items.forEach(i => expect(i.querySelector('svg')).not.toBeNull());
    expect(mount().querySelector('.qz-menu [aria-checked="true"]').dataset.v).toBe('choice');
    expect(document.activeElement).toBe(mount().querySelector('.qz-menu [aria-checked="true"]'));
    expect(btn().getAttribute('aria-expanded')).toBe('true');
    // Down moves through it.
    key(document.activeElement, 'ArrowDown');
    expect(document.activeElement.dataset.v).toBe('short');
    const e = key(document.activeElement, 'Escape');
    expect(e.defaultPrevented).toBe(true);
    expect(mount().querySelector('.qz-menu')).toBeNull();
    expect(document.activeElement).toBe(btn());
    expect(btn().getAttribute('aria-expanded')).toBe('false');
    // The form behind it is still open.
    expect(form().style.display).not.toBe('none');
    // A press elsewhere closes it too.
    click(btn());
    fire(open().querySelector('.quiz-prompt'), 'mousedown');
    expect(mount().querySelector('.qz-menu')).toBeNull();
  });

  it('Points: the stepper goes a point at a time, from 0 to 100, and Max Points follows it on Points', async () => {
    await newQuiz();
    writeQuiz();
    click(form().querySelector('.af-scoremode-btn[data-mode="points"]'));
    await settled();
    const box = form().querySelector('#af-maxpoints');
    expect(box.value).toBe('5');
    click(mount().querySelector('.quiz-row[data-k="' + q(1).k + '"]'));
    const minus = () => edit(q(1).k).querySelector('[data-qc="step"][data-v="-1"]');
    click(minus());
    expect(q(1).points).toBe('0');
    expect(minus().disabled).toBe(true);
    expect(document.activeElement).toBe(edit(q(1).k).querySelector('.quiz-points'));
    expect(box.value).toBe('4');
    click(edit(q(1).k).querySelector('[data-qc="step"][data-v="1"]'));
    click(edit(q(1).k).querySelector('[data-qc="step"][data-v="1"]'));
    expect(q(1).points).toBe('2');
    expect(box.value).toBe('6');
  });

  it('Copy, Move and Remove from a question’s ⋯, where the focus goes, and Undo', async () => {
    await newQuiz();
    writeQuiz();
    const keys = () => model().qs.map(x => x.k);
    const [a, b, c, d] = keys();
    const more = k => mount().querySelector('.qz-item[data-k="' + k + '"] .qz-more');
    const item = name => mount().querySelector('.qz-menu [data-qc="' + name + '"]');
    // From a closed row's ⋯.
    click(more(b));
    expect(Array.from(mount().querySelectorAll('.qz-menu [role="menuitem"]')).map(i => i.textContent)).toEqual([
      'Copy',
      'Move Up',
      'Move Down',
      'Remove',
    ]);
    click(item('copy'));
    expect(mount().querySelector('.qz-menu')).toBeNull();
    const copy = keys()[2];
    expect(keys()).toEqual([a, b, copy, c, d]);
    expect(q(2).prompt).toBe('A hawk is a producer.');
    expect(q(2).id).toBeNull();
    expect(document.activeElement).toBe(mount().querySelector('.quiz-row[data-k="' + copy + '"]'));
    expect(mount().querySelector('.qz-undo').textContent).toBe('Question 2 copied.Undo');
    click(more(copy));
    click(item('up'));
    click(more(copy));
    click(item('up'));
    expect(keys()).toEqual([copy, a, b, c, d]);
    expect(document.activeElement).toBe(more(copy));
    // At the top Move Up is off.
    click(more(copy));
    expect(item('up').disabled).toBe(true);
    click(more(copy));
    // A question no student has answered goes at once, with Undo.
    click(more(copy));
    click(item('remove'));
    expect(document.getElementById('confirm-title')).toBeNull();
    expect(keys()).toEqual([a, b, c, d]);
    expect(mount().querySelector('.qz-undo').textContent).toBe('Question 1 removed.Undo');
    expect(document.activeElement).toBe(mount().querySelector('.qz-undo button'));
    click(mount().querySelector('.qz-undo button'));
    expect(keys()).toEqual([copy, a, b, c, d]);
    expect(mount().querySelector('.qz-undo')).toBeNull();
    // From the open question's own ⋯.
    click(mount().querySelector('.quiz-row[data-k="' + d + '"]'));
    click(open().querySelector('.qz-edit-end .qz-more'));
    expect(item('down').disabled).toBe(true);
    click(item('remove'));
    expect(keys()).toEqual([copy, a, b, c]);
    expect(open()).toBeNull();
  });

  it('Done and Escape close the question, the focus on its row; Escape leaves the form open', async () => {
    await newQuiz();
    writeQuiz();
    const k = q(3).k;
    click(edit(k).querySelector('[data-qc="done"]'));
    expect(open()).toBeNull();
    expect(document.activeElement).toBe(mount().querySelector('.quiz-row[data-k="' + k + '"]'));
    click(mount().querySelector('.quiz-row[data-k="' + q(0).k + '"]'));
    expect(document.activeElement).toBe(edit(q(0).k).querySelector('.quiz-prompt'));
    const e = key(edit(q(0).k).querySelector('.quiz-prompt'), 'Escape');
    expect(e.defaultPrevented).toBe(true);
    expect(open()).toBeNull();
    expect(form().style.display).not.toBe('none');
    expect(document.activeElement).toBe(mount().querySelector('.quiz-row[data-k="' + q(0).k + '"]'));
    // Opening another question closes the open one.
    click(mount().querySelector('.quiz-row[data-k="' + q(1).k + '"]'));
    click(mount().querySelector('.quiz-row[data-k="' + q(2).k + '"]'));
    expect(mount().querySelectorAll('.quiz-edit')).toHaveLength(1);
    expect(open().dataset.k).toBe(q(2).k);
  });

  it('Preview as a Student draws the questions as a student sees them, and no right answer', async () => {
    await newQuiz();
    writeQuiz();
    const btn = () => mount().querySelector('[data-qc="preview"]');
    click(btn());
    expect(btn().textContent).toBe('Back to Questions');
    expect(btn().getAttribute('aria-pressed')).toBe('true');
    const pv = mount().querySelector('.qz-pv');
    expect(pv.textContent).toContain('Question 1');
    expect(pv.textContent).toContain('Which is a producer?');
    expect(pv.querySelectorAll('.qz-pv-opts li')).toHaveLength(5);
    expect(pv.querySelectorAll('input, select, textarea, button')).toHaveLength(0);
    expect(pv.innerHTML).not.toContain('12.5');
    expect(pv.innerHTML).not.toContain('aria-checked');
    expect(mount().querySelector('.qz-add')).toBeNull();
    click(btn());
    expect(mount().querySelector('.qz-pv')).toBeNull();
    expect(btn().textContent).toBe('Preview as a Student');
  });

  it('Remove Quiz is in the card’s ⋯ before any answer, and takes the quiz off', async () => {
    await newQuiz();
    click(mount().querySelector('[data-qc="menu"][data-v="head"]'));
    const remove = mount().querySelector('.qz-menu .quiz-remove');
    expect(remove.textContent).toBe('Remove Quiz');
    expect(remove.querySelector('svg')).not.toBeNull();
    click(remove);
    await settled();
    expect(mount().querySelector('.qz')).toBeNull();
  });

  it('once answered: Type and Choices Locked, no Remove Quiz, and the count of students who sent it', async () => {
    await answeredQuiz();
    expect(mount().querySelector('.qz-chip.is-live').textContent).toBe('2 Answered');
    expect(mount().querySelector('[data-qc="menu"][data-v="head"]')).toBeNull();
    expect(mount().querySelector('.quiz-remove')).toBeNull();
    click(mount().querySelector('.quiz-row[data-k="' + q(0).k + '"]'));
    const e = open();
    expect(e.querySelector('.qz-type').disabled).toBe(true);
    expect(e.querySelector('.qz-chip.is-lock').textContent).toBe('Type and Choices Locked');
    expect(e.querySelector('[data-qc="several"][data-v="1"]').disabled).toBe(true);
    expect(e.querySelector('[data-quiz-act="addChoice"]')).toBeNull();
    e.querySelectorAll('[data-quiz-act="rmChoice"]').forEach(b => expect(b.disabled).toBe(true));
    // The words can still change, and the right answer.
    expect(e.querySelector('.quiz-prompt').disabled).toBeFalsy();
    expect(e.querySelector('.quiz-key').disabled).toBeFalsy();
    // A question no student answered is not locked.
    click(mount().querySelector('.quiz-row[data-k="' + q(1).k + '"]'));
    expect(open().querySelector('.qz-type').disabled).toBe(false);
  });

  it('a key changed on an answered question applies on Done, the Undo naming how many scores change', async () => {
    const { hawk } = await answeredQuiz();
    const k = q(0).k;
    click(mount().querySelector('.quiz-row[data-k="' + k + '"]'));
    // Hawk is right now: Ava's score falls, Ben's rises.
    click(edit(k).querySelectorAll('.quiz-key')[1]);
    click(edit(k).querySelector('[data-qc="done"]'));
    expect(q(0).answer).toEqual([hawk]);
    expect(mount().querySelector('.qz-undo').textContent).toBe('Question 1 key changed. 2 scores change.Undo');
    expect(mount().querySelector('.quiz-row[data-k="' + k + '"] .qz-chip.is-changed').textContent).toBe('Key Changed');
    // Nothing is saved until the form's Save.
    expect(QuizData.get(CID, made().id).questions[0].key.answer).not.toEqual([hawk]);
    click(mount().querySelector('.qz-undo button'));
    expect(q(0).answer).not.toEqual([hawk]);
    expect(mount().querySelector('.qz-chip.is-changed')).toBeNull();
    expect(QuizBuilder.snapshot()).toBe('');
    // Words alone change no key: no Undo bar.
    click(mount().querySelector('.quiz-row[data-k="' + k + '"]'));
    type(edit(k).querySelector('.quiz-prompt'), 'Which one is a producer?');
    click(edit(k).querySelector('[data-qc="done"]'));
    expect(mount().querySelector('.qz-undo')).toBeNull();
  });

  it('points changed on an answered question apply on Done, the Undo naming how many scores change', async () => {
    await answeredQuiz();
    const k = q(0).k;
    const was = q(0).points;
    click(mount().querySelector('.quiz-row[data-k="' + k + '"]'));
    // Ava is right (her score rises), Ben is wrong (his stays 0).
    click(edit(k).querySelector('[data-qc="step"][data-v="1"]'));
    click(edit(k).querySelector('[data-qc="step"][data-v="1"]'));
    click(edit(k).querySelector('[data-qc="done"]'));
    expect(mount().querySelector('.qz-undo').textContent).toBe('Question 1 points changed. 1 score changes.Undo');
    expect(mount().querySelector('.quiz-row[data-k="' + k + '"] .qz-chip.is-changed').textContent).toBe(
      'Points Changed',
    );
    click(mount().querySelector('.qz-undo button'));
    expect(q(0).points).toBe(was);
    expect(mount().querySelector('.qz-chip.is-changed')).toBeNull();
  });

  it('a key change that moves nobody says so; a locked control changes nothing', async () => {
    // Both picked Hawk, and Grass is right: Fox right instead leaves both wrong.
    await answeredQuiz(['hawk', 'hawk']);
    const k = q(0).k;
    click(mount().querySelector('.quiz-row[data-k="' + k + '"]'));
    click(edit(k).querySelector('[data-qc="several"][data-v="1"]'));
    expect(q(0).multiple).toBe(false);
    click(edit(k).querySelector('[data-qc="done"]'));
    expect(mount().querySelector('.qz-undo')).toBeNull();
    click(mount().querySelector('.quiz-row[data-k="' + k + '"]'));
    click(edit(k).querySelectorAll('.quiz-key')[2]);
    click(edit(k).querySelector('[data-qc="done"]'));
    expect(mount().querySelector('.qz-undo').textContent).toBe('Question 1 key changed. No scores change.Undo');
    // A question no student answered changes no score: no Undo bar.
    click(mount().querySelector('.quiz-row[data-k="' + q(1).k + '"]'));
    click(edit(q(1).k).querySelector('[data-quiz-tf="True"]'));
    click(edit(q(1).k).querySelector('[data-qc="done"]'));
    expect(mount().querySelector('.qz-undo')).toBeNull();
  });

  it('removing an answered question asks first; Cancel keeps it, Remove Question takes it out with Undo', async () => {
    await answeredQuiz();
    const k = q(0).k;
    click(mount().querySelector('.qz-item[data-k="' + k + '"] .qz-more'));
    click(mount().querySelector('.qz-menu [data-qc="remove"]'));
    expect(document.getElementById('confirm-title').textContent).toBe('Remove Question 1?');
    expect(document.querySelector('.confirm-message').textContent).toBe(
      '2 students’ answers to it stop counting, and their scores change.',
    );
    expect(document.getElementById('confirm-ok-btn').textContent).toBe('Remove Question');
    document.getElementById('confirm-cancel-btn').onclick();
    expect(model().qs.map(x => x.k)).toContain(k);
    click(mount().querySelector('.qz-item[data-k="' + k + '"] .qz-more'));
    click(mount().querySelector('.qz-menu [data-qc="remove"]'));
    document.getElementById('confirm-ok-btn').onclick();
    expect(model().qs.map(x => x.k)).not.toContain(k);
    expect(mount().querySelector('.qz-undo').textContent).toBe('Question 1 removed.Undo');
    click(mount().querySelector('.qz-undo button'));
    expect(model().qs[0].k).toBe(k);
  });

  it('the competency menu: the piece’s competencies and No Competency, the one in use ticked', async () => {
    await newQuiz();
    const btn = () => open().querySelector('.qz-tag');
    click(btn());
    const items = Array.from(mount().querySelectorAll('.qz-menu [role="menuitemradio"]'));
    expect(items.map(i => i.textContent)).toEqual(['Questioning', 'Data Patterns', 'No Competency']);
    click(mount().querySelector('.qz-menu [data-v="' + T2 + '"]'));
    expect(q(0).tag).toBe(T2);
    expect(btn().textContent).toBe('Data Patterns');
    expect(document.activeElement).toBe(btn());
    const row = mount().querySelector('#quiz-evidence .qz-ev[data-v="' + T2 + '"]');
    expect(Array.from(row.querySelectorAll('.qz-ev-num')).map(n => n.textContent)).toEqual(['1', '1']);
  });

  it('with the switch off on the device the card is today’s', async () => {
    FLAGS = ['quizzes', '!quizCreator2'];
    await newQuiz();
    expect(mount().querySelector('.quiz-card')).not.toBeNull();
    expect(mount().querySelector('.qz')).toBeNull();
    expect(mount().querySelector('#quiz-head').textContent).toBe('Quiz · 1 Question · 1 Point');
  });
});

/* Slice C2: the side column. Evidence by Competency as a table that shows one competency's questions, and Quiz
   Settings as rows that open one at a time, each changing the setting the quiz is saved with. */
describe('the Quiz Creator’s side column, with quizCreator2 on', () => {
  let wasDemo;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T18:00:00.000Z'));
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => true;
    localStorage.clear();
    FLAGS = ['quizzes', 'quizCreator2'];
  });
  afterEach(() => {
    closePages();
    clearClass(CID);
    vi.useRealTimers();
    window.isDemoMode = wasDemo;
    localStorage.clear();
    FLAGS = [];
  });
  const ev = v => mount().querySelector('#quiz-evidence .qz-ev[data-v="' + v + '"]');
  const nums = el => Array.from(el.querySelectorAll('.qz-ev-num')).map(n => n.textContent);
  const setRow = v => mount().querySelector('.qz-set-row[data-v="' + v + '"]');
  const value = v => setRow(v).querySelector('.qz-set-val').textContent;
  const shownKs = () => Array.from(mount().querySelectorAll('.qz-item')).map(li => li.dataset.k);

  it('Evidence by Competency: questions worth points on each competency, Needs N More under three, and the total', async () => {
    await newQuiz();
    writeQuiz();
    const on = t => model().qs.filter(x => x.tag === t && Number(x.points) > 0);
    [T1, T2].forEach(t => {
      const n = on(t).length;
      expect(nums(ev(t))).toEqual([String(n), String(on(t).reduce((a, x) => a + Number(x.points), 0))]);
      const need = ev(t).querySelector('.qz-ev-need');
      if (n < 3) {
        expect(need.textContent).toBe('Needs ' + (3 - n) + ' More');
        expect(need.querySelector('svg')).not.toBeNull();
      } else expect(need).toBeNull();
    });
    expect(nums(ev('none'))).toEqual(['1', '2']);
    expect(ev('none').textContent).toContain('No Competency');
    const total = mount().querySelector('.qz-evt-total');
    expect(Array.from(total.querySelectorAll('.qz-ev-num')).map(n => n.textContent)).toEqual(['4', '5']);
    // The old card's grey hints are gone.
    expect(mount().querySelector('#quiz-evidence .cm-hint')).toBeNull();
  });

  it('a row of the table shows only its questions; Show All brings them back, the focus back on the row', async () => {
    await newQuiz();
    writeQuiz();
    click(open().querySelector('[data-qc="done"]'));
    const all = shownKs();
    click(ev('none'));
    expect(ev('none').getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(ev('none'));
    expect(shownKs()).toEqual([q(2).k]);
    expect(mount().querySelector('.qz-filter').textContent).toBe('Showing Questions With No CompetencyShow All');
    // The row keeps its number in the whole quiz.
    expect(mount().querySelector('.qz-row-main .qz-num').textContent).toBe('3');
    click(mount().querySelector('.qz-filter [data-qc="evAll"]'));
    expect(shownKs()).toEqual(all);
    expect(mount().querySelector('.qz-filter')).toBeNull();
    expect(document.activeElement).toBe(ev('none'));
    // Pressing the row again shows all too; adding a question shows all.
    click(ev(T1));
    expect(mount().querySelector('.qz-filter').textContent).toContain('Showing Questioning');
    click(ev(T1));
    expect(mount().querySelector('.qz-filter')).toBeNull();
    click(ev(T1));
    add('text');
    expect(mount().querySelector('.qz-filter')).toBeNull();
    expect(shownKs()).toHaveLength(5);
  });

  it('Quiz Settings: each row says its setting, and opens alone', async () => {
    await newQuiz();
    expect(['tries', 'order', 'returned', 'after'].map(value)).toEqual([
      'One',
      'Shuffled',
      'Grade, Right and Wrong, Answers',
      'Closed',
    ]);
    expect(mount().querySelector('.qz-set-body')).toBeNull();
    click(setRow('tries'));
    expect(setRow('tries').getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(setRow('tries'));
    click(setRow('order'));
    expect(setRow('tries').getAttribute('aria-expanded')).toBe('false');
    expect(mount().querySelectorAll('.qz-set-body')).toHaveLength(1);
    click(setRow('order'));
    expect(mount().querySelector('.qz-set-body')).toBeNull();
    // The old card's settings are not drawn beside them.
    expect(mount().querySelector('[data-quiz-sees]')).toBeNull();
    expect(mount().querySelector('#quiz-closes')).toBeNull();
  });

  it('Tries, Try Counted and Question Order change what is saved', async () => {
    await newQuiz();
    click(setRow('tries'));
    expect(mount().querySelector('#quiz-settings .qz-sub')).toBeNull();
    click(mount().querySelector('[data-quiz-set="tries"][data-value="2"]'));
    expect(value('tries')).toBe('Two, Best Counts');
    click(mount().querySelector('[data-quiz-set="counts"][data-value="latest"]'));
    expect(value('tries')).toBe('Two, Latest Counts');
    expect(document.activeElement).toBe(mount().querySelector('[data-quiz-set="counts"][data-value="latest"]'));
    click(mount().querySelector('[data-quiz-set="tries"][data-value="u"]'));
    expect(value('tries')).toBe('Unlimited, Latest Counts');
    click(setRow('order'));
    click(mount().querySelector('[data-quiz-set="shuffle_choices"]'));
    expect(value('order')).toBe('Questions Shuffled');
    click(mount().querySelector('[data-quiz-set="shuffle_questions"]'));
    expect(value('order')).toBe('Not Shuffled');
    expect(QuizBuilder._payload()).toMatchObject({
      tries: 0,
      counts: 'latest',
      shuffle_questions: false,
      shuffle_choices: false,
    });
  });

  it('Shown on Return: Grade always, Total Points, and two switches onto what students see', async () => {
    await newQuiz();
    click(setRow('returned'));
    const sw = v => mount().querySelector('[data-qc="sees"][data-v="' + v + '"]');
    const shows = () => QuizBuilder._payload().shows;
    expect(mount().querySelector('.qz-line-fixed').textContent).toBe('Always');
    click(sw('answers'));
    expect(shows()).toBe('right');
    expect(document.activeElement).toBe(sw('answers'));
    click(sw('right'));
    expect(shows()).toBe('grade');
    expect(sw('answers').getAttribute('aria-checked')).toBe('false');
    click(sw('answers'));
    expect(shows()).toBe('answers');
    expect(sw('right').getAttribute('aria-checked')).toBe('true');
    click(mount().querySelector('[data-quiz-set="add_total"]'));
    expect(QuizBuilder._payload().add_total).toBe(true);
    click(setRow('returned'));
    expect(value('returned')).toBe('Grade, Right and Wrong, Answers, Total');
  });

  it('After Due Date: Closed, Open Until a Last Day or Open; a save with no Last Day opens the row at its error', async () => {
    await newQuiz();
    writeQuiz();
    click(setRow('after'));
    const opt = v => mount().querySelector('[data-action="quizAfterDue"][data-value="' + v + '"]');
    expect(opt('stop').getAttribute('aria-checked')).toBe('true');
    click(opt('keep'));
    expect(QuizBuilder._payload().after_due).toBe('keep');
    expect(document.activeElement).toBe(opt('keep'));
    click(opt('until'));
    const day = mount().querySelector('#quiz-accept-until');
    expect(day.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    day.value = '';
    fire(day, 'change');
    click(setRow('after'));
    expect(mount().querySelector('.qz-set-body')).toBeNull();
    const n = getAssessments(CID).length;
    await save();
    expect(getAssessments(CID)).toHaveLength(n);
    expect(setRow('after').getAttribute('aria-expanded')).toBe('true');
    expect(mount().querySelector('#quiz-until-err').textContent).toBe('Choose the last day it stays open.');
    const back = mount().querySelector('#quiz-accept-until');
    back.value = '2026-12-20';
    fire(back, 'change');
    expect(QuizBuilder._payload()).toMatchObject({ after_due: 'until', accept_until: '2026-12-20' });
  });

  it('with no due date, After Due Date says the quiz stays open and does not open', async () => {
    await newQuiz();
    const due = form().querySelector('#af-due');
    due.value = '';
    fire(due, 'input');
    fire(due, 'change');
    // The card is drawn again once the form has moved.
    await settled();
    expect(mount().querySelector('.qz-set-row[data-v="after"]')).toBeNull();
    expect(mount().querySelector('.qz-set-row.is-still').textContent).toBe('After Due DateOpen, No Due Date');
  });
});

/* Stage 4, slice T1: Short Answer (board Types2), behind the quizTypes build switch. */
describe('Short Answer in the Quiz Creator, with quizTypes on', () => {
  let wasDemo;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T18:00:00.000Z'));
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => true;
    localStorage.clear();
    FLAGS = ['quizzes', 'quizCreator2', 'quizTypes'];
  });
  afterEach(() => {
    closePages();
    clearClass(CID);
    vi.useRealTimers();
    window.isDemoMode = wasDemo;
    localStorage.clear();
    FLAGS = [];
  });
  const accepted = () => Array.from(open().querySelectorAll('[data-quiz-f="accepted"]'));
  /* The four kinds as writeQuiz writes them, then a Short Answer with its accepted answers typed. */
  async function shortQuiz(words) {
    await newQuiz();
    writeQuiz();
    add('short');
    const k = q(4).k;
    type(edit(k).querySelector('.quiz-prompt'), 'Which gas do plants take in?');
    words.forEach((w, i) => {
      if (i) click(edit(k).querySelector('[data-qc="addAnswer"]'));
      type(accepted()[i], w);
    });
    return k;
  }

  it('is on the Add Question bar and the type menu, with its icon, only with the switch on', async () => {
    await newQuiz();
    const adds = Array.from(mount().querySelectorAll('.qz-add [data-qc="add"]'));
    expect(adds.map(b => b.textContent)).toEqual([
      'Choice',
      'Short Answer',
      'True or False',
      'Number',
      'Text',
      'Fill in the Blanks',
      'Matching',
      'Ordering',
    ]);
    expect(adds[1].querySelector('svg')).not.toBeNull();
    kind(q(0).k, 'short');
    expect(open().querySelector('.qz-type .qz-mb-text').textContent).toBe('Short Answer');
    closePages();
    clearClass(CID);
    // Turned off on the device (the escape hatch): the first four kinds, as they were.
    FLAGS = ['quizzes', 'quizCreator2', '!quizTypes'];
    await newQuiz();
    expect(mount().querySelector('.qz-add [data-v="short"]')).toBeNull();
    expect(Array.from(mount().querySelectorAll('.qz-add [data-qc="add"]'), b => b.textContent)).toEqual([
      'Choice',
      'True or False',
      'Number',
      'Text',
    ]);
  });

  it('its accepted answers, Spelling and Other Answers go into the key as the contract sets it', async () => {
    const k = await shortQuiz([' carbon dioxide ', 'CO2', 'carbon dioxide']);
    expect(accepted().map(i => i.value)).toEqual([' carbon dioxide ', 'CO2', 'carbon dioxide']);
    // Spelling, closed: what it does in words; open: the three switches.
    const row = edit(k).querySelector('[data-qc="spelling"]');
    expect(row.getAttribute('aria-expanded')).toBe('false');
    expect(row.querySelector('.qz-rule-val').textContent).toBe('Ignores Capitals and Extra Spaces');
    click(row);
    const sw = v => edit(k).querySelector('[data-qc="spell"][data-v="' + v + '"]');
    expect(['ignore_caps', 'ignore_spaces', 'ignore_accents'].map(v => sw(v).getAttribute('aria-checked'))).toEqual([
      'true',
      'true',
      'false',
    ]);
    click(sw('ignore_accents'));
    click(sw('ignore_spaces'));
    expect(edit(k).querySelector('.qz-rule-val').textContent).toBe('Ignores Capitals and Accents');
    expect(document.activeElement).toBe(sw('ignore_spaces'));
    // Other Answers: To Assess first, then Wrong.
    const others = v => edit(k).querySelector('[data-qc="others"][data-v="' + v + '"]');
    expect(others('assess').getAttribute('aria-checked')).toBe('true');
    click(others('wrong'));
    expect(others('wrong').getAttribute('aria-checked')).toBe('true');
    const p = QuizBuilder._payload();
    expect(p.questions[4]).toMatchObject({ kind: 'short', prompt: 'Which gas do plants take in?', points: 1 });
    expect(p.questions[4].key).toEqual({
      answer: ['carbon dioxide', 'CO2'],
      tolerance: null,
      why: null,
      rules: { ignore_caps: true, ignore_spaces: false, ignore_accents: true, others: 'wrong' },
    });
    expect(QuizData.problem(p, [T1, T2])).toBeNull();
  });

  it('Add Accepted Answer and its trash: the focus on the new box, and one box always left', async () => {
    const k = await shortQuiz(['chlorophyll']);
    const addBtn = () => edit(k).querySelector('[data-qc="addAnswer"]');
    expect(addBtn().textContent).toBe('Add Accepted Answer');
    expect(addBtn().querySelector('svg')).not.toBeNull();
    click(addBtn());
    expect(accepted()).toHaveLength(2);
    expect(document.activeElement).toBe(accepted()[1]);
    click(edit(k).querySelector('[data-qc="rmAnswer"][data-v="1"]'));
    expect(accepted()).toHaveLength(1);
    expect(edit(k).querySelector('[data-qc="rmAnswer"]').disabled).toBe(true);
  });

  it('Test an Answer says how the key marks what is typed, and keeps the focus', async () => {
    const k = await shortQuiz(['chlorophyll']);
    const chip = () => mount().querySelector('#qz-try-' + k).textContent;
    const box = () => edit(k).querySelector('.qz-test');
    box().focus();
    type(box(), '  CHLOROPHYLL');
    expect(chip()).toBe('Right');
    type(box(), 'chlorophyl');
    expect(chip()).toBe('To Assess');
    expect(document.activeElement).toBe(box());
    // Trimmed as the student's page and the server trim it, even with Ignore Extra Spaces off.
    click(edit(k).querySelector('[data-qc="spelling"]'));
    click(edit(k).querySelector('[data-qc="spell"][data-v="ignore_spaces"]'));
    type(box(), 'chlorophyll ');
    expect(chip()).toBe('Right');
    type(box(), '\u00a0chlorophyll\u202f');
    expect(chip()).toBe('Right');
    click(edit(k).querySelector('[data-qc="others"][data-v="wrong"]'));
    type(box(), 'chlorophyl');
    expect(chip()).toBe('Wrong');
    // Wrong is a plain outline, as on the board; To Assess is amber.
    expect(mount().querySelector('#qz-try-' + k).className).toBe('qz-try-result qz-chip is-none');
    type(box(), '\u00a0\u202f ');
    expect(chip()).toBe('');
    type(box(), '');
    expect(chip()).toBe('');
  });

  it('a save with no accepted answer stops at it and says so beside it', async () => {
    const k = await shortQuiz(['   ']);
    const n = getAssessments(CID).length;
    await save();
    expect(getAssessments(CID)).toHaveLength(n);
    const e = edit(k);
    expect(e.querySelector('.quiz-err').textContent).toBe('Write an accepted answer.');
    expect(e.querySelector('[data-quiz-f="accepted"]').getAttribute('aria-invalid')).toBe('true');
  });

  it('the round trip: saved and opened again, its answers and rules are as written', async () => {
    await shortQuiz(['chlorophyll', 'Chlorophyll']);
    const sent = QuizBuilder._payload();
    await save();
    await reopen(made().id);
    expect(QuizBuilder.snapshot()).toBe('');
    const back = QuizBuilder._payload();
    back.questions.forEach(x => delete x.id);
    expect({ ...back, updated_at: null }).toEqual(sent);
    expect(back.questions[4].key.answer).toEqual(['chlorophyll', 'Chlorophyll']);
  });

  it('has no Explanation, as the board draws it, and saves none', async () => {
    const k = await shortQuiz(['chlorophyll']);
    expect(edit(k).textContent).not.toContain('Explanation');
    expect(edit(k).querySelector('[data-quiz-f="why"]')).toBeNull();
    expect(QuizBuilder._payload().questions[4].key.why).toBeNull();
  });

  it('no grey helper sentences, Title Case labels, and an icon on every worded button', async () => {
    const k = await shortQuiz(['chlorophyll']);
    click(edit(k).querySelector('[data-qc="spelling"]'));
    const e = edit(k);
    expect(e.querySelectorAll('.cm-hint, .qz-hint')).toHaveLength(0);
    expect(e.querySelectorAll('[placeholder]')).toHaveLength(0);
    const labels = Array.from(e.querySelectorAll('.qz-label, .qz-line-name')).map(x => x.textContent);
    expect(labels).toEqual(
      expect.arrayContaining(['Accepted Answers', 'Spelling', 'Other Answers', 'Test an Answer', 'Ignore Accents']),
    );
    const worded = Array.from(e.querySelectorAll('.qz-ans-list button, [data-qc="addAnswer"], [data-qc="spelling"]'));
    expect(worded.map(b => b.textContent.trim())).toEqual([
      '',
      'Add Accepted Answer',
      'SpellingIgnores Capitals and Extra Spaces',
    ]);
    worded.forEach(b => expect(b.querySelector('svg') !== null).toBe(true));
  });
});

/* Stage 4, slice T2: Fill in the Blanks (board Types2), behind the quizTypes build switch. */
describe('Fill in the Blanks in the Quiz Creator, with quizTypes on', () => {
  let wasDemo;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T18:00:00.000Z'));
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => true;
    localStorage.clear();
    FLAGS = ['quizzes', 'quizCreator2', 'quizTypes'];
  });
  afterEach(() => {
    closePages();
    clearClass(CID);
    vi.useRealTimers();
    window.isDemoMode = wasDemo;
    localStorage.clear();
    FLAGS = [];
  });
  const sentence = k => edit(k).querySelector('[data-quiz-f="sentence"]');
  const alts = k => Array.from(edit(k).querySelectorAll('[data-quiz-f="alt"]'));
  const words = k => Array.from(edit(k).querySelectorAll('.qz-blank-word')).map(x => x.textContent);
  /* The four kinds as writeQuiz writes them, then a Fill in the Blanks with its sentence typed. */
  async function blanksQuiz(text) {
    await newQuiz();
    writeQuiz();
    add('blanks');
    const k = q(4).k;
    type(edit(k).querySelector('.quiz-prompt'), 'Fill in the blanks.');
    type(sentence(k), text);
    return k;
  }
  const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it('is on the Add Question bar with its icon, and its Sentence makes the Blanks list as it is typed', async () => {
    const k = await blanksQuiz('Plants make food through [photosynthesis] in the [chloroplasts].');
    expect(mount().querySelector('.qz-add [data-v="blanks"] svg')).not.toBeNull();
    expect(open().querySelector('.qz-type .qz-mb-text').textContent).toBe('Fill in the Blanks');
    expect(words(k)).toEqual(['photosynthesis', 'chloroplasts']);
    expect(alts(k)).toHaveLength(2);
    // The sentence box keeps the focus while the list under it is drawn again.
    sentence(k).focus();
    type(sentence(k), 'Plants make food through [photosynthesis] in the [chloroplasts] of their [cells].');
    expect(document.activeElement).toBe(sentence(k));
    expect(words(k)).toEqual(['photosynthesis', 'chloroplasts', 'cells']);
    expect(mount().querySelector('#qz-per-' + k).textContent).toBe('0.33 Points per Blank');
    click(edit(k).querySelector('[data-qc="step"][data-v="1"]'));
    click(edit(k).querySelector('[data-qc="step"][data-v="1"]'));
    expect(mount().querySelector('#qz-per-' + k).textContent).toBe('1 Point per Blank');
  });

  it('its blanks, Also Accept, Spelling and Word Bank go into the body and key as the contract sets them', async () => {
    const k = await blanksQuiz('Plants make food through [photosynthesis] in the [ chloroplasts ].');
    type(alts(k)[1], ' chloroplast, Chloroplasts ,, chloroplast ');
    click(edit(k).querySelector('[data-qc="spelling"]'));
    click(edit(k).querySelector('[data-qc="spell"][data-v="ignore_caps"]'));
    expect(edit(k).querySelector('.qz-rule-val').textContent).toBe('Ignores Extra Spaces');
    const bank = () => edit(k).querySelector('[data-qc="bank"]');
    expect(bank().getAttribute('aria-checked')).toBe('false');
    click(bank());
    expect(bank().getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(bank());
    const p = QuizBuilder._payload();
    const out = p.questions[4];
    const [b1, b2] = out.body.parts.filter(x => typeof x === 'object').map(x => x.id);
    expect([b1, b2].every(id => V4.test(id))).toBe(true);
    expect(out).toMatchObject({ kind: 'blanks', prompt: 'Fill in the blanks.', points: 1 });
    expect(out.body).toEqual({
      parts: ['Plants make food through ', { id: b1 }, ' in the ', { id: b2 }, '.'],
      bank: ['chloroplasts', 'photosynthesis'],
    });
    expect(out.key).toEqual({
      answer: { [b1]: ['photosynthesis'], [b2]: ['chloroplasts', 'chloroplast', 'Chloroplasts'] },
      tolerance: null,
      why: null,
      rules: { ignore_caps: false, ignore_spaces: true, ignore_accents: false },
    });
    expect(QuizData.problem(p, [T1, T2])).toBeNull();
  });

  it('a blank keeps its id and Also Accept when the sentence changes around it', async () => {
    const k = await blanksQuiz('The [nucleus] holds the instructions.');
    type(alts(k)[0], 'nuclei');
    const first = q(4).ids[0];
    type(sentence(k), 'A [cell] has a [nucleus] that holds the instructions.');
    expect(alts(k).map(x => x.value)).toEqual(['', 'nuclei']);
    expect(q(4).ids[1]).toBe(first);
    expect(q(4).ids[0]).not.toBe(first);
    // A typo fixed in its word: matched by its place among those left.
    type(sentence(k), 'A [cell] has a [nucleos] that holds the instructions.');
    expect(q(4).ids[1]).toBe(first);
    expect(alts(k)[1].value).toBe('nuclei');
  });

  it('a save stops at a sentence it cannot keep, and says why beside it', async () => {
    const cases = [
      ['No blank here.', 'Make a blank: put its answer in brackets, like [photosynthesis].'],
      ['An [] blank.', 'Write the answer inside each pair of brackets.'],
      ['A [cell] and a stray ] bracket.', 'Use brackets only round a blank’s answer.'],
      [Array.from({ length: 21 }, (_, i) => '[w' + i + ']').join(' '), 'A sentence can have up to 20 blanks.'],
    ];
    const k = await blanksQuiz(cases[0][0]);
    const n = getAssessments(CID).length;
    for (const [text, said] of cases) {
      type(sentence(k), text);
      await save();
      expect(getAssessments(CID)).toHaveLength(n);
      expect(edit(k).querySelector('.quiz-err').textContent).toBe(said);
      expect(sentence(k).getAttribute('aria-invalid')).toBe('true');
    }
  });

  it('the round trip: saved and opened again, its sentence, blanks and rules are as written', async () => {
    const k = await blanksQuiz('Plants make food through [photosynthesis] in the [chloroplasts].');
    type(alts(k)[1], 'chloroplast');
    click(edit(k).querySelector('[data-qc="bank"]'));
    const sent = QuizBuilder._payload();
    await save();
    await reopen(made().id);
    expect(QuizBuilder.snapshot()).toBe('');
    const back = QuizBuilder._payload();
    back.questions.forEach(x => delete x.id);
    expect({ ...back, updated_at: null }).toEqual(sent);
    click(mount().querySelector('.quiz-row[data-k="' + q(4).k + '"]'));
    expect(sentence(q(4).k).value).toBe('Plants make food through [photosynthesis] in the [chloroplasts].');
    expect(alts(q(4).k).map(x => x.value)).toEqual(['', 'chloroplast']);
  });

  it('once answered: a blank cannot be added or removed; Also Accept changes the scores, named on the Undo', async () => {
    await blanksQuiz('Plants make food through [photosynthesis] in the [chloroplasts].');
    await save();
    const a = made();
    const saved = QuizData.get(CID, a.id).questions[4];
    const [b1, b2] = quizBlankIds(saved.body);
    sendTries(a.id, {
      [AVA]: [{ question_id: saved.id, answer: { [b1]: 'photosynthesis', [b2]: 'chloroplast' } }],
      [BEN]: [{ question_id: saved.id, answer: { [b1]: 'photosynthesis', [b2]: 'chloroplasts' } }],
    });
    await reopen(a.id);
    const k = q(4).k;
    click(mount().querySelector('.quiz-row[data-k="' + k + '"]'));
    type(sentence(k), 'Plants make food through [photosynthesis] in the [chloroplasts] of [cells].');
    await save();
    expect(edit(k).querySelector('.quiz-err').textContent).toBe(
      'Students have answered this question, so a blank can’t be added or removed.',
    );
    type(sentence(k), 'Plants make their food through [photosynthesis] in the [chloroplasts].');
    type(alts(k)[1], 'chloroplast');
    click(edit(k).querySelector('[data-qc="done"]'));
    expect(mount().querySelector('.qz-undo').textContent).toBe('Question 5 key changed. 1 score changes.Undo');
    expect(quizBlankIds(QuizBuilder._payload().questions[4].body)).toEqual([b1, b2]);
  });

  it('Preview as a Student: the Word Bank and a box in each blank, every one the same', async () => {
    const k = await blanksQuiz('Plants make food through [photosynthesis] in the [chloroplasts].');
    click(edit(k).querySelector('[data-qc="bank"]'));
    click(mount().querySelector('[data-qc="preview"]'));
    const pv = mount().querySelectorAll('.qz-pv-q')[4];
    expect(Array.from(pv.querySelectorAll('.qz-pv-bank li')).map(x => x.textContent)).toEqual([
      'chloroplasts',
      'photosynthesis',
    ]);
    expect(pv.querySelectorAll('.qz-pv-gap')).toHaveLength(2);
    expect(pv.querySelector('.qz-pv-sent').textContent).toBe('Plants make food through  in the .');
  });

  it('no grey helper text, Title Case labels, and an icon on Make a Blank', async () => {
    const k = await blanksQuiz('Plants make food through [photosynthesis].');
    click(edit(k).querySelector('[data-qc="spelling"]'));
    const e = edit(k);
    expect(e.querySelectorAll('.cm-hint, .qz-hint')).toHaveLength(0);
    expect(e.querySelectorAll('[placeholder]')).toHaveLength(0);
    const labels = Array.from(e.querySelectorAll('.qz-label, .qz-line-name')).map(x => x.textContent);
    expect(labels).toEqual(
      expect.arrayContaining(['Sentence', 'Blanks', 'Also Accept', 'Spelling', 'Word Bank', 'Ignore Accents']),
    );
    expect(e.textContent).not.toContain('Explanation');
    const make = e.querySelector('[data-qc="makeBlank"]');
    expect(make.textContent).toBe('Make a Blank');
    expect(make.querySelector('svg')).not.toBeNull();
  });
});

/* Stage 4, slice T3: Matching (board Types2), behind the quizTypes build switch. */
describe('Matching in the Quiz Creator, with quizTypes on', () => {
  let wasDemo;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T18:00:00.000Z'));
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => true;
    localStorage.clear();
    FLAGS = ['quizzes', 'quizCreator2', 'quizTypes'];
  });
  afterEach(() => {
    closePages();
    clearClass(CID);
    vi.useRealTimers();
    window.isDemoMode = wasDemo;
    localStorage.clear();
    FLAGS = [];
  });
  const boxes = (k, f) => Array.from(edit(k).querySelectorAll('[data-quiz-f="' + f + '"]'));
  const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const TOOLS = [
    ['Ruler', 'Length'],
    ['Thermometer', 'Temperature'],
    ['Balance', 'Mass'],
  ];
  /* The four kinds as writeQuiz writes them, then a Matching with its pairs typed and one Extra Match. */
  async function matchQuiz() {
    await newQuiz();
    writeQuiz();
    add('match');
    const k = q(4).k;
    type(edit(k).querySelector('.quiz-prompt'), 'Match each tool to what it measures.');
    click(edit(k).querySelector('[data-qc="addPair"]'));
    TOOLS.forEach(([l, r], j) => {
      type(boxes(k, 'pairL')[j], l);
      type(boxes(k, 'pairR')[j], r);
    });
    click(edit(k).querySelector('[data-qc="addDecoy"]'));
    type(boxes(k, 'decoy')[0], 'Volume');
    return k;
  }

  it('is on the Add Question bar with its icon; two pairs to start, Each Pair, its share of the points', async () => {
    await newQuiz();
    add('match');
    const k = model().qs.slice(-1)[0].k;
    expect(mount().querySelector('.qz-add [data-v="match"] svg')).not.toBeNull();
    expect(open().querySelector('.qz-type .qz-mb-text').textContent).toBe('Matching');
    expect(boxes(k, 'pairL')).toHaveLength(2);
    expect(edit(k).querySelectorAll('[data-qc="rmPair"][disabled]')).toHaveLength(2);
    expect(edit(k).querySelector('[data-qc="score"][data-v="each"]').getAttribute('aria-checked')).toBe('true');
    expect(mount().querySelector('#qz-per-' + k).textContent).toBe('0.5 Points per Pair');
    click(edit(k).querySelector('[data-qc="addPair"]'));
    expect(document.activeElement).toBe(boxes(k, 'pairL')[2]);
    expect(mount().querySelector('#qz-per-' + k).textContent).toBe('0.33 Points per Pair');
    click(edit(k).querySelector('[data-qc="score"][data-v="all"]'));
    expect(mount().querySelector('#qz-per-' + k)).toBeNull();
    click(edit(k).querySelector('[data-qc="score"][data-v="each"]'));
    expect(mount().querySelector('#qz-per-' + k).textContent).toBe('0.33 Points per Pair');
  });

  it('its pairs, Extra Matches, Matches Can Repeat and Scoring go into the matches, body and key as the contract sets them', async () => {
    const k = await matchQuiz();
    click(edit(k).querySelector('[data-qc="score"][data-v="all"]'));
    const p = QuizBuilder._payload();
    const out = p.questions[4];
    expect(out).toMatchObject({ kind: 'match', prompt: 'Match each tool to what it measures.', points: 1 });
    expect(out.choices.map(c => c.text)).toEqual(['Length', 'Temperature', 'Mass', 'Volume']);
    expect(out.body.items.map(x => x.text)).toEqual(['Ruler', 'Thermometer', 'Balance']);
    expect(out.body.reuse).toBe(false);
    expect([...out.choices, ...out.body.items].every(x => V4.test(x.id))).toBe(true);
    const [i1, i2, i3] = out.body.items.map(x => x.id);
    const [m1, m2, m3] = out.choices.map(x => x.id);
    expect(out.key).toEqual({
      answer: { [i1]: m1, [i2]: m2, [i3]: m3 },
      tolerance: null,
      why: null,
      rules: { score: 'all' },
    });
    expect(QuizData.problem(p, [T1, T2])).toBeNull();
    // Matches Can Repeat: two prompts whose matches read the same share one match.
    type(boxes(k, 'pairR')[2], 'Length');
    click(edit(k).querySelector('[data-qc="reuse"]'));
    const again = QuizBuilder._payload().questions[4];
    expect(again.choices.map(c => c.text)).toEqual(['Length', 'Temperature', 'Volume']);
    expect(again.key.answer[i3]).toBe(again.key.answer[i1]);
    expect(QuizData.problem(QuizBuilder._payload(), [T1, T2])).toBeNull();
  });

  it('a save stops at pairs it cannot keep, and says why beside them', async () => {
    const k = await matchQuiz();
    const n = getAssessments(CID).length;
    const cases = [
      [() => type(boxes(k, 'pairR')[1], ''), 'pairs', 'Write each prompt and its match.'],
      [
        () => type(boxes(k, 'pairR')[1], 'Length'),
        'pairs',
        'Each match is used once. Turn on Matches Can Repeat to use one for two prompts.',
      ],
      [
        () => {
          type(boxes(k, 'pairR')[1], 'Temperature');
          type(boxes(k, 'decoy')[0], 'Mass');
        },
        'decoys',
        'An extra match can’t be the same as a match.',
      ],
      [() => type(boxes(k, 'decoy')[0], ' '), 'decoys', 'Write each extra match, or remove it.'],
    ];
    for (const [change, field, said] of cases) {
      change();
      await save();
      expect(getAssessments(CID)).toHaveLength(n);
      expect(edit(k).querySelector('#quiz-err-' + k + '-' + field).textContent).toBe(said);
    }
  });

  it('the round trip: saved and opened again, its pairs, Extra Matches and Scoring are as written', async () => {
    const k = await matchQuiz();
    click(edit(k).querySelector('[data-qc="score"][data-v="all"]'));
    const sent = QuizBuilder._payload();
    await save();
    await reopen(made().id);
    expect(QuizBuilder.snapshot()).toBe('');
    const back = QuizBuilder._payload();
    back.questions.forEach(x => delete x.id);
    expect({ ...back, updated_at: null }).toEqual(sent);
    click(mount().querySelector('.quiz-row[data-k="' + q(4).k + '"]'));
    expect(boxes(q(4).k, 'pairL').map(x => x.value)).toEqual(['Ruler', 'Thermometer', 'Balance']);
    expect(boxes(q(4).k, 'decoy').map(x => x.value)).toEqual(['Volume']);
    expect(edit(q(4).k).querySelector('[data-qc="score"][data-v="all"]').getAttribute('aria-checked')).toBe('true');
  });

  it('once answered: no pair added or removed; a match reworded keeps its id; Scoring changes a score, named on the Undo', async () => {
    await matchQuiz();
    await save();
    const a = made();
    const saved = QuizData.get(CID, a.id).questions[4];
    const [i1, i2, i3] = saved.body.items.map(x => x.id);
    const [m1, m2, m3, m4] = saved.choices.map(x => x.id);
    sendTries(a.id, {
      [AVA]: [{ question_id: saved.id, answer: { [i1]: m1, [i2]: m2, [i3]: m4 } }],
      [BEN]: [{ question_id: saved.id, answer: { [i1]: m1, [i2]: m2, [i3]: m3 } }],
    });
    await reopen(a.id);
    const k = q(4).k;
    click(mount().querySelector('.quiz-row[data-k="' + k + '"]'));
    click(edit(k).querySelector('[data-qc="addPair"]'));
    type(boxes(k, 'pairL')[3], 'Clock');
    type(boxes(k, 'pairR')[3], 'Time');
    await save();
    expect(edit(k).querySelector('#quiz-err-' + k + '-pairs').textContent).toBe(
      'Students have answered this question, so a pair or a match can’t be added or removed.',
    );
    click(edit(k).querySelector('[data-qc="rmPair"][data-v="3"]'));
    type(boxes(k, 'pairR')[0], 'Length in cm');
    click(edit(k).querySelector('[data-qc="score"][data-v="all"]'));
    click(edit(k).querySelector('[data-qc="done"]'));
    expect(mount().querySelector('.qz-undo').textContent).toBe('Question 5 key changed. 1 score changes.Undo');
    const out = QuizBuilder._payload().questions[4];
    expect(out.body.items.map(x => x.id)).toEqual([i1, i2, i3]);
    expect(out.choices.map(x => x.id)).toEqual([m1, m2, m3, m4]);
    expect(out.choices[0].text).toBe('Length in cm');
  });

  it('Preview as a Student: each prompt with a closed drop-down', async () => {
    await matchQuiz();
    click(mount().querySelector('[data-qc="preview"]'));
    const pv = mount().querySelectorAll('.qz-pv-q')[4];
    const prompts = Array.from(pv.querySelectorAll('.qz-pv-match li > span:first-child')).map(x => x.textContent);
    expect(prompts).toEqual(['Ruler', 'Thermometer', 'Balance']);
    expect(Array.from(pv.querySelectorAll('.qz-pv-sel')).map(x => x.textContent)).toEqual([
      'Choose',
      'Choose',
      'Choose',
    ]);
  });

  it('no grey helper text, Title Case labels, no Explanation, and an icon on every worded button', async () => {
    const k = await matchQuiz();
    const e = edit(k);
    expect(e.querySelectorAll('.cm-hint, .qz-hint')).toHaveLength(0);
    expect(e.querySelectorAll('[placeholder]')).toHaveLength(0);
    const labels = Array.from(e.querySelectorAll('.qz-label, .qz-line-name')).map(x => x.textContent);
    expect(labels).toEqual(
      expect.arrayContaining(['Prompt', 'Match', 'Extra Matches', 'Matches Can Repeat', 'Scoring']),
    );
    expect(e.textContent).not.toContain('Explanation');
    const worded = Array.from(e.querySelectorAll('[data-qc="addPair"], [data-qc="addDecoy"]'));
    expect(worded.map(b => b.textContent)).toEqual(['Add Pair', 'Add Extra Match']);
    worded.forEach(b => expect(b.querySelector('svg')).not.toBeNull());
    expect(e.querySelector('[data-qc="rmPair"]').getAttribute('aria-label')).toBe('Remove pair 1');
  });
});

describe('Ordering in the Quiz Creator, with quizTypes on', () => {
  let wasDemo;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T18:00:00.000Z'));
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => true;
    localStorage.clear();
    FLAGS = ['quizzes', 'quizCreator2', 'quizTypes'];
  });
  afterEach(() => {
    closePages();
    clearClass(CID);
    vi.useRealTimers();
    window.isDemoMode = wasDemo;
    localStorage.clear();
    FLAGS = [];
  });
  const items = k => Array.from(edit(k).querySelectorAll('[data-quiz-f="item"]'));
  const words = k => items(k).map(x => x.value);
  const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const STEPS = ['Arrest', 'Charge laid', 'First appearance', 'Trial'];
  /* The four kinds as writeQuiz writes them, then an Ordering with its four steps typed in the right order. */
  async function orderQuiz() {
    await newQuiz();
    writeQuiz();
    add('order');
    const k = q(4).k;
    type(edit(k).querySelector('.quiz-prompt'), 'Put the steps of Sam’s case in order.');
    click(edit(k).querySelector('[data-qc="addItem"]'));
    click(edit(k).querySelector('[data-qc="addItem"]'));
    STEPS.forEach((t, j) => type(items(k)[j], t));
    return k;
  }

  it('is on the Add Question bar with its icon; two items to start, Partial Credit; Add Item focuses the new one', async () => {
    await newQuiz();
    add('order');
    const k = model().qs.slice(-1)[0].k;
    expect(mount().querySelector('.qz-add [data-v="order"] svg')).not.toBeNull();
    expect(open().querySelector('.qz-type .qz-mb-text').textContent).toBe('Ordering');
    expect(items(k)).toHaveLength(2);
    expect(edit(k).querySelectorAll('[data-qc="rmItem"][disabled]')).toHaveLength(2);
    expect(edit(k).querySelector('[data-qc="score"][data-v="steps"]').getAttribute('aria-checked')).toBe('true');
    expect(edit(k).querySelector('[data-qc="itemUp"][data-v="0"]').disabled).toBe(true);
    expect(edit(k).querySelector('[data-qc="itemDown"][data-v="1"]').disabled).toBe(true);
    click(edit(k).querySelector('[data-qc="addItem"]'));
    expect(document.activeElement).toBe(items(k)[2]);
    expect(edit(k).querySelectorAll('[data-qc="rmItem"]:not([disabled])')).toHaveLength(3);
  });

  it('a Choice switched to Ordering keeps its choices as the items', async () => {
    await newQuiz();
    writeQuiz();
    const k = q(0).k;
    click(mount().querySelector('.quiz-row[data-k="' + k + '"]'));
    const was = q(0).choices.map(c => c.text);
    kind(k, 'order');
    expect(words(k)).toEqual(was);
  });

  it('Move Up and Move Down change the right order, keep the focus on the item, and say where it landed', async () => {
    const k = await orderQuiz();
    click(edit(k).querySelector('[data-qc="itemDown"][data-v="1"]'));
    expect(words(k)).toEqual(['Arrest', 'First appearance', 'Charge laid', 'Trial']);
    expect(document.activeElement).toBe(edit(k).querySelector('[data-qc="itemDown"][data-v="2"]'));
    expect(document.getElementById('qz-order-said').textContent).toBe('Charge laid moved to 3 of 4.');
    // Down again lands it last: its Move Down is off there, so the focus goes to its Move Up.
    click(edit(k).querySelector('[data-qc="itemDown"][data-v="2"]'));
    expect(words(k)).toEqual(['Arrest', 'First appearance', 'Trial', 'Charge laid']);
    expect(document.activeElement).toBe(edit(k).querySelector('[data-qc="itemUp"][data-v="3"]'));
    click(edit(k).querySelector('[data-qc="itemUp"][data-v="3"]'));
    click(edit(k).querySelector('[data-qc="itemUp"][data-v="2"]'));
    expect(words(k)).toEqual(STEPS);
    expect(document.getElementById('qz-order-said').textContent).toBe('Charge laid moved to 2 of 4.');
  });

  it('its items and Scoring go into the choices and key as the contract sets them', async () => {
    const k = await orderQuiz();
    const p = QuizBuilder._payload();
    const out = p.questions[4];
    expect(out).toMatchObject({ kind: 'order', prompt: 'Put the steps of Sam’s case in order.', points: 1 });
    expect(out.choices.map(c => c.text)).toEqual(STEPS);
    expect(out.choices.every(c => V4.test(c.id))).toBe(true);
    expect(out.body).toBeUndefined();
    expect(out.key).toEqual({
      answer: out.choices.map(c => c.id),
      tolerance: null,
      why: null,
      rules: { score: 'steps' },
    });
    expect(QuizData.problem(p, [T1, T2])).toBeNull();
    click(edit(k).querySelector('[data-qc="score"][data-v="all"]'));
    click(edit(k).querySelector('[data-qc="itemUp"][data-v="3"]'));
    const again = QuizBuilder._payload().questions[4];
    expect(again.choices.map(c => c.text)).toEqual(['Arrest', 'Charge laid', 'Trial', 'First appearance']);
    expect(again.key.answer).toEqual(again.choices.map(c => c.id));
    expect(again.key.rules).toEqual({ score: 'all' });
  });

  it('a save stops at items it cannot keep, and says why beside them', async () => {
    const k = await orderQuiz();
    const n = getAssessments(CID).length;
    const cases = [
      [() => type(items(k)[1], ' '), 'Write each item, or remove the empty one.'],
      [() => type(items(k)[1], 'Arrest'), 'Two items read the same. Make each one different.'],
    ];
    for (const [change, said] of cases) {
      change();
      await save();
      expect(getAssessments(CID)).toHaveLength(n);
      expect(edit(k).querySelector('#quiz-err-' + k + '-items').textContent).toBe(said);
    }
  });

  it('the round trip: saved and opened again, its items in the right order and Scoring are as written', async () => {
    const k = await orderQuiz();
    click(edit(k).querySelector('[data-qc="score"][data-v="all"]'));
    const sent = QuizBuilder._payload();
    await save();
    await reopen(made().id);
    expect(QuizBuilder.snapshot()).toBe('');
    const back = QuizBuilder._payload();
    back.questions.forEach(x => delete x.id);
    expect({ ...back, updated_at: null }).toEqual(sent);
    click(mount().querySelector('.quiz-row[data-k="' + q(4).k + '"]'));
    expect(words(q(4).k)).toEqual(STEPS);
    expect(edit(q(4).k).querySelector('[data-qc="score"][data-v="all"]').getAttribute('aria-checked')).toBe('true');
  });

  it('once answered: no item added or removed; a move changes the key and the scores, named on the Undo', async () => {
    await orderQuiz();
    await save();
    const a = made();
    const saved = QuizData.get(CID, a.id).questions[4];
    const [s1, s2, s3, s4] = saved.choices.map(x => x.id);
    sendTries(a.id, {
      [AVA]: [{ question_id: saved.id, answer: [s1, s2, s4, s3] }],
      [BEN]: [{ question_id: saved.id, answer: [s1, s2, s3, s4] }],
    });
    await reopen(a.id);
    const k = q(4).k;
    click(mount().querySelector('.quiz-row[data-k="' + k + '"]'));
    expect(edit(k).querySelector('[data-qc="addItem"]')).toBeNull();
    expect(edit(k).querySelectorAll('[data-qc="rmItem"]:not([disabled])')).toHaveLength(0);
    // First appearance and Trial swapped in the key: Ava's order is now the right one, Ben's is not.
    click(edit(k).querySelector('[data-qc="itemDown"][data-v="2"]'));
    type(items(k)[0], 'Arrested');
    click(edit(k).querySelector('[data-qc="done"]'));
    expect(mount().querySelector('.qz-undo').textContent).toBe('Question 5 key changed. 2 scores change.Undo');
    const out = QuizBuilder._payload().questions[4];
    expect(out.choices.map(x => x.id)).toEqual([s1, s2, s4, s3]);
    expect(out.key.answer).toEqual([s1, s2, s4, s3]);
    expect(out.choices[0].text).toBe('Arrested');
  });

  it('Preview as a Student: the items mixed, each with its grip and arrows, nothing to press', async () => {
    await orderQuiz();
    // Fixed ids, so the draw is known: md5('preview' || id) puts them 3, 4, 1, 2, never the right order by chance.
    const ids = ['step-1', 'step-2', 'step-3', 'step-4'];
    q(4).choices.forEach((c, i) => (c.id = ids[i]));
    expect(quizItemOrder(ids, [], 'preview')).toEqual(['step-3', 'step-4', 'step-1', 'step-2']);
    click(mount().querySelector('[data-qc="preview"]'));
    const pv = mount().querySelectorAll('.qz-pv-q')[4];
    const shown = Array.from(pv.querySelectorAll('.qz-pv-ord-t')).map(x => x.textContent);
    expect(shown).toEqual([STEPS[2], STEPS[3], STEPS[0], STEPS[1]]);
    expect(pv.querySelectorAll('.qz-pv-ord li .qz-pv-mv svg')).toHaveLength(8);
    expect(pv.querySelectorAll('button')).toHaveLength(0);
  });

  it('no grey helper text, Title Case labels, no Explanation, and an icon on every button', async () => {
    const k = await orderQuiz();
    const e = edit(k);
    expect(e.querySelectorAll('.cm-hint, .qz-hint')).toHaveLength(0);
    expect(e.querySelectorAll('[placeholder]')).toHaveLength(0);
    const labels = Array.from(e.querySelectorAll('.qz-label, .qz-line-name')).map(x => x.textContent);
    expect(labels).toEqual(expect.arrayContaining(['Right Order', 'Scoring']));
    expect(e.textContent).not.toContain('Explanation');
    expect(Array.from(e.querySelectorAll('[data-qc="score"]')).map(b => b.textContent)).toEqual([
      'Partial Credit',
      'All or Nothing',
    ]);
    const add = e.querySelector('[data-qc="addItem"]');
    expect(add.textContent).toBe('Add Item');
    expect(add.querySelector('svg')).not.toBeNull();
    const icons = Array.from(e.querySelectorAll('.qz-ord-row .qz-icon'));
    expect(icons).toHaveLength(12);
    icons.forEach(b => expect(b.querySelector('svg')).not.toBeNull());
    expect(icons.slice(0, 3).map(b => b.getAttribute('aria-label'))).toEqual([
      'Move item 1 up',
      'Move item 1 down',
      'Remove item 1',
    ]);
  });
});

describe('Number With a Unit in the Quiz Creator, with quizTypes on', () => {
  let wasDemo;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T18:00:00.000Z'));
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => true;
    localStorage.clear();
    FLAGS = ['quizzes', 'quizCreator2', 'quizTypes'];
  });
  afterEach(() => {
    closePages();
    clearClass(CID);
    vi.useRealTimers();
    window.isDemoMode = wasDemo;
    localStorage.clear();
    FLAGS = [];
  });
  const box = (k, f) => edit(k).querySelector('[data-quiz-f="' + f + '"]');
  const row = (k, v) => edit(k).querySelector('[data-num="' + v + '"]');
  const shown = k => ['frac', 'unitReq', 'missing'].filter(v => !row(k, v).hasAttribute('hidden'));
  const chip = k => edit(k).querySelector('.quiz-range').textContent;
  /* The four kinds as writeQuiz writes them, then a Number: 2.25 cups. */
  async function unitQuiz() {
    await newQuiz();
    writeQuiz();
    add('choice');
    const k = q(4).k;
    kind(k, 'number');
    type(edit(k).querySelector('.quiz-prompt'), 'One batch uses 3/4 cup of flour. How much do 3 batches use?');
    type(box(k, 'answer'), '2.25');
    type(box(k, 'unit'), 'cups');
    return k;
  }

  it('Unit sits beside Right Answer and Within; each switch shows only when it applies, and typing keeps the focus', async () => {
    await newQuiz();
    add('choice');
    const k = q(1).k;
    kind(k, 'number');
    const labels = Array.from(edit(k).querySelectorAll('.qz-nums .qz-label')).map(x => x.textContent);
    expect(labels).toEqual(['Right Answer', 'Within', 'Unit']);
    // No grey words in the boxes: an empty Unit is none, and an empty Within is exactly, as the chip says.
    expect(edit(k).querySelectorAll('.qz-nums [placeholder]')).toHaveLength(0);
    type(box(k, 'answer'), '3');
    expect(edit(k).querySelector('.quiz-range').textContent).toBe('Accepts 3 Only');
    type(box(k, 'answer'), '');
    expect(box(k, 'unit').getAttribute('maxlength')).toBe('20');
    expect(shown(k)).toEqual([]);
    // A right answer that is a fraction over 2 to 16, with no Within: Fractions Accepted.
    box(k, 'answer').focus();
    type(box(k, 'answer'), '2.25');
    expect(shown(k)).toEqual(['frac']);
    expect(document.activeElement).toBe(box(k, 'answer'));
    type(box(k, 'within'), '0.01');
    expect(shown(k)).toEqual([]);
    type(box(k, 'within'), '');
    type(box(k, 'answer'), '3');
    expect(shown(k)).toEqual([]);
    // A unit: Unit Required; on, Missing Unit, To Assess to start.
    box(k, 'unit').focus();
    type(box(k, 'unit'), 'cups');
    expect(shown(k)).toEqual(['unitReq']);
    expect(document.activeElement).toBe(box(k, 'unit'));
    click(edit(k).querySelector('[data-qc="unitReq"]'));
    expect(edit(k).querySelector('[data-qc="unitReq"]').getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(edit(k).querySelector('[data-qc="unitReq"]'));
    expect(shown(k)).toEqual(['unitReq', 'missing']);
    expect(edit(k).querySelector('[data-qc="missing"][data-v="assess"]').getAttribute('aria-checked')).toBe('true');
  });

  it('the chip names each form Fractions Accepted takes', async () => {
    const k = await unitQuiz();
    expect(chip(k)).toBe('Accepts 2.25 Only');
    click(edit(k).querySelector('[data-qc="frac"]'));
    expect(chip(k)).toBe('Accepts 2.25, 9/4 or 2 1/4');
    type(box(k, 'answer'), '0.5');
    expect(chip(k)).toBe('Accepts 0.5 or 1/2');
  });

  it('its unit, Fractions and rules go into the body and key as the contract sets them', async () => {
    const k = await unitQuiz();
    click(edit(k).querySelector('[data-qc="frac"]'));
    click(edit(k).querySelector('[data-qc="unitReq"]'));
    click(edit(k).querySelector('[data-qc="missing"][data-v="wrong"]'));
    const p = QuizBuilder._payload();
    expect(p.questions[4]).toMatchObject({
      kind: 'number',
      body: { unit: 'cups', fractions: true },
      key: { answer: 2.25, tolerance: null, why: null, rules: { unit_required: true, missing_unit: 'wrong' } },
    });
    expect(QuizData.problem(p, [T1, T2])).toBeNull();
    // Within typed: Fractions Accepted is not dropped behind the teacher's back. Its switch stays in sight, on, and
    // it is saved until the teacher turns it off.
    type(box(k, 'within'), '0.05');
    expect(shown(k)).toEqual(['frac', 'unitReq', 'missing']);
    expect(edit(k).querySelector('[data-qc="frac"]').getAttribute('aria-checked')).toBe('true');
    expect(QuizBuilder._payload().questions[4].body).toEqual({ unit: 'cups', fractions: true });
    expect(QuizData.problem(QuizBuilder._payload(), [T1, T2])).toBeNull();
    click(edit(k).querySelector('[data-qc="frac"]'));
    expect(shown(k)).toEqual(['unitReq', 'missing']);
    expect(QuizBuilder._payload().questions[4].body).toEqual({ unit: 'cups' });
    // No unit and no Fractions: no body and no rules, as a plain Number has always been saved.
    type(box(k, 'unit'), '  ');
    const plain = QuizBuilder._payload().questions[4];
    expect(plain.body).toBeUndefined();
    expect(plain.key).toEqual({ answer: 2.25, tolerance: 0.05, why: null });
    expect(QuizBuilder._payload().questions[2].body).toBeUndefined();
  });

  it('a unit past 20 characters stops the save, and says why beside it', async () => {
    const k = await unitQuiz();
    const n = getAssessments(CID).length;
    type(box(k, 'unit'), 'centimetres per second');
    await save();
    expect(getAssessments(CID)).toHaveLength(n);
    expect(edit(k).querySelector('#quiz-err-' + k + '-unit').textContent).toBe('A unit can be up to 20 characters.');
  });

  it('the round trip: saved and opened again, its unit and switches are as written', async () => {
    const k = await unitQuiz();
    click(edit(k).querySelector('[data-qc="frac"]'));
    click(edit(k).querySelector('[data-qc="unitReq"]'));
    const sent = QuizBuilder._payload();
    await save();
    await reopen(made().id);
    expect(QuizBuilder.snapshot()).toBe('');
    const back = QuizBuilder._payload();
    back.questions.forEach(x => delete x.id);
    expect({ ...back, updated_at: null }).toEqual(sent);
    click(mount().querySelector('.quiz-row[data-k="' + q(4).k + '"]'));
    expect(box(q(4).k, 'unit').value).toBe('cups');
    expect(shown(q(4).k)).toEqual(['frac', 'unitReq', 'missing']);
  });

  it('once answered, the unit and Fractions Accepted that read the typed answers stay: no answer turns Wrong', async () => {
    const k0 = await unitQuiz();
    click(edit(k0).querySelector('[data-qc="frac"]'));
    await save();
    const a = made();
    const saved = QuizData.get(CID, a.id).questions[4];
    sendTries(a.id, {
      [AVA]: [{ question_id: saved.id, answer: '9/4 cups' }],
      [BEN]: [{ question_id: saved.id, answer: '2.25 cups' }],
    });
    await reopen(a.id);
    const k = q(4).k;
    click(mount().querySelector('.quiz-row[data-k="' + k + '"]'));
    // Fractions Accepted is on and locked: a press does nothing, and Within typed does not drop it.
    const frac = () => edit(k).querySelector('[data-qc="frac"]');
    expect(frac().getAttribute('aria-checked')).toBe('true');
    expect(frac().hasAttribute('disabled')).toBe(true);
    click(frac());
    expect(frac().getAttribute('aria-checked')).toBe('true');
    type(box(k, 'within'), '0.05');
    expect(shown(k)).toContain('frac');
    expect(QuizBuilder._payload().questions[4].body).toEqual({ unit: 'cups', fractions: true });
    // Ava's 9/4 cups is still read as 2.25 cups: right, as before.
    const q4 = QuizBuilder._payload().questions[4];
    expect(quizNumberResult(q4, '9/4 cups', q4.key)).toBe('right');
    type(box(k, 'within'), '');
    // The unit can be reworded, never removed: the save stops and says why beside it.
    type(box(k, 'unit'), 'Cups');
    expect(QuizBuilder._payload().questions[4].body).toEqual({ unit: 'Cups', fractions: true });
    type(box(k, 'unit'), '');
    const n = QuizData.get(CID, a.id).questions[4];
    await save();
    expect(QuizData.get(CID, a.id).questions[4].body).toEqual(n.body);
    expect(edit(k).querySelector('#quiz-err-' + k + '-unit').textContent).toBe(
      'Students have answered this question, so its unit can be reworded but not removed.',
    );
  });

  it('once answered, Unit Required turned on changes the scores, named on the Undo', async () => {
    const k0 = await unitQuiz();
    click(edit(k0).querySelector('[data-qc="frac"]'));
    await save();
    const a = made();
    const saved = QuizData.get(CID, a.id).questions[4];
    sendTries(a.id, {
      [AVA]: [{ question_id: saved.id, answer: '2 1/4' }],
      [BEN]: [{ question_id: saved.id, answer: '2.25 cups' }],
    });
    await reopen(a.id);
    const k = q(4).k;
    click(mount().querySelector('.quiz-row[data-k="' + k + '"]'));
    // Ava's 2 1/4 with no unit was right; with the unit required, and Missing Unit Wrong, it is not.
    click(edit(k).querySelector('[data-qc="unitReq"]'));
    click(edit(k).querySelector('[data-qc="missing"][data-v="wrong"]'));
    click(edit(k).querySelector('[data-qc="done"]'));
    expect(mount().querySelector('.qz-undo').textContent).toBe('Question 5 key changed. 1 score changes.Undo');
  });

  it('Preview as a Student: the box with its unit beside it, nothing to press', async () => {
    await unitQuiz();
    click(mount().querySelector('[data-qc="preview"]'));
    const pv = mount().querySelectorAll('.qz-pv-q')[4];
    expect(pv.querySelector('.qz-pv-line .qz-pv-box')).not.toBeNull();
    expect(pv.querySelector('.qz-pv-unit').textContent).toBe('cups');
    expect(mount().querySelectorAll('.qz-pv-q')[2].querySelector('.qz-pv-unit')).toBeNull();
    expect(pv.querySelectorAll('button, input')).toHaveLength(0);
  });

  it('Preview as a Student with Unit Required: the box with no unit, which the student types (2026120805)', async () => {
    const k = await unitQuiz();
    click(edit(k).querySelector('[data-qc="unitReq"]'));
    click(edit(k).querySelector('[data-qc="done"]'));
    click(mount().querySelector('[data-qc="preview"]'));
    const pv = mount().querySelectorAll('.qz-pv-q')[4];
    expect(pv.querySelector('.qz-pv-line .qz-pv-box')).not.toBeNull();
    expect(pv.querySelector('.qz-pv-unit')).toBeNull();
  });

  it('no grey helper text, Title Case labels, and the Missing Unit choices as drawn', async () => {
    const k = await unitQuiz();
    click(edit(k).querySelector('[data-qc="unitReq"]'));
    const e = edit(k);
    expect(e.querySelectorAll('.cm-hint, .qz-hint')).toHaveLength(0);
    const names = Array.from(e.querySelectorAll('.qz-rules .qz-line-name')).map(x => x.textContent);
    expect(names).toEqual(['Fractions Accepted', 'Unit Required', 'Missing Unit']);
    expect(Array.from(e.querySelectorAll('[data-qc="missing"]')).map(b => b.textContent)).toEqual([
      'Wrong',
      'To Assess',
    ]);
    e.querySelectorAll('.qz-rules [role="switch"]').forEach(s =>
      expect(s.getAttribute('aria-labelledby')).toBeTruthy(),
    );
  });

  it('with quizTypes off, a Number is as it was: no Unit and no switches', async () => {
    FLAGS = ['quizzes', 'quizCreator2', '!quizTypes'];
    await newQuiz();
    writeQuiz();
    click(mount().querySelector('.quiz-row[data-k="' + q(2).k + '"]'));
    expect(box(q(2).k, 'unit')).toBeNull();
    expect(edit(q(2).k).querySelector('[data-num]')).toBeNull();
    expect(QuizBuilder._payload().questions[2].key).toEqual({ answer: 12.5, tolerance: 0.1, why: null });
  });
});

describe('a Passage in the Quiz Creator, with quizTypes on', () => {
  let wasDemo;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T18:00:00.000Z'));
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => true;
    localStorage.clear();
    FLAGS = ['quizzes', 'quizCreator2', 'quizTypes'];
  });
  afterEach(() => {
    closePages();
    clearClass(CID);
    vi.useRealTimers();
    window.isDemoMode = wasDemo;
    localStorage.clear();
    FLAGS = [];
  });
  const ps = () => mount().querySelector('.qz-ps-edit');
  const row = () => mount().querySelector('.qz-ps-row');
  // A ⋯ menu open (pressed again it would close), then its item.
  const menuOf = (k, qc) => {
    const btn = mount().querySelector('[data-qc="menu"][data-v="row:' + k + '"]');
    if (btn.getAttribute('aria-expanded') !== 'true') click(btn);
    return mount().querySelector('.qz-menu [data-qc="' + qc + '"]');
  };
  const order = () => model().qs.map(x => x.prompt);
  /* writeQuiz's four, then a passage with two True or False questions under it. */
  async function passageQuiz() {
    await newQuiz();
    writeQuiz();
    click(mount().querySelector('[data-qc="psNew"]'));
    type(ps().querySelector('.qz-ps-title'), 'The Backpack Search');
    type(ps().querySelector('.qz-ps-text'), 'Police stopped a car.\n\nThe judge left the evidence out.');
    for (const [prompt, tf] of [
      ['The officer asked first.', 'False'],
      ['The judge left the evidence out.', 'True'],
    ]) {
      if (!ps()) click(row());
      click(ps().querySelector('[data-qc="psAdd"]'));
      const k = model().open;
      kind(k, 'true_false');
      type(edit(k).querySelector('.quiz-prompt'), prompt);
      click(edit(k).querySelector('[data-quiz-tf="' + tf + '"]'));
      click(edit(k).querySelector('[data-qc="done"]'));
    }
    return model().passages[0];
  }

  it('Add Passage opens it as the board draws it: Title, Passage, Questions Under This Passage, each named', async () => {
    await newQuiz();
    const btn = mount().querySelector('.qz-add [data-qc="psNew"]');
    expect(btn.textContent).toBe('Passage');
    expect(btn.querySelector('svg')).not.toBeNull();
    click(btn);
    const e = ps();
    expect(e.getAttribute('role')).toBe('group');
    expect(document.getElementById(e.getAttribute('aria-labelledby')).textContent).toBe('Passage');
    expect(document.activeElement).toBe(e.querySelector('.qz-ps-title'));
    expect(e.querySelector('.qz-ps-title').getAttribute('aria-label')).toBe('Passage Title');
    expect(e.querySelector('.qz-ps-title').getAttribute('maxlength')).toBe('200');
    expect(e.querySelector('.qz-ps-text').getAttribute('aria-label')).toBe('Passage Text');
    expect(e.querySelector('.qz-ps-text').getAttribute('maxlength')).toBe('10000');
    // Each box named by a label above it, never by grey words inside it.
    expect(e.querySelectorAll('[placeholder]')).toHaveLength(0);
    expect(Array.from(e.querySelectorAll('.qz-label')).map(x => x.textContent)).toEqual([
      'Title',
      'Text',
      'Questions Under This Passage',
    ]);
    const words = Array.from(e.querySelectorAll('button')).map(b => [b.textContent, !!b.querySelector('svg')]);
    expect(words).toEqual([
      ['Add a Question Under This Passage', true],
      ['Done', true],
    ]);
    expect(e.querySelectorAll('.cm-hint, .qz-hint')).toHaveLength(0);
    // With quizTypes turned off on the device there is no Add Passage.
    closePages();
    clearClass(CID);
    FLAGS = ['quizzes', 'quizCreator2', '!quizTypes'];
    await newQuiz();
    expect(mount().querySelector('[data-qc="psNew"]')).toBeNull();
  });

  it('its questions go under it, numbered with the rest, and are saved with its id; the passage scores nothing', async () => {
    const p = await passageQuiz();
    expect(order().slice(4)).toEqual(['The officer asked first.', 'The judge left the evidence out.']);
    expect(row().textContent).toBe('The Backpack SearchQuestions 5 to 6');
    expect(row().getAttribute('aria-label')).toBe('Passage: The Backpack Search. Open to edit');
    const under = mount().querySelector('.qz-ps-list');
    expect(under.getAttribute('aria-label')).toBe('Questions Under The Backpack Search');
    expect(Array.from(under.querySelectorAll('.qz-num')).map(x => x.textContent)).toEqual(['5', '6']);
    expect(mount().querySelector('#quiz-head').textContent).toBe('6 Questions, 7 Points');
    const sent = QuizBuilder._payload();
    expect(sent.passages).toEqual([
      { id: p.id, title: 'The Backpack Search', text: 'Police stopped a car.\n\nThe judge left the evidence out.' },
    ]);
    expect(sent.questions.map(x => x.passage_id)).toEqual([undefined, undefined, undefined, undefined, p.id, p.id]);
    expect(QuizData.problem(sent, [T1, T2])).toBeNull();
  });

  it('an unfinished passage stops the save and says what is missing beside it', async () => {
    await newQuiz();
    writeQuiz();
    click(mount().querySelector('[data-qc="psNew"]'));
    const n = getAssessments(CID).length;
    await save();
    expect(getAssessments(CID)).toHaveLength(n);
    expect(mount().querySelector('#quiz-why').textContent).toBe(
      'Finish each passage: its title, the passage, and a question under it.',
    );
    const pk = model().passages[0].k;
    expect(ps().querySelector('#qz-ps-err-' + pk + '-title').textContent).toBe('Write the passage’s title.');
    expect(ps().querySelector('.qz-ps-title').getAttribute('aria-invalid')).toBe('true');
    expect(ps().querySelector('#qz-ps-err-' + pk + '-qs').textContent).toBe('Add a question under this passage.');
    click(ps().querySelector('[data-qc="psDone"]'));
    expect(row().querySelector('.qz-row-bad').textContent).toBe('Write the passage’s title.');
  });

  it('the round trip: saved and opened again, the passage holds its questions; a question opens from its list', async () => {
    await passageQuiz();
    const sent = QuizBuilder._payload();
    await save();
    await reopen(made().id);
    expect(QuizBuilder.snapshot()).toBe('');
    const back = QuizBuilder._payload();
    expect(back.passages.map(x => x.id)).toEqual(sent.passages.map(x => x.id));
    back.questions.forEach(x => delete x.id);
    expect({ ...back, updated_at: null }).toEqual(sent);
    click(row());
    expect(Array.from(ps().querySelectorAll('.qz-ps-kid')).map(b => b.textContent)).toEqual([
      '5The officer asked first.True or False1 Point',
      '6The judge left the evidence out.True or False1 Point',
    ]);
    click(ps().querySelectorAll('.qz-ps-kid')[1]);
    expect(ps()).toBeNull();
    expect(model().open).toBe(q(5).k);
    expect(document.activeElement).toBe(edit(q(5).k).querySelector('.quiz-prompt'));
  });

  it('Move Up and Move Down keep a passage’s questions together; a passage moves whole; Undo puts it back', async () => {
    const p = await passageQuiz();
    expect(menuOf(p.k, 'psDown').disabled).toBe(true);
    // The first question under the passage cannot leave it upward; the last cannot leave it downward.
    expect(menuOf(q(4).k, 'up').disabled).toBe(true);
    expect(menuOf(q(4).k, 'down').disabled).toBe(false);
    expect(menuOf(q(5).k, 'down').disabled).toBe(true);
    click(menuOf(q(4).k, 'down'));
    expect(order().slice(4)).toEqual(['The judge left the evidence out.', 'The officer asked first.']);
    // Question 4, under no passage, moves down past the whole passage.
    click(menuOf(q(3).k, 'down'));
    expect(order().slice(3)).toEqual([
      'The judge left the evidence out.',
      'The officer asked first.',
      'What would you test next?',
    ]);
    expect(row().textContent).toBe('The Backpack SearchQuestions 4 to 5');
    // The passage moves up past Question 3, whole.
    click(menuOf(p.k, 'psUp'));
    expect(order()).toEqual([
      'Which is a producer?',
      'A hawk is a producer.',
      'The judge left the evidence out.',
      'The officer asked first.',
      'Average height at week 4, in cm?',
      'What would you test next?',
    ]);
    expect(mount().querySelector('.qz-undo').textContent).toBe('Passage moved up.Undo');
    click(mount().querySelector('.qz-undo button'));
    expect(order()[2]).toBe('Average height at week 4, in cm?');
  });

  it('Remove Passage keeps its questions under no passage; Undo brings the passage back', async () => {
    const p = await passageQuiz();
    click(menuOf(p.k, 'psRemove'));
    expect(model().passages).toEqual([]);
    expect(model().qs.map(x => x.ps || null)).toEqual([null, null, null, null, null, null]);
    expect(QuizBuilder._payload().passages).toBeUndefined();
    expect(mount().querySelector('.qz-undo').textContent).toBe('Passage removed. Its questions stay.Undo');
    click(mount().querySelector('.qz-undo button'));
    expect(model().passages.map(x => x.title)).toEqual(['The Backpack Search']);
    expect(
      QuizBuilder._payload()
        .questions.slice(4)
        .map(x => x.passage_id),
    ).toEqual([p.id, p.id]);
  });

  it('Escape in the open passage is Done; the focus goes to its row', async () => {
    await passageQuiz();
    click(row());
    const e = key(ps().querySelector('.qz-ps-title'), 'Escape');
    expect(e.defaultPrevented).toBe(true);
    expect(ps()).toBeNull();
    expect(document.activeElement).toBe(row());
  });

  it('Preview as a Student: the passage above its first question, with Hide Passage', async () => {
    const p = await passageQuiz();
    click(mount().querySelector('[data-qc="preview"]'));
    const items = mount().querySelectorAll('.qz-pv-list > li');
    expect(items).toHaveLength(7);
    expect(items[4].classList.contains('qz-pv-ps')).toBe(true);
    expect(items[4].querySelector('.qz-pv-ps-h span').textContent).toBe('The Backpack Search');
    expect(items[4].querySelector('.qz-pv-ps-t').textContent).toBe(p.text);
    const hide = items[4].querySelector('[data-qc="psPv"]');
    expect(hide.textContent).toBe('Hide Passage');
    click(hide);
    const now = mount().querySelector('[data-qc="psPv"]');
    expect(now.textContent).toBe('Show Passage');
    expect(now.getAttribute('aria-expanded')).toBe('false');
    expect(mount().querySelector('.qz-pv-ps-t')).toBeNull();
    expect(document.activeElement).toBe(now);
  });
});
