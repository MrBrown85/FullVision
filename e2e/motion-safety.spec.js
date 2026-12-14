/**
 * Decoration must never hide a working screen (shared/motion-safety.js,
 * docs/design.md "Motion"). With the page's animation clock stalled (CDP
 * Animation.setPlaybackRate 0, as an embedded browser view was seen to do), a
 * dialog, menu, confirm, toast and sheet that enter by an animation or a
 * transition from opacity 0 or off screen must still be in place and usable
 * once the net's own timers for them have run. With the clock running, the
 * animations end by themselves and the net finishes none of them.
 * Demo Mode: desktop 1440 x 900, the phone app and the student page at 390 x 844.
 */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';
import { appBooted } from './app-booted.js';

// The net's timers as shared/motion-safety.js sets them (`var NAME = 80;`), so the bound below follows the code.
const netTimer = name =>
  Number(new RegExp('var ' + name + ' = (\\d+);').exec(readFileSync('shared/motion-safety.js', 'utf8'))[1]);
const NET = { scan: netTimer('SCAN_MS'), margin: netTimer('MARGIN'), confirm: netTimer('CONFIRM') };

// In place: drawn, fully opaque all the way up, on screen, and nothing still moving it
// (a stalled animation holds its first frame, so any left on it or above it is a fail).
async function inPlace(page, selector) {
  return page.evaluate(sel => {
    const el = document.querySelector(sel);
    if (!el) return false;
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      if (getComputedStyle(n).opacity !== '1') return false;
      if (n.getAnimations().some(a => isFinite(a.effect.getComputedTiming().endTime))) return false;
    }
    const r = el.getBoundingClientRect();
    return (
      r.width > 0 &&
      r.height > 0 &&
      r.top >= -1 &&
      r.bottom <= innerHeight + 1 &&
      r.left >= -1 &&
      r.right <= innerWidth + 1
    );
  }, selector);
}

async function stall(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  return cdp;
}

// After the action, every finite animation and transition the page started ends by itself
// (its own finished promise resolves), and the net finished none.
async function endedByThemselves(page) {
  const ended = await page.evaluate(async () => {
    const all = document.getAnimations().filter(a => isFinite(a.effect.getComputedTiming().endTime));
    const ok = await Promise.race([
      Promise.allSettled(all.map(a => a.finished)).then(() => true),
      new Promise(r => setTimeout(() => r(false), 1500)),
    ]);
    return { ok, n: all.length };
  });
  expect(ended.ok).toBe(true);
  return ended.n;
}

/* With the clock stalled, the net ends each animation a fixed chain of its own timers after the animation starts:
   its scan, the animation's length plus its margin, and its confirming look. Measured in the page: from the first
   sight of every finite animation on the element or above it, the same chain of timers runs on the page's own
   thread, so a slow runner delays it exactly as it delays the net's; when the last chain ends, the element must
   be in place. It replaced a bound read in the test runner around Playwright's round trips, the click and the
   route included (issue #2194: 1442 and 1488 ms against 1400 on a runner, run 46791809126). On the Mac the Edit
   Student dialog is in place 445 to 491 ms after it is added, 1.02 to 1.08 s with the page held 600 ms. */
async function watchNets(page, selector) {
  await page.evaluate(
    ({ sel, NET }) => {
      const net = (window.__net = { chains: 0, done: 0, ok: null });
      const seen = new WeakSet();
      const placed = () => {
        const el = document.querySelector(sel);
        if (!el) return false;
        for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
          if (getComputedStyle(n).opacity !== '1') return false;
          if (n.getAnimations().some(a => isFinite(a.effect.getComputedTiming().endTime))) return false;
        }
        return true;
      };
      const after = (ms, then) => setTimeout(then, ms);
      const look = () => {
        const el = document.querySelector(sel);
        for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
          for (const a of n.getAnimations()) {
            const end = a.effect.getComputedTiming().endTime;
            if (seen.has(a) || !isFinite(end)) continue;
            seen.add(a);
            net.chains++;
            after(NET.scan, () =>
              after(end + NET.margin, () =>
                after(NET.confirm, () => {
                  net.done++;
                  if (net.done === net.chains) net.ok = placed();
                }),
              ),
            );
          }
        }
        if (net.ok === null) setTimeout(look, 5);
      };
      look();
    },
    { sel: selector, NET },
  );
}

