/**
 * What saveAssessmentStudentWork sends for a signed-in teacher when the form holds the five kinds of work
 * (shared/data-work-kinds.js; migrations/2026120205_work_kinds.sql). The harness is tests/assign-form-rec-save.test.js's.
 *
 * - A server that has shown it keeps the kinds (its list says work_kinds, or a row carries takes_photos): Photos
 *   and Text Editor are sent when they differ from what it holds, and Recording and Link go in the same
 *   set_assessment_student_work call, so all five ticks land as one save. The other recording answers still go
 *   through set_assessment_recording. A class with no piece yet is known the same way, by the list's word.
 * - A server from before the keys (no work_kinds, no row with takes_photos) is never sent them, with pieces or
 *   with none: it refuses a key it does not know, and the whole save with it. Recording and Link go as they did.
 * - A save that would leave a piece taking work with no kind on is refused here, and nothing is queued.
 * - The one call that carries all five ticks goes to the outbox under the piece's key, `id:<piece>`.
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
const WEEK1 = 'e0000000-0000-4000-8000-000000000301';
const CAUSES = 'e0000000-0000-4000-8000-000000000300';

let fake;
let original;
let settingsSent = [];
let srv;
const calls = () => fake.calls.filter(c => c.name === 'set_assessment_student_work').map(c => c.params);
const flag = (name, on) => localStorage.setItem('fv-build-' + name, on ? '1' : '0');
const NEW_ROW = {
  students_send: 'photos',
  after_due: 'keep',
  accept_until: null,
  group_work: 'each',
  students_see_markup: true,
  takes_recording: false,
  recording_minutes: null,
  recording_minutes_per: 'all',
  takes_link: false,
  self_groups: 'no',
  self_group_max: null,
  takes_photos: true,
  takes_writing: true,
};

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
  for (let i = 0; i < 6; i++) {
    await window.v2Queue.flush();
    await settle();
  }
}
const form = (aid, change) => Object.assign({}, getAssessmentStudentWork(CID, aid), change);
const OLD_ROW = {
  students_send: 'photos',
  after_due: 'keep',
  accept_until: null,
  group_work: 'each',
  students_see_markup: true,
};

/** A signed-in class whose server holds these rows of Student Work settings; `says` is the list's work_kinds, from
    2026120205 on. */
async function start(rows, says) {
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
  srv = {
    bucket: 'student-photos',
    course: { send_work: true },
    assessments: rows,
    submissions: [],
    uploads: [],
  };
  if (says) srv.work_kinds = true;
  fake = makeFakeSupabase();
  fake.on('get_class_bundle', () => ({ data: serverClass(), error: null }));
  fake.on('list_course_grade_returns', () => ({ data: {}, error: null }));
  fake.on('list_course_submissions_since', () => ({ data: structuredClone(srv), error: null }));
  // The stand-in server keeps what it is sent, as the real one does, so a read after the save agrees with it.
  fake.on('set_assessment_student_work', p => {
    let row = srv.assessments.find(a => a.id === p.p_assessment_id);
    if (!row) srv.assessments.push((row = Object.assign({ id: p.p_assessment_id }, rows.length ? rows[0] : NEW_ROW)));
    Object.assign(row, p.p_patch);
    return { data: structuredClone(row), error: null };
  });
  globalThis.getSupabase = () => fake;
  settingsSent = [];
  window.RecordingDataLive = {
    saveSettings: (cid, aid, patch) => {
      settingsSent.push([cid, aid, patch]);
      return Promise.resolve();
    },
  };
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  window.v2Queue.clear();
  _workQueueWired = false;
  _workServer = {};
  _workCourseRow = {};
  _workRead = {};
  saveCourses({ [CID]: { id: CID, name: 'History 12' } });
  saveConfig({ activeCourse: CID });
  await initData(CID);
  await settle();
  await settle();
  flag('recordings', true);
  flag('workTogether', true);
}

afterEach(() => {
  if (_loadRetryTimer) clearTimeout(_loadRetryTimer);
  _loadRetryTimer = null;
  window.v2Queue.clear();
  globalThis.getSupabase = original.getSupabase;
  _useSupabase = original.useSupabase;
  _teacherId = original.teacher;
  _REFRESH_QUIET_MS = original.quiet;
  globalThis.__FV_CLASS_BUNDLE = false;
  flag('recordings', false);
  flag('workTogether', false);
  delete window.RecordingDataLive;
  localStorage.clear();
  delete _cache.students[CID];
  delete _classVersion[CID];
});

