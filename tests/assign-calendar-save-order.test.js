/**
 * The Assignments calendar's changes (teacher/assign-calendar-edit.js) for a signed-in teacher, saved
 * through moveAssessmentDates (shared/data-assessment-dates.js). The harness and the fake server are
 * tests/data-assessment-dates.test.js's: the server refuses an Until day before the due date and turns a
 * piece to Yes, Marked Late when its due date moves past the Until day, so a write sent in the wrong order
 * shows as the wrong Until day on the server. Each case: a drag's change, then its Undo.
 *
 * (Its header, kept:) moveAssessmentDates for a signed-in teacher: an assessment's dates and its
 * Late Work go to the server as two writes, update_assessment and set_assessment_student_work. The server
 * refuses an Until day before the due date and turns a piece to Yes, Marked Late when its due date moves past
 * the Until day (migrations/2026120201_until_not_before_due.sql). The fake server here does both, so a write
 * sent in the wrong order shows as the wrong Until day on the server.
 *
 * Moving later: Late Work first, then the dates. Moving earlier: the dates first, then Late Work. Both carry
 * the outbox key 'id:<assessment>', so a retry or a replay keeps the order. The harness is
 * tests/assign-form-rec-save.test.js's.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeFakeSupabase, settle } from './helpers/fake-supabase.js';
import { syntheticClass } from './eval-fixture.js';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(readFileSync(resolve(root, 'shared/offline-queue.js'), 'utf-8'), {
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

const L = () => window.AssignCalendarLayout;
const day = iso => L().dayOf(iso);
// The piece as the calendar reads it: assigned and due Sep 10, Late Work until `until`.
const piece = until => ({
  id: CAUSES,
  title: 'Causes',
  a: day('2026-09-10'),
  d: day('2026-09-10'),
  late: 'until',
  until: day(until),
  close: day(until),
  takes: true,
});
let confirmWas;
beforeEach(() => {
  confirmWas = globalThis.showConfirm;
  // A move across a term's end asks first: here the teacher always says yes.
  globalThis.showConfirm = (title, message, ok, style, go) => go();
  AssignCalendarEdit.reset();
});
afterEach(() => {
  globalThis.showConfirm = confirmWas;
});
async function change(p, kind, delta) {
  AssignCalendarEdit.change(CID, p, kind, delta, () => {});
  await quiet();
}
async function undo() {
  fake.calls.length = 0;
  expect(AssignCalendarEdit.undo()).toBe(true);
  await quiet();
}

describe('the calendar’s changes, signed in: the order the server gets them, and Undo', () => {
  it('Due dragged past the Until day: Late Work (Yes, Marked Late) first, then the date; Undo puts Until back', async () => {
    await start('2026-09-13');
    await change(piece('2026-09-13'), 'd', 10);
    expect(sent()).toEqual(['late work', 'dates']);
    expect(server).toEqual({ due: '2026-09-20', after_due: 'keep', accept_until: null });
    await undo();
    expect(sent()).toEqual(['dates', 'late work']);
    expect(server).toEqual({ due: '2026-09-10', after_due: 'until', accept_until: '2026-09-13' });
  });

  it('Until dragged back onto Due: Late Work is No, and no date is sent; Undo puts Until back', async () => {
    await start('2026-09-13');
    await change(piece('2026-09-13'), 'u', -3);
    expect(sent()).toEqual(['late work']);
    expect(server).toEqual({ due: '2026-09-10', after_due: 'stop', accept_until: null });
    await undo();
    expect(sent()).toEqual(['late work']);
    expect(server).toEqual({ due: '2026-09-10', after_due: 'until', accept_until: '2026-09-13' });
  });

  it('the whole bar a week later: Late Work first, then the dates; Undo, the dates first', async () => {
    await start('2026-09-13');
    await change(piece('2026-09-13'), 'move', 7);
    expect(sent()).toEqual(['late work', 'dates']);
    expect(server).toEqual({ due: '2026-09-17', after_due: 'until', accept_until: '2026-09-20' });
    await undo();
    expect(sent()).toEqual(['dates', 'late work']);
    expect(server).toEqual({ due: '2026-09-10', after_due: 'until', accept_until: '2026-09-13' });
  });

  it('the whole bar a week earlier: the dates first, then Late Work; Undo, Late Work first', async () => {
    await start('2026-09-13');
    await change(piece('2026-09-13'), 'move', -7);
    expect(sent()).toEqual(['dates', 'late work']);
    expect(server).toEqual({ due: '2026-09-03', after_due: 'until', accept_until: '2026-09-06' });
    await undo();
    expect(sent()).toEqual(['late work', 'dates']);
    expect(server).toEqual({ due: '2026-09-10', after_due: 'until', accept_until: '2026-09-13' });
  });
});
