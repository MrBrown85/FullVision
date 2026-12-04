import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { archiveTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';
import { makeStudent, makeAssessment } from '../helpers/fixtures.js';

/**
 * Writing and Mark Up — the teacher's Add Writing, comments pinned to a
 * student's writing, and marks on a handed-in page. All of these live
 * behind the class's student page and Send Work switches, so each test turns
 * them on as Class Settings does, with Return Grades "on return".
 *
 * Production write path: addStudentWorkWriting (the Assignments page's Add
 * Writing) → add_student_writing; saveWritingComments (the grader's writing
 * sheet) → save_writing_comments; saveMarkup (Mark Up) → save_markup; and,
 * for a page to mark, addStudentWorkPages (Add Work) → the photo upload.
 *
 * What is read back, since submission rows are not granted to teachers: the
 * app's own reads get_submission_writing (body, chars, comments, rev) and
 * list_assessment_markup (marks, rev). The server's rules
 * (migrations/2026112702_student_writing.sql, 2026111120_markup_reflect_revise.sql):
 * a comment is { id, start, end, text } inside the writing, text trimmed,
 * 1 to 1000 characters; a mark is pen, highlight, note, tick or cross, a
 * note's text 1 to 500 characters; a colour red, green or blue; each save
 * replaces the whole list and adds one to rev.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const doc = (...paras) => ({ v: 1, blocks: paras.map(x => ({ t: 'p', c: [{ x }] })) });

test.describe('Writing and Mark Up — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await archiveTestCourses(page);
  });

  async function cycle(page, courseId) {
    await recycleSession(page);
    await openClass(page, courseId);
  }

  /** A class with one student and one piece, its student page and Send Work on. */
  async function setup(page, suffix) {
    const courseId = await createTestCourse(page, makeCourseName(`wri-${suffix}`));
    await page.evaluate(
      ({ cid, s, a }) => {
        window.saveStudents(cid, [s]);
        window.saveAssessments(cid, [a]);
      },
      { cid: courseId, s: makeStudent({ firstName: 'Writing', lastName: 'Probe' }), a: makeAssessment() },
    );
    await page.waitForFunction(
      cid => {
        const ok = v => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v || '');
        const s = window.getStudents(cid);
        const a = window.getAssessments(cid);
        return s && s.length === 1 && ok(s[0].id) && a && a.length === 1 && ok(a[0].id);
      },
      courseId,
      { timeout: 15_000 },
    );
    await openClass(page, courseId);
    const on = await page.evaluate(async cid => {
      const settings = await window.saveReturnSettings(cid, {
        student_page_enabled: true,
        return_grades: 'on_return',
      });
      return { settings, work: window.setCourseSendWork(cid, { send_work: true }) };
    }, courseId);
    expect(on.settings, 'student page turned on').toMatchObject({ ok: true });
    expect(on.work, 'Send Work turned on').toMatchObject({ ok: true });
    return page.evaluate(
      cid => ({
        courseId: cid,
        enrollmentId: window.getStudents(cid)[0].id,
        assessmentId: window.getAssessments(cid)[0].id,
      }),
      courseId,
    );
  }

  /** The student's work as the app holds it, once it has its server ids. */
  async function work(page, ctx, { files = 0 } = {}) {
    await page.waitForFunction(
      ({ cid, sid, aid, files }) => {
        const ok = v => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v || '');
        const s = window.getStudentSubmission(cid, sid, aid);
        return !!s && ok(s.id) && (s.files || []).length >= files && (s.files || []).every(f => ok(f.id));
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid: ctx.assessmentId, files },
      { timeout: 60_000 },
    );
    return page.evaluate(
      ({ cid, sid, aid }) => {
        const s = window.getStudentSubmission(cid, sid, aid);
        return { id: s.id, files: (s.files || []).map(f => f.id) };
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid: ctx.assessmentId },
    );
  }

  const addWriting = (page, ctx, body, mode) =>
    page.evaluate(
      async ({ cid, sid, aid, body, mode }) =>
        (await window.addStudentWorkWriting(cid, sid, aid, body, mode ? { mode } : undefined)).result,
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid: ctx.assessmentId, body, mode },
    );

  /** Add Work with one small page, made the way the camera's pages are. */
  const addPage = (page, ctx) =>
    page.evaluate(
      async ({ cid, sid, aid }) => {
        const jpeg = (w, h) =>
          new Promise(res => {
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            const x = c.getContext('2d');
            x.fillStyle = '#fff';
            x.fillRect(0, 0, w, h);
            x.fillStyle = '#000';
            x.fillText('Page one', 10, 20);
            c.toBlob(res, 'image/jpeg', 0.8);
          });
        const blob = await jpeg(400, 600);
        const thumb = await jpeg(100, 150);
        const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
        const hash = Array.from(new Uint8Array(digest))
          .map(b => b.toString(16).padStart(2, '0'))
          .join('');
        return (await window.addStudentWorkPages(cid, sid, aid, [{ blob, thumb, width: 400, height: 600, hash }]))
          .result;
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid: ctx.assessmentId },
    );

  async function serverWriting(page, submissionId) {
    return page.evaluate(async id => {
      const r = await window._supabase.rpc('get_submission_writing', { p_submission_id: id });
      if (r.error) throw new Error('get_submission_writing: ' + r.error.message);
      return r.data;
    }, submissionId);
  }

  async function serverMarks(page, ctx, fileId) {
    return page.evaluate(
      async ({ aid, fileId }) => {
        const r = await window._supabase.rpc('list_assessment_markup', { p_assessment_id: aid });
        if (r.error) throw new Error('list_assessment_markup: ' + r.error.message);
        return (r.data || []).find(m => m.file_id === fileId) || null;
      },
      { aid: ctx.assessmentId, fileId },
    );
  }

  /** The grader's writing sheet: read the comments, then save the whole list on the rev it read. */
  const saveComments = (page, ctx, list) =>
    page.evaluate(
      async ({ cid, sid, aid, list }) => {
        const sub = window.getStudentSubmission(cid, sid, aid);
        const read = await window.getWritingComments(cid, sub);
        const got = await window.WritingWork.load(cid, sub);
        const chars = (await window._supabase.rpc('get_submission_writing', { p_submission_id: sub.id })).data.chars;
        if (!read || !got) throw new Error('the writing could not be read');
        return window.saveWritingComments(cid, sub, list, read.rev, crypto.randomUUID(), chars);
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid: ctx.assessmentId, list },
    );

  /** Mark Up: read the piece's marks, then save the page's whole set on the rev it read. */
  const saveMarks = (page, ctx, fileId, marks) =>
    page.evaluate(
      async ({ cid, aid, fileId, marks }) => {
        await window.loadAssessmentMarkup(cid, aid);
        const row = window.getPageMarkup(cid, fileId);
        if (!row) throw new Error('the page is not handed in');
        return window.saveMarkup(cid, fileId, { v: 1, marks }, row.rev, crypto.randomUUID());
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, fileId, marks },
    );

  test('Add Writing — the writing is kept, and a second Add Writing is refused', async ({ page }) => {
    const ctx = await setup(page, 'add');
    expect(await addWriting(page, ctx, doc('First paragraph.', 'Second paragraph.'))).toBe('sent');
    const sub = await work(page, ctx);
    expect(sub.id).toMatch(UUID);
    await cycle(page, ctx.courseId);
    const w = await serverWriting(page, sub.id);
    expect(w.body.blocks.map(b => b.c.map(r => r.x).join(''))).toEqual(['First paragraph.', 'Second paragraph.']);
    expect(w.version).toBe(1);
    expect(await addWriting(page, ctx, doc('Again.')), 'work is in: New is refused').toBe('already_sent');
    expect((await serverWriting(page, sub.id)).body.blocks).toHaveLength(2);
  });

  test('Add Writing to handed-in pages — the photo work keeps its page and gains the writing', async ({ page }) => {
    const ctx = await setup(page, 'pages');
    expect(await addPage(page, ctx)).toBe('sent');
    const before = await work(page, ctx, { files: 1 });
    expect(await addWriting(page, ctx, doc('Typed up from the page.'), 'add')).toBe('sent');
    await cycle(page, ctx.courseId);
    const after = await work(page, ctx, { files: 1 });
    expect(after, 'the same work, its page kept').toEqual(before);
    const w = await serverWriting(page, after.id);
    expect(w.body.blocks[0].c[0].x).toBe('Typed up from the page.');
    expect(await addWriting(page, ctx, doc('More.'), 'add'), 'it has writing now').toBe('has_writing');
  });

  test('Writing comments — created, edited, cleared', async ({ page }) => {
    const ctx = await setup(page, 'comments');
    expect(await addWriting(page, ctx, doc('The cell is the unit of life.'))).toBe('sent');
    const sub = await work(page, ctx);

    let out = await saveComments(page, ctx, [
      { id: 'c1', start: 4, end: 8, text: 'Which cell?' },
      { id: 'c2', start: 12, end: 16, text: 'Good word.' },
    ]);
    expect(out.result).toBe('saved');
    await cycle(page, ctx.courseId);
    let w = await serverWriting(page, sub.id);
    expect(w.rev).toBe(1);
    expect(w.comments).toEqual([
      { id: 'c1', start: 4, end: 8, text: 'Which cell?' },
      { id: 'c2', start: 12, end: 16, text: 'Good word.' },
    ]);

    out = await saveComments(page, ctx, [{ id: 'c1', start: 4, end: 8, text: 'Which cell? Name it.' }]);
    expect(out.result).toBe('saved');
    await cycle(page, ctx.courseId);
    w = await serverWriting(page, sub.id);
    expect(w.rev).toBe(2);
    expect(w.comments).toEqual([{ id: 'c1', start: 4, end: 8, text: 'Which cell? Name it.' }]);

    out = await saveComments(page, ctx, []);
    expect(out.result).toBe('saved');
    await cycle(page, ctx.courseId);
    w = await serverWriting(page, sub.id);
    expect(w.rev).toBe(3);
    expect(w.comments).toEqual([]);
  });

  test('Mark Up — marks on a page created, edited, cleared', async ({ page }) => {
    const ctx = await setup(page, 'markup');
    expect(await addPage(page, ctx)).toBe('sent');
    const { files } = await work(page, ctx, { files: 1 });
    const fileId = files[0];

    let out = await saveMarks(page, ctx, fileId, [
      { id: 'm1', type: 'tick', x: 0.25, y: 0.5, color: 'green' },
      { id: 'm2', type: 'note', x: 0.6, y: 0.1, text: 'Show the units.', color: 'red' },
    ]);
    expect(out).toMatchObject({ result: 'saved', rev: 1, given: false });
    await cycle(page, ctx.courseId);
    let row = await serverMarks(page, ctx, fileId);
    expect(row.rev).toBe(1);
    expect(row.marks.marks).toEqual([
      { id: 'm1', type: 'tick', x: 0.25, y: 0.5, color: 'green' },
      { id: 'm2', type: 'note', x: 0.6, y: 0.1, text: 'Show the units.', color: 'red' },
    ]);
    expect(row.given, 'held for the Return').toBeNull();

    out = await saveMarks(page, ctx, fileId, [
      { id: 'm2', type: 'note', x: 0.6, y: 0.1, text: 'Show the units, please.', color: 'blue' },
      {
        id: 'm3',
        type: 'pen',
        color: 'red',
        width: 0.01,
        points: [
          [0.1, 0.1],
          [0.2, 0.2],
        ],
      },
    ]);
    expect(out).toMatchObject({ result: 'saved', rev: 2 });
    await cycle(page, ctx.courseId);
    row = await serverMarks(page, ctx, fileId);
    expect(row.rev).toBe(2);
    expect(row.marks.marks.map(m => m.id)).toEqual(['m2', 'm3']);
    expect(row.marks.marks[0].text).toBe('Show the units, please.');

    out = await saveMarks(page, ctx, fileId, []);
    expect(out).toMatchObject({ result: 'saved', rev: 3 });
    await cycle(page, ctx.courseId);
    row = await serverMarks(page, ctx, fileId);
    expect(row.rev).toBe(3);
    expect(row.marks.marks, 'every mark erased').toEqual([]);
  });

  test('race-immediate-signOut — comments and marks must drain', async ({ page }) => {
    const ctx = await setup(page, 'race');
    expect(await addPage(page, ctx)).toBe('sent');
    // The page is in before Add Writing joins it, as the Assignments page offers it.
    const sub = await work(page, ctx, { files: 1 });
    expect(await addWriting(page, ctx, doc('Racing to the finish.'), 'add')).toBe('sent');
    await page.evaluate(
      async ({ cid, sid, aid, fileId }) => {
        const s = window.getStudentSubmission(cid, sid, aid);
        await window.WritingWork.load(cid, s);
        await window.loadAssessmentMarkup(cid, aid);
        // Not awaited: Sign Out follows at once.
        window.saveWritingComments(cid, s, [{ id: 'r1', start: 0, end: 6, text: 'Fast!' }], 0, crypto.randomUUID(), 21);
        window.saveMarkup(
          cid,
          fileId,
          { v: 1, marks: [{ id: 'r2', type: 'cross', x: 0.9, y: 0.9 }] },
          0,
          crypto.randomUUID(),
        );
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid: ctx.assessmentId, fileId: sub.files[0] },
    );
    await recycleSession(page);
    const w = await serverWriting(page, sub.id);
    expect(w.comments, 'the comment reached the database').toEqual([{ id: 'r1', start: 0, end: 6, text: 'Fast!' }]);
    const row = await serverMarks(page, ctx, sub.files[0]);
    expect(row && row.marks.marks, 'the mark reached the database').toEqual([
      { id: 'r2', type: 'cross', x: 0.9, y: 0.9 },
    ]);
  });

  test('value round-trip — writing, comment and note text come back exact', async ({ page }) => {
    const ctx = await setup(page, 'roundtrip');
    const para = 'Café — “quoted” & <b>not bold</b>; 50% done… ✓';
    expect(await addPage(page, ctx)).toBe('sent');
    const sub = await work(page, ctx, { files: 1 });
    expect(await addWriting(page, ctx, doc(para, 'Second line.'), 'add')).toBe('sent');
    const comment = 'Ünïcode, <i>tags</i> & “quotes” stay — exactly.';
    const note = 'Note: 3 × 4 = 12 — “check” <this> & that.';
    expect((await saveComments(page, ctx, [{ id: 'x1', start: 0, end: 4, text: comment }])).result).toBe('saved');
    expect(
      (await saveMarks(page, ctx, sub.files[0], [{ id: 'x2', type: 'note', x: 0.5, y: 0.5, text: note }])).result,
    ).toBe('saved');
    await cycle(page, ctx.courseId);
    const w = await serverWriting(page, sub.id);
    expect(w.body.blocks.map(b => b.c.map(r => r.x).join(''))).toEqual([para, 'Second line.']);
    expect(w.comments).toEqual([{ id: 'x1', start: 0, end: 4, text: comment }]);
    expect((await serverMarks(page, ctx, sub.files[0])).marks.marks).toEqual([
      { id: 'x2', type: 'note', x: 0.5, y: 0.5, text: note },
    ]);
  });
});
