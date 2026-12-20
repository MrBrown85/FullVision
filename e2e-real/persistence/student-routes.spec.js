import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';
import { crc32 } from 'node:zlib';
import { signIn, recycleSession } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';
import { makeStudent, makeAssessment } from '../helpers/fixtures.js';
import { studentLogin, studentAsk } from '../helpers/student.js';

/**
 * Every student-side route of the student-submit edge function, live: a check that a student can do each thing
 * the student page offers, against the real database, its grants and its Storage buckets.
 *
 * Why it exists: on Dec 10 students could not hand in revisions. The function's database login
 * (fv_student_submit) had no EXECUTE on student_submit.revision_start (its 8-argument form), writing,
 * writing_save and writing_start, which migrations/2026112702_student_writing.sql missed. Every unit test passed:
 * they run the function with stand-in database calls, so a missing grant shows only here.
 *
 * Each route is called as the student page calls it (s/send.ts, s/send-kept.ts, s/send-word-keep.ts,
 * s/writing.ts, s/quiz.ts, s/team-data-live.ts, s/rec-data-live.ts, s/questionnaire.ts, s/reflect.ts,
 * s/bulletins.ts): the body supabase/functions/student-submit/*.ts reads, a page or file PUT to the upload link
 * the start route gave, and the finish route after it. The teacher's side is the app's own writers (Return for
 * Revision, Return, Mark Up, Answer, Post, Questionnaires, the quiz builder, Student Work and recording settings).
 *
 * Not called, and why:
 *   - rec-part-start / -finish / -update / -move / -delete / -split, rec-send: need a real audio file uploaded
 *     (the server checks it is audio), and a sent part's file can't be deleted by a teacher.
 *   - quiz-picture: quiz-types.spec.js covers it. quiz-fix: needs Corrections and a returned quiz shown right or
 *     wrong.
 *   - handout-links (a PDF handout's pages) and bulletin-files: need pages a teacher's PDF upload makes.
 *   - sweep, scheduled-sweep, teacher-original-*: not the student's.
 *   - Handed In on Paper: the teacher's (mark_handed_in_paper, returns.spec.js), not a student route.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const key = () => crypto.randomUUID();
const doc = (...paras) => ({ v: 1, blocks: paras.map(x => ({ t: 'p', c: [{ x }] })) });

/** A zip with its files stored as they are (no compression): what a Pages file is made of, for Send Just the File. */
function storedZip(files) {
  const locals = [];
  const centrals = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name);
    const data = Buffer.from(text);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(at, 42);
    locals.push(local, n, data);
    centrals.push(central, n);
    at += local.length + n.length + data.length;
  }
  const dir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...locals, dir, end]));
}

/** A route asked, its answer checked: ok true, or the test fails naming the route and the server's answer. */
async function ok(page, student, route, body = {}) {
  const r = await studentAsk(page, student, route, body);
  console.log('ROUTE', route, r && r.ok === true ? 'ok' : 'FAILED ' + JSON.stringify(r));
  expect(r, `${route}: ${JSON.stringify(r)}`).toMatchObject({ ok: true });
  return r;
}

/**
 * A send with one small page, as s/send.ts makes one: the start route with the page's size, the page and its
 * thumbnail PUT to the links it gave, then the finish route. `startRoute` is send-start, replace or revise-start;
 * `finishRoute` send-finish or revise-finish. Resolves { start, puts, finish }, each the server's answer.
 */
async function handIn(page, student, startRoute, finishRoute, body) {
  const out = await page.evaluate(
    async ({ token, sid, startRoute, finishRoute, body }) => {
      const base = String(window.__ENV.SUPABASE_URL).replace(/\/$/, '');
      const ask = b =>
        fetch(base + '/functions/v1/student-submit?forceFunctionRegion=ca-central-1', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.assign({ session: token, enrollment_id: sid }, b)),
          credentials: 'omit',
          cache: 'no-store',
        }).then(async r => Object.assign({ status: r.status }, await r.json().catch(() => ({}))));
      const jpeg = (w, h, text) =>
        new Promise(res => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const x = c.getContext('2d');
          x.fillStyle = '#fff';
          x.fillRect(0, 0, w, h);
          x.fillStyle = '#000';
          x.fillText(text, 10, 20);
          c.toBlob(res, 'image/jpeg', 0.8);
        });
      const blob = await jpeg(400, 600, 'Page ' + startRoute);
      const thumb = await jpeg(100, 150, 'T');
      const start = await ask(
        Object.assign(
          {
            route: startRoute,
            request_id: crypto.randomUUID(),
            pages: [{ width: 400, height: 600, bytes: blob.size, thumb_bytes: thumb.size, from: 'photo' }],
          },
          body,
        ),
      );
      if (start.ok !== true || !Array.isArray(start.files) || !start.files[0]) return { start };
      const f = start.files[0];
      const put = (url, b) =>
        fetch(url, {
          method: 'PUT',
          body: b,
          headers: { 'Content-Type': 'image/jpeg' },
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
        }).then(r => r.status);
      const puts = [await put(f.upload_url, blob), await put(f.thumb_upload_url, thumb)];
      const finish = await ask({ route: finishRoute, submission_id: start.submission_id, files: [f.file_id] });
      return { start, puts, finish };
    },
    { token: student.token, sid: student.enrollmentId, startRoute, finishRoute, body },
  );
  console.log('ROUTE', startRoute, out.start.ok === true ? 'ok' : 'FAILED ' + JSON.stringify(out.start));
  expect(out.start, `${startRoute}: ${JSON.stringify(out.start)}`).toMatchObject({ ok: true, state: 'sending' });
  console.log('ROUTE upload (page, thumbnail)', JSON.stringify(out.puts));
  expect(
    out.puts.every(s => s >= 200 && s < 300),
    'both files uploaded: ' + JSON.stringify(out.puts),
  ).toBe(true);
  console.log('ROUTE', finishRoute, out.finish.ok === true ? 'ok' : 'FAILED ' + JSON.stringify(out.finish));
  expect(out.finish, `${finishRoute}: ${JSON.stringify(out.finish)}`).toMatchObject({ ok: true });
  return out;
}

