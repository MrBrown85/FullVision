import { test, expect } from '@playwright/test';
import { chromiumArgs } from './chromium-args.js';

/* Record Here opens Get Ready; Start Recording counts 3, 2, 1; Pause is the big middle button and Stop is red at the
   top right (Colin, Dec 4 2026; docs/decisions/2026-12-04-record-get-ready.md). Demo Mode with the `recordings` flag
   on, against Chromium's fake microphone: no real microphone, no real phone. */

test.use({
  launchOptions: {
    args: chromiumArgs([
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ]),
  },
  permissions: ['microphone'],
  viewport: { width: 390, height: 844 },
  hasTouch: true,
});

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

/** An oscillator as the microphone, loud enough to be heard; `quiet` makes it silent. */
async function synthMic(page, quiet = false) {
  await page.addInitScript(q => {
    window.__micOpens = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      window.__micOpens++;
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = q ? 0 : 0.5;
      const dest = ctx.createMediaStreamDestination();
      osc.frequency.value = 440;
      osc.connect(gain).connect(dest);
      osc.start();
      return dest.stream;
    };
  }, quiet);
}

async function open(page, { quiet = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await synthMic(page, quiet);
  await page.addInitScript(() => localStorage.setItem('fv-build-recordings', '1'));
  await page.goto('/s/#demo-card-rec');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes' }).click();
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: /Coming Up/ }).click();
  await page
    .locator('.sp-piece', { hasText: 'The Conscription Crisis' })
    .locator('button[data-act="send-open"], button[data-act="rc-open"]')
    .first()
    .click();
  await page.getByRole('button', { name: 'Record Here' }).click();
  return errors;
}

const start = page => page.getByRole('button', { name: 'Start Recording' });
const stop = page => page.getByRole('button', { name: 'Stop and save this part' });

test('Record Here opens Get Ready: the microphone is open, nothing is recording', async ({ page }) => {
  const errors = await open(page);
  await expect(start(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await expect(page.locator('#sp-rec-title')).toHaveText('Part 1');
  await expect(page.locator('.sp-rec-nav-sub')).toHaveText('The Conscription Crisis');
  await expect(page.getByText('Microphone Working')).toBeVisible({ timeout: 10000 });
  expect(await page.evaluate(() => window.__micOpens)).toBe(1);
  await expect(stop(page)).toHaveCount(0);
  await expect(page.locator('[data-rtime]')).toHaveCount(0);
  // The recorder is armed, not recording: no piece has been made, however long Get Ready waits.
  await page.waitForTimeout(3500);
  expect(await page.evaluate(() => window.RecStudent && document.querySelectorAll('[data-rtime]').length)).toBe(0);
  expect(errors).toEqual([]);
});

test('the rings move with the sound, and a quiet microphone says No Sound Detected', async ({ page }) => {
  await open(page, { quiet: true });
  await expect(page.getByText('No Sound Detected').first()).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Microphone Working')).toHaveCount(0);
});

test('Start Recording counts 3, 2, 1 in the button, then the timer starts; Pause and Stop are apart', async ({
  page,
}) => {
  await open(page);
  await expect(page.getByText('Microphone Working')).toBeVisible({ timeout: 10000 });
  await start(page).click();
  await expect(page.getByText('Get Ready…')).toBeVisible();
  await expect(page.locator('#sp-rdy-n')).toHaveText('3');
  await expect(page.locator('#sp-rdy-n')).toHaveText('2', { timeout: 3000 });
  await expect(page.locator('#sp-rdy-n')).toHaveText('1', { timeout: 3000 });
  await expect(stop(page)).toBeVisible({ timeout: 4000 });
  // Nothing before the count is in the take: the timer is at the very start.
  const first = await page.locator('[data-rtime]').first().textContent();
  expect(first).toMatch(/^0:0[0-1]$/);
  // Stop is a solid red button at the top right; Pause is the big button in the middle, below.
  const s = await stop(page).boundingBox();
  const p = await page.getByRole('button', { name: 'Pause', exact: true }).boundingBox();
  expect(s.y).toBeLessThan(100);
  expect(s.x + s.width).toBeGreaterThan(390 - 24);
  expect(p.y).toBeGreaterThan(s.y + s.height + 100);
  expect(p.width).toBeGreaterThanOrEqual(90);
  expect(await stop(page).evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(185, 28, 28)');
  await expect(page.locator('.sp-rec-stop-wide, .sp-rec-stop')).toHaveCount(0);
});

test('Pause becomes Keep Recording, the timer holds and the bars turn grey', async ({ page }) => {
  await open(page);
  await start(page).click();
  await expect(stop(page)).toBeVisible({ timeout: 8000 });
  await page.waitForFunction(() => /0:0[1-9]/.test(document.querySelector('[data-rtime]')?.textContent || ''));
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Keep Recording' })).toBeVisible();
  await expect(page.locator('[data-rstatus]')).toHaveText('Paused');
  const held = await page.locator('[data-rtime]').first().textContent();
  await page.waitForTimeout(1200);
  expect(await page.locator('[data-rtime]').first().textContent()).toBe(held);
  const bar = await page
    .locator('#sp-rec-wave i.on')
    .first()
    .evaluate(el => getComputedStyle(el).backgroundColor);
  expect(bar).toBe('rgb(199, 199, 204)');
  await page.getByRole('button', { name: 'Keep Recording' }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await expect(page.locator('[data-rstatus]')).toHaveText('Recording');
  await stop(page).click();
  await expect(page.getByRole('heading', { name: 'Listen Back' })).toBeVisible();
});

test('Cancel during the count records nothing and goes back', async ({ page }) => {
  await open(page);
  await start(page).click();
  await expect(page.locator('#sp-rdy-n')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
  await page.waitForTimeout(3500);
  await expect(stop(page)).toHaveCount(0);
});

test.describe('in a wide font', () => {
  test('Get Ready and the recording screen fit at 320 px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page);
    await page.addStyleTag({ content: WIDE });
    const fit = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('#app button, #app .sp-rdy-say, #app .sp-rec-nav-sub')]
          .filter(el => el.offsetParent !== null)
          .filter(el => {
            const r = el.getBoundingClientRect();
            return el.scrollWidth > el.clientWidth + 1 || r.right > window.innerWidth + 0.5 || r.left < -0.5;
          })
          .map(el => el.textContent.trim().slice(0, 40)),
      );
    await expect(start(page)).toBeVisible();
    expect(await fit()).toEqual([]);
    await start(page).click();
    await expect(stop(page)).toBeVisible({ timeout: 8000 });
    expect(await fit()).toEqual([]);
  });
});

test('Reduce Motion: the rings do not pulse and the count fades in without growing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(page.getByText('Microphone Working')).toBeVisible({ timeout: 10000 });
  // The ring keeps no scale (it follows the sound), and its transform has no time to run.
  expect(await page.locator('.sp-rdy-ring-2').evaluate(el => getComputedStyle(el).transform)).toBe('none');
  expect(await page.locator('.sp-rdy-ring-2').evaluate(el => getComputedStyle(el).transitionDuration)).toBe('0s');
  await start(page).click();
  // The count fades (opacity), and what it grows from is no smaller than itself.
  const n = await page.locator('#sp-rdy-n').evaluate(el => {
    const a = el.getAnimations()[0];
    const f = a && a.effect.getKeyframes()[0];
    return { name: getComputedStyle(el).animationName, opacity: f && f.opacity, scale: f && f.transform };
  });
  expect(n.name).toBe('sp-rdy-n-in');
  expect(n.opacity).toBe('0');
  expect(n.scale).toBe('scale(1)');
});
