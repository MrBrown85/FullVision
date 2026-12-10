/**
 * moveAssessmentDates (shared/data-assessment-dates.js) for a signed-in teacher: an assessment's dates and its
 * Late Work go to the server as two writes, update_assessment and set_assessment_student_work. The server
 * refuses an Until day before the due date and turns a piece to Yes, Marked Late when its due date moves past
 * the Until day (migrations/2026120201_until_not_before_due.sql). The fake server here does both, so a write
 * sent in the wrong order shows as the wrong Until day on the server.
 *
 * Moving later: Late Work first, then the dates. Moving earlier: the dates first, then Late Work. Both carry
 * the outbox key 'id:<assessment>', so a retry or a replay keeps the order. The harness is
 * tests/assign-form-rec-save.test.js's.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeFakeSupabase, settle } from './helpers/fake-supabase.js';
import { syntheticClass } from './eval-fixture.js';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.js')), {
  filename: 'shared/offline-queue.js',
});

const CID = 'e0000000-0000-4000-8000-000000000001';
const CAUSES = 'e0000000-0000-4000-8000-000000000300'; // assigned and due 2026-09-10

let fake;
let original;
let srv;
// The fake server's own record of the piece: its due date and Late Work.
let server = null;
let online = true;
let failWorkOnce = false;

function serverClass() {
  const bundle = syntheticClass();
  bundle.version = 1;
  Object.assign(bundle.gradebook.course, {
    student_page_enabled: true,
    return_grades: 'on_return',
    send_work: true,
    keep_photos_until: 'end_of_year',
  });
  return bundle;
}
async function quiet() {
  for (let i = 0; i < 8; i++) {
    await window.v2Queue.flush();
    await settle();
  }
}
/* The two writes the server received for the piece, in order. */
const sent = () =>
  fake.calls
    .filter(c => c.name === 'update_assessment' || c.name === 'set_assessment_student_work')
    .map(c => (c.name === 'update_assessment' ? 'dates' : 'late work'));
/* The outbox's entries for the piece, as queued: their endpoint and key. */
const queuedKeys = () =>
  (JSON.parse(localStorage.getItem('fv-sync-queue-v1') || '{"entries":[]}').entries || [])
    .filter(e => e.endpoint === 'update_assessment' || e.endpoint === 'set_assessment_student_work')
    .map(e => [e.endpoint, e.key]);

async function start(until) {
  server = { due: '2026-09-10', after_due: 'until', accept_until: until };
  srv.assessments[0] = {
    id: CAUSES,
    students_send: 'photos',
    after_due: 'until',
    accept_until: until,
    group_work: 'each',
    students_see_markup: true,
  };
  saveCourses({ [CID]: { id: CID, name: 'History 12' } });
  saveConfig({ activeCourse: CID });
  await initData(CID);
  await settle();
  await settle();
  // Sent once by the load; what follows is the move.
  await quiet();
  fake.calls.length = 0;
}
async function move(to) {
  await moveAssessmentDates(CID, CAUSES, to);
  await settle();
}

beforeEach(() => {
  original = {
    getSupabase: globalThis.getSupabase,
    useSupabase: _useSupabase,
    teacher: _teacherId,
    quiet: _REFRESH_QUIET_MS,
  };
  _REFRESH_QUIET_MS = 0;
  _useSupabase = true;
  _supabaseDegraded = false;
  _teacherId = 'teacher-a';
  globalThis.__FV_CLASS_BUNDLE = true;
  localStorage.clear();
  online = true;
  failWorkOnce = false;
  srv = { bucket: 'student-photos', course: { send_work: true }, assessments: [], submissions: [], uploads: [] };
  fake = makeFakeSupabase();
  fake.on('get_class_bundle', () => ({ data: serverClass(), error: null }));
  fake.on('list_course_grade_returns', () => ({ data: {}, error: null }));
  // A read gives the server's own record of the piece.
  fake.on('list_course_submissions_since', () => {
    const out = structuredClone(srv);
    if (server && out.assessments[0])
      Object.assign(out.assessments[0], { after_due: server.after_due, accept_until: server.accept_until });
    return { data: out, error: null };
  });
  fake.on('update_assessment', p => {
    const due = p.p_patch && 'due_date' in p.p_patch ? p.p_patch.due_date || null : server.due;
    // The trigger: a due date moved past the Until day makes the piece Yes, Marked Late.
    if (server.after_due === 'until' && due && server.accept_until < due) {
      server.after_due = 'keep';
      server.accept_until = null;
    }
    server.due = due;
    return { data: { id: p.p_id }, error: null };
  });
  fake.on('set_assessment_student_work', p => {
    if (failWorkOnce) {
      failWorkOnce = false;
      return { data: null, error: { message: 'network: failed to fetch' } };
    }
    const next = Object.assign({}, server, p.p_patch);
    if (next.after_due !== 'until') next.accept_until = null;
    if (next.after_due === 'until' && server.due && next.accept_until < server.due)
      return { data: null, error: { message: 'accept_until is before the due date', code: '22023' } };
    Object.assign(server, { after_due: next.after_due, accept_until: next.accept_until });
    return { data: Object.assign({ id: p.p_assessment_id }, server), error: null };
  });
  globalThis.getSupabase = () => fake;
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
  window.v2Queue.clear();
  _workQueueWired = false;
  _workServer = {};
  _workCourseRow = {};
  _workRead = {};
});

