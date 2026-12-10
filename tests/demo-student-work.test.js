/**
 * Student work on the client (S5-F5): Demo Mode's sample work and the
 * read side every later screen uses (shared/data.js, "Student work";
 * shared/seed-data.js, seedDemoStudentWork).
 *
 * The answers have the server's shapes (batch-b-contract.md, commit
 * 5cbe3657): list_course_submissions for a class, work(...) for a student.
 * The sample pages are files in assets/sample-work, and every number the
 * sample gives about a page (bytes, sha256) is that file's own.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { createHash } from 'crypto';
import { readFileSync, readdirSync } from 'fs';
import { runInThisContext } from 'vm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { newBankIndex } from './helpers/bc-bank-fixture.js';

const CID = 'sci8';
const LAB = 'sci8a1';
const KMT = 'sci8a4';
// Light Refraction Lab, the piece with work waiting (ruling 115): 6 more submissions.
const LIGHT = 'sci8a21';
let wasDemo;

function seedDemo() {
  window.isDemoMode = () => true;
  // The class from scratch: what a test changed is gone from memory too.
  Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
  localStorage.clear();
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  seedIfNeeded();
}

beforeAll(() => {
  wasDemo = window.isDemoMode;
  runInThisContext(appSource('shared/seed-data.js'), { filename: 'shared/seed-data.js' });
});

afterAll(() => {
  window.isDemoMode = wasDemo;
  CURRICULUM_INDEX = null;
  localStorage.clear();
});

beforeEach(() => {
  seedDemo();
});

// Width and height from a baseline or progressive JPEG's frame header.
function jpegSize(buf) {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker === 0xc0 || marker === 0xc2) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  return null;
}

describe('the sample work, in the shape of list_course_submissions', () => {
  it('has the contract’s fields and nothing else', () => {
    const all = getCourseSubmissions(CID);
    expect(Object.keys(all).sort()).toEqual(['assessments', 'bucket', 'course', 'submissions', 'uploads']);
    expect(all.bucket).toBe('student-photos');
    expect(all.course).toEqual({ send_work: false });
    expect(all.uploads).toEqual([]);
    expect(all.assessments).toHaveLength(getAssessments(CID).length);
    all.assessments.forEach(a =>
      expect(Object.keys(a).sort()).toEqual([
        'accept_until',
        'after_due',
        'group_work',
        'id',
        'students_see_markup',
        'students_send',
        // 2026120205: Photos and Text Editor, as list_course_submissions carries them (shared/data-work-kinds.js).
        'takes_photos',
        'takes_writing',
      ]),
    );
    expect(all.submissions).toHaveLength(19);
    // Three are typed work alone (Write Your Work, W5): KMT & States of Matter Lab, with `writing` as
    // public._submission_json gives it, and its document (Demo Mode keeps it on the submission).
    expect(all.submissions.filter(s => s.writing).map(s => s.enrollment_id)).toEqual(['st8', 'st9', 'st11']);
    all.submissions.forEach(s => {
      if (s.writing) expect(Object.keys(s.writing).sort()).toEqual(['body', 'chars', 'start']);
      expect(
        Object.keys(s)
          .filter(k => k !== 'writing')
          .sort(),
      ).toEqual([
        'assessment_id',
        'created_at',
        'enrollment_id',
        'files',
        'followed_plan',
        'id',
        'is_late',
        'note',
        'on_paper',
        'sent_at',
        'sent_by',
        'state',
        'version',
      ]);
      expect(s.state).toBe('sent');
      expect(s.version).toBe(1);
      expect(s.files.length).toBeLessThanOrEqual(STUDENT_WORK_MAX_PAGES);
      s.files.forEach((f, i) => {
        expect(Object.keys(f).sort()).toEqual([
          'added_by',
          'bytes',
          'height',
          'id',
          'page',
          'path',
          'rotation',
          'sha256',
          'thumb_bytes',
          'thumb_path',
          'width',
        ]);
        expect(f.page).toBe(i + 1);
        // The contract's added_by: the sample's pages are whoever sent the work's.
        expect(f.added_by).toBe(s.sent_by);
      });
    });
  });

  it('gives a believable spread on Cell Microscope Lab', () => {
    const on = sid => getStudentSubmission(CID, sid, LAB);
    // Sent on time, one page.
    expect(on('st1')).toMatchObject({ sent_by: 'student', is_late: false, on_paper: false });
    expect(on('st1').files).toHaveLength(1);
    // Two pages.
    expect(on('st2').files.map(f => f.page)).toEqual([1, 2]);
    // Sent late, with a note.
    expect(on('st3')).toMatchObject({ is_late: true, note: 'I was away Thursday.' });
    // Added by the teacher.
    expect(on('st5')).toMatchObject({ sent_by: 'teacher', on_paper: false });
    // Handed in on paper: no pages.
    expect(on('st6')).toMatchObject({ sent_by: 'teacher', on_paper: true, files: [] });
    // Sent late and two pages.
    expect(on('st8')).toMatchObject({ is_late: true });
    expect(on('st8').files).toHaveLength(2);
    // Not sent.
    expect(on('st11')).toBeNull();
    // A late send is after the lab's date; an on-time one is on it.
    const day = getAssessments(CID)
      .find(a => a.id === LAB)
      .date.slice(0, 10);
    expect(on('st1').sent_at.slice(0, 10)).toBe(day);
    expect(on('st3').sent_at.slice(0, 10) > day).toBe(true);
    expect(Date.parse(on('st1').created_at)).toBeLessThan(Date.parse(on('st1').sent_at));
  });

  it('sets what each piece takes: Cell Microscope Lab photos, KMT closed, the rest nothing', () => {
    expect(getAssessmentStudentWork(CID, LAB)).toEqual({
      id: LAB,
      students_send: 'photos',
      after_due: 'keep',
      accept_until: null,
      group_work: 'each',
      students_see_markup: true,
      // 2026120205: on unless stored off; the sample's rows hold neither.
      takes_photos: true,
      takes_writing: true,
    });
    const kmt = getAssessmentStudentWork(CID, KMT);
    expect(kmt).toMatchObject({ students_send: 'photos_files', after_due: 'until' });
    expect(kmt.accept_until).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(getAssessmentStudentWork(CID, 'sci8a2').students_send).toBe('nothing');
  });

  it('ships every page it names, a small JPEG whose bytes and hash are the ones given', () => {
    const named = new Set();
    getCourseSubmissions(CID).submissions.forEach(s =>
      s.files.forEach(f => {
        [
          [f.path, f.bytes],
          [f.thumb_path, f.thumb_bytes],
        ].forEach(([name, bytes]) => {
          const buf = readFileSync('assets/sample-work/' + name);
          expect(buf.length, name).toBe(bytes);
          expect(buf[0] === 0xff && buf[1] === 0xd8, name + ' is a JPEG').toBe(true);
          expect(buf.length, name + ' is small').toBeLessThan(120000);
          named.add(name);
        });
        const page = readFileSync('assets/sample-work/' + f.path);
        expect(createHash('sha256').update(page).digest('hex')).toBe(f.sha256);
        expect(jpegSize(page)).toEqual({ width: f.width, height: f.height });
        expect(f.thumb_path).toBe(f.path.replace(/\.jpg$/, '-thumb.jpg'));
      }),
    );
    // The student page's Demo Mode pages (s/feedback.js's DEMO_MARKUP) are Cece's own, with no thumbnail.
    for (const m of appSource('s/feedback.js').matchAll(/image: '([\w-]+\.jpg)'/g)) named.add(m[1]);
    // Nothing in the folder that the sample does not use.
    expect(readdirSync('assets/sample-work').sort()).toEqual([...named].sort());
  });

  it('answers copies: changing an answer changes nothing stored', () => {
    const one = getStudentSubmission(CID, 'st1', LAB);
    one.files.push({ id: 'x' });
    one.note = 'changed';
    getCourseSubmissions(CID).submissions[0].files.length = 0;
    expect(getStudentSubmission(CID, 'st1', LAB).files).toHaveLength(1);
    expect(getStudentSubmission(CID, 'st1', LAB).note).toBeNull();
  });

  it('drops the work of an assessment that no longer exists, as the server does', () => {
    saveAssessments(
      CID,
      getAssessments(CID).filter(a => a.id !== LAB),
    );
    // Only Light Refraction Lab's work, and the KMT lab's typed work, are left.
    expect(getCourseSubmissions(CID).submissions.map(s => s.assessment_id)).toEqual(
      Array(6).fill(LIGHT).concat(['sci8a4', 'sci8a4', 'sci8a4']),
    );
    expect(getStudentSubmission(CID, 'st1', LAB)).toBeNull();
  });
});

// Send Work on for the sample class, as a teacher would turn it on.
function sendWorkOn() {
  const stored = JSON.parse(localStorage.getItem('gb-student-work-sci8'));
  stored.course.send_work = true;
  expect(saveDemoStudentWork(CID, stored)).toBe(true);
}

describe('the student page’s work(...)', () => {
  it('with Send Work off, as it starts: the work sent shows, nothing is open and nothing can change', () => {
    const w = getStudentWork(CID, 'st1');
    expect(w.send_work).toBe(false);
    expect(w.assessments.map(a => a.id)).toEqual([LAB, KMT, LIGHT]);
    expect(w.assessments[0]).toMatchObject({ open: false, sent: { pages: 1, can_change: false } });
    expect(getStudentWork(CID, 'st11').assessments[0]).toMatchObject({ open: false, sent: null });
  });

  it('lists what takes work or has work in, with the window and what was sent', () => {
    sendWorkOn();
    const w = getStudentWork(CID, 'st1');
    expect(Object.keys(w).sort()).toEqual(['assessments', 'ok', 'send_work', 'v']);
    expect(w).toMatchObject({ ok: true, v: 1, send_work: true });
    expect(w.assessments.map(a => a.id)).toEqual([LAB, KMT, LIGHT]);
    const lab = w.assessments[0];
    expect(Object.keys(lab).sort()).toEqual([
      'closes_on',
      'id',
      'late_now',
      'open',
      'sending',
      'sent',
      'students_send',
      // 2026120205: the five kinds the piece takes, as student_submit.work carries them.
      'takes',
    ]);
    expect(lab.takes).toEqual({ photos: true, files: false, writing: true, recording: false, link: false });
    expect(lab).toMatchObject({ students_send: 'photos', open: true, closes_on: null, late_now: false, sending: null });
    // Cece's lab is graded, so she cannot Unsend or Replace it.
    expect(lab.sent).toMatchObject({ sent_by: 'student', pages: 1, grading: true, can_change: false });
    expect(Object.keys(lab.sent).sort()).toEqual([
      'can_change',
      'grading',
      'is_late',
      'note',
      'on_paper',
      'pages',
      'sent_at',
      'sent_by',
      'submission_id',
    ]);
    const kmt = w.assessments[1];
    expect(kmt).toMatchObject({ students_send: 'photos_files', open: false, sent: null });
    expect(kmt.closes_on).toBe(getAssessmentStudentWork(CID, KMT).accept_until);
  });

  it('shows nothing sent for a student who sent nothing, and the lab still open to them', () => {
    sendWorkOn();
    const lab = getStudentWork(CID, 'st11').assessments.find(a => a.id === LAB);
    expect(lab).toMatchObject({ open: true, sent: null });
  });

  it('lets a student change their own send only before grading starts', () => {
    sendWorkOn();
    // Take Cece's grade away: her lab is sent and not being graded.
    saveScores(
      CID,
      Object.assign({}, getScores(CID), { st1: (getScores(CID).st1 || []).filter(e => e.assessmentId !== LAB) }),
    );
    const checks = Object.assign({}, getRubricChecks(CID));
    delete checks['st1:' + LAB];
    saveRubricChecks(CID, checks);
    const sent = () => getStudentWork(CID, 'st1').assessments.find(a => a.id === LAB).sent;
    expect(sent()).toMatchObject({ grading: false, can_change: true });
    // Work the teacher added is never the student's to change.
    saveScores(
      CID,
      Object.assign({}, getScores(CID), { st5: (getScores(CID).st5 || []).filter(e => e.assessmentId !== LAB) }),
    );
    const mateo = getStudentWork(CID, 'st5').assessments.find(a => a.id === LAB).sent;
    expect(mateo.can_change).toBe(false);
  });
});

/* A due date moved past the last day (2026120201_until_not_before_due.sql): Colin's Social Studies 10, Dec 1,
   where pieces set Until Nov 12 were moved to due Jan 31 and students got "Hand this one in on paper". */