describe('a server that knows the kinds (its list says work_kinds, its rows carry takes_photos)', () => {
  beforeEach(() => start([Object.assign({ id: WEEK1 }, NEW_ROW)], true));

  it('reads both keys as the server holds them, and says it knows them', () => {
    expect(getAssessmentStudentWork(CID, WEEK1)).toMatchObject({ takes_photos: true, takes_writing: true });
    expect(WorkKinds.known(CID)).toBe(true);
  });

  it('a piece the server has no row for yet (one just made) is sent the kinds too', async () => {
    const w = form(CAUSES, { students_send: 'photos', takes_photos: false, takes_recording: true });
    expect(saveAssessmentStudentWork(CID, CAUSES, w)).toEqual({ ok: true });
    await quiet();
    expect(calls().map(c => c.p_patch)).toEqual([
      { students_send: 'photos', takes_photos: false, takes_recording: true },
    ]);
    expect(settingsSent).toEqual([]);
  });

  it('sends Photos and Text Editor only when they differ from what it holds', async () => {
    expect(saveAssessmentStudentWork(CID, WEEK1, form(WEEK1, { takes_photos: false }))).toEqual({ ok: true });
    await quiet();
    expect(calls().map(c => c.p_patch)).toEqual([{ takes_photos: false }]);
    expect(typeof calls()[0].p_idempotency_key).toBe('string');
    expect(getAssessmentStudentWork(CID, WEEK1)).toMatchObject({ takes_photos: false, takes_writing: true });
    // The same answers again: nothing differs, nothing is sent.
    expect(saveAssessmentStudentWork(CID, WEEK1, form(WEEK1))).toEqual({ ok: true });
    await quiet();
    expect(calls().length).toBe(1);
    expect(settingsSent).toEqual([]);
  });

  it('sends all five ticks in one save: Recording and Link go with the others, not as a second call', async () => {
    const w = form(WEEK1, {
      students_send: 'photos_files',
      takes_photos: false,
      takes_writing: false,
      takes_recording: true,
      takes_link: true,
    });
    // The outbox's key for the call: the piece's own (`id:<piece>`), so it is sent in order with the piece's other
    // writes (shared/data-assessment-dates.js).
    const keys = [];
    const push = window.v2Queue.push;
    window.v2Queue.push = function (endpoint, payload, opts) {
      if (endpoint === 'set_assessment_student_work') keys.push(opts && opts.key);
      return push.apply(this, arguments);
    };
    try {
      expect(saveAssessmentStudentWork(CID, WEEK1, w)).toEqual({ ok: true });
    } finally {
      window.v2Queue.push = push;
    }
    await quiet();
    expect(keys).toEqual(['id:' + WEEK1]);
    expect(calls().map(c => c.p_patch)).toEqual([
      {
        students_send: 'photos_files',
        takes_photos: false,
        takes_writing: false,
        takes_recording: true,
        takes_link: true,
      },
    ]);
    expect(settingsSent).toEqual([]);
  });

  it('a link alone, with no recording, is sent as asked', async () => {
    const w = form(WEEK1, { takes_photos: false, takes_writing: false, takes_recording: false, takes_link: true });
    expect(saveAssessmentStudentWork(CID, WEEK1, w)).toEqual({ ok: true });
    await quiet();
    expect(calls().map(c => c.p_patch)).toEqual([{ takes_photos: false, takes_writing: false, takes_link: true }]);
    expect(settingsSent).toEqual([]);
  });

  it('the other recording and group answers still go through set_assessment_recording', async () => {
    const w = form(WEEK1, {
      takes_recording: true,
      recording_minutes: 5,
      recording_minutes_per: 'each',
      self_groups: 'ok',
    });
    saveAssessmentStudentWork(CID, WEEK1, w);
    await quiet();
    expect(calls().map(c => c.p_patch)).toEqual([{ takes_recording: true }]);
    expect(settingsSent).toEqual([
      [CID, WEEK1, { recording_minutes: 5, recording_minutes_per: 'each', self_groups: 'ok' }],
    ]);
  });

  it('refuses a save that would leave the piece taking work with no kind on, and queues nothing', async () => {
    const w = form(WEEK1, { takes_photos: false, takes_writing: false });
    expect(saveAssessmentStudentWork(CID, WEEK1, w)).toEqual({ ok: false });
    await quiet();
    expect(calls()).toEqual([]);
    expect(settingsSent).toEqual([]);
    expect(window.v2Queue.stats().pending || 0).toBe(0);
    // Turned to No, the same ticks are taken.
    expect(saveAssessmentStudentWork(CID, WEEK1, Object.assign(w, { students_send: 'nothing' }))).toEqual({ ok: true });
    await quiet();
    expect(calls().map(c => c.p_patch)).toEqual([
      { students_send: 'nothing', takes_photos: false, takes_writing: false },
    ]);
  });
});

