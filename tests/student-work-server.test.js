/**
 * Student work for a signed-in teacher (S5-W1, S6-W1; shared/data.ts,
 * "Student work for a signed-in teacher"). The server is
 * tests/helpers/fake-supabase.js with a stand-in for Batch B's teacher
 * RPCs (migrations/local-test/batch-b-contract.md) and for Storage.
 *
 * - The class's work is read with list_course_submissions when it loads
 *   with Send Work on, and the screens read it through the same readers
 *   Demo Mode's do.
 * - Send Work and an assessment's Students Send go up through the outbox,
 *   with an idempotency key, only what changed, and show at once.
 * - Add Work: start_work_upload, each page and thumbnail uploaded to the
 *   path the server named, then finish_work_upload in page order under
 *   the batch's key. Offline the pages wait and show from the photo queue.
 * - Delete Work and Handed In on Paper; a page shown through a 300-second
 *   signed link, never a path outside the class.
 * - A class whose student page is off is sent nothing new.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { parseHTML } from 'linkedom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { makeFakeSupabase, settle } from './helpers/fake-supabase.js';
import { syntheticClass } from './eval-fixture.js';
import { readWorkIn } from '../data-api/addWork.ts';
import { readUpload, sendPages } from '../data-api/sendWork.ts';
import { letKeptWorkGo, openKeptWork, readKeptWork } from '../data-api/keptWork.ts';
import { PhotoQueue as DoorQueue } from '../shared/photo-queue.ts';
import { _workAwaited as workAwaited, _workWriteLanded as countAfresh } from '../shared/data-student-work.ts';
import { keptWork } from '../shared/work-refused-keep.ts';

// Only the new app keeps refused work: every other test here is of today's, which doesn't.
const keepRefused = keptWork.keep;
keptWork.keep = null;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.ts')), {
  filename: 'shared/offline-queue.ts',
});
const queueSource = '{' + appSource(resolve(root, 'shared/photo-queue.ts')) + '\n}';

const CID = 'e0000000-0000-4000-8000-000000000001';
const id = n => 'e0000000-0000-4000-8000-' + String(n).padStart(12, '0');
const NOOR = id(100);
const MATEO = id(101);
const CAUSES = id(300);
const WEEK1 = id(301);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

let fake;
let original;
let course;
let srv; // what list_course_submissions sends
let uploads; // [{ path, type, upsert }]
let signed; // [{ path, seconds }]
let seq;

const setOnline = on => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => on });
const callsTo = name => fake.calls.filter(c => c.name === name).map(c => c.params);
const newId = () => 'f0000000-0000-4000-8000-' + String(++seq).padStart(12, '0');

function memoryStore() {
  const metas = new Map();
  const files = new Map();
  const copy = v => JSON.parse(JSON.stringify(v));
  return {
    async list() {
      return [...metas.values()].map(copy);
    },
    async putAll(items) {
      items.forEach(i => {
        metas.set(i.meta.id, copy(i.meta));
        files.set(i.meta.id, { photo: i.photo, thumb: i.thumb });
      });
    },
    async update(key, patch) {
      if (metas.has(key)) metas.set(key, window.PhotoQueue.applyPatch(copy(metas.get(key)), copy(patch)));
    },
    async blobs(key) {
      return files.get(key) || null;
    },
    async remove(keys) {
      keys.forEach(k => {
        metas.delete(k);
        files.delete(k);
      });
    },
    async clear() {
      metas.clear();
      files.clear();
    },
    count: () => metas.size,
  };
}
let store;

function shrunk(n) {
  return Array.from({ length: n }, (_, i) => ({
    blob: new Blob(['page' + i], { type: 'image/jpeg' }),
    thumb: new Blob(['t' + i], { type: 'image/jpeg' }),
    hash: String(i).repeat(64).slice(0, 64),
    width: 1500,
    height: 2000,
  }));
}

function file(sub, n, by = 'student') {
  const f = newId();
  const base = [CID, sub.assessment_id, sub.enrollment_id, sub.id, f].join('/');
  return { id: f, page: n, path: base + '.jpg', thumb_path: base + '-thumb.jpg', sha256: 'c'.repeat(64), added_by: by };
}
function sent(sid, aid, pages = 2) {
  const s = {
    id: newId(),
    assessment_id: aid,
    enrollment_id: sid,
    version: 1,
    state: 'sent',
    sent_by: 'student',
    on_paper: false,
    is_late: false,
    note: 'I was away Thursday.',
    created_at: '2026-11-05T17:40:00Z',
    sent_at: '2026-11-05T17:41:09Z',
    files: [],
  };
  for (let i = 1; i <= pages; i++) s.files.push(file(s, i));
  return s;
}

// The server's side of Add Work: rows and paths, then handing them in.
const started = {}; // submission id → { aid, sid, mode, files }
function answerStart(p) {
  const sub = newId();
  const files = p.p_pages.map((_, i) => {
    const f = newId();
    const base = [CID, p.p_assessment_id, p.p_enrollment_id, sub, f].join('/');
    return { file_id: f, page: i + 1, path: base + '.jpg', thumb_path: base + '-thumb.jpg' };
  });
  started[sub] = { aid: p.p_assessment_id, sid: p.p_enrollment_id, files };
  return {
    data: {
      result: 'ready',
      submission_id: sub,
      mode: p.p_mode,
      bucket: 'student-photos',
      finish_by: '2026-11-11T22:00:00Z',
      files,
    },
    error: null,
  };
}
function answerFinish(p) {
  const up = started[p.p_submission_id];
  if (!up) return { data: { result: 'gone' }, error: null };
  const sub = {
    id: p.p_submission_id,
    assessment_id: up.aid,
    enrollment_id: up.sid,
    version: 1,
    state: 'sent',
    sent_by: 'teacher',
    on_paper: false,
    is_late: false,
    note: null,
    sent_at: '2026-11-11T20:00:00Z',
    files: up.files.map(f => ({
      id: f.file_id,
      page: f.page,
      path: f.path,
      thumb_path: f.thumb_path,
      added_by: 'teacher',
    })),
  };
  srv.submissions.push(sub);
  return { data: { result: 'sent', submission: sub }, error: null };
}

function serverClass() {
  const bundle = syntheticClass();
  bundle.version = 1;
  Object.assign(bundle.gradebook.course, course);
  // Nothing graded yet for Noor and Mateo on Causes: their work is To Grade.
  // (Rows are [student, assessment, …] by position: Noor 0, Mateo 1, Causes 0.)
  ['score_rows', 'tag_rows', 'criterion_rows'].forEach(k => {
    bundle.gradebook[k] = (bundle.gradebook[k] || []).filter(r => !(r[1] === 0 && (r[0] === 0 || r[0] === 1)));
  });
  return bundle;
}

async function openClass() {
  await initData(CID);
  await settle();
  await settle();
}
async function quiet() {
  for (let i = 0; i < 6; i++) {
    await window.v2Queue.flush();
    await settle();
    await window.PhotoQueue.send();
    await settle();
  }
}

beforeEach(() => {
  original = {
    getSupabase: globalThis.getSupabase,
    useSupabase: _useSupabase,
    teacher: _teacherId,
    quiet: _REFRESH_QUIET_MS,
    fetch: globalThis.fetch,
    url: { create: URL.createObjectURL, revoke: URL.revokeObjectURL },
    wait: _WORK_START_WAIT_MS,
  };
  _REFRESH_QUIET_MS = 0;
  _useSupabase = true;
  _supabaseDegraded = false;
  _teacherId = 'teacher-a';
  globalThis.__FV_CLASS_BUNDLE = true;
  localStorage.clear();
  seq = 0;
  course = {
    student_page_enabled: true,
    return_grades: 'on_return',
    send_work: true,
    keep_photos_until: 'end_of_year',
  };
  srv = {
    bucket: 'student-photos',
    course: { send_work: true, keep_photos_until: 'end_of_year' },
    assessments: [
      {
        id: CAUSES,
        students_send: 'photos',
        after_due: 'keep',
        accept_until: null,
        group_work: 'each',
        students_see_markup: true,
      },
    ],
    submissions: [],
    uploads: [],
  };
  srv.submissions.push(sent(NOOR, CAUSES));
  uploads = [];
  signed = [];
  fake = makeFakeSupabase();
  fake.on('get_class_bundle', () => ({ data: serverClass(), error: null }));
  fake.on('list_course_grade_returns', () => ({ data: {}, error: null }));
  fake.on('list_course_submissions_since', () => ({ data: structuredClone(srv), error: null }));
  fake.on('start_work_upload', answerStart);
  fake.on('finish_work_upload', answerFinish);
  fake.storage = {
    from: bucket => ({
      upload: async (path, blob, opts) => {
        uploads.push({ bucket, path, type: opts.contentType, upsert: opts.upsert });
        return { data: { path }, error: null };
      },
      createSignedUrl: async (path, seconds) => {
        signed.push({ bucket, path, seconds });
        return { data: { signedUrl: 'https://x.supabase.co/sign/' + path }, error: null };
      },
    }),
  };
  globalThis.getSupabase = () => fake;
  globalThis.fetch = vi.fn(async () => ({ ok: true, blob: async () => new Blob(['jpeg']) }));
  URL.createObjectURL = () => 'blob:page';
  URL.revokeObjectURL = () => {};
  setOnline(true);
  window.v2Queue.clear();
  runInThisContext(queueSource, { filename: 'shared/photo-queue.ts' });
  store = memoryStore();
  window.PhotoQueue.configure({ store });
  _workQueueWired = false;
  _workServer = {};
  _workCourseRow = {};
  _workRead = {};
  saveCourses({ [CID]: { id: CID, name: 'History 12' } });
  saveConfig({ activeCourse: CID });
});

afterEach(() => {
  if (_loadRetryTimer) clearTimeout(_loadRetryTimer);
  _loadRetryTimer = null;
  window.v2Queue.clear();
  window.PhotoQueue.release();
  globalThis.getSupabase = original.getSupabase;
  globalThis.fetch = original.fetch;
  URL.createObjectURL = original.url.create;
  URL.revokeObjectURL = original.url.revoke;
  _useSupabase = original.useSupabase;
  _teacherId = original.teacher;
  _REFRESH_QUIET_MS = original.quiet;
  _WORK_START_WAIT_MS = original.wait;
  globalThis.__FV_CLASS_BUNDLE = false;
  setOnline(true);
  localStorage.clear();
  delete _cache.students[CID];
  delete _classVersion[CID];
});

describe('reading a signed-in class’s work', () => {
  it('reads it when the class loads with Send Work on, and every reader answers from it', async () => {
    await openClass();
    expect(callsTo('list_course_submissions_since')).toEqual([{ p_course_id: CID, p_version: null }]);
    expect(getCourseSendWork(CID)).toEqual({ send_work: true });
    expect(getAssessmentStudentWork(CID, CAUSES).students_send).toBe('photos');
    expect(getStudentSubmission(CID, NOOR, CAUSES).files).toHaveLength(2);
    expect(GraderWork.workOnInClass(CID)).toBe(true);
    expect(GraderWork.workStateOf(CID, CAUSES, NOOR)).toBe('tograde');
    expect(GraderWork.workStateOf(CID, CAUSES, MATEO)).toBe('notin');
  });

  // Pin moved (Add Work for the Class, offered in every class): a class's
  // work is read with Send Work off too, once a load (was: nothing).
  it('with Send Work off on the course row, the class load still reads its work, once', async () => {
    course.send_work = false;
    srv.course.send_work = false;
    await openClass();
    expect(callsTo('list_course_submissions_since')).toHaveLength(1);
    expect(getCourseSendWork(CID).send_work).toBe(false);
  });

  // Pin moved: with Send Work off the screens read the work as with it on
  // (was: no read). The read 30 s from the last is not due; a forced one is.
  it('with Send Work off, opening the grader, the Assignments page or the Work Wall reads as with it on', async () => {
    course.send_work = false;
    srv.course.send_work = false;
    await openClass();
    expect(callsTo('list_course_submissions_since')).toHaveLength(1);
    await refreshStudentWork(CID);
    expect(callsTo('list_course_submissions_since')).toHaveLength(1);
    await refreshStudentWork(CID, { force: true });
    expect(callsTo('list_course_submissions_since')).toHaveLength(2);
    // Turned on (still on its way): read again.
    fake.on('set_course_send_work', p => ({ data: Object.assign({}, srv.course, p.p_patch), error: null }));
    setOnline(false);
    setCourseSendWork(CID, { send_work: true });
    setOnline(true);
    await quiet();
    expect(callsTo('list_course_submissions_since').length).toBeGreaterThan(0);
  });

  // Pin moved: the load reads the work now (was: no read at load, so the
  // warning's own read was the first). Here the load's read fails, so the
  // warning still reads it, as it did: 1 + 2 reads (was 0 + 2).
  it('with Send Work off, Delete Class reads the class’s work when the load could not, and names the photos sent before', async () => {
    course.send_work = false;
    srv.course.send_work = false;
    fake.on('list_course_submissions_since', () => ({ data: null, error: { message: 'network: failed to fetch' } }));
    await openClass();
    expect(callsTo('list_course_submissions_since')).toHaveLength(1);
    const doc = globalThis.document;
    globalThis.document = parseHTML('<!DOCTYPE html><html><body><div id="main"></div></body></html>').document;
    const message = () => document.querySelector('.confirm-card .confirm-message').textContent;
    const PHOTOS = /scores and photos of student work\? .*Deleted photos can't come back\.$/;
    try {
      COURSES[CID].archived = true;
      // The read fails: the warning says photos go rather than miss them.
      fake.on('list_course_submissions_since', () => ({ data: null, error: { message: 'network: failed to fetch' } }));
      DashClassManager.handleAction('cmDeleteCourse', { dataset: { cid: CID } });
      await settle();
      await settle();
      expect(message()).toMatch(PHOTOS);
      document.getElementById('confirm-cancel-btn').onclick();
      // It answers: Noor's photos, sent before Send Work was turned off, are named.
      fake.on('list_course_submissions_since', () => ({ data: structuredClone(srv), error: null }));
      DashClassManager.handleAction('cmDeleteCourse', { dataset: { cid: CID } });
      await settle();
      await settle();
      expect(message()).toMatch(PHOTOS);
      document.getElementById('confirm-cancel-btn').onclick();
      expect(callsTo('list_course_submissions_since')).toHaveLength(3);
      // Read once this session: the next warning asks nothing more.
      DashClassManager.handleAction('cmDeleteCourse', { dataset: { cid: CID } });
      expect(message()).toMatch(PHOTOS);
      expect(callsTo('list_course_submissions_since')).toHaveLength(3);
    } finally {
      DashClassManager.resetState();
      globalThis.document = doc;
    }
  });

  it('Students Send is Nothing: work that is in still shows, though nobody is To Grade or Not In', async () => {
    srv.assessments = [];
    await openClass();
    expect(getStudentSubmission(CID, NOOR, CAUSES).files).toHaveLength(2);
    const piece = getAssessments(CID).find(a => a.id === CAUSES);
    expect(GraderWork.workOn(CID, piece)).toBe(false);
    expect(GraderWork.workShown(CID, piece)).toBe(true);
    expect(GraderWork.workStateOf(CID, CAUSES, MATEO)).toBeNull();
  });

  // Pin moved: the class load reads the work itself (was: the first read came with the next refresh).
  it('a class whose student page is off, with Send Work on: its work is read and shown, and the settings stay closed', async () => {
    course.student_page_enabled = false;
    await openClass();
    expect(callsTo('list_course_submissions_since')).toHaveLength(1);
    await refreshStudentWork(CID);
    expect(callsTo('list_course_submissions_since')).toHaveLength(1);
    expect(getStudentSubmission(CID, NOOR, CAUSES).files).toHaveLength(2);
    expect(studentWorkLive(CID)).toBe(false);
    expect(GraderWork.workOnInClass(CID)).toBe(false);
    expect(GraderWork.workShownInClass(CID)).toBe(true);
    expect(setCourseSendWork(CID, { send_work: false })).toEqual({ ok: false });
    expect(saveAssessmentStudentWork(CID, CAUSES, { students_send: 'nothing' })).toEqual({ ok: false });
    await window.v2Queue.flush();
    const settings = /set_course_send_work|set_assessment_student_work|markup|reflection|revision/;
    expect(fake.calls.map(c => c.name).filter(n => settings.test(n))).toEqual([]);
  });

  // Pin moved: such a class's work is read (was: nothing read, and Noor's
  // work not shown). A teacher adds work in any class and must see it again.
  it('a class whose student page and Send Work are both off: its work is read, and nothing about work is written', async () => {
    course.student_page_enabled = false;
    course.send_work = false;
    srv.course.send_work = false;
    await openClass();
    await refreshStudentWork(CID, { force: true });
    expect(readStudentWorkForDelete(CID)).toBeNull();
    await window.v2Queue.flush();
    const work = /submission|work|paper/;
    expect(fake.calls.map(c => c.name).filter(n => work.test(n))).toEqual([
      'list_course_submissions_since',
      'list_course_submissions_since',
    ]);
    expect(getStudentSubmission(CID, NOOR, CAUSES).files).toHaveLength(2);
    expect(studentWorkLive(CID)).toBe(false);
  });

  it('an unchanged list is answered in a few bytes: the version held goes with the ask', async () => {
    let version = 'v1';
    fake.on('list_course_submissions_since', p =>
      p.p_version === version
        ? { data: { unchanged: true, version }, error: null }
        : { data: { ...structuredClone(srv), version }, error: null },
    );
    await openClass();
    expect(callsTo('list_course_submissions_since')).toEqual([{ p_course_id: CID, p_version: null }]);
    expect(getStudentSubmission(CID, NOOR, CAUSES).files).toHaveLength(2);
    // The same list again: the version is sent, nothing changes and nothing is redrawn.
    expect(await refreshStudentWork(CID, { force: true })).toEqual({ changed: false });
    expect(callsTo('list_course_submissions_since')[1]).toEqual({ p_course_id: CID, p_version: 'v1' });
    expect(getStudentSubmission(CID, NOOR, CAUSES).files).toHaveLength(2);
    // The version is not part of the work the screens read.
    expect('version' in getCourseSubmissions(CID)).toBe(false);
    // The server's list changes: the whole list comes back and is taken.
    srv.submissions = [];
    version = 'v2';
    expect(await refreshStudentWork(CID, { force: true })).toEqual({ changed: true });
    expect(getStudentSubmission(CID, NOOR, CAUSES)).toBeNull();
    expect(callsTo('list_course_submissions_since')[2]).toEqual({ p_course_id: CID, p_version: 'v1' });
    expect((await refreshStudentWork(CID, { force: true })).changed).toBe(false);
    expect(callsTo('list_course_submissions_since')[3]).toEqual({ p_course_id: CID, p_version: 'v2' });
  });

  it('once this device changes its copy of the list, the next read asks for the whole list', async () => {
    fake.on('list_course_submissions_since', p =>
      p.p_version === 'v1'
        ? { data: { unchanged: true, version: 'v1' }, error: null }
        : { data: { ...structuredClone(srv), version: 'v1' }, error: null },
    );
    await openClass();
    expect(await deleteStudentWork(CID, NOOR, CAUSES)).toMatchObject({ result: 'deleted' });
    await window.v2Queue.flush();
    await quiet();
    const asked = callsTo('list_course_submissions_since');
    expect(asked.length).toBeGreaterThan(1);
    expect(asked[asked.length - 1]).toEqual({ p_course_id: CID, p_version: null });
  });

  it('"unchanged" for a version this device does not hold is a failed read, not an empty class', async () => {
    fake.on('list_course_submissions_since', () => ({ data: { unchanged: true, version: 'zz' }, error: null }));
    await openClass();
    expect(getStudentSubmission(CID, NOOR, CAUSES)).toBeNull();
    expect((await refreshStudentWork(CID, { force: true })).error).toBeTruthy();
    // The next good answer is taken whole.
    fake.on('list_course_submissions_since', () => ({ data: { ...structuredClone(srv), version: 'v1' }, error: null }));
    expect((await refreshStudentWork(CID, { force: true })).changed).toBe(true);
    expect(getStudentSubmission(CID, NOOR, CAUSES).files).toHaveLength(2);
  });

  it('the links asked for in one turn are signed in one request, where the client can', async () => {
    await openClass();
    const batches = [];
    const from = fake.storage.from;
    fake.storage.from = bucket => ({
      ...from(bucket),
      createSignedUrls: async (paths, seconds) => {
        batches.push({ bucket, paths: [...paths], seconds });
        return {
          data: paths.map(path => ({ path, signedUrl: 'https://x.supabase.co/sign/' + path, error: null })),
          error: null,
        };
      },
    });
    try {
      const files = getStudentSubmission(CID, NOOR, CAUSES).files;
      const pages = await Promise.all([
        openStudentWorkPage(CID, files[0], 'thumb'),
        openStudentWorkPage(CID, files[1], 'thumb'),
        openStudentWorkPage(CID, files[0], 'page'),
        openStudentWorkPage(CID, files[0], 'page'),
      ]);
      expect(pages.every(p => p && p.url === 'blob:page')).toBe(true);
      // One request for the three different paths; none one at a time.
      expect(batches).toEqual([
        { bucket: 'student-photos', paths: [files[0].thumb_path, files[1].thumb_path, files[0].path], seconds: 300 },
      ]);
      expect(signed).toEqual([]);
    } finally {
      fake.storage.from = from;
    }
  });

  it('shows a page through a 300-second signed link, as a blob: address, and only from this class', async () => {
    await openClass();
    const f = getStudentSubmission(CID, NOOR, CAUSES).files[0];
    const page = await openStudentWorkPage(CID, f, 'thumb');
    expect(page.url).toBe('blob:page');
    expect(signed).toEqual([{ bucket: 'student-photos', path: f.thumb_path, seconds: 300 }]);
    const other = { path: f.path.replace(CID, id(999)) };
    expect(await openStudentWorkPage(CID, other, 'page')).toBeNull();
    expect(await openStudentWorkPage(CID, { path: '../' + f.path }, 'page')).toBeNull();
    expect(signed).toHaveLength(1);
  });
});

describe('the class’s and an assessment’s settings', () => {
  it('Send Work goes up with a key and only what changed, and shows at once', async () => {
    await openClass();
    setOnline(false);
    expect(setCourseSendWork(CID, { send_work: false })).toEqual({ ok: true });
    expect(getCourseSendWork(CID)).toEqual({ send_work: false });
    fake.on('set_course_send_work', p => {
      Object.assign(srv.course, p.p_patch);
      return { data: Object.assign({}, srv.course), error: null };
    });
    setOnline(true);
    await quiet();
    const [call] = callsTo('set_course_send_work');
    expect(call.p_course_id).toBe(CID);
    expect(call.p_patch).toEqual({ send_work: false });
    expect(call.p_idempotency_key).toMatch(UUID);
    // The server still answers with keep_photos_until; nothing reads it.
    expect(getCourseSendWork(CID)).toEqual({ send_work: false });
  });

  it('Keep Photos Until is gone: nothing sends it (Nov 17 2026)', async () => {
    await openClass();
    expect(setCourseSendWork(CID, { keep_photos_until: 'end_of_term' })).toEqual({ ok: false });
    expect(setCourseSendWork(CID, { send_work: true, keep_photos_until: 'end_of_term' })).toEqual({ ok: true });
    await quiet();
    expect(callsTo('set_course_send_work').map(c => c.p_patch)).toEqual([{ send_work: true }]);
  });

  it('the Student Work card sends only the choices that differ, and Until with its date', async () => {
    await openClass();
    fake.on('set_assessment_student_work', p => ({
      data: Object.assign({ id: p.p_assessment_id }, p.p_patch),
      error: null,
    }));
    const w = Object.assign({}, getAssessmentStudentWork(CID, WEEK1), {
      students_send: 'photos_files',
      after_due: 'until',
      accept_until: '2026-09-30',
    });
    expect(saveAssessmentStudentWork(CID, WEEK1, w)).toEqual({ ok: true });
    expect(getAssessmentStudentWork(CID, WEEK1)).toMatchObject({
      students_send: 'photos_files',
      accept_until: '2026-09-30',
    });
    // Nothing changed: nothing sent.
    expect(saveAssessmentStudentWork(CID, CAUSES, getAssessmentStudentWork(CID, CAUSES))).toEqual({ ok: true });
    await quiet();
    expect(callsTo('set_assessment_student_work').map(p => [p.p_assessment_id, p.p_patch])).toEqual([
      [WEEK1, { students_send: 'photos_files', after_due: 'until', accept_until: '2026-09-30' }],
    ]);
  });
});

describe('Until End of Term (2026120204)', () => {
  it('is sent as after_due term with no day, from Keep Accepting and from Until a day', async () => {
    srv.assessments.push({
      id: WEEK1,
      students_send: 'photos',
      after_due: 'until',
      accept_until: '2026-09-30',
      group_work: 'each',
      students_see_markup: true,
    });
    await openClass();
    // As the server does: the patch is stored, a day is kept only with Until, and the stored row is the answer.
    fake.on('set_assessment_student_work', p => {
      const row = srv.assessments.find(a => a.id === p.p_assessment_id);
      Object.assign(row, p.p_patch);
      if (row.after_due !== 'until') row.accept_until = null;
      return { data: Object.assign({}, row), error: null };
    });
    for (const aid of [CAUSES, WEEK1]) {
      // The form still holds Until's day when the choice changes: it is not sent.
      const w = Object.assign({}, getAssessmentStudentWork(CID, aid), {
        after_due: 'term',
        accept_until: '2026-09-30',
      });
      expect(saveAssessmentStudentWork(CID, aid, w)).toEqual({ ok: true });
      expect(getAssessmentStudentWork(CID, aid)).toMatchObject({ after_due: 'term', accept_until: null });
    }
    await quiet();
    expect(callsTo('set_assessment_student_work').map(p => [p.p_assessment_id, p.p_patch])).toEqual([
      [CAUSES, { after_due: 'term' }],
      [WEEK1, { after_due: 'term' }],
    ]);
    expect(getAssessmentStudentWork(CID, WEEK1)).toMatchObject({ after_due: 'term', accept_until: null });
  });

  it('a piece the server holds as term is read as term, and saving it unchanged sends nothing', async () => {
    srv.assessments[0].after_due = 'term';
    await openClass();
    const w = getAssessmentStudentWork(CID, CAUSES);
    expect(w).toMatchObject({ after_due: 'term', accept_until: null });
    expect(saveAssessmentStudentWork(CID, CAUSES, w)).toEqual({ ok: true });
    // Another setting changed alone: only that setting is sent, and the choice stays.
    expect(saveAssessmentStudentWork(CID, CAUSES, Object.assign({}, w, { students_see_markup: false }))).toEqual({
      ok: true,
    });
    await quiet();
    expect(callsTo('set_assessment_student_work').map(p => p.p_patch)).toEqual([{ students_see_markup: false }]);
  });
});

describe('Add Work', () => {
  it('starts, uploads each page and thumbnail to the path named, then hands them in, in order', async () => {
    await openClass();
    const res = await addStudentWorkPages(CID, MATEO, CAUSES, shrunk(2));
    expect(res.result).toBe('sent');
    await quiet();
    const [start] = callsTo('start_work_upload');
    expect(start).toMatchObject({ p_assessment_id: CAUSES, p_enrollment_id: MATEO, p_mode: 'new' });
    expect(start.p_pages).toHaveLength(2);
    expect(start.p_idempotency_key).toMatch(UUID);
    const sub = Object.keys(started)[0];
    const named = started[sub].files.flatMap(f => [f.path, f.thumb_path]);
    expect(uploads.map(u => u.path).sort()).toEqual(named.sort());
    expect(uploads.every(u => u.bucket === 'student-photos' && u.type === 'image/jpeg' && u.upsert === false)).toBe(
      true,
    );
    const [finish] = callsTo('finish_work_upload');
    expect(finish.p_submission_id).toBe(sub);
    expect(finish.p_files).toEqual(
      started[sub].files.map((f, i) => ({ file_id: f.file_id, sha256: shrunk(2)[i].hash })),
    );
    expect(finish.p_idempotency_key).toMatch(UUID);
    expect(store.count()).toBe(0);
    expect(getStudentSubmission(CID, MATEO, CAUSES).id).toBe(sub);
    expect(GraderWork.workStateOf(CID, CAUSES, MATEO)).toBe('tograde');
  });

  it('offline, the pages wait on the device and show from the queue; they go when it is back', async () => {
    await openClass();
    _WORK_START_WAIT_MS = 0;
    setOnline(false);
    expect((await addStudentWorkPages(CID, MATEO, CAUSES, shrunk(1))).result).toBe('sent');
    const shown = getStudentSubmission(CID, MATEO, CAUSES);
    expect(shown.sent_by).toBe('teacher');
    expect(shown.files[0].path).toMatch(/^photo-queue:p/);
    expect(callsTo('start_work_upload')).toEqual([]);
    expect(getSyncDotState().status).toBe('error');
    setOnline(true);
    await quiet();
    expect(callsTo('finish_work_upload')).toHaveLength(1);
    expect(store.count()).toBe(0);
    expect(getStudentSubmission(CID, MATEO, CAUSES).files[0].path).toMatch(/\.jpg$/);
  });

  it('when the student sent first, the photos are dropped and the screen is told', async () => {
    await openClass();
    const theirs = sent(MATEO, CAUSES, 1);
    fake.on('start_work_upload', () => ({ data: { result: 'already_sent', submission: theirs }, error: null }));
    const res = await addStudentWorkPages(CID, MATEO, CAUSES, shrunk(1));
    expect(res.result).toBe('already_sent');
    expect(res.submission.id).toBe(theirs.id);
    expect(store.count()).toBe(0);
    expect(callsTo('finish_work_upload')).toEqual([]);
  });

  it('refused after the screen said sent, the photos are kept: held when the class is full, tried again, and on the sync dot only', async () => {
    await openClass();
    _WORK_START_WAIT_MS = 0;
    setOnline(false);
    expect((await addStudentWorkPages(CID, MATEO, CAUSES, shrunk(1))).result).toBe('sent');
    fake.on('start_work_upload', () => ({ data: { result: 'class_full' }, error: null }));
    setOnline(true);
    await quiet();
    expect(store.count()).toBe(1); // the page waits on the device
    expect(getStudentSubmission(CID, MATEO, CAUSES).files[0].path).toMatch(/^photo-queue:p/);
    expect(getSyncDotState()).toEqual({ status: 'error', title: "Some photos couldn't be sent" });
    // Room again: the sync dot's click (or the next page open) tries it again, under a new key.
    fake.on('start_work_upload', answerStart);
    retryHeldStudentWork();
    await quiet();
    const starts = callsTo('start_work_upload');
    expect(starts).toHaveLength(2);
    expect(starts[1].p_idempotency_key).not.toBe(starts[0].p_idempotency_key);
    expect(callsTo('finish_work_upload')).toHaveLength(1);
    expect(store.count()).toBe(0);
    expect(getSyncDotState().status).toBe('idle');
  });

  it('refused after the screen said sent because the student sent first, the sync dot says so', async () => {
    await openClass();
    _WORK_START_WAIT_MS = 0;
    setOnline(false);
    await addStudentWorkPages(CID, MATEO, CAUSES, shrunk(1));
    const theirs = sent(MATEO, CAUSES, 1);
    fake.on('start_work_upload', () => ({ data: { result: 'already_sent', submission: theirs }, error: null }));
    setOnline(true);
    await quiet();
    expect(store.count()).toBe(0);
    expect(getSyncDotState()).toEqual({ status: 'error', title: "Some photos couldn't be added" });
    retryHeldStudentWork(); // the click clears it
    expect(getSyncDotState().status).toBe('idle');
  });

  it('an upload the server let go of is started again with a new key, and its pages go to the new paths', async () => {
    await openClass();
    fake.on('finish_work_upload', (p, n) => (n === 1 ? { data: { result: 'gone' }, error: null } : answerFinish(p)));
    await addStudentWorkPages(CID, MATEO, CAUSES, shrunk(1));
    await quiet();
    const starts = callsTo('start_work_upload');
    expect(starts).toHaveLength(2);
    expect(starts[0].p_idempotency_key).not.toBe(starts[1].p_idempotency_key);
    const finishes = callsTo('finish_work_upload');
    expect(finishes).toHaveLength(2);
    expect(finishes[1].p_submission_id).not.toBe(finishes[0].p_submission_id);
    const last = started[finishes[1].p_submission_id].files[0];
    expect(uploads.map(u => u.path)).toEqual(expect.arrayContaining([last.path, last.thumb_path]));
    expect(store.count()).toBe(0);
  });
});

describe('Delete Work and Handed In on Paper', () => {
  it('Delete Work sends delete_submission for the work that is in, and it is gone at once', async () => {
    await openClass();
    const sub = getStudentSubmission(CID, NOOR, CAUSES);
    setOnline(false);
    expect(await GraderWork.deleteWork(CID, NOOR, CAUSES)).toEqual({ result: 'deleted', pages: 2 });
    expect(getStudentSubmission(CID, NOOR, CAUSES)).toBeNull();
    fake.on('delete_submission', () => ({ data: { deleted: true, pages: 2 }, error: null }));
    srv.submissions = [];
    setOnline(true);
    await quiet();
    expect(callsTo('delete_submission').map(p => p.p_submission_id)).toEqual([sub.id]);
    expect(getStudentSubmission(CID, NOOR, CAUSES)).toBeNull();
  });

  it('Handed In on Paper goes up for the students with nothing in', async () => {
    await openClass();
    fake.on('mark_handed_in_paper', () => ({ data: { marked: 1, submissions: [] }, error: null }));
    const res = await markStudentWorkOnPaper(CID, CAUSES, [NOOR, MATEO]);
    expect(res).toMatchObject({ result: 'sent', marked: 1 });
    expect(getStudentSubmission(CID, MATEO, CAUSES).on_paper).toBe(true);
    await quiet();
    expect(callsTo('mark_handed_in_paper').map(p => p.p_enrollment_ids)).toEqual([[MATEO]]);
  });
});

// data-api/sendWork.ts, which the rebuilt Add Work for the Class sends through (Colin's calls, Dec 23 2026:
// docs/plans/add-work-parity.md, "Faults in Today's Add Work").
describe('the rebuilt Add Work', () => {
  const to = studentId => ({ classId: CID, studentId, assessmentId: CAUSES });
  const seen = studentId => readWorkIn(CID, studentId, CAUSES)?.seen;
  const modes = () => callsTo('start_work_upload').map(p => p.p_mode);

  it('says pages are in only once the server has answered, and no file’s name goes with them', async () => {
    await openClass();
    expect(await sendPages(to(MATEO), shrunk(2), 'new', '')).toMatchObject({ state: 'in' });
    expect(window.PhotoQueue.pages().map(({ name }) => name)).toEqual(['page-1.jpg', 'page-2.jpg']);
    await quiet();
    expect(srv.submissions.at(-1)).toMatchObject({ enrollment_id: MATEO, assessment_id: CAUSES });
  });

  it('with no internet pages are on their way, and one refused later is not called added', async () => {
    _WORK_START_WAIT_MS = 0;
    await openClass();
    setOnline(false);
    const sent = await sendPages(to(MATEO), shrunk(1), 'new', '');
    expect(sent.state).toBe('going');
    expect(readUpload(to(MATEO), sent.upload, ['x']).state).toBe('going');
    const theirs = globalThis.structuredClone(srv.submissions[0]);
    fake.on('start_work_upload', () => {
      srv.submissions.push({ ...theirs, id: newId(), enrollment_id: MATEO });
      return { data: { result: 'already_sent' }, error: null };
    });
    setOnline(true);
    await quiet();
    await refreshStudentWork(CID, { force: true });
    expect(readUpload(to(MATEO), sent.upload, ['x'])).toMatchObject({ state: 'refused', why: 'already_sent' });
  });

  it('replaces only the work the teacher saw, and nothing with no internet', async () => {
    await openClass();
    const first = seen(NOOR);
    setOnline(false);
    expect(await sendPages(to(NOOR), shrunk(1), 'replace', first)).toMatchObject({
      state: 'refused',
      why: 'not_saved',
    });
    setOnline(true);
    srv.submissions = [sent(NOOR, CAUSES, 3)];
    expect(await sendPages(to(NOOR), shrunk(1), 'replace', first)).toMatchObject({
      state: 'refused',
      why: 'already_sent',
    });
    await quiet();
    expect(modes()).toEqual([]);
    expect(await sendPages(to(NOOR), shrunk(1), 'replace', seen(NOOR))).toMatchObject({ state: 'in' });
    expect(modes()).toEqual(['replace']);
  });

  it('never replaces a second time by itself: an upload the server let go comes back as new work', async () => {
    await openClass();
    fake.on('finish_work_upload', () => ({ data: { result: 'gone' }, error: null }));
    await sendPages(to(NOOR), shrunk(1), 'replace', seen(NOOR));
    fake.on('start_work_upload', () => ({ data: { result: 'already_sent' }, error: null }));
    await quiet();
    expect(modes()[0]).toBe('replace');
    expect(modes().slice(1)).toContain('new');
    expect(modes().slice(1)).not.toContain('replace');
  });

  it('refuses pages that would make more than 30, and a grade and a status are left as they were (D11 V8)', async () => {
    await openClass();
    const has = () => getStudentSubmission(CID, NOOR, CAUSES);
    const more = await sendPages(to(NOOR), shrunk(29), 'add', seen(NOOR));
    expect(more).toMatchObject({ state: 'refused', why: 'too_many_pages' });
    expect(has().files).toHaveLength(2);
    setAssignmentStatus(CID, MATEO, CAUSES, 'NS');
    saveScoreComment(CID, NOOR, CAUSES, 'Clear causes.');
    const marks = JSON.stringify([getScores(CID), getAssignmentStatuses(CID)]);
    expect(await sendPages(to(MATEO), shrunk(1), 'new', '')).toMatchObject({ state: 'in' });
    await quiet();
    expect(await sendPages(to(NOOR), shrunk(1), 'add', seen(NOOR))).toMatchObject({ state: 'in' });
    await quiet();
    expect(getAssignmentStatus(CID, MATEO, CAUSES)).toBe('NS');
    expect(JSON.stringify([getScores(CID), getAssignmentStatuses(CID)])).toBe(marks);
    expect(getStudentSubmission(CID, MATEO, CAUSES).late).toBeFalsy();
  });

  it('pages wait on this device through a reload, and are nobody’s until all are up (U2 U3 U4)', async () => {
    _WORK_START_WAIT_MS = 0;
    await openClass();
    setOnline(false);
    const { upload } = await sendPages(to(MATEO), shrunk(2), 'new', '');
    expect(getStudentSubmission(CID, MATEO, CAUSES).files).toHaveLength(2);
    // The page is opened again, with only what this device kept: the upload, its start, and its pages.
    const kept = Array.from({ length: localStorage.length }, (_, at) =>
      localStorage.getItem(localStorage.key(at)),
    ).join();
    expect(kept).toContain(`"batch":"${upload}"`);
    expect(kept).toContain('start_work_upload');
    expect(store.count()).toBe(2);
    _workServer = {};
    _workRead = {};
    expect(readUpload(to(MATEO), upload, []).state).toBe('going');
    setOnline(true);
    const theirs = () => srv.submissions.filter(each => each.enrollment_id === MATEO);
    // One page goes up and the other doesn't.
    const { from } = fake.storage;
    const upload2 = async () => ({ error: { message: 'Failed to fetch' } });
    fake.storage.from = bucket => ({ ...from(bucket), upload: uploads.length < 2 ? from(bucket).upload : upload2 });
    await quiet();
    await window.PhotoQueue.send({ force: true });
    expect([uploads.length, store.count(), callsTo('finish_work_upload'), theirs()]).toEqual([2, 2, [], []]);
    fake.storage.from = from;
    await window.PhotoQueue.send({ force: true });
    await settle();
    expect(theirs()).toMatchObject([{ files: [{ page: 1 }, { page: 2 }] }]);
    expect([uploads.length, store.count()]).toEqual([4, 0]);
  });

  describe('work refused once the teacher has left the page', () => {
    const LAB = { classId: CID, assessmentId: CAUSES };
    beforeEach(() => {
      keptWork.keep = keepRefused;
      DoorQueue.configure({ store });
    });
    afterEach(() => {
      keptWork.keep = null;
    });
    /** The student hands in first, as the server has it. */
    const theirs = () => {
      const own = sent(MATEO, CAUSES, 1);
      srv.submissions.push(own);
      return own;
    };
    const mateoHas = () => getStudentSubmission(CID, MATEO, CAUSES);
    async function refusedAsItStarts() {
      _WORK_START_WAIT_MS = 0;
      await openClass();
      setOnline(false);
      const { upload } = await sendPages(to(MATEO), shrunk(2), 'new', '');
      const own = theirs();
      fake.on('start_work_upload', () => ({ data: { result: 'already_sent' }, error: null }));
      setOnline(true);
      await quiet();
      await refreshStudentWork(CID, { force: true });
      return { upload, own };
    }

    it('keeps the pages for that student and assessment, with why, and leaves the student’s own work in (U8)', async () => {
      const { upload, own } = await refusedAsItStarts();
      expect(readKeptWork(LAB)).toEqual([{ upload, studentId: MATEO }]);
      expect(readKeptWork({ ...LAB, assessmentId: WEEK1 })).toEqual([]);
      const pages = await openKeptWork(upload);
      expect(pages.map(({ hash }) => hash)).toEqual(shrunk(2).map(({ hash }) => hash));
      expect(await pages[1].blob.text()).toBe('page1');
      expect(readUpload(to(MATEO), upload, [])).toMatchObject({ state: 'refused', why: 'already_sent' });
      expect(mateoHas().id).toBe(own.id);
      expect(getSyncDotState().title).toBe("Some photos couldn't be sent");
    });

    // Colin, Dec 23 2026: refused pages stay "on this computer". They were never handed in, so nothing counts them.
    it('never counts pages the server refused as handed in, in this app or in today’s on the same computer', async () => {
      const { upload, own } = await refusedAsItStarts();
      // The student takes theirs back, so nothing at all is in.
      srv.submissions = srv.submissions.filter(({ id }) => id !== own.id);
      await refreshStudentWork(CID, { force: true });
      const counted = () => [mateoHas(), getCourseSubmissions(CID).submissions.map(each => each.enrollment_id)];
      expect(counted()).toEqual([null, [NOOR]]);
      keptWork.keep = null; // today's app, which knows nothing of keeping them
      await refreshStudentWork(CID, { force: true });
      countAfresh(CID);
      expect(counted()).toEqual([null, [NOOR]]);
      expect(await openKeptWork(upload)).toHaveLength(2);
    });

    it('never sends them again by itself, and lets them go only when told to', async () => {
      const { upload } = await refusedAsItStarts();
      const starts = callsTo('start_work_upload').length;
      retryHeldStudentWork();
      _resumeWorkUploads();
      await quiet();
      expect(callsTo('start_work_upload')).toHaveLength(starts);
      // Unsubmitting the student's work is not taking these off.
      fake.on('delete_submission', () => ({ data: { deleted: true, pages: 1 }, error: null }));
      await GraderWork.deleteWork(CID, MATEO, CAUSES);
      expect(await openKeptWork(upload)).toHaveLength(2);
      await letKeptWorkGo([upload]);
      expect([readKeptWork(LAB), store.count()]).toEqual([[], 0]);
    });

    it('keeps them when the student hands in while they are going up', async () => {
      await openClass();
      await sendPages(to(MATEO), shrunk(1), 'new', '');
      const own = theirs();
      fake.on('finish_work_upload', () => ({ data: { result: 'already_sent' }, error: null }));
      await quiet();
      await refreshStudentWork(CID, { force: true });
      const [kept] = readKeptWork(LAB);
      expect(await openKeptWork(kept.upload)).toHaveLength(1);
      expect(mateoHas().id).toBe(own.id);
    });

    it('a Replace Them answered after the page has gone replaces nothing', async () => {
      await openClass();
      let answer;
      fake.on('start_work_upload', p => new Promise(done => (answer = () => done(answerStart(p)))));
      const sending = replaceStudentWorkPages(CID, NOOR, CAUSES, shrunk(1));
      await vi.waitFor(() => expect(answer).toBeTruthy());
      // A page opened again waits for no answer.
      for (const key of Object.keys(workAwaited)) delete workAwaited[key];
      answer();
      await sending;
      await quiet();
      expect([uploads, callsTo('finish_work_upload')]).toEqual([[], []]);
      expect(getStudentSubmission(CID, NOOR, CAUSES).files).toHaveLength(2);
      expect(readKeptWork(LAB)).toMatchObject([{ studentId: NOOR }]);
    });
  });

  // Last: the call it leaves unanswered holds up every save after it.
  it('gives up a Replace Them the server doesn’t answer, so it can’t go up later', async () => {
    _WORK_START_WAIT_MS = 0;
    await openClass();
    fake.on('start_work_upload', () => new Promise(() => {}));
    expect(await sendPages(to(NOOR), shrunk(1), 'replace', seen(NOOR))).toMatchObject({ why: 'not_saved' });
    expect(store.count()).toBe(0);
  });
});