describe('a due date moved past the last day for sending', () => {
  const dayAfter = (iso, n) => {
    const d = new Date(iso + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const moveDue = due =>
    saveAssessments(
      CID,
      getAssessments(CID).map(a => (a.id === KMT ? Object.assign({}, a, { dueDate: due }) : a)),
    );

  it('reads as Yes, Marked Late, and the student can send again', () => {
    sendWorkOn();
    const until = getAssessmentStudentWork(CID, KMT).accept_until;
    expect(until).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(getStudentWork(CID, 'st11').assessments.find(a => a.id === KMT).open).toBe(false);
    moveDue(dayAfter(until, 30));
    expect(getAssessmentStudentWork(CID, KMT)).toMatchObject({ after_due: 'keep', accept_until: null });
    expect(getStudentWork(CID, 'st11').assessments.find(a => a.id === KMT)).toMatchObject({
      open: true,
      closes_on: null,
    });
  });

  it('keeps Until when the due date is the last day itself, or earlier', () => {
    const until = getAssessmentStudentWork(CID, KMT).accept_until;
    moveDue(until);
    expect(getAssessmentStudentWork(CID, KMT)).toMatchObject({ after_due: 'until', accept_until: until });
    moveDue(dayAfter(until, -20));
    expect(getAssessmentStudentWork(CID, KMT)).toMatchObject({ after_due: 'until', accept_until: until });
  });

  it('saves a last day before the due date as Yes, Marked Late', () => {
    const until = getAssessmentStudentWork(CID, KMT).accept_until;
    moveDue(dayAfter(until, 30));
    const w = Object.assign({}, getAssessmentStudentWork(CID, KMT), { after_due: 'until', accept_until: until });
    expect(saveAssessmentStudentWork(CID, KMT, w).ok).toBe(true);
    const stored = getCourseSubmissions(CID).assessments.find(a => a.id === KMT);
    expect(stored).toMatchObject({ after_due: 'keep', accept_until: null });
  });
});

/* Until End of Term (2026120204_late_until_end_of_term.sql): late work is taken up to the last day of the reporting
   term that holds the due date, worked out when read, so it follows the due date and the class's terms. */
describe('Until End of Term', () => {
  const dayFrom = (iso, n) => {
    const d = new Date(iso + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  // Dated from the class's own today, as the code under test takes it.
  const today = () => courseToday(CID);
  const terms = (...spans) =>
    expect(
      saveReportingTerms(
        CID,
        spans.map(([a, b], i) => ({ ordinal: i + 1, label: 'Term ' + (i + 1), starts_on: a, ends_on: b })),
      ),
    ).toBeNull();
  const setDue = due =>
    saveAssessments(
      CID,
      getAssessments(CID).map(a => (a.id === KMT ? Object.assign({}, a, { dueDate: due }) : a)),
    );
  const setTerm = () =>
    expect(
      saveAssessmentStudentWork(CID, KMT, Object.assign({}, getAssessmentStudentWork(CID, KMT), { after_due: 'term' }))
        .ok,
    ).toBe(true);
  const kmt = () => getStudentWork(CID, 'st11').assessments.find(a => a.id === KMT);

  it('termLastDay is the last day of the term that holds the day, and nothing outside every term', () => {
    terms(['2026-09-08', '2026-11-13'], ['2026-11-16', '2027-01-29']);
    expect(termLastDay(CID, '2026-10-01')).toBe('2026-11-13');
    expect(termLastDay(CID, '2026-09-08')).toBe('2026-11-13');
    expect(termLastDay(CID, '2026-11-13')).toBe('2026-11-13');
    expect(termLastDay(CID, '2026-11-16')).toBe('2027-01-29');
    expect(termLastDay(CID, '2027-01-29T00:00:00')).toBe('2027-01-29');
    expect(termLastDay(CID, '2026-11-14')).toBe('');
    expect(termLastDay(CID, '2026-09-07')).toBe('');
    expect(termLastDay(CID, '2027-01-30')).toBe('');
    expect(termLastDay(CID, '')).toBe('');
    expect(termLastDay(CID, null)).toBe('');
    terms();
    expect(termLastDay(CID, '2026-10-01')).toBe('');
  });

  it('two terms that both hold the due date: the lowest number is read, as the server reads it', () => {
    // The app refuses terms that overlap (saveReportingTerms); the table's check does not, so a class can hold them.
    // public._term_last_day orders by the term's number; this is the same list as its rehearsal's (late_until_term.py).
    const held = over => saveCourseConfig(CID, Object.assign({}, getCourseConfig(CID), { reportingTerms: over }));
    const year = { ordinal: 2, label: 'Year', starts_on: '2026-09-08', ends_on: '2027-06-25' };
    const term1 = { ordinal: 1, label: 'Term 1', starts_on: '2026-09-08', ends_on: '2026-11-13' };
    expect(saveReportingTerms(CID, [term1, year])).toMatch(/overlap/);
    for (const list of [
      [year, term1],
      [term1, year],
    ]) {
      held(list);
      expect(termLastDay(CID, '2026-10-01')).toBe('2026-11-13');
      // Past the lower-numbered one, the other.
      expect(termLastDay(CID, '2026-12-01')).toBe('2027-06-25');
      expect(lateWorkWindow(CID, '2026-10-01', { after_due: 'term' }, '2026-11-14')).toEqual({
        closes_on: '2026-11-13',
        open: false,
      });
      expect(afterDueTermDay(CID, '2026-10-01', 'term')).toEqual({ day: '2026-11-13' });
    }
  });

  it('a piece set to it is open up to and including its term’s last day, and closed the day after', () => {
    sendWorkOn();
    setDue(dayFrom(today(), -5));
    terms([dayFrom(today(), -60), dayFrom(today(), 10)], [dayFrom(today(), 11), dayFrom(today(), 80)]);
    setTerm();
    // No day is stored with it.
    expect(getCourseSubmissions(CID).assessments.find(a => a.id === KMT)).toMatchObject({
      after_due: 'term',
      accept_until: null,
    });
    expect(kmt()).toMatchObject({ open: true, closes_on: dayFrom(today(), 10), late_now: true });
    terms([dayFrom(today(), -60), today()], [dayFrom(today(), 1), dayFrom(today(), 80)]);
    expect(kmt()).toMatchObject({ open: true, closes_on: today() });
    terms([dayFrom(today(), -60), dayFrom(today(), -1)], [today(), dayFrom(today(), 80)]);
    expect(kmt()).toMatchObject({ open: false, closes_on: dayFrom(today(), -1) });
  });

  it('follows the due date into another term, and is Keep Accepting with no term or no due date', () => {
    sendWorkOn();
    terms([dayFrom(today(), -60), dayFrom(today(), -1)], [today(), dayFrom(today(), 80)]);
    setDue(dayFrom(today(), -5));
    setTerm();
    expect(kmt().open).toBe(false);
    setDue(dayFrom(today(), 20));
    expect(kmt()).toMatchObject({ open: true, closes_on: dayFrom(today(), 80), late_now: false });
    // A due date outside every term, then none at all.
    setDue(dayFrom(today(), -90));
    expect(kmt()).toMatchObject({ open: true, closes_on: null, late_now: true });
    setDue('');
    expect(kmt()).toMatchObject({ open: true, closes_on: null, late_now: false });
    // The class's terms removed.
    setDue(dayFrom(today(), -5));
    terms();
    expect(kmt()).toMatchObject({ open: true, closes_on: null });
    // The setting itself is untouched through all of it.
    expect(getAssessmentStudentWork(CID, KMT)).toMatchObject({ after_due: 'term', accept_until: null });
  });

  it('lateWorkWindow answers the other three choices as before', () => {
    const t = '2026-11-10';
    expect(lateWorkWindow(CID, '2026-11-05', { after_due: 'keep', accept_until: null }, t)).toEqual({
      closes_on: null,
      open: true,
    });
    expect(lateWorkWindow(CID, '2026-11-05', { after_due: 'until', accept_until: '2026-11-10' }, t)).toEqual({
      closes_on: '2026-11-10',
      open: true,
    });
    expect(lateWorkWindow(CID, '2026-11-05', { after_due: 'until', accept_until: '2026-11-09' }, t)).toEqual({
      closes_on: '2026-11-09',
      open: false,
    });
    expect(lateWorkWindow(CID, '2026-11-05', { after_due: 'until', accept_until: null }, t)).toEqual({
      closes_on: null,
      open: false,
    });
    expect(lateWorkWindow(CID, '2026-11-05', { after_due: 'stop' }, t)).toEqual({
      closes_on: '2026-11-05',
      open: false,
    });
    expect(lateWorkWindow(CID, '2026-11-10', { after_due: 'stop' }, t)).toEqual({
      closes_on: '2026-11-10',
      open: true,
    });
    expect(lateWorkWindow(CID, null, { after_due: 'stop' }, t)).toEqual({ closes_on: null, open: true });
    // A word this app does not know (a newer server's): open, as Keep Accepting.
    expect(lateWorkWindow(CID, '2026-11-05', { after_due: 'later' }, t)).toEqual({ closes_on: null, open: true });
  });

  it('the form offers it only when a term holds the due date, and keeps it while it is the choice made', () => {
    terms(['2026-09-08', '2026-11-13']);
    const labels = list => list.map(c => c.value + ': ' + c.label);
    expect(labels(afterDueChoices(CID, '2026-11-05', 'keep', '2026-11-12'))).toEqual([
      'keep: Yes, Marked Late',
      'term: Until End of Term',
      'until: Until ' + formatShortDate('2026-11-12'),
      'stop: No',
    ]);
    // A due date in no term: the three choices there were.
    expect(afterDueChoices(CID, '2026-11-20', 'keep', '2026-11-27').map(c => c.value)).toEqual([
      'keep',
      'until',
      'stop',
    ]);
    // Already set to it, then the due date moved out of every term: the choice still shows, so it reads as chosen.
    expect(afterDueChoices(CID, '2026-11-20', 'term', '2026-11-27').map(c => c.value)).toEqual([
      'keep',
      'term',
      'until',
      'stop',
    ]);
    // The Quiz card's first answer is a plain Yes, and it leaves Until End of Term out (no room for four).
    expect(afterDueChoices(CID, '2026-11-05', 'stop', '2026-11-12', 'Yes')[0]).toEqual({ value: 'keep', label: 'Yes' });
    expect(afterDueChoices(CID, '2026-11-05', 'term', '2026-11-12', 'Yes', true).map(c => c.value)).toEqual([
      'keep',
      'until',
      'stop',
    ]);
    expect(afterDueTermDay(CID, '2026-11-05', 'term')).toEqual({ day: '2026-11-13' });
    expect(afterDueTermDay(CID, '2026-11-20', 'term')).toEqual({ none: true });
    expect(afterDueTermDay(CID, '2026-11-05', 'keep')).toBeNull();
  });

  it('a day sent with it is not stored, and switching away from it works', () => {
    terms([dayFrom(today(), -60), dayFrom(today(), 10)]);
    setDue(dayFrom(today(), -5));
    const w = Object.assign({}, getAssessmentStudentWork(CID, KMT), { after_due: 'term', accept_until: today() });
    expect(saveAssessmentStudentWork(CID, KMT, w).ok).toBe(true);
    expect(getAssessmentStudentWork(CID, KMT)).toMatchObject({ after_due: 'term', accept_until: null });
    const back = Object.assign({}, getAssessmentStudentWork(CID, KMT), { after_due: 'stop' });
    expect(saveAssessmentStudentWork(CID, KMT, back).ok).toBe(true);
    expect(getAssessmentStudentWork(CID, KMT)).toMatchObject({ after_due: 'stop', accept_until: null });
  });
});

describe('started grading (Colin’s rule)', () => {
  function ungraded(sid) {
    saveScores(
      CID,
      Object.assign({}, getScores(CID), { [sid]: (getScores(CID)[sid] || []).filter(e => e.assessmentId !== LAB) }),
    );
    const checks = Object.assign({}, getRubricChecks(CID));
    delete checks[sid + ':' + LAB];
    saveRubricChecks(CID, checks);
  }

  it('is a level, a tick, an Overall Comment or a draft; a Late mark alone is not', () => {
    ungraded('st11');
    expect(studentWorkGradingStarted(CID, 'st11', LAB)).toBe(false);
    setAssignmentStatus(CID, 'st11', LAB, 'LATE');
    expect(studentWorkGradingStarted(CID, 'st11', LAB)).toBe(false);
    saveScoreComment(CID, 'st11', LAB, 'Good labels.');
    expect(studentWorkGradingStarted(CID, 'st11', LAB)).toBe(true);

    ungraded('st12');
    saveRubricChecks(CID, Object.assign({}, getRubricChecks(CID), { ['st12:' + LAB]: ['any-check'] }));
    expect(studentWorkGradingStarted(CID, 'st12', LAB)).toBe(true);

    ungraded('st13');
    const spy = vi.spyOn(globalThis, 'getGradeReturn').mockReturnValue({ is_draft: true });
    try {
      expect(studentWorkGradingStarted(CID, 'st13', LAB)).toBe(true);
    } finally {
      spy.mockRestore();
    }
    expect(studentWorkGradingStarted(CID, 'st13', LAB)).toBe(false);
  });
});

describe('showing a page', () => {
  it('gives the sample page’s address for a page and for its thumbnail', async () => {
    const f = getStudentSubmission(CID, 'st2', LAB).files[1];
    expect(await studentWorkPageUrl(CID, f, 'page')).toBe('/assets/sample-work/cell-lab-noor-2.jpg');
    expect(await studentWorkPageUrl(CID, f, 'thumb')).toBe('/assets/sample-work/cell-lab-noor-2-thumb.jpg');
  });

  it('gives no address for a name that is not a sample page', async () => {
    for (const path of ['../../login.html', 'a/b.jpg', 'https://example.com/x.jpg', 'x.png', '']) {
      expect(await studentWorkPageUrl(CID, { path, thumb_path: path }, 'page'), path).toBeNull();
    }
  });
});

describe('outside Demo Mode, and the store’s limits', () => {
  it('gives a signed-in class the empty answers and stores nothing for it', async () => {
    window.isDemoMode = () => false;
    expect(getCourseSendWork(CID)).toEqual({ send_work: false });
    expect(getCourseSubmissions(CID).submissions).toEqual([]);
    expect(getAssessmentStudentWork(CID, LAB).students_send).toBe('nothing');
    expect(getStudentWork(CID, 'st1')).toEqual({ ok: true, v: 1, send_work: false, assessments: [] });
    expect(getStudentSubmission(CID, 'st1', LAB)).toBeNull();
    expect(await studentWorkPageUrl(CID, { path: 'cell-lab-cece-1.jpg' }, 'page')).toBeNull();
    expect(saveDemoStudentWork('other', { course: { send_work: true } })).toBe(false);
    expect(localStorage.getItem('gb-student-work-other')).toBeNull();
  });

  it('refuses a submission of more than 30 pages', () => {
    const files = Array.from({ length: 31 }, (_, i) => ({ id: 'f' + i, page: i + 1 }));
    expect(saveDemoStudentWork(CID, { submissions: [{ id: 's', state: 'sent', files }] })).toBe(false);
    expect(getCourseSubmissions(CID).submissions).toHaveLength(19);
    expect(saveDemoStudentWork(CID, { submissions: [{ id: 's', state: 'sent', files: files.slice(0, 30) }] })).toBe(
      true,
    );
  });

  it('is seeded once: Demo Mode opening again keeps what is stored', () => {
    saveDemoStudentWork(CID, { course: { send_work: false }, submissions: [] });
    seedIfNeeded();
    expect(getCourseSendWork(CID).send_work).toBe(false);
    expect(getCourseSubmissions(CID).submissions).toEqual([]);
  });

  it('comes to a class seeded before it existed', () => {
    localStorage.removeItem('gb-student-work-sci8');
    expect(getCourseSubmissions(CID).submissions).toEqual([]);
    seedIfNeeded();
    expect(getCourseSubmissions(CID).submissions).toHaveLength(19);
  });

  it('goes with the class when the class is deleted', async () => {
    await deleteCourseData(CID);
    expect(localStorage.getItem('gb-student-work-sci8')).toBeNull();
    expect(getCourseSubmissions(CID).submissions).toEqual([]);
  });
});
