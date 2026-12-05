import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';

/**
 * Bulletins — an announcement or a reminder posted to the class's student
 * pages, and deleted again.
 *
 * Production write path is shared/data-bulletins.js, the module the
 * Bulletins screen writes through: postBulletin(cid, draft) →
 * post_bulletin (through the outbox, under a key), deleteBulletin(cid, id)
 * → delete_bulletin. The table has no teacher policy, so the tests read
 * through list_bulletins, the app's own read (refreshBulletins).
 *
 * Server rules these tests read back (migrations/baseline/30-functions.sql):
 * a bulletin with no file is visible (posted_at set) as soon as it is
 * posted; a reminder is pinned unless the draft says otherwise; a link
 * keeps its title; reactions_on defaults to false; deleting a bulletin
 * that is not there answers P0002, so a second delete changes nothing.
 *
 * File bulletins (a photo or PDF, uploaded to the bulletin-files bucket)
 * are not covered: they need the phone's photo pipeline (PhotoShrink)
 * and the drive of a real picker, and a failed run would leave files.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

test.describe('Bulletins — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  /** Sign out, sign in, open the class again, as the teacher would before posting. */
  async function cycle(page, courseId) {
    await recycleSession(page);
    await openClass(page, courseId);
  }

  /** A class the Bulletins page can post to: made, signed in again, opened, bulletins offered. */
  async function setup(page, suffix) {
    const courseId = await createTestCourse(page, makeCourseName(`blt-${suffix}`));
    await cycle(page, courseId);
    await page.evaluate(cid => window.refreshBulletins(cid, { force: true }), courseId);
    await page.waitForFunction(cid => window.bulletinsOffered(cid), courseId, { timeout: 15_000 });
    return courseId;
  }

  /** The Post button: the draft goes up; resolves { ok, bulletin }. */
  async function post(page, cid, draft) {
    const out = await page.evaluate(
      async ({ cid, draft }) => {
        const r = await window.postBulletin(cid, draft);
        await window.waitForPendingSyncs(15_000);
        return r;
      },
      { cid, draft },
    );
    expect(out, 'posted: ' + JSON.stringify(out)).toMatchObject({ ok: true });
    return out;
  }

  /** What the server lists for the class, newest first. */
  async function listed(page, cid) {
    return page.evaluate(async cid => {
      const r = await window._supabase.rpc('list_bulletins', { p_course_id: cid });
      if (r.error) throw new Error('list_bulletins: ' + r.error.message);
      return r.data.bulletins;
    }, cid);
  }

  const draft = (over = {}) => ({ kind: 'announcement', body: 'FV-PERSIST-TEST bulletin', ...over });

  test('announcement — posts and survives sign-out', async ({ page }) => {
    const cid = await setup(page, 'announce');
    const out = await post(page, cid, draft({ body: 'Quiz moved to Friday.' }));
    expect(out.bulletin, 'the app has the server id').toMatchObject({ kind: 'announcement' });
    await cycle(page, cid);
    const rows = await listed(page, cid);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: 'announcement',
      body: 'Quiz moved to Friday.',
      visible: true,
      pinned: false,
      reactions_on: false,
      link_url: null,
    });
    expect(rows[0].posted_at, 'posted at once, no file to wait for').not.toBeNull();
  });

  test('reminder with a link, a name and reactions — comes back as sent', async ({ page }) => {
    const cid = await setup(page, 'reminder');
    await post(
      page,
      cid,
      draft({
        kind: 'reminder',
        body: 'Lab sheet due Monday.',
        link_url: 'https://example.com/lab-sheet',
        link_title: 'Lab Sheet',
        reactions_on: true,
      }),
    );
    await cycle(page, cid);
    const [row] = await listed(page, cid);
    expect(row).toMatchObject({
      kind: 'reminder',
      body: 'Lab sheet due Monday.',
      link_url: 'https://example.com/lab-sheet',
      link_title: 'Lab Sheet',
      reactions_on: true,
      pinned: true,
    });
  });

  test('several bulletins — each is kept, and the newest lists first', async ({ page }) => {
    const cid = await setup(page, 'several');
    await post(page, cid, draft({ body: 'First.' }));
    await post(page, cid, draft({ body: 'Second.' }));
    await post(page, cid, draft({ body: 'Third.' }));
    await cycle(page, cid);
    const rows = await listed(page, cid);
    expect(rows.map(r => r.body)).toEqual(['Third.', 'Second.', 'First.']);
  });

  test('delete — the bulletin is gone after sign-out, the others stay', async ({ page }) => {
    const cid = await setup(page, 'delete');
    await post(page, cid, draft({ body: 'Keep me.' }));
    const gone = await post(page, cid, draft({ body: 'Delete me.' }));
    const out = await page.evaluate(
      async ({ cid, id }) => {
        const r = await window.deleteBulletin(cid, id);
        await window.waitForPendingSyncs(15_000);
        return r;
      },
      { cid, id: gone.bulletin.id },
    );
    expect(out).toMatchObject({ ok: true });
    await cycle(page, cid);
    const rows = await listed(page, cid);
    expect(rows.map(r => r.body)).toEqual(['Keep me.']);
  });

  test('race-immediate-signOut — a post and a delete must drain', async ({ page }) => {
    const cid = await setup(page, 'race');
    const first = await post(page, cid, draft({ body: 'Raced and deleted.' }));
    // No wait: post one, delete another, and sign out at once.
    await page.evaluate(
      ({ cid, id }) => {
        window.postBulletin(cid, { kind: 'reminder', body: 'Raced and kept.' });
        window.deleteBulletin(cid, id);
      },
      { cid, id: first.bulletin.id },
    );
    await recycleSession(page);
    const rows = await listed(page, cid);
    expect(rows.map(r => r.body)).toEqual(['Raced and kept.']);
  });

  test('value round-trip — words and link name come back exact', async ({ page }) => {
    const cid = await setup(page, 'roundtrip');
    const body = 'Bring “scissors” — <b>not</b> glue & tape. 50% ✓\nSecond line, Ünïcode.';
    const title = 'Ünïcode — “Link” <i>&</i>';
    await post(page, cid, draft({ body, link_url: 'https://example.com/a?b=1&c=2', link_title: title }));
    await cycle(page, cid);
    const [row] = await listed(page, cid);
    expect(row.body).toBe(body);
    expect(row.link_title).toBe(title);
    expect(row.link_url).toBe('https://example.com/a?b=1&c=2');
  });
});
