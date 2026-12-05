import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';
import { makeStudent, makeAssessment } from '../helpers/fixtures.js';

/**
 * Links on an assessment — the web addresses a teacher adds to a piece for
 * students to open, and takes off again.
 *
 * Production write path is shared/data-resources.js, the module the
 * assessment form writes through: addAssessmentLink(cid, aid, address,
 * title) → add_assessment_link, removeAssessmentResource(cid, id) →
 * remove_assessment_resource (a local id first, re-keyed to the server's
 * once the add lands). Read back through the app's own list_course_resources
 * and the assessment_resource table (a teacher may select it).
 *
 * Server rules these tests read back (migrations/baseline/30-functions.sql):
 * a link keeps http or https and the address the app normalises it to; a
 * link with no name is named by its host; position counts up from 1 on the
 * piece; remove_assessment_resource deletes the row.
 *
 * Handouts (a PDF's pages, uploaded to storage) are not covered: they need
 * the photo queue's pages and the upload's drive, and a failed run would
 * leave files a teacher cannot delete.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

test.describe('Assessment links — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  async function cycle(page, courseId) {
    await recycleSession(page);
    await openClass(page, courseId);
  }

  /** A class with the student page on and one piece, all with server ids; links are offered. */
  async function setup(page, suffix) {
    const courseId = await createTestCourse(page, makeCourseName(`lnk-${suffix}`));
    await page.evaluate(
      ({ cid, s, a }) => {
        window.saveStudents(cid, [s]);
        window.saveAssessments(cid, [a]);
      },
      {
        cid: courseId,
        s: makeStudent({ firstName: 'Link', lastName: 'Probe' }),
        a: makeAssessment({ title: 'Link Probe' }),
      },
    );
    await page.waitForFunction(
      cid => {
        const a = window.getAssessments(cid);
        return a && a.length === 1 && /^[0-9a-f]{8}-/i.test(a[0].id);
      },
      courseId,
      { timeout: 15_000 },
    );
    await openClass(page, courseId);
    const on = await page.evaluate(
      cid => window.saveReturnSettings(cid, { student_page_enabled: true, return_grades: 'on_return' }),
      courseId,
    );
    expect(on, 'student page turned on').toMatchObject({ ok: true });
    await cycle(page, courseId);
    const aid = await page.evaluate(cid => window.getAssessments(cid)[0].id, courseId);
    expect(await page.evaluate(cid => window.assessmentResourcesOffered(cid), courseId), 'links offered').toBe(true);
    return { courseId, assessmentId: aid };
  }

  /** The Add button on the form: the address and its name. Waits for the server's id. */
  async function addLink(page, ctx, address, title) {
    const out = await page.evaluate(
      async ({ cid, aid, address, title }) => {
        const r = await window.addAssessmentLink(cid, aid, address, title);
        if (!r.ok) return r;
        await window.waitForPendingSyncs(15_000);
        return r;
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, address, title },
    );
    expect(out, 'link added: ' + JSON.stringify(out)).toMatchObject({ ok: true });
    // The local id becomes the server's once the add lands.
    await page.waitForFunction(
      ({ cid, aid, url }) =>
        window
          .getAssessmentResources(cid, aid)
          .some(r => r.url && r.url.indexOf(url) >= 0 && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(r.id)),
      { cid: ctx.courseId, aid: ctx.assessmentId, url: address.replace(/^https?:\/\//, '').split('?')[0] },
      { timeout: 15_000 },
    );
    return out.resource;
  }

  async function rows(page, ctx) {
    return page.evaluate(async aid => {
      const r = await window._supabase
        .from('assessment_resource')
        .select('id, kind, title, url, position, status')
        .eq('assessment_id', aid)
        .order('position');
      if (r.error) throw new Error('assessment_resource read: ' + r.error.message);
      return r.data;
    }, ctx.assessmentId);
  }

  async function listedByApp(page, ctx) {
    return page.evaluate(async cid => {
      const r = await window._supabase.rpc('list_course_resources', { p_course_id: cid });
      if (r.error) throw new Error('list_course_resources: ' + r.error.message);
      return Array.isArray(r.data) ? r.data : r.data.resources || [];
    }, ctx.courseId);
  }

  test('link — added with a name, kept across sign-out', async ({ page }) => {
    const ctx = await setup(page, 'add');
    await addLink(page, ctx, 'https://example.com/density', 'Density Notes');
    await cycle(page, ctx.courseId);
    const got = await rows(page, ctx);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({
      kind: 'link',
      title: 'Density Notes',
      url: 'https://example.com/density',
      position: 1,
      status: 'ready',
    });
    const app = await listedByApp(page, ctx);
    expect(
      app.map(r => r.id),
      'the app read lists it too',
    ).toEqual([got[0].id]);
  });

  test('link with no name — named by its address, and a bare address gets https', async ({ page }) => {
    const ctx = await setup(page, 'noname');
    await addLink(page, ctx, 'www.example.com/science/density', '');
    await cycle(page, ctx.courseId);
    const [row] = await rows(page, ctx);
    expect(row.url).toBe('https://www.example.com/science/density');
    expect(row.title, 'the app names it by its address').toBe('example.com/science/density');
  });

  test('links — several keep their order; one removed, the rest stay', async ({ page }) => {
    const ctx = await setup(page, 'several');
    await addLink(page, ctx, 'https://example.com/one', 'One');
    const two = await addLink(page, ctx, 'https://example.com/two', 'Two');
    await addLink(page, ctx, 'https://example.com/three', 'Three');
    await cycle(page, ctx.courseId);
    expect((await rows(page, ctx)).map(r => [r.title, r.position])).toEqual([
      ['One', 1],
      ['Two', 2],
      ['Three', 3],
    ]);

    const serverId = (await rows(page, ctx)).find(r => r.title === 'Two').id;
    expect(serverId).not.toBe(two.id);
    const out = await page.evaluate(
      async ({ cid, id }) => {
        // The form reads the class's links when it opens; a fresh sign-in has none yet.
        await window.refreshAssessmentResources(cid, true);
        const r = await window.removeAssessmentResource(cid, id);
        await window.waitForPendingSyncs(15_000);
        return r;
      },
      { cid: ctx.courseId, id: serverId },
    );
    expect(out).toMatchObject({ ok: true });
    await cycle(page, ctx.courseId);
    expect((await rows(page, ctx)).map(r => r.title)).toEqual(['One', 'Three']);
  });

  test('race-immediate-signOut — an add and a remove must drain', async ({ page }) => {
    const ctx = await setup(page, 'race');
    await addLink(page, ctx, 'https://example.com/remove-me', 'Remove Me');
    const id = (await rows(page, ctx))[0].id;
    // No wait: remove one, add another, sign out at once.
    await page.evaluate(
      ({ cid, aid, id }) => {
        window.removeAssessmentResource(cid, id);
        window.addAssessmentLink(cid, aid, 'https://example.com/raced', 'Raced');
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, id },
    );
    await recycleSession(page);
    expect((await rows(page, ctx)).map(r => r.title)).toEqual(['Raced']);
  });

  test('value round-trip — the name and a query string come back exact', async ({ page }) => {
    const ctx = await setup(page, 'roundtrip');
    const title = 'Ünïcode — “Notes” <i>&</i> 50% ✓';
    await addLink(page, ctx, 'https://example.com/a/b?x=1&y=two#top', title);
    await cycle(page, ctx.courseId);
    const [row] = await rows(page, ctx);
    expect(row.title).toBe(title);
    expect(row.url).toBe('https://example.com/a/b?x=1&y=two#top');
  });
});
