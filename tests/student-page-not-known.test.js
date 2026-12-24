/**
 * What students send comes after their class (data-api/studentPage.ts, features/student/model/tabs.ts). Until it has, and
 * when the server refuses it, a signed-in student's page must not say there is none.
 */
import './setup.js';
import { syntheticClass } from './eval-fixture.js';
import { settle } from './helpers/fake-supabase.js';
import { CID, ENR, openClass, SEC, signIn } from './helpers/signed-in-class.js';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { readAssessments } from '../data-api/assessments.ts';
import { lookForSent, readStudentFigures, watchForSent } from '../data-api/studentPage.ts';
import { tabsOf } from '../features/student/model/tabs.ts';

const WORK = 'list_course_submissions_since';
const FEEDBACK = 'list_course_feedback';
const ANSWERS = 'list_course_responses';
const QUESTIONNAIRES = 'list_course_questionnaires';
const switches = { send_work: true, reflect_on_feedback: true };
const REFUSED = { data: null, error: { message: 'no', code: '42501' } };
let server;
let stop;
let answers;

beforeEach(() => {
  StudentVoice._reset();
  Questionnaires._reset();
  for (const reads of [_workRead, _fbRead]) delete reads[CID];
  server = signIn();
  const { gradebook } = syntheticClass();
  const course = { ...gradebook.course, student_page_enabled: true, ...switches };
  server.server.bundle = { gradebook: { ...gradebook, course } };
  answers = {};
  for (const name of [WORK, FEEDBACK, ANSWERS, QUESTIONNAIRES])
    server.fake.on(name, () => answers[name] ?? new Promise(() => {}));
});
afterEach(() => {
  stop?.();
  server.signOut();
});

/** The Work and Learner Profile tabs, as the page has them. */
const says = () => {
  const tabs = tabsOf(readStudentFigures(CID, ENR), true);
  return ['work', 'profile'].map(id => {
    const { figure, needs } = tabs.find(tab => tab.id === id);
    return needs ? [figure, needs] : figure;
  });
};
const open = async () => {
  await openClass(server.fake);
  stop?.();
  stop = watchForSent(CID);
  await settle();
};
const sent = more => ({ data: { course: switches, assessments: [], submissions: [], ...more }, error: null });
const feedback = reflections => ({ data: { course: switches, markup: [], reflections }, error: null });
const asked = { id: 'better', kind: 'text', prompt: 'What do you want to get better at?', repeated_key: 'better_at' };
const questionnaire = { id: 'q1', kind: 'about_me', title: 'About Me', questions: [asked], answered: [] };
const setGoal = () => saveGoals(CID, { [ENR]: { [SEC]: 'Use evidence' } });

it('says nothing of work, questions and goals until each has come (D7 D11 D12)', async () => {
  await open();
  expect(says()).toEqual(['', '']);
});

it('says they aren’t loaded when the server refuses, then what came once it answers (D7 D11)', async () => {
  answers = { [WORK]: REFUSED, [FEEDBACK]: REFUSED, [ANSWERS]: REFUSED, [QUESTIONNAIRES]: { data: [], error: null } };
  await open();
  expect(says()).toEqual(['Not Loaded', 'Not Loaded']);
  const [{ id }] = readAssessments(CID);
  const at = '2026-11-05T18:00:00Z';
  const own = { assessment_id: id, enrollment_id: ENR, sent_at: at };
  answers[WORK] = sent({ submissions: [{ ...own, id: 'w1', version: 1, state: 'sent', files: [] }] });
  answers[FEEDBACK] = feedback([{ ...own, id: 'r1', question: 'Why?' }]);
  await open();
  expect(says()[0]).not.toMatch(/^(0 .*|Not Loaded|)$/);
  expect(says()[1]).toEqual(['1 to Answer', 'todo']);
});

it('says none of them when FullVision started with no server to ask (D7 D12)', async () => {
  answers = { [WORK]: sent(), [FEEDBACK]: feedback([]), [ANSWERS]: REFUSED, [QUESTIONNAIRES]: REFUSED };
  await openClass(server.fake);
  const was = _useSupabase;
  try {
    _useSupabase = false; // as _enterDegradedMode leaves it (shared/data-landing.ts)
    delete _workRead[CID]; // the class was opened here with a server, which read it
    stop = watchForSent(CID);
    await settle();
    // Work and questions are off, as the class's switches come from the server.
    const figures = readStudentFigures(CID, ENR);
    expect([figures.sent.work, figures.goals]).toEqual(['reading', null]);
    expect(tabsOf(figures, true).find(({ id }) => id === 'profile').figure).toBe('');
  } finally {
    _useSupabase = was;
  }
});

it('says none once the server has said so, and of goals only once there is a questionnaire (D7 D11)', async () => {
  answers = { [WORK]: sent(), [FEEDBACK]: feedback([]), [ANSWERS]: REFUSED, [QUESTIONNAIRES]: REFUSED };
  await open();
  expect(says()).toEqual(['0 Pieces', '']); // refused reads the same as none: shared/questionnaires.ts, load
  StudentVoice._reset();
  Questionnaires._reset();
  answers[QUESTIONNAIRES] = { data: [questionnaire], error: null };
  await open();
  expect(says()).toEqual(['0 Pieces', '0 Goals']);
});

it('counts the goals on competencies when nobody has answered the questionnaire (D11)', async () => {
  answers = { [FEEDBACK]: feedback([]), [ANSWERS]: { data: {}, error: null } };
  answers[QUESTIONNAIRES] = { data: [questionnaire], error: null };
  await open();
  setGoal();
  expect(says()[1]).toBe('1 Goal');
});

it('says nothing of goals while the student’s own answers haven’t come (D11)', async () => {
  answers = { [FEEDBACK]: feedback([]), [ANSWERS]: REFUSED };
  answers[QUESTIONNAIRES] = { data: [{ ...questionnaire, answered: [ENR] }], error: null };
  await open();
  setGoal();
  expect(says()[1]).toBe('');
  StudentVoice._reset();
  const said = { id: 'a1', submitted_at: '2026-11-05', answers: { better: { num: null, text: 'Hand things in' } } };
  answers[ANSWERS] = { data: { q1: { [ENR]: [said] } }, error: null };
  await open();
  setGoal();
  expect(says()[1]).toBe('2 Goals');
});

it('says so when what comes at last is none, which nothing else tells (D7)', async () => {
  answers = { [WORK]: REFUSED, [FEEDBACK]: feedback([]) };
  await open();
  expect(says()[0]).toBe('Not Loaded');
  answers[WORK] = sent();
  lookForSent(CID);
  await settle();
  expect(says()[0]).toBe('0 Pieces');
});
