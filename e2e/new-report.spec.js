// Report a Problem in the rebuilt app (features/report/, app/useReport.tsx). Each test names the lines of
// settings-parity.md (git tag before-lean) it holds. The server is the stand-in the other signed-in tests use.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth, seedCourse } from './helpers.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const box = page => page.getByRole('dialog', { name: 'Report a Problem' });
const typed = page => box(page).getByLabel('Describe the Problem');
const button = (page, name) => box(page).getByRole('button', { name, exact: true });
const account = page => page.getByRole('button', { name: 'Account menu' });
const sent = page =>
  page.evaluate(() => window.__e2eRpcLog.filter(({ name, ok }) => ok && name === 'submit_support_report'));

async function openFromMenu(page) {
  await account(page).click();
  await page.getByRole('menuitem', { name: 'Report a Problem' }).click();
  await expect(typed(page)).toBeFocused();
}

async function signedInAt(page, path) {
  await mockAuth(page);
  await seedCourse(page);
  await page.goto(NEW_APP + path);
}

test('says what goes with a report, waits for words, and sends that and no more (F1 F2 F3 F4)', async ({ page }) => {
  await signedInAt(page, '/gradebook');
  await openFromMenu(page);
  await expect(typed(page)).toHaveAccessibleDescription('Do not include student names.');
  const attached = box(page).getByText('Page: ');
  await expect(attached).toHaveText(/^Page: Gradebook · FullVision [\w-]{8} · (Chrome|Firefox|Safari) \d+ on \w+$/);
  const [, version, browser] = (await attached.innerText()).split(' · ');
  const send = button(page, 'Send');
  await expect(send).toBeDisabled();
  await typed(page).fill('  ');
  await expect(send).toBeDisabled();
  await typed(page).fill('Print Grades does nothing.');
  await send.click();
  await expect(box(page).getByRole('status')).toHaveText('The report has been sent.');
  const [{ params }, ...others] = await sent(page);
  expect(others).toEqual([]);
  expect(params).toEqual({
    p_page: 'Gradebook',
    p_message: 'Print Grades does nothing.',
    p_browser: browser,
    p_app_version: version.replace('FullVision ', ''),
    p_idempotency_key: expect.any(String),
  });
  await expect(button(page, 'Done')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(box(page)).toHaveCount(0);
  await expect(account(page)).toBeFocused();
});

test('with no internet it is kept here, and goes when there is some (F5)', async ({ page, context }) => {
  await signedInAt(page, '/settings');
  await openFromMenu(page);
  await expect(box(page)).toContainText('Page: Settings');
  await context.setOffline(true);
  await typed(page).fill('The Wi-Fi is down.');
  await button(page, 'Send').click();
  await expect(box(page).getByRole('status')).toHaveText(
    'The report is saved on this device and will be sent when the connection allows.',
  );
  expect(await sent(page)).toEqual([]);
  await button(page, 'Done').click();
  await expect(page.getByRole('button', { name: 'Offline — changes are saved on this device' })).toBeVisible();
  await context.setOffline(false);
  await expect
    .poll(async () => (await sent(page)).map(({ params }) => params.p_message))
    .toEqual(['The Wi-Fi is down.']);
});

test('a click beside it keeps what was typed, Tab stays in, and Escape closes only it (F1 F7)', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  const help = page.getByRole('complementary', { name: 'Help', exact: true });
  const opener = help.getByRole('button', { name: 'Report a Problem' });
  await opener.click();
  await expect(typed(page)).toBeFocused();
  await page.mouse.click(20, 700);
  await expect(box(page)).toHaveCount(0);

  // By key: in Safari a click gives no button the keyboard, so there is none to give back.
  await opener.press('Enter');
  await typed(page).fill('Half a thought');
  await page.mouse.click(20, 700);
  await expect(typed(page)).toHaveValue('Half a thought');
  // A new release waits for words that are typed (shared/auto-update.ts).
  const held = () => page.evaluate(() => [...window._autoUpdate.held]);
  expect(await held()).toEqual(['report']);
  for (let presses = 0; presses < 6; presses += 1) {
    await page.keyboard.press('Tab');
    expect(await box(page).evaluate(each => each.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(box(page)).toHaveCount(0);
  await expect(help).toBeVisible();
  await expect(opener).toBeFocused();
  expect(await held()).toEqual([]);
});

for (const colorScheme of ['light', 'dark'])
  test(`Demo Mode copies the text instead, and it passes the accessibility check, ${colorScheme} (F6)`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.addInitScript(() => {
      navigator.clipboard.writeText = async text => void (window.__copied = text);
    });
    await openDemo(page);
    await openFromMenu(page);
    await expect(box(page)).toContainText('Reports are sent from a signed-in account.');
    await expect(button(page, 'Send')).toHaveCount(0);
    await typed(page).fill('Something broke.');
    // axe doesn't read what is typed.
    const colour = part => part.evaluate(each => getComputedStyle(each).color);
    expect(await colour(typed(page))).toBe(await colour(box(page).getByRole('heading')));
    await button(page, 'Copy Text').click();
    await expect(button(page, 'Copied')).toBeVisible();
    expect(await page.evaluate(() => window.__copied)).toMatch(/^Something broke\.\n\nPage: Dashboard · FullVision /);
    await page.evaluate(() => Promise.allSettled(document.getAnimations().map(each => each.finished)));
    const { violations } = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    expect(violations).toEqual([]);
  });