const surfaces = {
  desktop: {
    use: { viewport: { width: 1440, height: 900 } },
    async start(page) {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.goto('/login.html?demo=1');
      await page.waitForURL(/\/dashboard/, { timeout: 15000 });
      await appBooted(page);
      await page.waitForFunction(() => getAssessments('sci8').length > 0);
      await page.evaluate(() => window.Router.navigate('/assignments?course=sci8'));
      await page.waitForSelector('button:has-text("New Assessment")');
    },
    cases: {
      'a dialog (New Assessment)': {
        open: page =>
          page
            .getByRole('button', { name: /^(\+ )?New Assessment$/ })
            .first()
            .click(),
        shown: '#af-title',
        usable: async page => {
          await page.fill('#af-title', 'Lab Quiz');
          await expect(page.locator('#af-title')).toHaveValue('Lab Quiz');
        },
      },
      'a dialog (Edit Student)': {
        animates: true,
        async open(page) {
          await page.evaluate(() => window.Router.navigate('/student?id=st1&course=sci8'));
          await page.locator('[data-action="openEditStudent"]').click();
        },
        shown: '.es-modal',
        usable: async page => {
          await page.locator('.es-modal input').first().focus();
          await expect(page.locator('.es-modal input').first()).toBeFocused();
        },
      },
      'a menu (Account)': {
        animates: true,
        open: page => page.locator('.tb-user-btn').click(),
        shown: '.tb-user-dropdown',
        usable: async page => {
          await expect(page.locator('.tb-user-dropdown')).toBeVisible();
          await expect(page.locator('.tb-user-dropdown button:visible').first()).toBeVisible();
        },
      },
      'a confirm': {
        animates: true,
        open: page =>
          page.evaluate(() => showConfirm('Delete It?', 'This cannot be undone.', 'Delete', 'danger', () => {})),
        shown: '.confirm-card',
        usable: async page => {
          await page.locator('.confirm-card button', { hasText: 'Cancel' }).click();
          await expect(page.locator('.confirm-card')).toHaveCount(0);
        },
      },
      'a toast (Undo bar)': {
        animates: true,
        open: page =>
          page.evaluate(() =>
            showUndoToast(
              'Moved a thing.',
              () => {},
              () => {},
            ),
          ),
        shown: '#undo-toast',
        usable: async page => {
          await expect(page.locator('#undo-toast .undo-toast-btn')).toBeVisible();
        },
      },
    },
  },
  phone: {
    use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    async start(page) {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.goto('/login.html');
      await page.locator('#demo-mode-btn').click();
      await page.waitForURL(/teacher-mobile\//);
      await expect(page.locator('#m-tab-bar')).toBeVisible();
    },
    cases: {
      'a bottom sheet (Settings)': {
        animates: true,
        open: page => page.locator('[data-action="m-settings"]').first().click(),
        shown: '#m-sheet-container .m-sheet',
        usable: async page => {
          await expect(page.locator('#m-sheet-container .m-sheet button').first()).toBeVisible();
          await page.locator('#m-sheet-backdrop').click({ position: { x: 195, y: 30 } });
          await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0, { timeout: 2000 });
        },
      },
    },
  },
  student: {
    use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    async start(page) {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.goto('/s/#demo-card-send');
      await page.getByRole('button', { name: 'Continue' }).click();
      await page.getByLabel('Student Number').fill('1234567');
      await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
      await expect(page.locator('.sp-head [data-act="settings-open"]')).toBeVisible();
    },
    cases: {
      'a sheet (Settings)': {
        animates: true,
        open: page => page.locator('.sp-head [data-act="settings-open"]').click(),
        shown: '.sp-set',
        usable: async page => {
          await expect(page.locator('.sp-set [data-act="logout-ask"]')).toBeVisible();
        },
      },
    },
  },
};

for (const [name, surface] of Object.entries(surfaces)) {
  test.describe(name, () => {
    test.use(surface.use);
    for (const [label, c] of Object.entries(surface.cases)) {
      test(`clock stalled: ${label} is in place and usable`, async ({ page }) => {
        await surface.start(page);
        await stall(page);
        if (c.animates) await watchNets(page, c.shown);
        await c.open(page);
        if (c.animates) {
          // In place when the net's own timers for every animation on it have run.
          await expect.poll(() => page.evaluate(() => window.__net.ok)).not.toBeNull();
          expect(await page.evaluate(() => window.__net.ok)).toBe(true);
        }
        await expect.poll(() => inPlace(page, c.shown)).toBe(true);
        await c.usable(page);
        if (c.animates) expect(await page.evaluate(() => window.MotionSafety.finished)).toBeGreaterThan(0);
      });

      for (const rate of [1, 4]) {
        test(`clock running, CPU ${rate}x: ${label} ends by itself and the net finishes nothing`, async ({ page }) => {
          await surface.start(page);
          await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate });
          const before = await page.evaluate(() => window.MotionSafety.finished);
          await c.open(page);
          await endedByThemselves(page);
          await expect.poll(() => inPlace(page, c.shown), { timeout: 2000 }).toBe(true);
          await c.usable(page);
          // Wait past the net's own timers: nothing was cut short.
          await page.waitForTimeout(600);
          expect(await page.evaluate(() => window.MotionSafety.finished)).toBe(before);
        });
      }
    }
  });
}

/* Reduce Motion fades what would slide (docs/design.md "Motion"), and a fade from opacity 0 can hide a screen as a
   slide can, so the net watches it like any other animation: it counts the toast's fade and finishes none while the
   clock runs, and with the clock stalled the toast is in place all the same. */
for (const stalled of [false, true]) {
  test(`with Reduce Motion the net still watches the fade (clock ${stalled ? 'stalled' : 'running'})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/login.html?demo=1');
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await appBooted(page);
    if (stalled) await stall(page);
    await page.evaluate(() =>
      showUndoToast(
        'Moved a thing.',
        () => {},
        () => {},
        60000,
      ),
    );
    await expect(page.locator('#undo-toast')).toBeVisible();
    await page.waitForTimeout(1500);
    const [watched, finished] = await page.evaluate(() => [window.MotionSafety.watched, window.MotionSafety.finished]);
    expect(watched).toBeGreaterThan(0);
    if (stalled) {
      expect(finished).toBeGreaterThan(0);
      expect(await inPlace(page, '#undo-toast')).toBe(true);
    } else expect(finished).toBe(0);
  });
}

test('with Reduce Motion the net watches nothing it need not', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  /* The toast is raised for the net to watch, not for its own timer: a GitHub runner's page stayed busy over 6 s
     with Demo Mode's first load after this (main run 46776628712: the next evaluate took 6.45 s), and the toast's
     5 s ran out before it was ever looked at, so it was gone (#undo-toast not found). It stays up a minute here. */
  await page.evaluate(() =>
    showUndoToast(
      'Moved a thing.',
      () => {},
      () => {},
      60000,
    ),
  );
  await expect(page.locator('#undo-toast')).toBeVisible();
  await page.waitForTimeout(500);
  // The toast's fade is watched; nothing was cut short.
  expect(await page.evaluate(() => window.MotionSafety.finished)).toBe(0);
});