afterEach(() => {
  if (_loadRetryTimer) clearTimeout(_loadRetryTimer);
  _loadRetryTimer = null;
  window.v2Queue.clear();
  globalThis.getSupabase = original.getSupabase;
  _useSupabase = original.useSupabase;
  _teacherId = original.teacher;
  _REFRESH_QUIET_MS = original.quiet;
  globalThis.__FV_CLASS_BUNDLE = false;
  localStorage.clear();
  delete _cache.students[CID];
  delete _classVersion[CID];
});

describe('moveAssessmentDates, signed in', () => {
  it('a week later: Late Work first, then the dates; Undo, the other way round', async () => {
    await start('2026-09-13');
    await move({ dateAssigned: '2026-09-17', dueDate: '2026-09-17', acceptUntil: '2026-09-20' });
    await quiet();
    expect(sent()).toEqual(['late work', 'dates']);
    expect(server).toEqual({ due: '2026-09-17', after_due: 'until', accept_until: '2026-09-20' });
    fake.calls.length = 0;
    await move({ dateAssigned: '2026-09-10', dueDate: '2026-09-10', afterDue: 'until', acceptUntil: '2026-09-13' });
    await quiet();
    expect(sent()).toEqual(['dates', 'late work']);
    expect(server).toEqual({ due: '2026-09-10', after_due: 'until', accept_until: '2026-09-13' });
  });

  it('a week earlier: the dates first, then Late Work; Undo, the other way round', async () => {
    await start('2026-09-13');
    await move({ dateAssigned: '2026-09-03', dueDate: '2026-09-03', acceptUntil: '2026-09-06' });
    await quiet();
    expect(sent()).toEqual(['dates', 'late work']);
    expect(server).toEqual({ due: '2026-09-03', after_due: 'until', accept_until: '2026-09-06' });
    fake.calls.length = 0;
    await move({ dateAssigned: '2026-09-10', dueDate: '2026-09-10', acceptUntil: '2026-09-13' });
    await quiet();
    expect(sent()).toEqual(['late work', 'dates']);
    expect(server).toEqual({ due: '2026-09-10', after_due: 'until', accept_until: '2026-09-13' });
  });

  it('a day later when the Until day is the due date: still Until, a day later; and back', async () => {
    await start('2026-09-10');
    await move({ dateAssigned: '2026-09-11', dueDate: '2026-09-11', acceptUntil: '2026-09-11' });
    await quiet();
    expect(sent()).toEqual(['late work', 'dates']);
    expect(server).toEqual({ due: '2026-09-11', after_due: 'until', accept_until: '2026-09-11' });
    fake.calls.length = 0;
    await move({ dateAssigned: '2026-09-10', dueDate: '2026-09-10', acceptUntil: '2026-09-10' });
    await quiet();
    expect(sent()).toEqual(['dates', 'late work']);
    expect(server).toEqual({ due: '2026-09-10', after_due: 'until', accept_until: '2026-09-10' });
  });

  it('a due date set past the Until day is saved as Yes, Marked Late here too, so Undo puts Until back', async () => {
    await start('2026-09-13');
    await move({ dueDate: '2026-09-20' });
    await quiet();
    expect(server).toEqual({ due: '2026-09-20', after_due: 'keep', accept_until: null });
    expect(getAssessmentStudentWork(CID, CAUSES, true).after_due).toBe('keep');
    await move({ dueDate: '2026-09-10', afterDue: 'until', acceptUntil: '2026-09-13' });
    await quiet();
    expect(server).toEqual({ due: '2026-09-10', after_due: 'until', accept_until: '2026-09-13' });
  });

  it('both writes carry the piece’s key; offline they wait in order, and a failed first write is retried before the second', async () => {
    await start('2026-09-13');
    online = false;
    await move({ dateAssigned: '2026-09-17', dueDate: '2026-09-17', acceptUntil: '2026-09-20' });
    expect(queuedKeys()).toEqual([
      ['set_assessment_student_work', 'id:' + CAUSES],
      ['update_assessment', 'id:' + CAUSES],
    ]);
    // Back online, the first write fails once on the network: the second waits for its retry.
    failWorkOnce = true;
    online = true;
    for (let i = 0; i < 20 && JSON.stringify(server.due) !== '"2026-09-17"'; i++) {
      window.v2Queue.resume();
      await quiet();
      await new Promise(r => setTimeout(r, 300));
    }
    expect(sent()).toEqual(['late work', 'late work', 'dates']);
    expect(server).toEqual({ due: '2026-09-17', after_due: 'until', accept_until: '2026-09-20' });
  }, 20000);
});
