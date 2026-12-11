/**
 * A teacher's Add Work with a Word file, in Demo Mode (shared/data-teacher-writing.js; docs/plans/word-files-plan.md,
 * slice 2): addStudentWorkWriting hands writing in for a student as add_student_writing does on the server
 * (migrations/2026113001_word_files.sql), and the Word file itself is kept for the teacher to download.
 *
 * - new: writing alone, sent by the teacher, the grader's reader finds it whole; with work in, already_sent.
 * - add: the writing joins the photos in; again, has_writing; nothing in, nothing_sent; on paper, on_paper.
 * - writing the rule refuses, or none, is invalid and nothing is kept.
 * - The Word file: kept with the submission, its size known to the grader, and a link that downloads it.
 * - Signed in with no server for it, nothing is kept and nothing is called.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'vm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { newBankIndex } from './helpers/bc-bank-fixture.js';

const CID = 'sci8';
const LAB = 'sci8a1';
let wasDemo;

const para = x => ({ t: 'p', c: [{ x }] });
const doc = (...blocks) => ({ v: 1, blocks });

function seedDemo() {
  window.isDemoMode = () => true;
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
beforeEach(seedDemo);

describe("a teacher's Add Work with a Word file, in Demo Mode", () => {
  it('new: writing alone, sent by the teacher, whole on the submission', async () => {
    expect(getStudentSubmission(CID, 'st11', LAB)).toBeNull();
    const body = doc({ t: 'h1', c: [{ x: 'A Letter' }] }, para('Dear Thomas.'));
    const res = await addStudentWorkWriting(CID, 'st11', LAB, body);
    expect(res.result).toBe('sent');
    expect(res.submission).toMatchObject({ sent_by: 'teacher', state: 'sent', files: [], enrollment_id: 'st11' });
    expect(res.submission.writing).toEqual({ chars: 21, start: 'A Letter\nDear Thomas.', body });
    expect(WritingWork.has(res.submission)).toBe(true);
    expect((await WritingWork.load(CID, res.submission)).body).toEqual(body);
    const again = await addStudentWorkWriting(CID, 'st11', LAB, doc(para('Other')));
    expect(again.result).toBe('already_sent');
  });

  it('add: the writing joins the photos in; again is has_writing; nothing in is nothing_sent', async () => {
    const lab = getStudentSubmission(CID, 'st1', LAB);
    expect(lab && lab.files.length).toBeGreaterThan(0);
    const res = await addStudentWorkWriting(CID, 'st1', LAB, doc(para('My notes')), { mode: 'add' });
    expect(res.result).toBe('sent');
    expect(res.submission.id).toBe(lab.id);
    expect(res.submission.files.length).toBe(lab.files.length);
    expect(res.submission.writing.chars).toBe(8);
    expect((await addStudentWorkWriting(CID, 'st1', LAB, doc(para('x')), { mode: 'add' })).result).toBe('has_writing');
    expect((await addStudentWorkWriting(CID, 'st11', LAB, doc(para('x')), { mode: 'add' })).result).toBe(
      'nothing_sent',
    );
  });

  it('writing the rule refuses, or none, is invalid and nothing is kept', async () => {
    expect(
      await addStudentWorkWriting(CID, 'st11', LAB, { v: 1, blocks: [{ t: 'p', c: [{ x: 'x', q: 1 }] }] }),
    ).toEqual({
      result: 'invalid',
    });
    expect(await addStudentWorkWriting(CID, 'st11', LAB, doc())).toEqual({ result: 'invalid' });
    expect(getStudentSubmission(CID, 'st11', LAB)).toBeNull();
  });

  it('the Word file is kept with the submission, and its link downloads it', async () => {
    const res = await addStudentWorkWriting(CID, 'st11', LAB, doc(para('From Word')));
    const file = new File(['PK-word-bytes'], 'My Letter.docx');
    expect(studentWorkOriginal(res.submission, null)).toBeNull();
    expect(await keepStudentWorkOriginal(CID, res.submission.id, file)).toEqual({ result: 'kept' });
    expect(studentWorkOriginal(res.submission, null)).toEqual({ bytes: file.size });
    URL.createObjectURL = vi.fn(() => 'blob:fv/1');
    expect(await studentWorkOriginalLink(CID, res.submission)).toEqual({
      url: 'blob:fv/1',
      name: 'My Letter.docx',
      local: true,
    });
  });

  it("the grader's reader's original_bytes says a signed-in submission has one", () => {
    expect(studentWorkOriginal({ id: 'x' }, { original: 4800 })).toEqual({ bytes: 4800 });
    expect(studentWorkOriginal({ id: 'x' }, { original: 0 })).toBeNull();
  });

  it('signed in with no server for it: nothing is kept and nothing is called', async () => {
    window.isDemoMode = () => false;
    const rpc = vi.fn();
    globalThis.getSupabase = rpc;
    expect(await addStudentWorkWriting(CID, 'st11', LAB, doc(para('x')))).toEqual({ result: 'not_available' });
    expect(await keepStudentWorkOriginal(CID, 'sub', new File(['x'], 'a.docx'))).toEqual({ result: 'failed' });
    expect(await studentWorkOriginalLink(CID, { id: 'sub' })).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
    delete globalThis.getSupabase;
  });
});
