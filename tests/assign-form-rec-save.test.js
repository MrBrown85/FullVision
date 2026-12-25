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
    // The card's presses (teacher/assign-form-card.ts): Recording and Link ticked, a length, Each Student.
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
    // The Students row's switches (teacher/assign-form-groups.ts): on, with permission, Up To 3.
    AssignFormGroups.press('own_on', 'yes', w);
    AssignFormGroups.press('own_step', 'up', w);
    saveAssessmentStudentWork(CID, WEEK1, AssignFormRec.forSave(w));
    await quiet();
    expect(calls()[0].p_patch).toEqual({ students_send: 'photos_files' });
    expect(settingsSent).toEqual([[CID, WEEK1, { self_groups: 'ok', self_group_max: 3 }]]);
  });

  it('a server that does not keep the kinds yet: Photos and Text Editor cannot be turned off and are never sent', async () => {
    const w = AssignFormRec.seed(getAssessmentStudentWork(CID, WEEK1), asked(WEEK1));
    AssignFormCard.press('kind', 'photos', w);
    AssignFormCard.press('kind', 'writing', w);
    expect(AssignFormCard.kinds(w)).toMatchObject({ photos: true, writing: true });
    w.takes_photos = false; // even if the answers said so, an older server is never sent a key it refuses
    saveAssessmentStudentWork(CID, WEEK1, AssignFormRec.forSave(w));
    await quiet();
    expect(calls()[0].p_patch).toEqual({ students_send: 'photos_files' });
  });

  it('a server that keeps the kinds: Photos off goes in the Student Work patch, never through saveSettings', async () => {
    srv.work_kinds = true;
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
    expect(WorkKinds.known(CID)).toBe(true);
    const w = AssignFormRec.seed(getAssessmentStudentWork(CID, WEEK1), asked(WEEK1));
    AssignFormCard.press('kind', 'photos', w);
    saveAssessmentStudentWork(CID, WEEK1, AssignFormRec.forSave(w));
    await quiet();
    expect(calls().pop().p_patch).toEqual({ students_send: 'photos_files', takes_photos: false });
    expect(settingsSent).toEqual([]);
  });

  /* Saved untouched, a piece sends nothing: no field differs from what was stored. One row per stored variant. */
  const STORED = [
    ['a quiz (Students Send stays No)', 'individual', { students_send: 'nothing' }, { quiz: true }],
    [
      'Yes with a recording and a link',
      'individual',
      { students_send: 'photos_files', takes_recording: true, takes_link: true },
    ],
    [
      'Yes, In All with a length',
      'group',
      {
        students_send: 'photos',
        takes_recording: true,
        recording_minutes: 6,
        recording_minutes_per: 'all',
        group_work: 'group',
      },
    ],
    [
      'a pair stored Each Student',
      'pair',
      {
        students_send: 'photos',
        group_work: 'each',
        takes_recording: true,
        recording_minutes: 4,
        recording_minutes_per: 'each',
      },
    ],
    ['Photos off', 'individual', { students_send: 'photos_files', takes_photos: false }],
    ['Text Editor off', 'individual', { students_send: 'photos', takes_writing: false }],
    [
      'Photos and Text Editor off, Files on',
      'individual',
      { students_send: 'photos_files', takes_photos: false, takes_writing: false },
    ],
    [
      'No, holding a recording, a link and 5 minutes',
      'individual',
      { students_send: 'nothing', takes_recording: true, takes_link: true, recording_minutes: 5 },
    ],
    [
      'Individual, Each Student and 10 minutes',
      'individual',
      { students_send: 'photos_files', takes_recording: true, recording_minutes: 10, recording_minutes_per: 'each' },
    ],
    [
      'Group, no limit, Each Student',
      'group',
      {
        students_send: 'photos',
        takes_recording: true,
        recording_minutes: null,
        recording_minutes_per: 'each',
        group_work: 'group',
      },
    ],
    [
      'Pair, students make pairs, a size from the old form',
      'pair',
      { students_send: 'photos', self_groups: 'yes', self_group_max: 4, group_work: 'group' },
    ],
    ['Group stored as Each Student', 'group', { students_send: 'photos_files', group_work: 'each', self_groups: 'ok' }],
    ['No, students make groups', 'individual', { students_send: 'nothing', self_groups: 'ok', self_group_max: 3 }],
    [
      'Until a day after the due date',
      'individual',
      { students_send: 'photos', after_due: 'until', accept_until: '2026-12-04' },
    ],
    ['Until End of Term', 'individual', { students_send: 'photos', after_due: 'term' }],
    [
      'Closed at the due date, feedback hidden',
      'individual',
      { students_send: 'photos', after_due: 'stop', students_see_markup: false },
    ],
  ];
  for (const kinds of [false, true])
    for (const [name, collab, stored, opts] of STORED) {
      it('saved untouched sends nothing' + (kinds ? ', to a server that keeps the kinds: ' : ': ') + name, async () => {
        flag('recordings', true);
        flag('workTogether', true);
        if (kinds) srv.work_kinds = true;
        const row = {
          id: WEEK1,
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
          ...(kinds ? { takes_photos: true, takes_writing: true } : {}),
          ...stored,
        };
        srv.assessments.push(row);
        _workRead = {};
        await refreshStudentWork(CID);
        await quiet();
        const ac = { collaboration: collab };
        const quizWas = window.QuizBuilder;
        // A quiz piece as the form holds one: the Quiz card says it is picked.
        if (opts && opts.quiz) window.QuizBuilder = { ...quizWas, chosen: () => 'quiz', picked: () => true };
        const was = window.AssignCollab;
        window.AssignCollab = ac;
        AssignFormWork.configure({ AC: ac });
        try {
          const w = AssignFormWork._formWorkFor(CID, { id: WEEK1, collaboration: collab });
          // The form holds what was stored.
          Object.keys(stored).forEach(k => expect(w[k], k).toEqual(stored[k]));
          AssignFormWork._saveFormWork(CID, WEEK1, w);
          await quiet();
          expect(calls()).toEqual([]);
          expect(settingsSent).toEqual([]);
        } finally {
          window.AssignCollab = was;
          window.QuizBuilder = quizWas;
        }
      });
    }

  it('No on a piece with a recording sends only No: its ticks are kept for Yes again', async () => {
    flag('recordings', true);
    srv.assessments.push({
      id: WEEK1,
      students_send: 'photos_files',
      after_due: 'keep',
      accept_until: null,
      group_work: 'each',
      students_see_markup: true,
      takes_recording: true,
      takes_link: true,
      recording_minutes: 5,
      recording_minutes_per: 'all',
    });
    _workRead = {};
    await refreshStudentWork(CID);
    await quiet();
    const w = AssignFormWork._formWorkFor(CID, { id: WEEK1, collaboration: 'individual' });
    AssignFormCard.press('students_send', 'nothing', w);
    w.students_send = 'nothing';
    AssignFormWork._saveFormWork(CID, WEEK1, w);
    await quiet();
    expect(calls().map(c => c.p_patch)).toEqual([{ students_send: 'nothing' }]);
    expect(settingsSent).toEqual([]);
  });

  it('a recording ticked and then No is not sent: set_assessment_recording would turn the piece back to Yes', async () => {
    flag('recordings', true);
    srv.assessments.push({
      id: WEEK1,
      students_send: 'photos',
      after_due: 'keep',
      accept_until: null,
      group_work: 'each',
      students_see_markup: true,
      takes_recording: false,
      takes_link: false,
    });
    _workRead = {};
    await refreshStudentWork(CID);
    await quiet();
    const w = AssignFormWork._formWorkFor(CID, { id: WEEK1, collaboration: 'individual' });
    AssignFormCard.press('kind', 'recording', w);
    AssignFormCard.press('students_send', 'nothing', w);
    w.students_send = 'nothing';
    AssignFormWork._saveFormWork(CID, WEEK1, w);
    await quiet();
    expect(calls().map(c => c.p_patch)).toEqual([{ students_send: 'nothing' }]);
    expect(settingsSent).toEqual([]);
  });

  /* The form's Save writes the piece's dates, then its Student Work: a due date moved earlier sends the dates first
     (the server refuses a close date before the due date it holds); moved later, Late Work first. */
  for (const [name, shift, first] of [
    ['earlier: the dates first', -7, 'update_assessment'],
    ['later: Late Work first', 7, 'set_assessment_student_work'],
  ]) {
    it('a due date moved ' + name, async () => {
      const list = getAssessments(CID);
      const a = list.find(x => x.id === WEEK1);
      const was = String(a.dueDate).slice(0, 10);
      const day = n => {
        const d = new Date(was + 'T12:00:00Z');
        d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
      };
      const w = AssignFormWork._formWorkFor(CID, { id: WEEK1, collaboration: 'individual', dueDate: was });
      w.students_send = 'photos';
      AssignFormCard.closeDate(w, day(shift + 3), day(shift));
      a.dueDate = day(shift);
      saveAssessments(CID, list);
      AssignFormWork._saveFormWork(CID, WEEK1, w);
      await quiet();
      const order = fake.calls
        .map(c => c.name)
        .filter(n => n === 'update_assessment' || n === 'set_assessment_student_work');
      expect(order[0]).toBe(first);
      expect(order).toContain('set_assessment_student_work');
    });
  }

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
