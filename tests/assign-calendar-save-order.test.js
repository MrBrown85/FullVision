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
const WEEK1 = 'e0000000-0000-4000-8000-000000000301'; // assigned and due 2026-09-14

let fake;
let original;
let srv;
// The fake server's own record of the piece: its due date and Late Work.
let server = null;
// Every piece's record on the fake server, by id (server is CAUSES's).
let servers = {};
// The date fields each update_assessment carried, in order.
let patches = [];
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

async function start(until, late = 'until') {
  server = { due: '2026-09-10', after_due: late, accept_until: late === 'until' ? until : null };
  servers = { [CAUSES]: server, [WEEK1]: { due: '2026-09-14', after_due: 'keep', accept_until: null } };
  srv.assessments[1] = { id: WEEK1, students_send: 'photos', after_due: 'keep', accept_until: null };
  srv.assessments[0] = {
    id: CAUSES,
    students_send: 'photos',
    after_due: late,
    accept_until: late === 'until' ? until : null,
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
  patches = [];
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
    const server = servers[p.p_id] || (servers[p.p_id] = { due: null, after_due: 'keep', accept_until: null });
    patches.push(Object.keys(p.p_patch || {}).sort());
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
    const server =
      servers[p.p_assessment_id] || (servers[p.p_assessment_id] = { due: null, after_due: 'keep', accept_until: null });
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

describe('the calendar’s changes, signed in: offline, a failed save, quick changes, and what is left alone', () => {
  it('offline, then back: the writes wait, go in the server’s order, and land', async () => {
    await start('2026-09-13');
    online = false;
    await change(piece('2026-09-13'), 'd', 10);
    expect(sent()).toEqual([]);
    online = true;
    for (let i = 0; i < 10 && server.due !== '2026-09-20'; i++) {
      window.v2Queue.resume();
      await quiet();
    }
    expect(sent()).toEqual(['late work', 'dates']);
    expect(server).toEqual({ due: '2026-09-20', after_due: 'keep', accept_until: null });
  });

  it('a failed Late Work write is sent again before the dates', async () => {
    await start('2026-09-13');
    failWorkOnce = true;
    await change(piece('2026-09-13'), 'move', 7);
    for (let i = 0; i < 20 && server.due !== '2026-09-17'; i++) {
      window.v2Queue.resume();
      await quiet();
      await new Promise(r => setTimeout(r, 300));
    }
    expect(sent()).toEqual(['late work', 'late work', 'dates']);
    expect(server).toEqual({ due: '2026-09-17', after_due: 'until', accept_until: '2026-09-20' });
  }, 20000);

  it('quick changes and Undos on one piece and on two land where they started', async () => {
    await start('2026-09-13');
    const other = {
      id: WEEK1,
      title: 'Week 1',
      a: day('2026-09-14'),
      d: day('2026-09-14'),
      late: 'keep',
      until: null,
      close: Infinity,
      takes: true,
    };
    AssignCalendarEdit.change(CID, piece('2026-09-13'), 'move', 7, () => {});
    AssignCalendarEdit.change(CID, other, 'd', 2, () => {});
    const moved = {
      ...piece('2026-09-13'),
      a: day('2026-09-17'),
      d: day('2026-09-17'),
      until: day('2026-09-20'),
      close: day('2026-09-20'),
    };
    AssignCalendarEdit.change(CID, moved, 'd', 1, () => {});
    expect(AssignCalendarEdit.undo()).toBe(true);
    expect(AssignCalendarEdit.undo()).toBe(true);
    expect(AssignCalendarEdit.undo()).toBe(true);
    await quiet();
    await quiet();
    expect(server).toEqual({ due: '2026-09-10', after_due: 'until', accept_until: '2026-09-13' });
    expect(servers[WEEK1].due).toBe('2026-09-14');
  });

  it('Until End of Term moved: only the dates are sent, and it stays Until End of Term', async () => {
    await start(null, 'term');
    const term = { ...piece('2026-09-13'), late: 'term', until: null, close: day('2026-11-27') };
    await change(term, 'd', 3);
    expect(sent()).toEqual(['dates']);
    expect(server.after_due).toBe('term');
  });

  it('a class that takes no work: a move sends only the dates, and its stored Until day is left as it was', async () => {
    await start('2026-09-13');
    await change({ ...piece('2026-09-13'), takes: false, close: null }, 'd', 1);
    expect(sent()).toEqual(['dates']);
    expect(server).toEqual({ due: '2026-09-11', after_due: 'until', accept_until: '2026-09-13' });
  });

  it('a piece with no date assigned: moving its due date sends no date assigned, and Undo sends none either', async () => {
    await start('2026-09-13');
    await change({ ...piece('2026-09-13'), noA: true }, 'd', 1);
    expect(patches).toEqual([['due_date']]);
    await undo();
    expect(patches).toEqual([['due_date'], ['due_date']]);
  });

  it('an Undo whose piece was changed since is skipped, and says so', async () => {
    await start('2026-09-13');
    await change(piece('2026-09-13'), 'd', 1);
    // Changed in the form or Bulk Edit afterwards.
    await move({ dueDate: '2026-09-12' });
    await quiet();
    fake.calls.length = 0;
    expect(AssignCalendarEdit.undo()).toBe(true);
    await quiet();
    expect(sent()).toEqual([]);
    expect(server.due).toBe('2026-09-12');
    expect(AssignCalendarEdit.lineHtml({ undo: '' })).toContain('Not undone: “Causes” was changed since.');
  });
});