describe('a server from before the kinds (its rows have no takes_photos)', () => {
  beforeEach(() => start([Object.assign({ id: CAUSES }, OLD_ROW)]));

  it('reads both as on, and says it does not know them', () => {
    expect(getAssessmentStudentWork(CID, CAUSES)).toMatchObject({ takes_photos: true, takes_writing: true });
    expect(WorkKinds.known(CID)).toBe(false);
  });

  it('is not sent them by a form whose own row keys hand them back (teacher/assign-form-rec.js after slice F1)', async () => {
    const real = AssignFormRec.rowKeys;
    AssignFormRec.rowKeys = () => ({ takes_photos: false, takes_writing: false });
    try {
      const w = form(CAUSES, { students_send: 'photos_files', takes_photos: false, takes_writing: false });
      expect(saveAssessmentStudentWork(CID, CAUSES, w)).toEqual({ ok: true });
      await quiet();
      expect(calls().map(c => c.p_patch)).toEqual([{ students_send: 'photos_files' }]);
    } finally {
      AssignFormRec.rowKeys = real;
    }
  });

  it('is never sent the two keys, whatever the form holds', async () => {
    const w = form(CAUSES, { students_send: 'photos_files', takes_photos: false, takes_writing: false });
    expect(saveAssessmentStudentWork(CID, CAUSES, w)).toEqual({ ok: true });
    await quiet();
    expect(calls().map(c => c.p_patch)).toEqual([{ students_send: 'photos_files' }]);
    expect(JSON.stringify(calls()[0].p_patch)).toBe('{"students_send":"photos_files"}');
  });

  it('sends Recording and Link as it did, through set_assessment_recording', async () => {
    const w = form(CAUSES, { takes_recording: true, takes_link: true });
    saveAssessmentStudentWork(CID, CAUSES, w);
    await quiet();
    expect(calls()).toEqual([]);
    expect(settingsSent).toEqual([[CID, CAUSES, { takes_recording: true, takes_link: true }]]);
  });
});

describe('a class with no piece yet', () => {
  it('on a server whose list says work_kinds: known, and its first piece is sent the kinds', async () => {
    await start([], true);
    expect(WorkKinds.known(CID)).toBe(true);
    const w = form(WEEK1, { students_send: 'photos', takes_writing: false });
    expect(saveAssessmentStudentWork(CID, WEEK1, w)).toEqual({ ok: true });
    await quiet();
    expect(calls().map(c => c.p_patch)).toEqual([{ students_send: 'photos', takes_writing: false }]);
  });

  it('on a server from before the kinds: not known (no piece is not proof), and its first save names neither key', async () => {
    await start([], false);
    expect(WorkKinds.known(CID)).toBe(false);
    const w = form(WEEK1, { students_send: 'photos', takes_photos: false, takes_writing: false });
    expect(saveAssessmentStudentWork(CID, WEEK1, w)).toEqual({ ok: true });
    await quiet();
    expect(calls().map(c => c.p_patch)).toEqual([{ students_send: 'photos' }]);
  });
});

describe('what counts as the server showing the keys', () => {
  it('a row carrying takes_photos is enough without the list saying so', async () => {
    await start([Object.assign({ id: WEEK1 }, NEW_ROW)], false);
    expect(WorkKinds.known(CID)).toBe(true);
  });

  it('a class whose work has not been read from the server is not known', async () => {
    await start([Object.assign({ id: WEEK1 }, NEW_ROW)], true);
    expect(WorkKinds.known('e0000000-0000-4000-8000-00000000ffff')).toBe(false);
    _workServer = {};
    expect(WorkKinds.known(CID)).toBe(false);
  });
});
