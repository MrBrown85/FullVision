/**
 * Until End of Term ('term') for a signed-in teacher, through the real data layer and outbox with the RPC layer
 * stubbed (slice C2, shared/late-work.js). The fake server keeps each piece's Late Work as the real one does: a
 * setting other than 'until' clears accept_until. What it receives is what these check.
 * The harness is tests/assign-form-rec-save.test.js's.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeFakeSupabase, settle } from './helpers/fake-supabase.js';
import { syntheticClass } from './eval-fixture.js';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { parseHTML } from 'linkedom';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.js')), {
  filename: 'shared/offline-queue.js',
});

const CID = 'e0000000-0000-4000-8000-000000000001';
const CAUSES = 'e0000000-0000-4000-8000-000000000300'; // due 2026-09-10: in the term below
const WEEK1 = 'e0000000-0000-4000-8000-000000000301'; // due 2026-09-14: after it
const TERM = [{ ordinal: 1, label: 'Term 1', starts_on: '2026-09-01', ends_on: '2026-09-12' }];

let fake;
let original;
let server; // id → { after_due, accept_until }, as the server holds it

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
const patches = () =>
  fake.calls
    .filter(c => c.name === 'set_assessment_student_work')
    .map(c => [c.params.p_assessment_id, c.params.p_patch]);
const here = id => {
  const w = getAssessmentStudentWork(CID, id, true);
  return { after_due: w.after_due, accept_until: w.accept_until || null };
};
const row = (id, after_due, accept_until) => ({
  id,
  students_send: 'photos',
  after_due,
  accept_until,
  group_work: 'each',
  students_see_markup: true,
});

async function start(settings) {
  server = structuredClone(settings);
  fake.on('list_course_submissions_since', () => ({
    data: {
      bucket: 'student-photos',
      course: { send_work: true },
      assessments: Object.keys(server).map(id => row(id, server[id].after_due, server[id].accept_until)),
      submissions: [],
      uploads: [],
    },
    error: null,
  }));
  saveCourses({ [CID]: { id: CID, name: 'History 12' } });
  saveConfig({ activeCourse: CID });
  await initData(CID);
  await settle();
  await settle();
  _cache.courseConfigs[CID] = Object.assign({}, _cache.courseConfigs[CID], { reportingTerms: TERM });
  await quiet();
  fake.calls.length = 0;
}

/* Bulk Edit's cell, driven as a click and keys do (teacher/assign-list-work.js), with the page's redraw stubbed. */
function cell() {
  const handlers = {};
  AssignListWork.listen((type, fn) => (handlers[type] = handlers[type] || fn));
  AssignListWork.th(CID);
  const { document: doc } = parseHTML('<!DOCTYPE html><html><body></body></html>');
  const page = doc.createElement('div');
  page.className = 'alv-page';
  const tr = doc.createElement('tr');
  tr.setAttribute('data-alv-row', CAUSES);
  const td = doc.createElement('td');
  td.setAttribute('data-alv-late-cell', '');
  const pick = doc.createElement('button');
  pick.setAttribute('data-alv-late-pick', 'until');
  const input = doc.createElement('input');
  input.type = 'date';
  input.setAttribute('data-alv-late-day', '');
  td.append(pick, input);
  tr.append(td);
  page.append(tr);
  doc.body.appendChild(page);
  return {
    pickUntil: () => handlers.click({ target: pick }),
    commit: day => {
      input.value = day;
      handlers.keydown({ target: input, key: 'Enter', preventDefault() {} });
    },
    remove: () => page.remove(),
  };
}

let stubs;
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
  fake = makeFakeSupabase();
  fake.on('get_class_bundle', () => ({ data: serverClass(), error: null }));
  fake.on('list_course_grade_returns', () => ({ data: {}, error: null }));
  fake.on('set_assessment_student_work', p => {
    const id = p.p_assessment_id;
    const next = Object.assign({}, server[id], p.p_patch);
    if (next.after_due !== 'until') next.accept_until = null;
    server[id] = { after_due: next.after_due, accept_until: next.accept_until };
    return { data: Object.assign({ id }, row(id, next.after_due, next.accept_until)), error: null };
  });
  globalThis.getSupabase = () => fake;
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  window.v2Queue.clear();
  _workQueueWired = false;
  _workServer = {};
  _workCourseRow = {};
  _workRead = {};
  stubs = { redraw: AssignList.redraw, setUndo: AssignList.setUndo, undo: null };
  AssignList.redraw = () => {};
  AssignList.setUndo = u => (stubs.undo = u);
});

