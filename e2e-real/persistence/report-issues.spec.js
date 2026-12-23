import { test, expect } from '@playwright/test';
import { signIn, recycleSession, signOut } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName } from '../helpers/course.js';
import { makeStudent } from '../helpers/fixtures.js';

/**
 * Issued reports — "Issue" on Progress Reports saves a fixed copy of every
 * student's report sheets, and deleting a copy removes it. Production write
 * path is window.ReportIssues (teacher/report-issues.ts): issue(opts) →
 * v2.createReportIssue → create_report_issue (straight to the server, not
 * the outbox, because a class's HTML can pass the outbox's size cap), and
 * remove(cid, id) → v2.deleteReportIssue → delete_report_issue. The module
 * loads on demand when Reports opens, so the tests load it the same way
 * (import()). The teacher reads the rows back through list_report_issues
 * and get_report_issue, the same as sync and load do.
 *
 * Server rules these tests read back (migrations/20261020_report_issue.sql):
 * term is 1 to 6 (the app sends the number in "term-N"), paper is letter or
 * legal, sheets is clamped to 1 to 20, a student not in the class refuses
 * the whole issue, and an issue with no students is refused.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

test.describe('Issued reports — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  /**
   * The reports module, loaded as the Reports page loads it (the router's
   * import()). It is an ES module, so a classic script tag cannot load it.
   * Needed again after each sign-in.
   */
  async function loadScript(page) {
    await page.evaluate(async () => {
      if (typeof window.ReportIssues !== 'object') await import('/teacher/report-issues.ts');
    });
    await page.waitForFunction(() => typeof window.ReportIssues === 'object');
  }

  /** A class with `n` students, all with server ids. */
  async function setup(page, suffix, n = 2) {
    const courseId = await createTestCourse(page, makeCourseName(`ri-${suffix}`));
    const students = Array.from({ length: n }, (_, i) =>
      makeStudent({ firstName: `Issue${i + 1}`, lastName: 'Probe' }),
    );
    await page.evaluate(({ cid, ss }) => window.saveStudents(cid, ss), { cid: courseId, ss: students });
    await page.waitForFunction(
      ({ cid, n }) => {
        const s = window.getStudents(cid);
        return s && s.length === n && s.every(x => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(x.id || ''));
      },
      { cid: courseId, n },
      { timeout: 15_000 },
    );
    const ids = await page.evaluate(cid => window.getStudents(cid).map(s => s.id), courseId);
    await loadScript(page);
    return { courseId, ids };
  }

  async function issue(page, ctx, over = {}) {
    return page.evaluate(
      ({ cid, ids, over }) =>
        window.ReportIssues.issue(
          Object.assign(
            {
              cid,
              termId: 'term-2',
              termLabel: 'Term 2',
              paper: 'letter',
              // The shape the Reports page sends (teacher/page-reports.ts). With no setup here, the account
              // refused every real copy for six weeks while this file passed (migration 2026122301).
              form: { one: { parts: ['grades'], feedback: {}, perStudent: {} } },
              students: ids.map((sid, i) => ({
                sid,
                name: 'Student ' + i,
                sheets: 1,
                html: '<p>Report for ' + i + '</p>',
              })),
            },
            over,
          ),
        ),
      { cid: ctx.courseId, ids: ctx.ids, over },
    );
  }

  async function serverIssues(page, cid) {
    return page.evaluate(async cid => {
      const r = await window._supabase.rpc('list_report_issues', { p_course_id: cid });
      if (r.error) throw new Error('list_report_issues: ' + r.error.message);
      return r.data || [];
    }, cid);
  }

  async function serverIssue(page, id) {
    return page.evaluate(async id => {
      const r = await window._supabase.rpc('get_report_issue', { p_issue_id: id });
      if (r.error) throw new Error('get_report_issue: ' + r.error.message);
      return r.data;
    }, id);
  }

  test('creates and persists across sign-out', async ({ page }) => {
    const ctx = await setup(page, 'create');
    const res = await issue(page, ctx);
    expect(res.server, 'the server has the issue').toBe(true);
    expect(res.entry.serverId).toBeTruthy();
    await recycleSession(page);
    const got = await serverIssues(page, ctx.courseId);
    expect(got).toHaveLength(1);
    expect(got[0].id).toBe(res.entry.serverId);
    expect(got[0].term).toBe(2);
    expect(got[0].term_label).toBe('Term 2');
    expect(got[0].paper).toBe('letter');
    expect(got[0].student_count).toBe(2);
    expect(Object.keys(got[0].hashes).sort()).toEqual([...ctx.ids].sort());
  });

  test('the sheets are kept — each student has their own html, sheet count and hash', async ({ page }) => {
    const ctx = await setup(page, 'sheets');
    const html0 = '<section><h1>Probe “one” — café & <b>bold</b></h1></section>';
    const html1 = '<section><p>Second student</p></section>';
    const res = await issue(page, ctx, {
      students: [
        { sid: ctx.ids[0], name: 'A', sheets: 2, html: html0 },
        { sid: ctx.ids[1], name: 'B', sheets: 1, html: html1 },
      ],
    });
    await recycleSession(page);
    const full = await serverIssue(page, res.entry.serverId);
    const byId = Object.fromEntries(full.students.map(s => [s.enrollment_id, s]));
    expect(byId[ctx.ids[0]].html).toBe(html0);
    expect(byId[ctx.ids[0]].sheets).toBe(2);
    expect(byId[ctx.ids[1]].html).toBe(html1);
    // The hash the app stores is the one it computes for the same html.
    await loadScript(page);
    const hash0 = await page.evaluate(h => window.ReportIssues.hash(h), html0);
    expect(byId[ctx.ids[0]].hash).toBe(hash0);
  });

  test('legal paper, another term and sheets over the cap persist as the server clamps them', async ({ page }) => {
    const ctx = await setup(page, 'values', 1);
    const res = await issue(page, ctx, {
      termId: 'term-4',
      termLabel: '  Term 4  ',
      paper: 'legal',
      students: [{ sid: ctx.ids[0], name: 'A', sheets: 99, html: '<p>x</p>' }],
    });
    await recycleSession(page);
    const got = (await serverIssues(page, ctx.courseId))[0];
    expect(got.term).toBe(4);
    expect(got.term_label, 'label trimmed').toBe('Term 4');
    expect(got.paper).toBe('legal');
    const full = await serverIssue(page, res.entry.serverId);
    expect(full.students[0].sheets, 'sheets clamped to 20').toBe(20);
  });

  test('two issues of one class both persist, newest first', async ({ page }) => {
    const ctx = await setup(page, 'two');
    const first = await issue(page, ctx, { termId: 'term-1', termLabel: 'Term 1' });
    await page.waitForTimeout(1100);
    const second = await issue(page, ctx, { termId: 'term-2', termLabel: 'Term 2' });
    await recycleSession(page);
    const got = await serverIssues(page, ctx.courseId);
    expect(got.map(g => g.id)).toEqual([second.entry.serverId, first.entry.serverId]);
    const oneTerm = await page.evaluate(
      async cid => (await window._supabase.rpc('list_report_issues', { p_course_id: cid, p_term: 1 })).data,
      ctx.courseId,
    );
    expect(oneTerm.map(g => g.term)).toEqual([1]);
  });

  /** Issue, sign out and in, then act like a device with no local copy: no index, no IndexedDB record. */
  async function freshDevice(page, ctx, html) {
    const res = await issue(page, ctx, { students: [{ sid: ctx.ids[0], name: 'A', sheets: 1, html }] });
    await recycleSession(page);
    await loadScript(page);
    await page.evaluate(async cid => {
      localStorage.removeItem('gb-report-issues-' + cid);
      await window.ReportIssues.sync(cid);
    }, ctx.courseId);
    return res;
  }

  test('the app syncs an issue back into its list after sign-in', async ({ page }) => {
    const ctx = await setup(page, 'sync', 1);
    const res = await freshDevice(page, ctx, '<p>Synced back</p>');
    const entry = await page.evaluate(cid => window.ReportIssues.list(cid)[0] || null, ctx.courseId);
    expect(entry, 'sync lists the server issue').not.toBeNull();
    expect(entry.serverId).toBe(res.entry.serverId);
    expect(entry.termId).toBe('term-2');
    expect(entry.count).toBe(1);
  });

  // Found a bug Dec 5: load() took the IndexedDB request for the copy and
  // never asked the server. Fixed in #2375.
  test('the app loads an issue\u2019s sheets from the server when the device has no copy', async ({ page }) => {
    const ctx = await setup(page, 'load', 1);
    await freshDevice(page, ctx, '<p>Loaded back</p>');
    const entry = await page.evaluate(cid => window.ReportIssues.list(cid)[0], ctx.courseId);
    const full = await page.evaluate(({ id, cid }) => window.ReportIssues.load(id, cid), {
      id: entry.id,
      cid: ctx.courseId,
    });
    expect(full.students[0].html).toBe('<p>Loaded back</p>');
  });

  test('delete — removing an issue deletes it and leaves the others', async ({ page }) => {
    const ctx = await setup(page, 'delete');
    const keepRes = await issue(page, ctx, { termId: 'term-1', termLabel: 'Term 1' });
    const dropRes = await issue(page, ctx, { termId: 'term-3', termLabel: 'Term 3' });
    await page.evaluate(({ cid, id }) => window.ReportIssues.remove(cid, id), {
      cid: ctx.courseId,
      id: dropRes.entry.id,
    });
    await recycleSession(page);
    const got = await serverIssues(page, ctx.courseId);
    expect(got.map(g => g.id)).toEqual([keepRes.entry.serverId]);
    const gone = await page.evaluate(
      async id => (await window._supabase.rpc('get_report_issue', { p_issue_id: id })).error,
      dropRes.entry.serverId,
    );
    expect(gone, 'the deleted issue cannot be fetched').not.toBeNull();
    const students = await page.evaluate(
      async id => (await window._supabase.from('report_issue_student').select('issue_id').eq('issue_id', id)).data,
      dropRes.entry.serverId,
    );
    expect(students, 'its student sheets go with it').toEqual([]);
  });

  test('refuses an issue with no students or one not in this class', async ({ page }) => {
    const ctx = await setup(page, 'refuse', 1);
    const other = await setup(page, 'refuse-other', 1);
    const none = await page.evaluate(
      cid => window.v2.createReportIssue({ courseId: cid, term: 1, students: [] }),
      ctx.courseId,
    );
    expect(none.error, 'nothing to issue').not.toBeNull();
    const res = await page.evaluate(
      ({ cid, sid }) =>
        window.v2.createReportIssue({
          courseId: cid,
          term: 1,
          students: [{ enrollmentId: sid, sheets: 1, hash: 'h', html: '<p>x</p>' }],
        }),
      { cid: ctx.courseId, sid: other.ids[0] },
    );
    expect(res.error, 'a student from another class refuses the whole issue').not.toBeNull();
    expect(await serverIssues(page, ctx.courseId)).toEqual([]);
  });

  test('race — issue then immediate signOut still reaches the database', async ({ page }) => {
    const ctx = await setup(page, 'race');
    const res = await issue(page, ctx);
    await signOut(page);
    await signIn(page);
    const got = await serverIssues(page, ctx.courseId);
    expect(got.map(g => g.id)).toEqual([res.entry.serverId]);
  });

  test('race — delete then immediate signOut still deletes it', async ({ page }) => {
    const ctx = await setup(page, 'race-del');
    const res = await issue(page, ctx);
    await page.evaluate(({ cid, id }) => window.ReportIssues.remove(cid, id), {
      cid: ctx.courseId,
      id: res.entry.id,
    });
    await signOut(page);
    await signIn(page);
    expect(await serverIssues(page, ctx.courseId)).toEqual([]);
  });
});
