/**
 * The teacher's App Icon Count (docs/plans/badge-push-plan.md, PR 1): To
 * Grade over every class on the home-screen icon, and the App Icon Count
 * switch in the desktop's account menu and the phone's Settings, in Demo
 * Mode against the built site.
 *
 * The switch is drawn only in the installed app (e2e/installed-app.js makes
 * the page one), asks the notifications question only when tapped, and then
 * puts the number on the icon: GraderWork.classWorkCounts(cid).tograde
 * added up over the classes. Demo Mode's sample is opened with its student
 * page and Send Work on, so Light Refraction Lab has work waiting
 * (e2e/demo-sample-to-grade.spec.js pins those numbers).
 */
import { test, expect } from '@playwright/test';
import { installedApp, lastOnIcon, WIDE_FONT } from './installed-app.js';
import { mockAuth, seedCourse, seedStudents, seedAssessments, gotoApp } from './helpers.js';
import { quizCardOff } from './quiz-card-off.js';

test.beforeEach(({ page }) => quizCardOff(page));

// The build switch and Send Work on, as Class Settings › Student Page turns them on.
const sendWorkOn = () => {
  const cid = getActiveCourse();
  setStudentPageSwitch(cid, true, 'on_return');
  const work = getCourseSubmissions(cid);
  work.course.send_work = true;
  saveDemoStudentWork(cid, work);
};

// To Grade over every class that is not archived: the one count, added up.
const toGradeEverywhere = () =>
  Object.keys(COURSES)
    .filter(cid => !isCourseArchived(cid))
    .reduce((n, cid) => n + GraderWork.classWorkCounts(cid).tograde, 0);

async function demoDesktop(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  // The sample's 19 sent pieces of work, 3 recordings waiting and the older Word file one student handed in as it is
  // (recordings and Keep Pages and .doc are on by default since Dec 1 2026).
  await page.waitForFunction(() => getCourseSubmissions('sci8').submissions.length === 23, null, { timeout: 15000 });
  await page.evaluate(sendWorkOn);
  await page.goto('/dashboard');
  await page.waitForFunction(() => GradeState.draftsWaiting('sci8') === 2, null, { timeout: 15000 });
}

async function demoPhone(page) {
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await expect(page.locator('#m-loading')).toBeHidden();
  await page.evaluate(sendWorkOn);
  await page.reload();
  await expect(page.locator('#m-loading')).toBeHidden();
}

// The row's words and its switch side by side inside `box`, none of it cut off or overlapping.
async function rowFits(page, row, box) {
  const r = await page.evaluate(
    ([rowSel, boxSel]) => {
      const row = document.querySelector(rowSel);
      const rect = el => el.getBoundingClientRect();
      const words = rect(row.querySelector('.fv-badge-words'));
      const input = rect(row.querySelector('input'));
      const outer = rect(document.querySelector(boxSel));
      const small = row.querySelector('small');
      return {
        apart: words.right <= input.left + 0.5,
        inside: input.right <= outer.right + 0.5 && words.left >= outer.left - 0.5,
        wraps: small.scrollWidth <= small.clientWidth + 1,
      };
    },
    [row, box],
  );
  expect(r).toEqual({ apart: true, inside: true, wraps: true });
}