/** A file PUT to a one-time upload link, as s/send-kept.ts and s/send-word-keep.ts put one. Resolves the status. */
const putFile = (page, url, bytes, type) =>
  page.evaluate(
    async ({ url, bytes, type }) =>
      (
        await fetch(url, {
          method: 'PUT',
          body: new Blob([new Uint8Array(bytes)], { type }),
          headers: { 'Content-Type': type },
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
        })
      ).status,
    { url, bytes: Array.from(bytes), type },
  );

test.describe('Student routes — every student-submit route a student uses, live', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  /**
   * A class with `n` students and one piece, its student page on (Return Grades "on return") and Send Work on, the
   * piece taking Photos, Files and the Text Editor unless `work` says otherwise. Resolves the server ids.
   */
  async function setup(page, suffix, { n = 1, work = {}, piece = {} } = {}) {
    const courseId = await createTestCourse(page, makeCourseName(`routes-${suffix}`));
    const students = Array.from({ length: n }, (_, i) => makeStudent({ firstName: 'Route' + i, lastName: 'Probe' }));
    await page.evaluate(
      ({ cid, students, a }) => {
        window.saveStudents(cid, students);
        window.saveAssessments(cid, [a]);
      },
      { cid: courseId, students, a: makeAssessment({ title: 'Routes Probe', ...piece }) },
    );
    await page.waitForFunction(
      ({ cid, n }) => {
        const ok = v => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v || '');
        const s = window.getStudents(cid);
        const a = window.getAssessments(cid);
        return s && s.length === n && s.every(x => ok(x.id)) && a && a.length === 1 && ok(a[0].id);
      },
      { cid: courseId, n },
      { timeout: 15_000 },
    );
    await page.evaluate(() => window.waitForPendingSyncs(15_000));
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
    await page.evaluate(() => window.waitForPendingSyncs(15_000));
    const ctx = await page.evaluate(
      cid => ({
        courseId: cid,
        enrollmentIds: window.getStudents(cid).map(s => s.id),
        assessmentId: window.getAssessments(cid)[0].id,
      }),
      courseId,
    );
    ctx.enrollmentId = ctx.enrollmentIds[0];
    if (work) await studentWork(page, ctx, { students_send: 'photos_files', takes_photos: true, ...work });
    return ctx;
  }

  /** The piece's Student Work card saved (saveAssessmentStudentWork), and the save sent. */
  async function studentWork(page, ctx, patch) {
    const out = await page.evaluate(
      async ({ cid, aid, patch }) => {
        await window.refreshStudentWork(cid, { force: true });
        const r = window.saveAssessmentStudentWork(
          cid,
          aid,
          Object.assign({}, window.getAssessmentStudentWork(cid, aid), patch),
        );
        await window.waitForPendingSyncs(15_000);
        return r;
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, patch },
    );
    expect(out, 'Student Work saved: ' + JSON.stringify(patch)).toMatchObject({ ok: true });
  }

  /** The piece's recording settings (RecordingData.saveSettings), and the save sent. */
  async function recordingSettings(page, ctx, patch) {
    const out = await page.evaluate(
      async ({ cid, aid, patch }) => {
        const r = await window.RecordingData.saveSettings(cid, aid, patch).then(
          () => ({ ok: true }),
          e => ({ ok: false, error: String(e && e.message) }),
        );
        await window.waitForPendingSyncs(15_000);
        return r;
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, patch },
    );
    expect(out, 'recording settings saved').toMatchObject({ ok: true });
  }

  /** The teacher grades the piece and returns it (Grader.returnGrades), and the Return reaches the database. */
  async function gradeAndReturn(page, ctx, sid = ctx.enrollmentId) {
    const out = await page.evaluate(
      async ({ cid, sid, aid }) => {
        window.Grader.setLevel(cid, sid, aid, 'overall', 3, 0);
        const back = window.Grader.returnGrades(cid, aid, [sid]);
        await window.waitForPendingSyncs(15_000);
        return back;
      },
      { cid: ctx.courseId, sid, aid: ctx.assessmentId },
    );
    expect(out && out.returned, 'returned: ' + JSON.stringify(out)).toBe(1);
    await waitForReturn(page, ctx, sid);
  }

  async function waitForReturn(page, ctx, sid = ctx.enrollmentId) {
    await expect
      .poll(
        () =>
          page.evaluate(
            async ({ sid, aid }) => {
              const g = await window._supabase
                .from('grade_return')
                .select('is_draft, returned_at')
                .eq('enrollment_id', sid)
                .eq('assessment_id', aid)
                .maybeSingle();
              return !!(g.data && !g.data.is_draft && g.data.returned_at);
            },
            { sid, aid: ctx.assessmentId },
          ),
        { timeout: 30_000, message: 'the Return reached the database' },
      )
      .toBe(true);
  }

  /** Return for Revision as the grader sends it (Grader.returnForRevision → return_for_revision). */
  async function returnForRevision(page, ctx, whatToFix) {
    await page.evaluate(
      async ({ cid, sid, aid }) => {
        window.Grader.setLevel(cid, sid, aid, 'overall', 2, 0);
        await window.waitForPendingSyncs(15_000);
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid: ctx.assessmentId },
    );
    const made = await page.evaluate(
      async ({ cid, sid, aid, fix, k }) => {
        const r = await window.Grader.returnForRevision(
          cid,
          sid,
          aid,
          { what_to_fix: fix, revise_by: null, criterion_ids: [] },
          k,
        );
        await window.waitForPendingSyncs(15_000);
        return r;
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid: ctx.assessmentId, fix: whatToFix, k: key() },
    );
    expect(made && made.result, 'Return for Revision: ' + JSON.stringify(made)).toBe('made');
  }

  /** The student's own entry for the piece in the work route's answer. */
  const pieceIn = (work, aid) => work.assessments.find(a => a.id === aid);

  test('sign-in and reading — card, verify, page, work, feedback, forms, quiz-list, bulletins, group-work, file-links, seen, add-card, done', async ({
    page,
  }) => {
    const ctx = await setup(page, 'read');
    const student = await studentLogin(page, ctx.courseId, ctx.enrollmentId);
    console.log('ROUTE card ok');
    console.log('ROUTE verify ok');
    expect(student.token).toMatch(/^[0-9a-f]{64}$/);

    const shown = await ok(page, student, 'page');
    expect(
      JSON.stringify(shown).includes(ctx.assessmentId),
      'the page shows the piece: ' + JSON.stringify(shown).slice(0, 400),
    ).toBe(true);
    const work = await ok(page, student, 'work');
    expect(work.send_work).toBe(true);
    expect(pieceIn(work, ctx.assessmentId), 'the piece takes photos and files').toMatchObject({
      students_send: 'photos_files',
      open: true,
      sent: null,
      takes: { photos: true, files: true },
    });
    await ok(page, student, 'feedback');
    await ok(page, student, 'forms');
    await ok(page, student, 'quiz-list');
    await ok(page, student, 'bulletins');
    await ok(page, student, 'group-work');
    expect((await ok(page, student, 'file-links', { assessment_id: ctx.assessmentId })).files).toEqual([]);
    await ok(page, student, 'group-links', { assessment_id: ctx.assessmentId });
    await ok(page, student, 'seen', { assessment_ids: [ctx.assessmentId] });
    await ok(page, student, 'answer-seen', { assessment_ids: [ctx.assessmentId] });

    // Add Another Card: a second class's card joins the same session.
    const other = await createTestCourse(page, makeCourseName('routes-read2'));
    await page.evaluate(({ cid, s }) => window.saveStudents(cid, [s]), {
      cid: other,
      s: makeStudent({ firstName: 'Second', lastName: 'Card' }),
    });
    await page.waitForFunction(cid => /^[0-9a-f]{8}-/i.test((window.getStudents(cid)[0] || {}).id || ''), other, {
      timeout: 15_000,
    });
    await page.evaluate(() => window.waitForPendingSyncs(15_000));
    await openClass(page, other);
    const on = await page.evaluate(
      cid => window.saveReturnSettings(cid, { student_page_enabled: true, return_grades: 'on_return' }),
      other,
    );
    expect(on).toMatchObject({ ok: true });
    const added = await page.evaluate(
      async ({ cid, token }) => {
        const sid = window.getStudents(cid)[0].id;
        const made = await window.makeStudentCards(cid, [{ enrollment_id: sid, replaces: null }]);
        const card = made && made.data && made.data.results && made.data.results[0];
        if (!card || !card.code) return { ok: false, step: 'card', made };
        const base = String(window.__ENV.SUPABASE_URL).replace(/\/$/, '');
        const r = await fetch(base + '/functions/v1/student-submit?forceFunctionRegion=ca-central-1', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ route: 'add-card', code: card.code, password: card.password, session: token }),
          credentials: 'omit',
          cache: 'no-store',
        });
        return Object.assign({ sid }, await r.json());
      },
      { cid: other, token: student.token },
    );
    console.log('ROUTE add-card', added.ok === true ? 'ok' : 'FAILED ' + JSON.stringify(added));
    expect(added, 'add-card: ' + JSON.stringify(added)).toMatchObject({ ok: true });
    await ok(page, { token: student.token, enrollmentId: added.sid }, 'page');

    await ok(page, student, 'done');
    const after = await studentAsk(page, student, 'page');
    expect(after, 'Done ends the session').toMatchObject({ ok: false });
  });

  test('Hand In, Replace, Unsend, then Hand In My Revision and Unsend it — send and revise routes', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const ctx = await setup(page, 'send', { n: 2 });
    const student = await studentLogin(page, ctx.courseId, ctx.enrollmentId);

    // Hand In: send-start, the page and thumbnail, send-finish.
    const first = await handIn(page, student, 'send-start', 'send-finish', { assessment_id: ctx.assessmentId });
    let work = await ok(page, student, 'work');
    expect(pieceIn(work, ctx.assessmentId).sent, 'handed in').toMatchObject({
      submission_id: first.start.submission_id,
      sent_by: 'student',
      pages: 1,
    });
    const links = await ok(page, student, 'file-links', { assessment_id: ctx.assessmentId });
    expect(links.files).toHaveLength(1);
    const got = await page.evaluate(async url => (await fetch(url, { cache: 'no-store' })).status, links.files[0].url);
    expect(got, 'the page reads back through its link').toBe(200);
    await ok(page, student, 'group-links', { assessment_id: ctx.assessmentId });

    // Replace: a new page in place of the first, finished through send-finish.
    const replaced = await handIn(page, student, 'replace', 'send-finish', { assessment_id: ctx.assessmentId });
    work = await ok(page, student, 'work');
    expect(pieceIn(work, ctx.assessmentId).sent.submission_id).toBe(replaced.start.submission_id);

    // Unsend: taken back.
    const unsent = await ok(page, student, 'unsend', { assessment_id: ctx.assessmentId });
    expect(unsent.unsent).toBe(true);
    work = await ok(page, student, 'work');
    expect(pieceIn(work, ctx.assessmentId).sent, 'nothing handed in').toBeNull();

    // Handed in again, marked, then returned for revision.
    const again = await handIn(page, student, 'send-start', 'send-finish', { assessment_id: ctx.assessmentId });
    const marked = await page.evaluate(
      async ({ cid, aid, fileId, k }) => {
        await window.refreshStudentWork(cid, { force: true });
        await window.loadAssessmentMarkup(cid, aid);
        const row = window.getPageMarkup(cid, fileId);
        const r = await window.saveMarkup(
          cid,
          fileId,
          { v: 1, marks: [{ id: 'm1', type: 'tick', x: 0.5, y: 0.5, color: 'green' }] },
          row ? row.rev : 0,
          k,
        );
        await window.waitForPendingSyncs(15_000);
        return r;
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, fileId: again.start.files[0].file_id, k: key() },
    );
    expect(marked, 'Mark Up saved: ' + JSON.stringify(marked)).toMatchObject({ result: 'saved' });
    // Return for Revision returns the work, and the mark with it.
    await returnForRevision(page, ctx, 'Label the axes.');
    await waitForReturn(page, ctx);

    const fb = await ok(page, student, 'feedback');
    const asked = fb.assessments.find(a => a.id === ctx.assessmentId);
    expect(asked && asked.revision, 'the revision request reaches the student').toMatchObject({
      state: 'open',
      what_to_fix: 'Label the axes.',
    });
    const marks = await ok(page, student, 'markup', { assessment_id: ctx.assessmentId });
    console.log('markup answer', JSON.stringify(marks).slice(0, 300));
    expect(marks.files.length, 'the mark reaches the student with the Return').toBe(1);

    // Hand In My Revision: revise-start, the page and thumbnail, revise-finish. This is what was broken Dec 10.
    const revision = await handIn(page, student, 'revise-start', 'revise-finish', { assessment_id: ctx.assessmentId });
    expect(revision.start.version, 'a revision is version 2').toBe(2);
    expect(revision.finish).toMatchObject({ version: 2, pages: 1 });
    work = await ok(page, student, 'work');
    expect(pieceIn(work, ctx.assessmentId).sent.submission_id).toBe(revision.start.submission_id);
    expect((await ok(page, student, 'file-links', { assessment_id: ctx.assessmentId })).files.length).toBe(2);

    // Take the revision back.
    const back = await ok(page, student, 'revise-unsend', { assessment_id: ctx.assessmentId });
    expect(back.unsent).toBe(true);
    work = await ok(page, student, 'work');
    expect(pieceIn(work, ctx.assessmentId).sent.submission_id, 'the first send stands').toBe(again.start.submission_id);

    // And handed in again, so the revision path is shown to finish twice.
    const twice = await handIn(page, student, 'revise-start', 'revise-finish', { assessment_id: ctx.assessmentId });
    expect(twice.finish.version).toBeGreaterThanOrEqual(2);
    await ok(page, student, 'done');
  });

  test('Write Your Work — writing, writing-save, writing-send, a typed revision, and the Word original kept', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const ctx = await setup(page, 'write', { work: { takes_writing: true } });
    const student = await studentLogin(page, ctx.courseId, ctx.enrollmentId);
    const work = await ok(page, student, 'work');
    expect(pieceIn(work, ctx.assessmentId).takes, 'the piece takes the Text Editor').toMatchObject({ writing: true });

    let w = await ok(page, student, 'writing', { assessment_id: ctx.assessmentId });
    expect(w.draft).toBeNull();
    let saved = await ok(page, student, 'writing-save', {
      assessment_id: ctx.assessmentId,
      body: doc('My first draft.'),
      base_rev: 0,
    });
    expect(saved.rev).toBe(1);
    saved = await ok(page, student, 'writing-save', {
      assessment_id: ctx.assessmentId,
      body: doc('My first draft.', 'A second paragraph.'),
      base_rev: saved.rev,
    });
    expect(saved.rev).toBe(2);

    // Handed in with writing alone: writing_start, state sent at once.
    const sent = await ok(page, student, 'writing-send', {
      assessment_id: ctx.assessmentId,
      intent: 'new',
      pages: [],
      draft_rev: saved.rev,
      request_id: key(),
    });
    expect(sent, 'writing alone is handed in by the start').toMatchObject({ state: 'sent' });
    w = await ok(page, student, 'writing', { assessment_id: ctx.assessmentId });
    expect(w.sent[0]).toMatchObject({ version: 1, submission_id: sent.submission_id });
    expect(w.sent[0].body.blocks).toHaveLength(2);

    // The Word file it came from, kept for the teacher: original-start, the file, original-finish.
    const docx = new Uint8Array(readFileSync(join(process.cwd(), 'tests/fixtures/docx/mac-word-letter.docx')));
    const orig = await ok(page, student, 'original-start', { submission_id: sent.submission_id, bytes: docx.length });
    const put = await putFile(
      page,
      orig.upload_url,
      docx,
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    console.log('ROUTE upload (Word original)', put);
    expect(put).toBeLessThan(300);
    await ok(page, student, 'original-finish', { submission_id: sent.submission_id });

    // Returned for revision; the student revises the typed work and hands it in again: writing_start, revision.
    await returnForRevision(page, ctx, 'Add a conclusion.');
    await waitForReturn(page, ctx);
    w = await ok(page, student, 'writing', { assessment_id: ctx.assessmentId });
    const base = w.draft ? w.draft.rev : 0;
    saved = await ok(page, student, 'writing-save', {
      assessment_id: ctx.assessmentId,
      body: doc('My first draft.', 'A second paragraph.', 'My conclusion.'),
      base_rev: base,
    });
    const revised = await ok(page, student, 'writing-send', {
      assessment_id: ctx.assessmentId,
      intent: 'revision',
      pages: [],
      draft_rev: saved.rev,
      request_id: key(),
    });
    expect(revised, 'the typed revision is handed in').toMatchObject({ state: 'sent' });
    w = await ok(page, student, 'writing', { assessment_id: ctx.assessmentId });
    expect(w.sent.map(s => s.version)).toEqual([2, 1]);
    expect(w.sent[0].body.blocks).toHaveLength(3);
    await ok(page, student, 'done');
  });

  test('Send Just the File — file-start, the Pages file, file-finish, then Unsend', async ({ page }) => {
    const ctx = await setup(page, 'kept', { work: { takes_writing: true } });
    const student = await studentLogin(page, ctx.courseId, ctx.enrollmentId);
    const pages = storedZip({ 'Index/Document.iwa': 'iwa', 'Metadata/Properties.plist': 'x' });
    const started = await ok(page, student, 'file-start', {
      assessment_id: ctx.assessmentId,
      intent: 'new',
      kind: 'pages',
      bytes: pages.length,
      request_id: key(),
    });
    const put = await putFile(page, started.upload_url, pages, 'application/vnd.apple.pages');
    console.log('ROUTE upload (Pages file)', put);
    expect(put).toBeLessThan(300);
    await ok(page, student, 'file-finish', { submission_id: started.submission_id });
    let work = await ok(page, student, 'work');
    expect(pieceIn(work, ctx.assessmentId).sent, 'handed in as a kept file').toMatchObject({ kept: 'pages' });
    await ok(page, student, 'unsend', { assessment_id: ctx.assessmentId });
    work = await ok(page, student, 'work');
    expect(pieceIn(work, ctx.assessmentId).sent).toBeNull();
    await ok(page, student, 'done');
  });

  test('Reflect on Feedback — reflect, the teacher answers, reply, answer-seen', async ({ page }) => {
    const ctx = await setup(page, 'reflect');
    const opts = await page.evaluate(
      cid => window.setCourseFeedbackOptions(cid, { reflect_on_feedback: true }, crypto.randomUUID()),
      ctx.courseId,
    );
    expect(opts && opts.reflect_on_feedback).toBe(true);
    await gradeAndReturn(page, ctx);
    const student = await studentLogin(page, ctx.courseId, ctx.enrollmentId);
    await ok(page, student, 'reflect', {
      assessment_id: ctx.assessmentId,
      reflection: { makes_sense: 'not_sure', question: 'What does a strong conclusion need?' },
    });

    await recycleSession(page);
    await openClass(page, ctx.courseId);
    await page.waitForFunction(
      async ({ cid, sid }) => {
        await window.refreshCourseFeedback(cid, { force: true });
        return window.getQuestionsWaiting(cid, sid).length === 1;
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId },
      { timeout: 30_000, polling: 2_000 },
    );
    const answered = await page.evaluate(
      async ({ cid, sid }) => {
        const id = window.getQuestionsWaiting(cid, sid)[0].id;
        return window.answerReflection(cid, id, 'Say what your result means.', crypto.randomUUID());
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId },
    );
    expect(answered.result).toBe('answered');

    const fb = await ok(page, student, 'feedback');
    expect(fb.assessments.find(a => a.id === ctx.assessmentId).reflection).toMatchObject({
      answer: 'Say what your result means.',
    });
    await ok(page, student, 'answer-seen', { assessment_ids: [ctx.assessmentId] });
    await ok(page, student, 'reply', {
      assessment_id: ctx.assessmentId,
      reply: { sense_now: 'yes', plan: 'I will explain what my result means.' },
    });
    await ok(page, student, 'done');
  });

  test('Questionnaire — forms, form, answer', async ({ page }) => {
    const ctx = await setup(page, 'forms', { work: null });
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Vancouver' });
    const saved = await page.evaluate(
      async ({ cid, today }) => {
        await window.Questionnaires.load(cid);
        const q = await window.Questionnaires.saveCustom(cid, {
          title: 'Routes Check In',
          theme: 'How it went',
          opens_on: today,
          closes_on: '2027-06-30',
          is_on: true,
          questions: [{ prompt: 'What are you proud of?', kind: 'text', options: {} }],
        });
        await window.waitForPendingSyncs(15_000);
        return q;
      },
      { cid: ctx.courseId, today },
    );
    expect(saved && saved.id, 'questionnaire saved').toBeTruthy();
    const student = await studentLogin(page, ctx.courseId, ctx.enrollmentId);
    const list = await ok(page, student, 'forms');
    const mine = list.questionnaires.find(q => q.title === 'Routes Check In');
    expect(mine, 'the questionnaire is listed: ' + JSON.stringify(list)).toBeTruthy();
    const form = await ok(page, student, 'form', { questionnaire_id: mine.id });
    const question = form.parts.flatMap(p => p.questions).find(q => q.prompt === 'What are you proud of?');
    expect(question).toBeTruthy();
    await ok(page, student, 'answer', {
      questionnaire_id: mine.id,
      answers: { [question.id]: 'Finishing my lab report.' },
    });
    const again = await ok(page, student, 'forms');
    expect(again.questionnaires.find(q => q.id === mine.id).sent_at, 'answered').toBeTruthy();
    await ok(page, student, 'done');
  });

  test('Bulletins — bulletins, bulletin-seen, bulletin-react', async ({ page }) => {
    const ctx = await setup(page, 'bulletins', { work: null });
    await recycleSession(page);
    await openClass(page, ctx.courseId);
    await page.evaluate(cid => window.refreshBulletins(cid, { force: true }), ctx.courseId);
    await page.waitForFunction(cid => window.bulletinsOffered(cid), ctx.courseId, { timeout: 15_000 });
    const posted = await page.evaluate(async cid => {
      const r = await window.postBulletin(cid, { kind: 'reminder', body: 'Lab sheet due Monday.', reactions_on: true });
      await window.waitForPendingSyncs(15_000);
      return r;
    }, ctx.courseId);
    expect(posted, 'posted: ' + JSON.stringify(posted)).toMatchObject({ ok: true });
    const student = await studentLogin(page, ctx.courseId, ctx.enrollmentId);
    const feed = await ok(page, student, 'bulletins');
    const b = (feed.bulletins || []).find(x => x.body === 'Lab sheet due Monday.');
    expect(b, 'the bulletin reaches the student: ' + JSON.stringify(feed).slice(0, 400)).toBeTruthy();
    expect((await ok(page, student, 'bulletin-seen', { bulletin_ids: [b.id] })).seen).toBeGreaterThanOrEqual(0);
    const reacted = await ok(page, student, 'bulletin-react', { bulletin_id: b.id, word: 'thumbs_up' });
    expect(reacted.reaction).toBe('thumbs_up');
    await ok(page, student, 'bulletin-react', { bulletin_id: b.id, word: null });
    await ok(page, student, 'done');
  });

  test('Quiz — quiz-list, quiz, quiz-save, quiz-send, then returned: quiz-result', async ({ page }) => {
    // Scored in points, so Confirm has a score to write for the choice answered.
    const ctx = await setup(page, 'quiz', { work: null, piece: { scoreMode: 'points', maxPoints: 1 } });
    const saved = await page.evaluate(
      async ({ cid, aid }) => {
        if (!(await window.probeQuizzes(cid))) return { ok: false, step: 'not offered' };
        const read = await window.loadQuiz(cid, aid);
        const id = () => window.quizNewId();
        const choices = ['Three', 'Six', 'Eight'].map(text => ({ id: id(), text }));
        const payload = Object.assign(window.quizDefaults(), {
          updated_at: read && read.quiz ? read.quiz.updated_at : null,
          tries: 1,
          questions: [
            {
              kind: 'choice',
              prompt: 'How many legs does an insect have?',
              choices,
              multiple: false,
              points: 1,
              tag_id: null,
              key: { answer: [choices[1].id], why: null },
            },
          ],
        });
        const out = window.saveQuiz(cid, aid, payload, []);
        await window.waitForPendingSyncs(15_000);
        return out;
      },
      { cid: ctx.courseId, aid: ctx.assessmentId },
    );
    expect(saved, 'quiz saved: ' + JSON.stringify(saved)).toMatchObject({ ok: true });
    const student = await studentLogin(page, ctx.courseId, ctx.enrollmentId);
    const listed = await ok(page, student, 'quiz-list');
    expect(
      listed.quizzes.find(q => q.assessment_id === ctx.assessmentId),
      'listed',
    ).toMatchObject({
      can_answer: true,
    });
    const opened = await ok(page, student, 'quiz', { assessment_id: ctx.assessmentId });
    const q = opened.questions[0];
    const answer = { assessment_id: ctx.assessmentId, question_id: q.id, answer: [q.choices[1].id] };
    if (opened.versions && opened.versions[q.id]) answer.version = opened.versions[q.id];
    await ok(page, student, 'quiz-save', answer);
    const sent = await ok(page, student, 'quiz-send', { assessment_id: ctx.assessmentId });
    expect(sent.can_try_again).toBe(false);
    const before = await ok(page, student, 'quiz-result', { assessment_id: ctx.assessmentId });
    expect(before.returned, 'not returned yet').toBe(false);
    // The teacher confirms the try on the quiz card (QuizCardUpdate.quizPlan, Grader.confirmQuiz), then returns it.
    const confirmed = await page.evaluate(
      async ({ cid, aid }) => {
        await window.probeQuizzes(cid);
        await window.loadQuiz(cid, aid);
        await window.QuizTries.load(cid, aid);
        const m = window.QuizResults.model(cid, aid);
        if (!m) return { ok: false, step: 'no model' };
        const plan = window.QuizCardUpdate.quizPlan(m).confirm;
        const seen = {
          students: m.students.length,
          tries: m.students.map(x => x.sug && x.sug.tries && x.sug.tries.length),
          cells: (plan.cells || []).length,
          draft: m.a && m.a.isDraft,
          ask: plan.ask,
        };
        const done = window.Grader.confirmQuiz(cid, aid, plan);
        await window.waitForPendingSyncs(15_000);
        const back = window.Grader.returnGrades(
          cid,
          aid,
          m.students.map(s => s.sid),
        );
        await window.waitForPendingSyncs(15_000);
        return { ok: true, set: done.set, returned: back && back.returned, seen };
      },
      { cid: ctx.courseId, aid: ctx.assessmentId },
    );
    expect(confirmed, 'confirmed and returned: ' + JSON.stringify(confirmed)).toMatchObject({ ok: true, set: 1 });
    await waitForReturn(page, ctx);
    const after = await ok(page, student, 'quiz-result', { assessment_id: ctx.assessmentId });
    console.log('quiz-result after Return', JSON.stringify(after).slice(0, 300));
    expect(after.returned, 'the returned view').toBe(true);
    await ok(page, student, 'done');
  });

  test('Work Together and recordings — team-start, team, team-join, team-leave, rec-*, rec-take-*', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const ctx = await setup(page, 'teams', { n: 2 });
    await recordingSettings(page, ctx, {
      takes_recording: true,
      takes_link: true,
      self_groups: 'yes',
      self_group_max: 3,
    });
    const one = await studentLogin(page, ctx.courseId, ctx.enrollmentIds[0]);
    const two = await studentLogin(page, ctx.courseId, ctx.enrollmentIds[1]);
    const aid = { assessment_id: ctx.assessmentId };

    const made = await ok(page, one, 'team-start', aid);
    expect(made.team.code, 'a group code').toMatch(/^[A-Z0-9]{4}$/);
    await ok(page, one, 'team', aid);
    const joined = await ok(page, two, 'team-join', { ...aid, code: made.team.code });
    expect(joined.team.members).toHaveLength(2);
    await ok(page, two, 'team-leave', aid);
    expect((await ok(page, one, 'team', aid)).team.members).toHaveLength(1);

    // Recordings without a microphone: the list, the piece, a link sent as the work, its links, Unsend.
    const recs = await ok(page, one, 'rec-list');
    expect(JSON.stringify(recs).includes(ctx.assessmentId), 'the piece takes a recording').toBe(true);
    await ok(page, one, 'rec', aid);
    await ok(page, one, 'rec-link', { ...aid, url: 'https://example.com/my-video', request_id: key() });
    await ok(page, one, 'rec-links', aid);
    await ok(page, one, 'rec-unsend', aid);
    await ok(page, one, 'rec-feedback', aid);

    // A take saved as it is recorded: started, its links asked for (nothing uploaded), listed, read, dropped.
    const device = 'routes-check-' + Date.now().toString(36);
    const takeId = key();
    await ok(page, two, 'rec-take-start', { ...aid, device, take_id: takeId, mime: 'audio/webm' });
    const takeLinks = await ok(page, two, 'rec-take-links', { device, take_id: takeId, from: 0, count: 2 });
    expect(takeLinks.links.length).toBe(2);
    expect((await ok(page, two, 'rec-take-list', { device, ...aid })).takes.length).toBe(1);
    await ok(page, two, 'rec-take-read', { device, take_id: takeId });
    await ok(page, two, 'rec-take-drop', { take_id: takeId });
    expect((await ok(page, two, 'rec-take-list', { device, ...aid })).takes.length).toBe(0);

    await ok(page, one, 'done');
    await ok(page, two, 'done');
  });

  test('Handouts — handout-file and handout-original on a text handout', async ({ page }) => {
    const ctx = await setup(page, 'handout', { work: null });
    await page.waitForFunction(cid => window.assessmentResourcesOffered(cid), ctx.courseId, { timeout: 15_000 });
    const added = await page.evaluate(
      async ({ cid, aid }) => {
        const r = await window.addAssessmentHandoutFile(
          cid,
          aid,
          'Reading Notes',
          'txt',
          new Blob(['Chapter one notes.'], { type: 'text/plain' }),
        );
        await window.waitForPendingSyncs(30_000);
        return r;
      },
      { cid: ctx.courseId, aid: ctx.assessmentId },
    );
    expect(added, 'handout added: ' + JSON.stringify(added)).toMatchObject({ ok: true });
    let rid = null;
    await expect
      .poll(
        async () => {
          rid = await page.evaluate(
            async ({ cid, aid }) => {
              await window.refreshAssessmentResources(cid, true);
              const r = (window.getAssessmentResources(cid, aid) || []).find(x => x.title === 'Reading Notes');
              return r && r.status === 'ready' && /^[0-9a-f]{8}-/i.test(r.id) ? r.id : null;
            },
            { cid: ctx.courseId, aid: ctx.assessmentId },
          );
          return rid;
        },
        { timeout: 60_000, message: 'the handout is ready on the server' },
      )
      .toMatch(UUID);
    const student = await studentLogin(page, ctx.courseId, ctx.enrollmentId);
    const file = await ok(page, student, 'handout-file', { resource_id: rid });
    expect(file).toMatchObject({ kind: 'txt' });
    const text = await page.evaluate(async url => (await fetch(url, { cache: 'no-store' })).text(), file.url);
    expect(text).toBe('Chapter one notes.');
    const original = await studentAsk(page, student, 'handout-original', { resource_id: rid });
    console.log('ROUTE handout-original', JSON.stringify(original));
    expect(original.ok === true || original.error === 'not_found', JSON.stringify(original)).toBe(true);
    await ok(page, student, 'done');
  });
});
