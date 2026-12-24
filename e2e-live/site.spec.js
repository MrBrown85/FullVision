import { test, expect } from '@playwright/test';
import { signIn, waitForDashboard } from '../e2e-real/helpers/auth.js';
import { createTestCourse, openClass } from '../e2e-real/helpers/course.js';
import { makeStudent, makeAssessment } from '../e2e-real/helpers/fixtures.js';

/**
 * The deployed site, after a release (.github/workflows/live-site.yml): the sign-in page's policy, a teacher
 * signing in, a mark saving and surviving a reload with its audit row, the phone app, and the student page's
 * card screen answered by the live function. One signed-in visit, in order, against the real database: a step that
 * needs an earlier one fails with it. Every page visited is watched for page errors, policy violations and
 * same-origin 404 or 5xx answers.
 */

const ENV_OK = !!(process.env.TEST_USER_EMAIL && process.env.TEST_USER_PASSWORD);
const PREFIX = 'FV-LIVE-CHECK';
const COURSE_NAME = `${PREFIX}-${Date.now()}`;
const MARK = 3;

/** @type {import('@playwright/test').BrowserContext} */
let context;
/** @type {import('@playwright/test').Page} */
let page;
/** @type {string[]} */
const problems = [];
let courseId = null;
let enrollmentId = null;
let assessmentId = null;

/** Watch a context's pages for what no release may ship: a page error, a policy violation, a same-origin 404 or 5xx. */
async function watch(ctx, origin) {
  await ctx.exposeFunction('__fvViolation', text => problems.push('policy violation: ' + text));
  await ctx.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', e => {
      // @ts-ignore: the binding is added by the test
      window.__fvViolation(`${e.violatedDirective} blocked ${e.blockedURI} on ${location.pathname}`);
    });
  });
  ctx.on('page', p => {
    p.on('pageerror', e => problems.push('page error: ' + String(e).split('\n')[0]));
    p.on('response', r => {
      const status = r.status();
      if (r.url().startsWith(origin) && (status === 404 || status >= 500)) problems.push(`${status} ${r.url()}`);
    });
  });
}

/** Delete this check's classes, this run's and any an earlier failed run left. */
async function deleteCheckClasses() {
  await page.evaluate(async prefix => {
    const sb = window._supabase;
    if (!sb) return;
    const res = await sb.rpc('list_teacher_courses');
    if (res.error || !Array.isArray(res.data)) return;
    for (const c of res.data.filter(c => c && c.name && c.name.startsWith(prefix))) {
      const del = await sb.rpc('delete_course', { p_course_id: c.id });
      if (del.error && !c.is_archived) await sb.rpc('archive_course', { p_course_id: c.id, p_archived: true });
    }
  }, PREFIX);
}

/** The sync dot at rest: nothing queued, nothing failed. */
async function syncSettled() {
  await page.waitForFunction(() => window.getSyncDotState && window.getSyncDotState().status === 'idle', null, {
    timeout: 20_000,
  });
}

test.beforeAll(async ({ browser, baseURL }) => {
  test.skip(!ENV_OK, 'The live checks need TEST_USER_EMAIL and TEST_USER_PASSWORD (e2e-real/README.md)');
  context = await browser.newContext({ baseURL });
  await watch(context, new URL(baseURL).origin);
  page = await context.newPage();
});

test.afterAll(async () => {
  if (!context) return;
  try {
    // Signed in on the desktop app or the phone: both load the app's client.
    await deleteCheckClasses();
  } catch (err) {
    console.log('Could not delete the check class: ' + err.message);
  } finally {
    await context.close();
  }
});

test('1 the sign-in page is served over HTTPS with a strict policy', async ({ baseURL }) => {
  expect(baseURL).toMatch(/^https:/);
  const res = await page.goto('/login.html');
  expect(res.status()).toBe(200);
  const csp = res.headers()['content-security-policy'] || '';
  expect(csp, 'a Content-Security-Policy header').not.toBe('');
  const directive = name =>
    (
      csp
        .split(';')
        .map(d => d.trim().split(/\s+/))
        .find(d => d[0] === name) || []
    ).slice(1);
  expect(directive('default-src')).toEqual(["'self'"]);
  // The hosts are named exactly (PR 2586): a wildcard host would let any subdomain of it run script or take data.
  for (const name of ['script-src', 'connect-src']) {
    const wild = directive(name).filter(source => /(^|:\/\/)\*/.test(source));
    expect(wild, `${name} names no wildcard host`).toEqual([]);
  }
});

