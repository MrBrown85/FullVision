/**
 * When a student's page asks the server what students sent since (data-api/studentPage.ts, watchForSent), on a signed-in
 * class and a fake server: at the moments today's page does, and no oftener. Work and reflections stay fresh for 30
 * seconds, answers for 15. That a tab press is such a moment is e2e/new-student.spec.js.
 */
import './setup.js';
import { syntheticClass } from './eval-fixture.js';
import { settle } from './helpers/fake-supabase.js';
import { CID, ENR, openClass, signIn } from './helpers/signed-in-class.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readAssessments } from '../data-api/assessments.ts';
import { readStudentFigures, watchForSent } from '../data-api/studentPage.ts';

const ASKS = ['list_course_submissions_since', 'list_course_feedback', 'list_course_responses'];
let server;
let stop = () => {};
let sent;

beforeEach(async () => {
  vi.useFakeTimers({ now: Date.parse('2026-11-05T18:00:00Z'), toFake: ['Date'] });
  StudentVoice._reset();
  Questionnaires._reset();
  sent = [];
  server = signIn();
  const { gradebook } = syntheticClass();
  server.server.bundle = { gradebook: { ...gradebook, course: { ...gradebook.course, student_page_enabled: true } } };
  server.fake.on('list_course_submissions_since', () => ({
    data: { course: { send_work: true, reflect_on_feedback: true }, assessments: [], submissions: [...sent] },
    error: null,
  }));
  server.fake.on('list_course_feedback', () => ({
    data: { course: { reflect_on_feedback: true }, markup: [], reflections: [] },
    error: null,
  }));
  server.fake.on('list_course_responses', () => ({ data: {}, error: null }));
  await openClass(server.fake);
  pass(31);
  stop = watchForSent(CID);
  expect(await asked()).toEqual([1, 1, 1]);
});
afterEach(() => {
  stop();
  server.signOut();
  vi.useRealTimers();
});

const pass = seconds => vi.setSystemTime(Date.now() + seconds * 1000);

/** How often each was asked since the last look. */
async function asked() {
  await settle();
  const counts = ASKS.map(name => server.callsTo(name).length);
  server.fake.calls.length = 0;
  return counts;
}

/** The teacher opens another tab: the page stops watching and starts again. */
function pressTab() {
  stop();
  stop = watchForSent(CID);
}

it('asks again on a tab press once what it has is old, and shows what came (A10 D7)', async () => {
  expect(readStudentFigures(CID, ENR).work).toMatchObject({ pieces: 0 });
  const [{ id }] = readAssessments(CID);
  const at = '2026-11-05T18:00:10Z';
  sent.push({ id: 'w1', assessment_id: id, enrollment_id: ENR, version: 1, state: 'sent', sent_at: at, files: [] });
  pass(31);
  pressTab();
  expect(await asked()).toEqual([1, 1, 1]);
  expect(readStudentFigures(CID, ENR).work).toMatchObject({ pieces: 1 });
});

it('asks nothing on a tab press while what it has is fresh', async () => {
  pass(14);
  pressTab();
  expect(await asked()).toEqual([0, 0, 0]);
  pass(2);
  pressTab();
  expect(await asked()).toEqual([0, 0, 1]);
});

it('asks when the class changes from another device, and not once the page is left (A10)', async () => {
  const changeElsewhere = () => {
    server.server.version += 1;
    return _handleExternalCourseUpdate(CID, 'gradebook');
  };
  await changeElsewhere();
  await asked(); // a class download brings its own work, whatever its age
  pass(16);
  await changeElsewhere();
  expect((await asked())[2]).toBe(1);
  stop();
  pass(16);
  await changeElsewhere();
  expect((await asked())[2]).toBe(0);
});

it('counts a student’s older notes once they come, after the class is on screen (D10)', async () => {
  const count = () => readStudentFigures(CID, ENR).notes;
  const before = count();
  const older = { id: 'old1', body: 'Helped a friend', created_at: '2026-09-10T18:00:00Z', enrollment_ids: [ENR] };
  server.fake.on('get_observations', () => ({ data: { observations: [older] }, error: null }));
  _loadOlderObservations(CID, 500);
  expect(count()).toBe(before);
  await _olderObservationsLoading[CID];
  expect(count()).toBe(before + 1);
});
