/**
 * What saveAssessmentStudentWork sends for a signed-in teacher with the recording and group answers (slice A7,
 * docs/plans/audio-submissions-plan.md): with both flags off the call is what it was before (the same patch), with a
 * flag on only its own keys are sent, and only when they differ from the defaults or the server already holds them.
 * They go through RecordingData.saveSettings (set_assessment_recording), never in set_assessment_student_work's patch,
 * which refuses any key it does not know (2026111101) and would lose the whole save.
 * The harness is tests/student-work-server.test.js's, trimmed to the settings call.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeFakeSupabase, settle } from './helpers/fake-supabase.js';
import { syntheticClass } from './eval-fixture.js';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';

import { FIRST_WORK, readWorkAsked, saveWorkAsked } from '../data-api/workAsked.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.ts')), {
  filename: 'shared/offline-queue.ts',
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

describe('the rebuilt form’s Student Work card (data-api/workAsked.ts), signed in', () => {
  const NEW = { way: null, due: '' };
  let today;
  beforeEach(() => {
    flag('recordings', true);
    flag('workTogether', true);
    today = window.AssignFormRec;
    delete window.AssignFormRec; // today's form, which the new app never loads
  });
  afterEach(() => (window.AssignFormRec = today));

  it('sends what today’s form sends: the recording and the groups apart from the rest, and only what differs', async () => {
    const kinds = ['photos', 'files', 'writing', 'recording', 'link'];
    const work = { ...FIRST_WORK, takes: true, kinds, minutes: 8, isEach: true, ownGroups: 'ok', ownMost: 3 };
    saveWorkAsked(CID, WEEK1, work, 'group', NEW);
    await quiet();
    expect(calls().map(c => c.p_patch)).toEqual([{ students_send: 'photos_files', group_work: 'group' }]);
    const recording = { takes_recording: true, recording_minutes: 8, recording_minutes_per: 'each', takes_link: true };
    expect(settingsSent).toEqual([[CID, WEEK1, { ...recording, self_groups: 'ok', self_group_max: 3 }]]);
  });

  it('sends nothing for a card nobody touched, and reads back what it keeps', async () => {
    saveWorkAsked(CID, CAUSES, readWorkAsked(CID, CAUSES), 'individual', { way: 'individual', due: '' });
    saveWorkAsked(CID, WEEK1, FIRST_WORK, 'individual', NEW);
    await quiet();
    expect([calls(), settingsSent]).toEqual([[], []]);
    const late = { ...readWorkAsked(CID, CAUSES), takesLate: false };
    saveWorkAsked(CID, CAUSES, late, 'individual', { way: 'individual', due: '' });
    expect(readWorkAsked(CID, CAUSES)).toEqual(late);
    await quiet();
    expect(calls().map(c => c.p_patch)).toEqual([{ after_due: 'stop' }]);
  });
});