test.describe('the desktop, 1366 wide', () => {
  test.use({ viewport: { width: 1366, height: 900 } });

  test('in a browser tab the account menu has no App Icon Count, and nothing is asked', async ({ page }) => {
    await page.addInitScript(installedApp, { standalone: false });
    await demoDesktop(page);
    await page.locator('.tb-user-btn').click();
    await expect(page.locator('.tb-user-dropdown')).toBeVisible();
    await expect(page.locator('.tb-badge-row')).toHaveCount(0);
    expect(await page.evaluate(() => window.__asked)).toBe(0);
  });

  for (const wide of [false, true]) {
    test(
      'installed: the switch asks, then To Grade over every class is on the icon' + (wide ? ' (wide font)' : ''),
      async ({ page }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.addInitScript(installedApp, { answer: 'granted' });
        await demoDesktop(page);
        if (wide) await page.addStyleTag({ content: WIDE_FONT });
        await page.locator('.tb-user-btn').click();
        const row = page.locator('.tb-badge-row');
        await expect(row).toBeVisible();
        await expect(row).toContainText('App Icon Count');
        await expect(row.locator('small')).toHaveText('Shows how much is waiting to grade on your home-screen icon.');
        const sw = row.getByRole('switch');
        await expect(sw).not.toBeChecked();
        await expect(page.locator('.tb-user-dropdown [data-app-badge-line]')).toHaveText(
          'Updates while FullVision is closed need a signed-in account.',
        );
        await rowFits(page, '.tb-badge-row', '.tb-user-dropdown');
        // Nothing asked until the tap.
        expect(await page.evaluate(() => window.__asked)).toBe(0);
        await sw.click();
        await expect(sw).toBeChecked();
        expect(await page.evaluate(() => window.__asked)).toBe(1);
        // The menu stays open on the switch.
        await expect(page.locator('.tb-user-dropdown')).toBeVisible();
        const want = await page.evaluate(toGradeEverywhere);
        expect(want).toBeGreaterThan(0);
        await expect.poll(() => lastOnIcon(page)).toBe(want);
        expect(errors).toEqual([]);
      },
    );
  }

  test('refused: the switch goes back off and says where notifications are turned on', async ({ page }) => {
    await page.addInitScript(installedApp, { answer: 'denied' });
    await demoDesktop(page);
    await page.locator('.tb-user-btn').click();
    const sw = page.locator('.tb-badge-row').getByRole('switch');
    await sw.click();
    await expect(sw).not.toBeChecked();
    await expect(page.locator('.tb-user-dropdown [data-app-badge-line]')).toHaveText(
      "Notifications are off for FullVision in your browser's settings.",
    );
    expect(await page.evaluate(() => window.__icon.filter(n => n !== 'clear'))).toEqual([]);
  });

  test('a grade given drops the number on the icon', async ({ page }) => {
    await page.addInitScript(installedApp, { answer: 'granted' });
    await demoDesktop(page);
    await page.locator('.tb-user-btn').click();
    await page.locator('.tb-badge-row').getByRole('switch').click();
    const before = await page.evaluate(toGradeEverywhere);
    await expect.poll(() => lastOnIcon(page)).toBe(before);
    // One waiting piece graded (as the grader does), then the teacher's next tap.
    await page.evaluate(() => {
      const cid = 'sci8';
      const sid = GraderWork.workCounts(cid, 'sci8a21').ids.tograde[0];
      const tag = getAssessments(cid).find(a => a.id === 'sci8a21').tagIds[0];
      Grader.setLevel(cid, sid, 'sci8a21', tag, 3, 0);
    });
    const after = await page.evaluate(toGradeEverywhere);
    expect(after).toBe(before - 1);
    // Counted once things settle after the tap: on a slow machine too (GitHub's runners).
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    await page.mouse.click(5, 300);
    await expect.poll(() => lastOnIcon(page), { timeout: 10000 }).toBe(after);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  });
});

test.describe('the phone, 375 wide', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test('in a browser tab Settings has no App Icon Count', async ({ page }) => {
    await page.addInitScript(installedApp, { standalone: false });
    await demoPhone(page);
    await page.locator('[data-action="m-settings"]').first().click();
    const sheet = page.locator('#m-sheet-container .m-sheet.m-sheet-visible');
    await expect(sheet).toContainText('Sign Out');
    await expect(sheet.locator('.m-badge-row')).toHaveCount(0);
  });

  for (const wide of [false, true]) {
    test(
      'installed: the switch in Settings asks, then puts To Grade on the icon' + (wide ? ' (wide font)' : ''),
      async ({ page }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.addInitScript(installedApp, { answer: 'granted' });
        await demoPhone(page);
        if (wide) await page.addStyleTag({ content: WIDE_FONT });
        await page.locator('[data-action="m-settings"]').first().click();
        const sheet = page.locator('#m-sheet-container .m-sheet.m-sheet-visible');
        const row = sheet.locator('.m-badge-row');
        await expect(row).toBeVisible();
        await expect(row).toContainText('App Icon Count');
        await rowFits(page, '#m-sheet-container .m-badge-row', '#m-sheet-container .m-set-list');
        const sw = row.getByRole('switch');
        await expect(sw).not.toBeChecked();
        await sw.tap();
        await expect(sw).toBeChecked();
        await expect(sheet).toBeVisible();
        const want = await page.evaluate(toGradeEverywhere);
        expect(want).toBeGreaterThan(0);
        await expect.poll(() => lastOnIcon(page)).toBe(want);
        // The phone's Grade tab says the open class's number; the icon says every class's.
        expect(errors).toEqual([]);
      },
    );
  }
});

/* Signed in (e2e/helpers.js mockAuth: the app's real write path to a fake
   server), with a stand-in push service: the switch subscribes with the
   server's key and saves the subscription; off unsubscribes and deletes it;
   sign-out does the same before the device is wiped. Every RPC and every
   unsubscribe is also told to the test through bindings, which outlive the
   page sign-out leaves. */
