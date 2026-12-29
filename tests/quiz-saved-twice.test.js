/**
 * Signed in, a saved quiz opened again on the same page and saved once more keeps everything the teacher did not
 * change. Through the assessment form's own Save and Edit (teacher/quiz-builder.ts) and the real save
 * (shared/data-quizzes.ts); the server here keeps what it is sent and answers as fv_private.quiz_json does
 * (migrations/baseline/30-functions.sql), which is what both save_quiz and list_quiz answer.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'node:vm';
import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  U,
  signIn,
  seedClass,
  clearClass,
  click,
  fire,
  settle,
  openAssignments,
  closePages,
  serverSaysStudentPageOn,
} from './helpers/pin-save-paths.js';

runInThisContext(appSource('shared/offline-queue.ts'), { filename: 'shared/offline-queue.ts' });

const CID = U(1);
const AID = U(31);
const T1 = U(41);
const id = n => '97979797-0000-4000-8000-' + String(n).padStart(12, '0');
const PASSAGE = { id: id(1), title: 'The Backpack Search', text: 'Police stopped a car.\n\nThe judge left it out.' };
const SPELLING = { ignore_caps: true, ignore_spaces: true, ignore_accents: false };
const two = [
  { id: id(11), text: 'Grass' },
  { id: id(12), text: 'Hawk' },
];

/** One question of every kind, with everything a question can have. */
const QUESTIONS = [
  { kind: 'choice', choices: two, body: { picture: id(90) }, key: { answer: [id(11)], why: 'It makes its own food.' } },
  { kind: 'true_false', passage_id: PASSAGE.id, key: { answer: false, why: 'He did not ask.' } },
  { kind: 'number', body: { unit: 'cm' }, key: { answer: 12.5, tolerance: 0.1, why: 'Read the graph.' } },
  { kind: 'text', points: 0, body: { long: false, levels: ['One', 'Two', 'Three', 'Four'] }, key: { answer: null } },
  { kind: 'short', key: { answer: ['Ottawa', 'ottawa on'], rules: { ...SPELLING, others: 'assess' } } },
  {
    kind: 'blanks',
    body: { parts: ['A hawk eats ', { id: id(21) }, '.'], bank: ['mice'] },
    key: { answer: { [id(21)]: ['mice', 'a mouse'] }, rules: SPELLING },
  },
  {
    kind: 'match',
    choices: two,
    body: {
      items: [
        { id: id(31), text: 'Producer' },
        { id: id(32), text: 'Consumer' },
      ],
      reuse: false,
    },
    key: { answer: { [id(31)]: id(11), [id(32)]: id(12) }, rules: { score: 'all' } },
  },
  { kind: 'order', choices: two, key: { answer: [id(11), id(12)], rules: { score: 'all' } } },
];
QUESTIONS[2].key.rules = { unit_required: true, missing_unit: 'wrong' };

const SETTINGS = {
  shuffle_questions: false,
  shuffle_choices: false,
  tries: 2,
  counts: 'latest',
  shows: 'right',
  add_total: true,
  after_due: 'until',
  accept_until: '2026-12-01',
  corrections: 'half',
};

/** The one quiz as the server keeps it: save() as save_quiz writes it, json() as quiz_json answers it. */
function server() {
  let quiz;
  let questions;
  let passages;
  let saves = 0;
  const save = p => {
    saves += 1;
    const { questions: qs, passages: ps, ...settings } = structuredClone(p);
    quiz = { ...settings, assessment_id: AID, fixes_closed_at: null };
    quiz.updated_at = '2026-11-18T09:15:0' + saves + '.123456+00:00';
    passages = ps || []; // left out of the save: deleted
    questions = qs.map((q, i) => ({
      id: q.id || id(100 + i),
      position: i + 1,
      kind: q.kind,
      prompt: q.prompt,
      choices: q.choices || null,
      multiple: q.multiple,
      points: q.points,
      tag_id: q.tag_id,
      body: q.body || null,
      passage_id: q.passage_id || null,
      for_everyone: null,
      version: 1,
      archived_at: null,
      answered: false,
      key: { answer: null, tolerance: null, why: null, accepted: null, rules: null, ...q.key },
    }));
  };
  save({
    ...SETTINGS,
    passages: [PASSAGE],
    questions: QUESTIONS.map((q, i) => ({
      prompt: 'Question ' + (i + 1),
      multiple: false,
      points: 2,
      tag_id: T1,
      ...q,
    })),
  });
  return { save, json: () => structuredClone({ quiz, questions, archived: [], passages }) };
}