// Steps 2 to 5 are one visit: a step that needs an earlier one is skipped when it fails. Step 1 and the last
// step stand alone, so a loose policy does not hide a broken save, nor the reverse.
test.describe.serial('one signed-in visit', () => {
  test('2 a teacher signs in through the form and the Dashboard draws', async () => {
    await signIn(page);
    await expect(page.locator('#main.page-dashboard')).toBeVisible();
    await deleteCheckClasses();
  });

  test('3 a mark saves, survives a reload, and the server holds it with its audit row', async () => {
    courseId = await createTestCourse(page, COURSE_NAME);
    await page.evaluate(
      ({ cid, s, a }) => {
        window.saveStudents(cid, [s]);
        window.saveAssessments(cid, [a]);
      },
      {
        cid: courseId,
        s: makeStudent({ firstName: 'Live', lastName: 'Check' }),
        a: makeAssessment({ title: 'Live Check' }),
      },
    );
    await page.waitForFunction(
      cid => {
        const ok = v => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v || '');
        const s = window.getStudents(cid);
        const a = window.getAssessments(cid);
        return s && s.length === 1 && ok(s[0].id) && a && a.length === 1 && ok(a[0].id);
      },
      courseId,
      { timeout: 20_000 },
    );
    ({ enrollmentId, assessmentId } = await page.evaluate(cid => {
      return { enrollmentId: window.getStudents(cid)[0].id, assessmentId: window.getAssessments(cid)[0].id };
    }, courseId));

    await page.evaluate(({ cid, eid, aid, mark }) => window.upsertCellScore(cid, eid, aid, mark), {
      cid: courseId,
      eid: enrollmentId,
      aid: assessmentId,
      mark: MARK,
    });
    await syncSettled();

    await page.reload();
    await waitForDashboard(page);
    await openClass(page, courseId);
    // The page's copy, rebuilt from the server by the class load: a student's list of entries, one per piece.
    const kept = await page.evaluate(
      ({ cid, eid, aid }) => {
        const entries = (window.getScores(cid) || {})[eid] || [];
        const entry = entries.find(e => e.assessmentId === aid && e.tagId === 'overall');
        return entry ? entry.score : null;
      },
      { cid: courseId, eid: enrollmentId, aid: assessmentId },
    );
    expect(kept, 'the mark is on the page after the reload').toBe(MARK);

    // The server's own copy, not the page's: the row, and the history row the database writes for it.
    const server = await page.evaluate(
      async ({ eid, aid }) => {
        const sb = window._supabase;
        const row = await sb
          .from('score')
          .select('id, value')
          .eq('enrollment_id', eid)
          .eq('assessment_id', aid)
          .maybeSingle();
        if (row.error || !row.data) return { error: (row.error && row.error.message) || 'no score row' };
        const audit = await sb.from('score_audit').select('new_value').eq('score_id', row.data.id);
        return {
          value: row.data.value,
          audit: audit.error ? audit.error.message : (audit.data || []).map(r => Number(r.new_value)),
        };
      },
      { eid: enrollmentId, aid: assessmentId },
    );
    expect(server.error, 'the score row').toBeUndefined();
    expect(Number(server.value), 'the saved mark').toBe(MARK);
    expect(server.audit, 'the audit row').toContain(MARK);
  });

  test('4 the phone app opens signed in and shows the class', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/teacher-mobile/');
    await expect(page.locator('#m-loading')).toBeHidden({ timeout: 20_000 });
    await expect(page.locator('#m-auth')).toBeHidden();
    await expect(page.locator('body')).toContainText(COURSE_NAME, { timeout: 20_000 });
  });

  test('5 the student page asks for a card, and the live function says an unknown code is not found', async ({
    browser,
    baseURL,
  }) => {
    const student = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 } });
    try {
      await watch(student, new URL(baseURL).origin);
      const s = await student.newPage();
      await s.goto('/s/');
      const code = s.getByLabel('Type the code on your card');
      await expect(code).toBeVisible();
      await code.fill('ZZZZ-ZZZZ');
      const answered = s.waitForResponse(r => r.url().includes('/functions/v1/student-submit'));
      await s.getByRole('button', { name: 'Open' }).click();
      const res = await answered;
      expect((await res.json()).error, 'the function names the card as not found').toBe('not_found');
      await expect(s.locator('body')).toContainText('This code was not recognized');
    } finally {
      await student.close();
    }
  });
});

test('6 no page showed an error, a policy violation, or a missing or broken file', async () => {
  expect(problems).toEqual([]);
});
