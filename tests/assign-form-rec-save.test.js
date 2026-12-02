/**
 * What saveAssessmentStudentWork sends for a signed-in teacher with the recording and group answers (slice A7,
 * docs/plans/audio-submissions-plan.md): with both flags off the call is what it was before (the same patch), with a
 * flag on only its own keys are sent, and only when they differ from the defaults or the server already holds them.
 * They go through RecordingData.saveSettings (set_assessment_recording), never in set_assessment_student_work's patch,
 * which refuses any key it does not know (2026111101) and would lose the whole save.
 * The harness is tests/student-work-server.test.js's, trimmed to the settings call.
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
const WEEK1 = 'e0000000-0000-4000-8000-000000000301';
const CAUSES = 'e0000000-0000-4000-8000-000000000300';

let fake;
let original;
let settingsSent = [];
let srv;
const calls = () => fake.calls.filter(c => c.name === 'set_assessment_student_work').map(c => c.params);
// Off is the device's own switch ('0', as ?fv-build-off= sets it): both flags are on by default since Dec 1 2026.
const flag = (name, on) => localStorage.setItem('fv-build-' + name, on ? '1' : '0');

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
/** The form's answers for a piece, as the card holds them. */
const asked = (aid, change) =>
  Object.assign({}, getAssessmentStudentWork(CID, aid), { students_send: 'photos_files' }, change);

beforeEach(async () => {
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
  fake = makeFakeSupabase();
  fake.on('get_class_bundle', () => ({ data: serverClass(), error: null }));
  fake.on('list_course_grade_returns', () => ({ data: {}, error: null }));
  fake.on('list_course_submissions_since', () => ({ data: structuredClone(srv), error: null }));
  fake.on('set_assessment_student_work', p => ({
    data: Object.assign({ id: p.p_assessment_id }, p.p_patch),
    error: null,
  }));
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
  flag('recordings', false);
  flag('workTogether', false);
  delete window.RecordingDataLive;
  localStorage.clear();
  delete _cache.students[CID];
  delete _classVersion[CID];
});

describe('saving the Student Work answers, signed in', () => {
  it('with both flags off sends what it sent before, whatever the form holds', async () => {
    flag('recordings', false);
    flag('workTogether', false);
    const w = asked(WEEK1, { takes_recording: true, self_groups: 'yes', recording_minutes: 9 });
    expect(saveAssessmentStudentWork(CID, WEEK1, AssignFormRec.forSave(w))).toEqual({ ok: true });
    await quiet();
    expect(calls().map(c => c.p_patch)).toEqual([{ students_send: 'photos_files' }]);
    expect(JSON.stringify(calls()[0].p_patch)).toBe('{"students_send":"photos_files"}');
    expect(settingsSent).toEqual([]);
  });

  it('with Recordings on sends only the recording keys, and only what differs, through saveSettings', async () => {
    flag('recordings', true);
    const w = AssignFormRec.seed(getAssessmentStudentWork(CID, WEEK1), asked(WEEK1));
    // The card's presses (teacher/assign-form-card.js): Recording and Link ticked, a length, Each Student.
    AssignFormCard.press('kind', 'recording', w);
    AssignFormCard.press('kind', 'link', w);
    AssignFormCard.press('rec_len', 'up', w);
    AssignFormCard.press('rec_per', 'each', w);
    expect(saveAssessmentStudentWork(CID, WEEK1, AssignFormRec.forSave(w))).toEqual({ ok: true });
    await quiet();
    expect(calls()[0].p_patch).toEqual({ students_send: 'photos_files' });
    expect(settingsSent).toEqual([
      [CID, WEEK1, { takes_recording: true, recording_minutes: 8, recording_minutes_per: 'each', takes_link: true }],
    ]);
  });

  it('with Work Together on adds only the group keys', async () => {
    flag('workTogether', true);
    const w = AssignFormRec.seed(getAssessmentStudentWork(CID, WEEK1), asked(WEEK1));
    // The Students row's switches (teacher/assign-form-groups.js): on, with permission, Up To 3.
    AssignFormGroups.press('own_on', 'yes', w);
    AssignFormGroups.press('own_step', 'up', w);
    saveAssessmentStudentWork(CID, WEEK1, AssignFormRec.forSave(w));
    await quiet();
    expect(calls()[0].p_patch).toEqual({ students_send: 'photos_files' });
    expect(settingsSent).toEqual([[CID, WEEK1, { self_groups: 'ok', self_group_max: 3 }]]);
  });

  it('before the data slice, Photos and Text Editor cannot be turned off and are never sent', async () => {
    const w = AssignFormRec.seed(getAssessmentStudentWork(CID, WEEK1), asked(WEEK1));
    AssignFormCard.press('kind', 'photos', w);
    AssignFormCard.press('kind', 'writing', w);
    expect(AssignFormCard.kinds(w)).toMatchObject({ photos: true, writing: true });
    w.takes_photos = false; // even if the answers said so, an older server is never sent a key it refuses
    saveAssessmentStudentWork(CID, WEEK1, AssignFormRec.forSave(w));
    await quiet();
    expect(calls()[0].p_patch).toEqual({ students_send: 'photos_files' });
  });

  it('with the data slice in, Photos off goes in the Student Work patch, never through saveSettings', async () => {
    window.WorkKinds = {};
    srv.assessments.push({
      id: WEEK1,
      students_send: 'photos',
      after_due: 'keep',
      accept_until: null,
      group_work: 'each',
      students_see_markup: true,
      takes_photos: true,
      takes_writing: true,
    });
    _workRead = {};
    await refreshStudentWork(CID);
    await quiet();
    try {
      const w = AssignFormRec.seed(getAssessmentStudentWork(CID, WEEK1), asked(WEEK1));
      AssignFormCard.press('kind', 'photos', w);
      saveAssessmentStudentWork(CID, WEEK1, AssignFormRec.forSave(w));
      await quiet();
      expect(calls().pop().p_patch).toEqual({ students_send: 'photos_files', takes_photos: false });
      expect(settingsSent).toEqual([]);
    } finally {
      delete window.WorkKinds;
    }
  });

  it('a flag on with nothing asked adds nothing', async () => {
    flag('recordings', true);
    flag('workTogether', true);
    const w = AssignFormRec.seed(getAssessmentStudentWork(CID, CAUSES), getAssessmentStudentWork(CID, CAUSES));
    saveAssessmentStudentWork(CID, CAUSES, AssignFormRec.forSave(w));
    await quiet();
    expect(calls()).toEqual([]);
    expect(settingsSent).toEqual([]);
  });
});
