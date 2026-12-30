/**
 * Per-student options on the Student Page (docs/plans/per-student-options-plan.md):
 * the data layer (shared/data-reflect.ts, getStudentPageOptions,
 * setStudentPageOptions, loadStudentPageOptions, effectiveShowOverallGrade).
 *
 * - On this device (Demo Mode): kept in gb-student-page-options-<cid>,
 *   nothing sent.
 * - Signed in: list_student_page_options is the reader the controls depend
 *   on; until the server has it nothing is offered or sent. A change is
 *   set_student_page_options with the class, the students, the change and a
 *   key, shown at once; a refusal (a raised error) puts it back.
 * - The effective Show Overall Grade: the student's own Show or Hide, else
 *   the class's switch; View as Student's StudentView.learningOn(cid, sid)
 *   reads it, and a paused student's page shows what their card shows.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseHTML } from 'linkedom';
import { PreviewStudent } from '../shared/preview-page.ts';
import { U, clearClass, seedClass, serverSaysStudentPageOn, settle, signIn } from './helpers/pin-save-paths.js';

const CID = 'c-sps';
const ON = { student_page_enabled: true, return_grades: 'on_return' };
const STUDENTS = [
  { id: 's1', firstName: 'Jordan', lastName: 'Abel' },
  { id: 's2', firstName: 'Priya', lastName: 'Byrne' },
  { id: 's3', firstName: 'Liam', lastName: 'Chen' },
];
const ASSESSMENTS = [
  { id: 'a1', title: 'Lab Report', date: '2026-11-01', type: 'summative', tagIds: [] },
  { id: 'a2', title: 'Quiz <b>1</b>', date: '2026-11-02', type: 'summative', tagIds: [] },
  { id: 'a3', title: 'Essay', date: '2026-11-03', type: 'summative', tagIds: [] },
];
// Jordan: two pieces back, one opened after it came back; Priya: one back, seen only before; Liam: none.
const RETURNS = {
  a1: {
    s1: { returned_at: '2026-11-10T18:00:00.000Z', seen_at: '2026-11-11T18:00:00.000Z' },
    s2: { returned_at: '2026-11-10T18:00:00.000Z', seen_at: '2026-11-09T18:00:00.000Z' },
  },
  a2: { s1: { returned_at: '2026-11-12T18:00:00.000Z' } },
  a3: { s1: { is_draft: true } },
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY = () => crypto.randomUUID();

function seed(students, config) {
  clearClass(CID);
  seedClass(CID, {
    students: students || STUDENTS,
    assessments: ASSESSMENTS,
    gradeReturns: RETURNS,
    courseConfigs: config || ON,
  });
  COURSES[CID].name = 'Science 8';
  localStorage.removeItem('gb-student-page-options-' + CID);
}
function classShows(on) {
  saveCourseConfig(CID, Object.assign({}, getCourseConfig(CID), { show_my_learning: on }));
}
const text = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

beforeEach(() => {
  _forgetStudentPageOptions();
  seed();
});
afterEach(async () => {
  await settle();
  _forgetStudentPageOptions();
  clearClass(CID);
  localStorage.removeItem('gb-student-page-options-' + CID);
});

describe('the options on this device (Demo Mode)', () => {
  it('are offered with the student page on, and not with it off', () => {
    expect(studentPageOptionsOffered(CID)).toBe(true);
    expect(getStudentPageOptions(CID)).toEqual({});
    seed(STUDENTS, { student_page_enabled: false });
    expect(studentPageOptionsOffered(CID)).toBe(false);
  });

  it('keep each change on the device, and only the students with one', async () => {
    expect(await setStudentPageOptions(CID, ['s1', 's2'], { show_overall_grade: 'hide' }, KEY())).toEqual({
      ok: true,
      options: {
        s1: { show_overall_grade: 'hide', paused_at: null },
        s2: { show_overall_grade: 'hide', paused_at: null },
      },
    });
    await setStudentPageOptions(CID, ['s3'], { paused: true }, KEY());
    const opts = getStudentPageOptions(CID);
    expect(opts.s3.show_overall_grade).toBe('class');
    expect(opts.s3.paused_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(Object.keys(JSON.parse(localStorage.getItem('gb-student-page-options-' + CID))).sort()).toEqual([
      's1',
      's2',
      's3',
    ]);
    // Back to the class and open again: nothing kept.
    await setStudentPageOptions(CID, ['s1', 's2'], { show_overall_grade: 'class' }, KEY());
    await setStudentPageOptions(CID, ['s3'], { paused: false }, KEY());
    expect(getStudentPageOptions(CID)).toEqual({});
    expect(localStorage.getItem('gb-student-page-options-' + CID)).toBe(null);
  });

  it('refuse a wrong ask with nothing changed', async () => {
    const bad = [
      [[], { show_overall_grade: 'hide' }],
      [['s1', 'nobody'], { show_overall_grade: 'hide' }],
      [Array.from({ length: 501 }, () => 's1'), { show_overall_grade: 'hide' }],
      [['s1'], { show_overall_grade: 'maybe' }],
      [['s1'], { paused: 'yes' }],
      [['s1'], { reason: 'custody' }],
      [['s1'], {}],
    ];
    for (const [ids, change] of bad) {
      expect(await setStudentPageOptions(CID, ids, change, KEY())).toEqual({ result: 'invalid' });
    }
    expect(getStudentPageOptions(CID)).toEqual({});
    seed(STUDENTS, { student_page_enabled: false });
    expect(await setStudentPageOptions(CID, ['s1'], { paused: true }, KEY())).toEqual({ result: 'not_available' });
  });

  it('forget a student who leaves the class', async () => {
    await setStudentPageOptions(CID, ['s1', 's2'], { show_overall_grade: 'hide' }, KEY());
    _cache.students[CID] = STUDENTS.slice(1);
    expect(Object.keys(getStudentPageOptions(CID))).toEqual(['s2']);
  });

  it('Reset Demo Data and deleting the class take the options with them', async () => {
    await setStudentPageOptions(CID, ['s1'], { show_overall_grade: 'hide' }, KEY());
    expect(localStorage.getItem('gb-student-page-options-' + CID)).not.toBe(null);
    _clearCourseLocalState(CID);
    expect(localStorage.getItem('gb-student-page-options-' + CID)).toBe(null);
    expect(getStudentPageOptions(CID)).toEqual({});
  });

  it('Preview as a paused student shows what their card shows, not their page', async () => {
    const stub = globalThis.document;
    const doc = parseHTML('<!doctype html><html><body></body></html>').document;
    globalThis.document = doc;
    try {
      await setStudentPageOptions(CID, ['s3'], { paused: true }, KEY());
      expect(PreviewStudent.open(CID, 's3', null)).toBe(true);
      const screen = doc.querySelector('#preview-student .ps-screen');
      expect(text(screen)).toBe('The student page is turned off for this class. Ask your teacher.');
      expect(screen.querySelector('.sp-tabs-bottom')).toBe(null);
      PreviewStudent.close();
      expect(PreviewStudent.open(CID, 's2', null)).toBe(true);
      expect(text(doc.querySelector('#preview-student .ps-screen'))).not.toContain('turned off');
      PreviewStudent.close();
    } finally {
      globalThis.document = stub;
    }
  });

  it('the effective Show Overall Grade: the student’s own, else the class’s, and Preview reads it', async () => {
    await setStudentPageOptions(CID, ['s1'], { show_overall_grade: 'show' }, KEY());
    await setStudentPageOptions(CID, ['s2'], { show_overall_grade: 'hide' }, KEY());
    classShows(false);
    expect(['s1', 's2', 's3'].map(s => effectiveShowOverallGrade(CID, s))).toEqual([true, false, false]);
    classShows(true);
    expect(['s1', 's2', 's3'].map(s => effectiveShowOverallGrade(CID, s))).toEqual([true, false, true]);
    expect(StudentView.learningOn(CID, 's2')).toBe(false);
    expect(StudentView.learningOn(CID)).toBe(true);
    // A paused page leaves the grade setting as it was.
    await setStudentPageOptions(CID, ['s3'], { paused: true }, KEY());
    expect(effectiveShowOverallGrade(CID, 's3')).toBe(true);
  });
});

describe('signed in', () => {
  const REAL = U(81);
  const S = [U(82), U(83), U(84)];
  let session;
  beforeEach(() => {
    session = signIn();
    clearClass(REAL);
    seedClass(REAL, {
      students: STUDENTS.map((s, i) => ({ ...s, id: S[i] })),
      courseConfigs: ON,
    });
    serverSaysStudentPageOn(REAL);
  });
  afterEach(() => {
    serverSaysStudentPageOn(REAL, false);
    session.signOut();
    clearClass(REAL);
  });
  const sent = name => session.sent().filter(c => c[0] === name);

  it('a server without list_student_page_options: nothing offered, nothing sent, and not asked again', async () => {
    session.fake.on('list_student_page_options', () => ({
      data: null,
      error: { code: 'PGRST202', message: 'Could not find the function public.list_student_page_options' },
    }));
    expect(await loadStudentPageOptions(REAL)).toBe(false);
    expect(studentPageOptionsOffered(REAL)).toBe(false);
    expect(getStudentPageOptions(REAL)).toEqual({});
    expect(await setStudentPageOptions(REAL, [S[0]], { show_overall_grade: 'hide' }, KEY())).toEqual({
      result: 'not_available',
    });
    expect(await loadStudentPageOptions(REAL, true)).toBe(false);
    expect(session.sent().map(c => c[0])).toEqual(['list_student_page_options']);
  });

  it('reads the class’s options, the words as they come', async () => {
    session.fake.on('list_student_page_options', () => ({
      data: {
        ok: true,
        options: [
          { enrollment_id: S[0], show_overall_grade: 'hide', paused_at: null },
          { enrollment_id: S[1], show_overall_grade: 'class', paused_at: '2026-11-17T20:00:00+00:00' },
          { enrollment_id: S[2], show_overall_grade: 'show', paused_at: null },
        ],
      },
      error: null,
    }));
    expect(await loadStudentPageOptions(REAL)).toBe(true);
    expect(sent('list_student_page_options')).toEqual([['list_student_page_options', { p_course_id: REAL }]]);
    expect(studentPageOptionsOffered(REAL)).toBe(true);
    expect(getStudentPageOptions(REAL)).toEqual({
      [S[0]]: { show_overall_grade: 'hide', paused_at: null },
      [S[1]]: { show_overall_grade: 'class', paused_at: '2026-11-17T20:00:00+00:00' },
      [S[2]]: { show_overall_grade: 'show', paused_at: null },
    });
    expect(effectiveShowOverallGrade(REAL, S[0])).toBe(false);
    expect(effectiveShowOverallGrade(REAL, S[2])).toBe(true);
  });

  it('a change is set_student_page_options with the class, the students, the change and a key, shown at once', async () => {
    session.fake.on('list_student_page_options', () => ({ data: { ok: true, options: [] }, error: null }));
    await loadStudentPageOptions(REAL);
    let answer;
    session.fake.on('set_student_page_options', () => new Promise(r => (answer = r)));
    const done = setStudentPageOptions(REAL, [S[0], S[1]], { show_overall_grade: 'hide' }, KEY());
    expect(getStudentPageOptions(REAL)[S[0]]).toEqual({ show_overall_grade: 'hide', paused_at: null });
    await settle();
    const [call] = session.fake.calls.filter(c => c.name === 'set_student_page_options');
    expect(call.params).toEqual({
      p_course_id: REAL,
      p_enrollment_ids: [S[0], S[1]],
      p_show_overall_grade: 'hide',
      p_paused: null,
      p_idempotency_key: expect.stringMatching(UUID),
    });
    answer({
      data: {
        ok: true,
        options: [
          { enrollment_id: S[0], show_overall_grade: 'hide', paused_at: null },
          { enrollment_id: S[1], show_overall_grade: 'hide', paused_at: null },
        ],
      },
      error: null,
    });
    expect((await done).ok).toBe(true);
    expect(Object.keys(getStudentPageOptions(REAL)).sort()).toEqual([S[0], S[1]].sort());
    // A pause sends only the pause.
    session.fake.on('set_student_page_options', () => ({
      data: {
        ok: true,
        options: [{ enrollment_id: S[2], show_overall_grade: 'class', paused_at: '2026-11-17T21:00:00Z' }],
      },
      error: null,
    }));
    await setStudentPageOptions(REAL, [S[2]], { paused: true }, KEY());
    const last = session.fake.calls.filter(c => c.name === 'set_student_page_options').pop().params;
    expect([last.p_show_overall_grade, last.p_paused]).toEqual([null, true]);
    expect(getStudentPageOptions(REAL)[S[2]].paused_at).toBe('2026-11-17T21:00:00Z');
  });

  it('a list read begun before a change is dropped: it cannot put the change back', async () => {
    session.fake.on('list_student_page_options', () => ({ data: { ok: true, options: [] }, error: null }));
    await loadStudentPageOptions(REAL);
    let stale;
    session.fake.on('list_student_page_options', () => new Promise(r => (stale = r)));
    const reading = loadStudentPageOptions(REAL, true);
    session.fake.on('set_student_page_options', () => ({
      data: { ok: true, options: [{ enrollment_id: S[0], show_overall_grade: 'hide', paused_at: null }], skipped: [] },
      error: null,
    }));
    await setStudentPageOptions(REAL, [S[0]], { show_overall_grade: 'hide' }, KEY());
    await settle();
    stale({ data: { ok: true, options: [] }, error: null });
    await reading;
    expect(getStudentPageOptions(REAL)).toEqual({ [S[0]]: { show_overall_grade: 'hide', paused_at: null } });
  });

  it('students the server skipped show what the server has, and the rest are changed', async () => {
    session.fake.on('list_student_page_options', () => ({ data: { ok: true, options: [] }, error: null }));
    await loadStudentPageOptions(REAL);
    session.fake.on('set_student_page_options', () => ({
      data: {
        ok: true,
        options: [{ enrollment_id: S[0], show_overall_grade: 'hide', paused_at: null }],
        skipped: [S[1]],
      },
      error: null,
    }));
    const out = await setStudentPageOptions(REAL, [S[0], S[1]], { show_overall_grade: 'hide' }, KEY());
    expect(out.ok).toBe(true);
    expect(out.skipped).toEqual([S[1]]);
    expect(getStudentPageOptions(REAL)).toEqual({ [S[0]]: { show_overall_grade: 'hide', paused_at: null } });
  });

  it('refused (a raised error): what is shown goes back to the server’s', async () => {
    session.fake.on('list_student_page_options', () => ({
      data: { ok: true, options: [{ enrollment_id: S[0], show_overall_grade: 'show', paused_at: null }] },
      error: null,
    }));
    await loadStudentPageOptions(REAL);
    session.fake.on('set_student_page_options', () => ({
      data: null,
      error: { code: '22023', message: 'unknown enrollment' },
    }));
    const out = await setStudentPageOptions(REAL, [S[0]], { show_overall_grade: 'hide' }, KEY());
    expect(out).toEqual({ result: 'failed' });
    expect(getStudentPageOptions(REAL)).toEqual({ [S[0]]: { show_overall_grade: 'show', paused_at: null } });
  });
});
