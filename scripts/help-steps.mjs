/**
 * Plays a Help page's steps in the app, for scripts/help-walk.mjs and scripts/help-look.mjs.
 *
 * Steps, one per line (selectors are Playwright selectors; the first match on screen is used):
 *   click <selector>
 *   fill <selector> | <text>
 *   select <selector> | <option label>
 *   upload <selector> | <file in the repo>
 *   hover <selector>
 *   press <key>
 *   scroll <selector>          puts it in the middle of the window
 *   wait <ms>
 *   point <selector>           touches nothing: the step only reads the screen
 */
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VERBS = ['click', 'fill', 'select', 'upload', 'hover', 'press', 'scroll', 'wait', 'point'];
const TIMEOUT = 6000;

export const isStep = raw => VERBS.includes(String(raw).split(' ')[0]);

/** @param {string} raw */
export function parseStep(raw) {
  const [, verb, rest] = String(raw).match(/^(\w+)\s*(.*)$/) || [];
  if (!VERBS.includes(verb)) throw new Error('Step not understood: ' + raw);
  const i = rest.indexOf(' | ');
  const sel = i < 0 ? rest : rest.slice(0, i);
  return { raw, verb, sel, arg: i < 0 ? '' : rest.slice(i + 3), targets: !['press', 'wait'].includes(verb) };
}

/** Which of an entry's steps its picture is taken before: the last that presses or fills something, so a key press, a
    wait or a scroll after it doesn't take the picture once the thing is gone. With none, the last that is no wait or scroll. */
export const lastAction = steps => {
  const pressed = steps.findLastIndex(({ verb, targets }) => targets && verb !== 'scroll' && verb !== 'hover');
  return Math.max(pressed >= 0 ? pressed : steps.findLastIndex(({ verb }) => verb !== 'wait' && verb !== 'scroll'), 0);
};

export const allOnScreen = (page, sel) => page.locator(sel).filter({ visible: true });
export const onScreen = (page, sel) => allOnScreen(page, sel).first();

/** An upload's own input is often hidden behind its button. */
export const targetOf = (page, step) =>
  step.verb === 'upload' ? page.locator(step.sel).first() : onScreen(page, step.sel);

/** How many things a selector could mean. One on its way out may still be there, so more than one is counted again. */
export async function countOf(page, sel, isUpload = false) {
  const count = () => (isUpload ? page.locator(sel) : allOnScreen(page, sel)).count();
  if ((await count()) < 2) return 1;
  await page.waitForTimeout(600);
  return count();
}

export async function playStep(page, step) {
  const el = targetOf(page, step);
  const timeout = TIMEOUT;
  if (step.verb === 'click') await el.click({ timeout });
  if (step.verb === 'fill') await el.fill(step.arg, { timeout });
  if (step.verb === 'select') await el.selectOption({ label: step.arg }, { timeout });
  if (step.verb === 'upload') await el.setInputFiles(join(ROOT, step.arg), { timeout });
  if (step.verb === 'hover') await el.hover({ timeout });
  if (step.verb === 'press') await page.keyboard.press(step.sel);
  if (step.verb === 'scroll')
    await el.evaluate(e => e.scrollIntoView({ block: 'center', inline: 'center' }), null, { timeout });
  if (step.verb === 'wait') await page.waitForTimeout(Number(step.sel));
  if (step.verb === 'point') await el.waitFor({ timeout });
}

/**
 * A new Demo Mode, at the page the steps start on.
 * @param {import('@playwright/test').Browser} browser
 * @param {string} base
 * @param {{ window?: string, open?: string, demo?: string }} start as an article's front matter gives them
 */
export async function openDemo(browser, base, { window, open, demo }, scale = 1) {
  const [width, height] = (window || '1440x900').split('x').map(Number);
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    timezoneId: 'America/Vancouver',
  });
  const page = await context.newPage();
  page.on('dialog', d => d.accept());
  if (open) await page.goto(base + open);
  else {
    await page.goto(base + '/login.html?demo=1');
    // The phone app's first page has cards, not the roster.
    await page
      .getByRole('complementary', { name: 'Student roster' })
      .getByRole('listitem')
      .or(page.getByRole('group', { name: /^Student cards/ }))
      .first()
      .waitFor();
    if (demo && new URL(page.url()).pathname !== demo) await page.goto(base + demo);
  }
  await page.waitForTimeout(1200);
  return { context, page };
}
