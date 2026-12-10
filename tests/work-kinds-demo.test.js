/**
 * The five kinds of work a piece takes, on the client (shared/data-work-kinds.js; docs/plans/
 * student-work-card-plan.md, "Data"), in Demo Mode.
 *
 * - WorkKinds.of reads a piece's answers as the server's public._work_takes reads its row, for every one of the 48
 *   ways the five can be held; WorkKinds.anyOn says whether one is on.
 * - getAssessmentStudentWork adds Photos and Text Editor, on when the stored row holds neither (the sample's rows).
 * - saveAssessmentStudentWork keeps both keys on Demo Mode's stored row, keeps what is stored when the form does
 *   not ask, and refuses a save that would leave a piece taking work with no kind on.
 * - getStudentWork (the student page's read) carries `takes` beside students_send.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'vm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newBankIndex } from './helpers/bc-bank-fixture.js';

const CID = 'sci8';
const LAB = 'sci8a1';
let wasDemo;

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
  window.isDemoMode = () => true;
  Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
  localStorage.clear();
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  seedIfNeeded();
});

const storedRow = aid =>
  JSON.parse(localStorage.getItem('gb-student-work-' + CID)).assessments.filter(a => a.id === aid)[0];
const form = (aid, change) => Object.assign({}, getAssessmentStudentWork(CID, aid), change);

describe('WorkKinds', () => {
  it('names the five in the card’s order', () => {
    expect(WorkKinds.KINDS).toEqual(['photos', 'files', 'writing', 'recording', 'link']);
  });

  it('known() is true in Demo Mode: every tick can be kept', () => {
    expect(WorkKinds.known(CID)).toBe(true);
  });

  it('of() answers as the server’s rule does, for every way a row can hold the five', () => {
    let n = 0;
    for (const students_send of ['nothing', 'photos', 'photos_files']) {
      for (let bits = 0; bits < 16; bits++) {
        const [takes_photos, takes_writing, takes_recording, takes_link] = [1, 2, 4, 8].map(b => !!(bits & b));
        const on = students_send !== 'nothing';
        expect(WorkKinds.of({ students_send, takes_photos, takes_writing, takes_recording, takes_link })).toEqual({
          photos: on && takes_photos,
          files: students_send === 'photos_files',
          writing: on && takes_writing,
          recording: on && takes_recording,
          link: on && takes_link,
        });
        n++;
      }
    }
    expect(n).toBe(48);
  });

  it('of() reads a row from before the two keys as taking photos and writing', () => {
    expect(WorkKinds.of({ students_send: 'photos' })).toEqual({
      photos: true,
      files: false,
      writing: true,
      recording: false,
      link: false,
    });
    expect(WorkKinds.of({ students_send: 'nothing' })).toEqual({
      photos: false,
      files: false,
      writing: false,
      recording: false,
      link: false,
    });
    for (const nothing of [null, undefined, {}, { students_send: 'quiz' }]) {
      expect(WorkKinds.anyOn(WorkKinds.of(nothing))).toBe(false);
    }
  });

  it('anyOn() is true with one kind on, and only for true', () => {
    for (const k of WorkKinds.KINDS) expect(WorkKinds.anyOn({ [k]: true })).toBe(true);
    expect(WorkKinds.anyOn({})).toBe(false);
    expect(WorkKinds.anyOn(null)).toBe(false);
    expect(WorkKinds.anyOn({ photos: 'yes', files: 1, other: true })).toBe(false);
  });
});

describe('Demo Mode', () => {
  it('a sample piece, stored with neither key, reads as taking photos and writing', () => {
    expect('takes_photos' in storedRow(LAB)).toBe(false);
    const w = getAssessmentStudentWork(CID, LAB);
    expect(w.takes_photos).toBe(true);
    expect(w.takes_writing).toBe(true);
    expect(getAssessmentStudentWork(CID, 'no-such-piece')).toMatchObject({
      students_send: 'nothing',
      takes_photos: true,
      takes_writing: true,
    });
  });

  it('a save keeps both keys on the stored row, and reads them back', () => {
    expect(saveAssessmentStudentWork(CID, LAB, form(LAB, { takes_photos: false }))).toEqual({ ok: true });
    expect(storedRow(LAB)).toMatchObject({ takes_photos: false, takes_writing: true });
    expect(getAssessmentStudentWork(CID, LAB)).toMatchObject({ takes_photos: false, takes_writing: true });
    expect(saveAssessmentStudentWork(CID, LAB, form(LAB, { takes_photos: true, takes_writing: false }))).toEqual({
      ok: true,
    });
    expect(storedRow(LAB)).toMatchObject({ takes_photos: true, takes_writing: false });
  });

  it('a save that does not ask (a form from before the ticks) keeps what is stored', () => {
    saveAssessmentStudentWork(CID, LAB, form(LAB, { takes_writing: false }));
    const older = form(LAB, { after_due: 'stop' });
    delete older.takes_photos;
    delete older.takes_writing;
    expect(saveAssessmentStudentWork(CID, LAB, older)).toEqual({ ok: true });
    expect(storedRow(LAB)).toMatchObject({ after_due: 'stop', takes_photos: true, takes_writing: false });
  });

  it('No keeps the ticks, and Yes brings them back', () => {
    saveAssessmentStudentWork(CID, LAB, form(LAB, { students_send: 'photos', takes_writing: false }));
    saveAssessmentStudentWork(CID, LAB, form(LAB, { students_send: 'nothing' }));
    expect(storedRow(LAB)).toMatchObject({ students_send: 'nothing', takes_photos: true, takes_writing: false });
    expect(WorkKinds.anyOn(WorkKinds.of(getAssessmentStudentWork(CID, LAB)))).toBe(false);
    saveAssessmentStudentWork(CID, LAB, form(LAB, { students_send: 'photos' }));
    expect(WorkKinds.of(getAssessmentStudentWork(CID, LAB))).toMatchObject({ photos: true, writing: false });
  });

  it('a save that would leave a piece taking work with no kind on is refused, and nothing is stored', () => {
    saveAssessmentStudentWork(CID, LAB, form(LAB, { students_send: 'photos' }));
    const before = localStorage.getItem('gb-student-work-' + CID);
    const none = { students_send: 'photos', takes_photos: false, takes_writing: false, takes_recording: false };
    expect(saveAssessmentStudentWork(CID, LAB, form(LAB, Object.assign({ takes_link: false }, none)))).toEqual({
      ok: false,
    });
    expect(localStorage.getItem('gb-student-work-' + CID)).toBe(before);
    // One kind on is enough: each of the five in turn.
    for (const one of [
      { takes_photos: true },
      { students_send: 'photos_files' },
      { takes_writing: true },
      { takes_recording: true },
      { takes_link: true },
    ]) {
      const w = form(LAB, Object.assign({ takes_link: false }, none, one));
      expect(saveAssessmentStudentWork(CID, LAB, w), JSON.stringify(one)).toEqual({ ok: true });
    }
    // A piece that takes nothing may hold every tick off.
    const off = form(LAB, Object.assign({ takes_link: false }, none, { students_send: 'nothing' }));
    expect(saveAssessmentStudentWork(CID, LAB, off)).toEqual({ ok: true });
  });

  it('the student page’s read carries takes beside students_send', () => {
    saveAssessmentStudentWork(CID, LAB, form(LAB, { students_send: 'photos_files', takes_photos: false }));
    const sid = getStudents(CID)[0].id;
    const piece = getStudentWork(CID, sid).assessments.filter(a => a.id === LAB)[0];
    expect(piece.students_send).toBe('photos_files');
    expect(piece.takes).toMatchObject({ photos: false, files: true, writing: true });
    expect(Object.keys(piece.takes)).toEqual(WorkKinds.KINDS);
    for (const a of getStudentWork(CID, sid).assessments) expect(typeof a.takes.photos, a.id).toBe('boolean');
  });
});