const quizMount = () => document.getElementById('quiz-mount');
const model = () => QuizBuilder._model();
const callsTo = name => session.fake.calls.filter(c => c.name === name).map(c => c.params);
async function quiet() {
  for (let i = 0; i < 4; i++) {
    await window.v2Queue.flush();
    await settle();
  }
}
async function edit() {
  click(document.querySelector('[data-action="editAssess"][data-aid="' + AID + '"]'));
  await quiet();
}
/** The last question's wording changed, as typing does it. */
function reword(text) {
  const last = model().qs[model().qs.length - 1];
  if (model().open !== last.k) click(quizMount().querySelector('.qz-row-main[data-k="' + last.k + '"]'));
  const box = quizMount().querySelector('.quiz-edit[data-k="' + last.k + '"] .quiz-prompt');
  box.value = text;
  fire(box, 'input');
}
async function saveForm() {
  click(document.querySelector('#new-assess-form .af-actions .btn-primary'));
  await quiet();
}

let session;
let held;
let answer;
let was;
beforeEach(async () => {
  was = { teacher: _teacherId, demo: window.isDemoMode };
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  _teacherId = 'teacher-a';
  window.isDemoMode = () => false;
  _quizProbe = {};
  _quizHeld = {};
  session = signIn();
  held = server();
  session.fake.on('list_quiz', p =>
    p.p_assessment_id === AID
      ? { data: held.json(), error: null }
      : { data: null, error: { code: 'P0002', message: 'not found' } },
  );
  answer = p => {
    // As save_quiz refuses it: made from a quiz that is not the one it has now.
    if (p.p_quiz.updated_at !== held.json().quiz.updated_at)
      return { data: null, error: { code: '22023', message: 'stale' } };
    held.save(p.p_quiz);
    return { data: held.json(), error: null };
  };
  session.fake.on('save_quiz', p => answer(p));
  openAssignments(() => {
    seedClass(CID, {
      learningMaps: {
        subjects: [],
        sections: [{ id: U(51), name: 'Question', tags: [{ id: T1, label: 'Questioning', text: 'Ask questions' }] }],
        _customized: true,
        _version: 1,
        _flatVersion: 2,
      },
      assessments: [{ id: AID, title: 'Food Webs Check', tagIds: [T1], date: '2026-11-10', dueDate: '2026-11-20' }],
      courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
    });
    _classFresh[CID] = true;
    serverSaysStudentPageOn(CID, true);
    localStorage.setItem('fv-build-quizzes', '1');
  }, CID);
  window.v2Queue.clear();
  await probeQuizzes(CID);
  await quiet();
});
afterEach(() => {
  closePages();
  window.v2Queue.clear();
  serverSaysStudentPageOn(CID, false);
  delete _classFresh[CID];
  session.signOut();
  clearClass(CID);
  _teacherId = was.teacher;
  window.isDemoMode = was.demo;
  localStorage.clear();
});

it('saved, opened again and saved: the passage, and all else the teacher did not touch, is still there', async () => {
  const start = held.json();
  await edit();
  reword('Reworded once');
  await saveForm();
  await edit();
  reword('Reworded twice');
  await saveForm();

  expect(callsTo('save_quiz')).toHaveLength(2);
  start.questions[7].prompt = 'Reworded twice';
  start.quiz.updated_at = held.json().quiz.updated_at;
  expect(held.json()).toEqual(start);
});

it('opened again and saved while the first save is still on its way: both land in order, the passage kept', async () => {
  const start = held.json();
  let land;
  const waits = new Promise(done => (land = done));
  session.fake.on('save_quiz', (p, n) => (n === 1 ? waits.then(() => answer(p)) : answer(p)));
  // A flush ends only once the first save is answered, so until then only the page's own turns are waited for.
  const press = async selector => {
    click(document.querySelector(selector));
    await settle();
  };
  const SAVE = '#new-assess-form .af-actions .btn-primary';
  const EDIT = '[data-action="editAssess"][data-aid="' + AID + '"]';
  await press(EDIT);
  reword('Reworded once');
  await press(SAVE);
  expect(callsTo('save_quiz')).toHaveLength(1);
  await press(EDIT);
  reword('Reworded twice');
  await press(SAVE);
  expect(callsTo('save_quiz')).toHaveLength(1);
  land();
  await quiet();

  const saves = callsTo('save_quiz').map(p => p.p_quiz);
  expect(saves.map(p => p.questions[7].prompt)).toEqual(['Reworded once', 'Reworded twice']);
  expect(saves.map(p => p.updated_at)).toEqual([start.quiz.updated_at, '2026-11-18T09:15:02.123456+00:00']);
  start.questions[7].prompt = 'Reworded twice';
  start.quiz.updated_at = held.json().quiz.updated_at;
  expect(held.json()).toEqual(start);
});