test.describe('the desktop, signed in: push', () => {
  test.use({ viewport: { width: 1366, height: 900 } });

  const SERVER_KEY = Array.from(
    Buffer.from('BBHgWzqUfZMoJMFL9lKg9bTVrspS8SncyWIodzJzBJvnknKnbVhJIuAea3t6HtX-W8Bwrd1aTGNBu2DzRoAEgOI', 'base64url'),
  );
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

  async function signedIn(page, app = {}) {
    const seen = { rpc: [], push: [] };
    await page.exposeFunction('__rpcSeen', (name, params) => seen.rpc.push({ name, params }));
    await page.exposeFunction('__pushSeen', what => seen.push.push(what));
    // Every RPC the fake server is asked for (mockAuth's window.__e2eRpcLog), told to the test as well.
    await page.addInitScript(() => {
      let log = [];
      Object.defineProperty(window, '__e2eRpcLog', {
        configurable: true,
        get: () => log,
        set: list => {
          log = list;
          const push = list.push.bind(list);
          list.push = entry => {
            if (window.__rpcSeen) window.__rpcSeen(entry.name, entry.params);
            return push(entry);
          };
        },
      });
    });
    await mockAuth(page);
    await seedCourse(page);
    await seedStudents(page);
    await seedAssessments(page);
    await page.addInitScript(installedApp, { answer: 'granted', push: true, ...app });
    await gotoApp(page, '/dashboard');
    return seen;
  }
  const pushRpcs = seen => seen.rpc.filter(c => /push_subscription$/.test(c.name));

  test("on subscribes with the server's key and saves it; off unsubscribes and deletes it", async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const seen = await signedIn(page);
    await page.locator('.tb-user-btn').click();
    const sw = page.locator('.tb-badge-row').getByRole('switch');
    // Signed in, the switch has no Demo Mode line.
    await expect(page.locator('.tb-user-dropdown [data-app-badge-line]')).toBeHidden();
    await sw.click();
    await expect(sw).toBeChecked();
    await expect.poll(() => pushRpcs(seen).length).toBe(1);
    const made = await page.evaluate(() => window.__push.made);
    expect(made).toEqual([{ userVisibleOnly: true, key: SERVER_KEY }]);
    const save = pushRpcs(seen)[0];
    expect(save.name).toBe('save_push_subscription');
    expect(save.params).toMatchObject({
      p_endpoint: 'https://fcm.googleapis.com/fcm/send/e2e-1',
      p_p256dh: 'P'.repeat(87),
      p_auth: 'A'.repeat(22),
    });
    expect(save.params.p_idempotency_key).toMatch(UUID);

    await sw.click();
    await expect(sw).not.toBeChecked();
    await expect.poll(() => pushRpcs(seen).length).toBe(2);
    const del = pushRpcs(seen)[1];
    expect(del.name).toBe('delete_push_subscription');
    expect(del.params).toMatchObject({ p_endpoint: 'https://fcm.googleapis.com/fcm/send/e2e-1' });
    expect(del.params.p_idempotency_key).toMatch(UUID);
    expect(seen.push).toEqual(['unsubscribe https://fcm.googleapis.com/fcm/send/e2e-1']);
    expect(errors).toEqual([]);
  });

  test('sign-out takes the device off push before it signs out', async ({ page }) => {
    const seen = await signedIn(page);
    await page.locator('.tb-user-btn').click();
    await page.locator('.tb-badge-row').getByRole('switch').click();
    await expect.poll(() => pushRpcs(seen).length).toBe(1);
    await page.locator('.tb-user-dropdown [data-action="signOut"]').click();
    await page.waitForURL(/login\.html/);
    expect(seen.push).toEqual(['unsubscribe https://fcm.googleapis.com/fcm/send/e2e-1']);
    expect(pushRpcs(seen).map(c => c.name)).toEqual(['save_push_subscription', 'delete_push_subscription']);
  });

  test('opened with the switch on and the permission given, a device with no subscription subscribes and saves it', async ({
    page,
  }) => {
    await page.addInitScript(() => localStorage.setItem('fv-app-badge', '1'));
    const seen = await signedIn(page, { permission: 'granted' });
    await expect.poll(() => pushRpcs(seen).map(c => c.name)).toEqual(['save_push_subscription']);
    expect(await page.evaluate(() => window.__asked)).toBe(0);
  });

  test('Demo Mode subscribes nothing', async ({ page }) => {
    await page.addInitScript(installedApp, { answer: 'granted', push: true });
    await demoDesktop(page);
    await page.locator('.tb-user-btn').click();
    await page.locator('.tb-badge-row').getByRole('switch').click();
    await expect.poll(() => lastOnIcon(page)).not.toBe(undefined);
    expect(await page.evaluate(() => window.__push.made)).toEqual([]);
  });
});