afterEach(() => {
  AssignList.redraw = stubs.redraw;
  AssignList.setUndo = stubs.setUndo;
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

describe('Until End of Term, signed in', () => {
  it('Until a day to Until End of Term sends after_due term; the day is gone here as on the server', async () => {
    await start({ [CAUSES]: { after_due: 'until', accept_until: '2026-09-20' } });
    expect(
      LateWork.offered(
        CID,
        getAssessments(CID).find(a => a.id === CAUSES),
        LateWork.CHOICES[1],
      ),
    ).toBe(true);
    LateWork.set(CID, [CAUSES], 'term');
    await quiet();
    expect(patches()).toEqual([[CAUSES, { after_due: 'term' }]]);
    expect(server[CAUSES]).toEqual({ after_due: 'term', accept_until: null });
    expect(here(CAUSES)).toEqual({ after_due: 'term', accept_until: null });
    expect(LateWork.words(CID, CAUSES)).toBe('Until End of Term');
  });

  it('Until End of Term to Until a Day… sends nothing until a day is committed', async () => {
    await start({ [CAUSES]: { after_due: 'term', accept_until: null } });
    const c = cell();
    c.pickUntil();
    await quiet();
    expect(patches()).toEqual([]);
    expect(server[CAUSES]).toEqual({ after_due: 'term', accept_until: null });
    c.commit('2026-09-18');
    await quiet();
    c.remove();
    expect(patches()).toEqual([[CAUSES, { after_due: 'until', accept_until: '2026-09-18' }]]);
    expect(server[CAUSES]).toEqual({ after_due: 'until', accept_until: '2026-09-18' });
    // Its Undo puts Until End of Term back.
    stubs.undo.undo();
    await quiet();
    expect(server[CAUSES]).toEqual({ after_due: 'term', accept_until: null });
  });

  it('Until End of Term to No and back', async () => {
    await start({ [CAUSES]: { after_due: 'term', accept_until: null } });
    const before = LateWork.set(CID, [CAUSES], 'stop');
    await quiet();
    expect(server[CAUSES]).toEqual({ after_due: 'stop', accept_until: null });
    LateWork.restore(CID, before);
    await quiet();
    expect(patches()).toEqual([
      [CAUSES, { after_due: 'stop' }],
      [CAUSES, { after_due: 'term' }],
    ]);
    expect(server[CAUSES]).toEqual({ after_due: 'term', accept_until: null });
    expect(here(CAUSES)).toEqual({ after_due: 'term', accept_until: null });
  });

  it('the bar sets it on the rows a term holds, leaves the rest, and one Undo restores each row exactly', async () => {
    await start({
      [CAUSES]: { after_due: 'until', accept_until: '2026-09-20' },
      [WEEK1]: { after_due: 'stop', accept_until: null },
    });
    AssignListBulk.html(CID, [CAUSES, WEEK1], true);
    AssignListBulk.setLate(CID, 'term');
    await quiet();
    expect(patches()).toEqual([[CAUSES, { after_due: 'term' }]]);
    expect(server).toEqual({
      [CAUSES]: { after_due: 'term', accept_until: null },
      [WEEK1]: { after_due: 'stop', accept_until: null },
    });
    expect(stubs.undo.text).toBe('Set Late Work for 1 assessment; 1 left as it was.');
    fake.calls.length = 0;
    stubs.undo.undo();
    await quiet();
    expect(patches()).toEqual([[CAUSES, { after_due: 'until', accept_until: '2026-09-20' }]]);
    expect(server).toEqual({
      [CAUSES]: { after_due: 'until', accept_until: '2026-09-20' },
      [WEEK1]: { after_due: 'stop', accept_until: null },
    });
  });
});
