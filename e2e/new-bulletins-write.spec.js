// Writing on the rebuilt Bulletins page (features/bulletins/): the box, its files, a bulletin's menu, and who has seen it.
// Each test names the lines of observations-bulletins-parity.md (git tag before-lean) it holds.
import AxeBuilder from '@axe-core/playwright';
import { expect } from '@playwright/test';
import { mockAuth, TEST_COURSE, TEST_STUDENTS } from './helpers.js';
import { test } from './new-app-files.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const cards = page => page.getByRole('article');
const card = (page, words) => cards(page).filter({ hasText: words });
const button = (within, name) => within.getByRole('button', { name, exact: true });
const bar = page => page.getByRole('button', { name: /^Write to/ });
const form = page => page.getByRole('form');
const words = page => form(page).getByRole('textbox', { name: 'Words', exact: true });
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
async function choose(page, name, action) {
  await card(page, name).getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: action, exact: true }).click();
}

test.describe('in Demo Mode', () => {
  test.beforeEach(async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Bulletins').click();
    await expect(cards(page).first()).toBeVisible();
  });

  test('a reminder is written, and posted pinned (P1 P2 P3 P5 P6 Q1 Q4 R1 S1)', async ({ page }) => {
    await bar(page).click();
    await expect(words(page)).toBeFocused();
    await expect(button(form(page), 'Post')).toBeDisabled();
    await page.keyboard.type('Forms are due');
    await button(form(page), 'Reminder').click();
    await form(page).getByLabel('Linked To').selectOption({ label: 'Cell Microscope Lab' });
    await form(page).getByRole('switch', { name: 'Let Students React' }).check({ force: true });
    await expect(form(page)).toContainText('❤️ 👍 👎 😂 ‼️ ❓');
    await button(form(page), 'Add a Link').click();
    await expect(form(page).getByLabel('Link Address')).toBeFocused();
    await page.keyboard.type('example.com');
    await expect(form(page)).toContainText('A link must start with http:// or https://.');
    await expect(button(form(page), 'Post')).toBeDisabled();
    await form(page).getByLabel('Link Address').fill('https://www.example.com/form');
    await button(form(page), 'Post').click();
    await expect(form(page)).toHaveCount(0);
    await expect(bar(page)).toBeFocused();
    const made = card(page, 'Forms are due');
    await expect(made).toHaveAccessibleName(/^Reminder, /);
    await expect(made).toContainText('example.com');
    await expect(made).toContainText('Linked to Cell Microscope Lab');
    await expect(page.locator('section', { has: page.getByRole('heading', { name: 'Pinned' }) })).toContainText(
      'Forms are due',
    );
  });

  test('what is half written waits through other pages and a reload, and Cancel can be undone (P7 P8)', async ({
    page,
  }) => {
    await bar(page).click();
    await page.keyboard.type('Half a thought');
    await tab(page, 'Observations').click();
    await tab(page, 'Bulletins').click();
    await expect(words(page)).toHaveValue('Half a thought');
    await page.reload();
    await expect(words(page)).toHaveValue('Half a thought');
    await button(form(page), 'Cancel').click();
    await expect(bar(page)).toBeFocused();
    await button(page, 'Undo').click();
    await expect(words(page)).toHaveValue('Half a thought');
    await button(form(page), 'Cancel').click();
    await page.reload();
    await expect(bar(page)).toBeVisible();
  });

  test('a photo becomes a chip and is posted; one that can’t be used is refused, and the others stay (Q8 Q9 Q11 Q12 Q13)', async ({
    page,
  }) => {
    const chooser = page.waitForEvent('filechooser');
    await button(page, 'Add a File').click();
    await (
      await chooser
    ).setFiles([
      { name: 'Field_trip form.png', mimeType: 'image/png', buffer: PNG },
      {
        name: 'Notes.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        buffer: PNG,
      },
    ]);
    await expect(form(page)).toContainText('Save it as a PDF first.');
    await expect(form(page).getByRole('listitem')).toHaveText(['Field trip form1 PageRemove']);
    await expect(form(page)).toContainText('Check the photo for students’ faces before you post.');
    await button(form(page), 'Post').click();
    const made = card(page, 'Field trip form');
    await expect(made).toHaveAccessibleName(/^Photo, /);
    await expect(made.getByRole('img', { name: 'Page 1 of Field trip form' })).toBeVisible();

    // Taken off in an edit it goes only at Save, and it is the last thing in it.
    await choose(page, 'Field trip form', 'Edit');
    await button(form(page), 'Remove Field trip form').click();
    await expect(form(page)).toContainText('Write something, add a link or add a file.');
    await expect(button(form(page), 'Save')).toBeDisabled();
    await button(form(page), 'Cancel').click();
    await expect(made).toBeVisible();
  });

  test('Edit fills the box, sets a half-written one aside, and saves (V1 V2 V3 U3)', async ({ page }) => {
    await bar(page).click();
    await page.keyboard.type('Half a thought');
    await choose(page, 'Lab safety form', 'Edit');
    await expect(words(page)).toBeFocused();
    await expect(words(page)).toHaveValue(/Lab safety form/);
    await words(page).fill('Forms are in');
    await button(form(page), 'Announcement').click();
    await expect(form(page).getByLabel('Linked To')).toHaveCount(0);
    await button(form(page), 'Save').click();
    await expect(card(page, 'Forms are in')).toHaveAccessibleName(/^Announcement, /);
    await expect(page.getByRole('heading', { name: 'Pinned' })).toHaveCount(0);
    await expect(words(page)).toHaveValue('Half a thought');

    await choose(page, 'Forms are in', 'Pin');
    await expect(page.getByRole('heading', { name: 'Pinned' })).toBeVisible();
    await choose(page, 'Forms are in', 'Unpin');
    await expect(page.getByRole('heading', { name: 'Pinned' })).toHaveCount(0);
  });

  test('Delete asks, and Keep It goes back to ⋯ (U1 U2 U6 U7 U8)', async ({ page }) => {
    await choose(page, 'Read the Cell Theory', 'Delete');
    const asks = page.getByRole('alertdialog');
    await expect(asks).toContainText('who has seen it is deleted too. Its file is deleted and can’t come back.');
    await button(asks, 'Keep It').click();
    await expect(card(page, 'Read the Cell Theory').getByRole('button', { name: 'More' })).toBeFocused();
    await choose(page, 'Read the Cell Theory', 'Delete');
    await button(asks, 'Delete').click();
    await expect(cards(page)).toHaveCount(2);
    await expect(bar(page)).toBeFocused();
  });

  test('who has seen it, and Remind for the names picked (W1 W2 W3 W4 W5 W6 W7)', async ({ page }) => {
    const it = card(page, 'Lab safety form');
    const seen = it.getByRole('button', { name: /^Seen by/ });
    await seen.click();
    await expect(seen).toHaveAttribute('aria-expanded', 'true');
    await expect(it).toContainText('25 of 27 have seen it');
    const groups = it.getByRole('heading', { level: 4 });
    await expect(groups.first()).toHaveText('Not Seen Yet 2');
    await expect(groups.nth(1)).toHaveText('Seen 25');
    await it.locator('[aria-pressed]').first().click();
    await button(it, 'Remind 1 Student').click();
    await expect(it).toContainText('Back at the top of their student page.');
    await expect(button(it, 'Remind All 2')).toBeEnabled();
    await seen.click();
    await expect(groups).toHaveCount(0);

    const reading = card(page, 'Read the Cell Theory');
    await reading.getByRole('button', { name: /^Seen by/ }).click();
    await expect(reading.getByRole('heading', { name: 'Thumbs Up' })).toContainText('14');
  });

  test('links from the Dashboard open the box, a bulletin, or who has seen it, once (M3 M4 M5 M6)', async ({
    page,
  }) => {
    await page.goto(NEW_APP + '/bulletins?course=sci8&write=1');
    await expect(words(page)).toBeFocused();
    await expect(page).toHaveURL(NEW_APP + '/bulletins');
    await button(form(page), 'Cancel').click();
    const id = await card(page, 'Read the Cell Theory').getAttribute('id');
    await page.goto(`${NEW_APP}/bulletins?course=sci8&open=${id}`);
    await expect(card(page, 'Read the Cell Theory')).toBeFocused();
    await expect(card(page, 'Read the Cell Theory')).toHaveAttribute('data-arrived', 'true');
    await page.goto(`${NEW_APP}/bulletins?seen=${id}`);
    const seen = card(page, 'Read the Cell Theory').getByRole('button', { name: /^Seen by/ });
    await expect(seen).toBeFocused();
    await expect(seen).toHaveAttribute('aria-expanded', 'true');
  });

  test('the open box and list pass the accessibility check, but for the colours that wait on the owner', async ({
    page,
  }) => {
    await card(page, 'Read the Cell Theory')
      .getByRole('button', { name: /^Seen by/ })
      .click();
    await choose(page, 'Lab safety form', 'Edit');
    await expect(form(page)).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .disableRules('color-contrast')
      .analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
  });

  test('the class list has its grades, and a click opens the student (M2)', async ({ page }) => {
    const roster = page.getByRole('complementary', { name: 'Student roster' });
    const here = await roster.getByRole('listitem').allInnerTexts();
    expect(here[0]).toMatch(/Cece Adeyemi\s+[A-Z]{3}/);
    await tab(page, 'Dashboard').click();
    await expect(page).toHaveURL(/dashboard/);
    expect(await roster.getByRole('listitem').allInnerTexts()).toEqual(here);
    await tab(page, 'Bulletins').click();
    await roster.getByRole('link', { name: /Hannah Berg/ }).click();
    await expect(page).toHaveURL(/\/student\?.*id=/);
    await expect(page.getByRole('heading', { name: /Hannah Berg/ }).first()).toBeVisible();
  });

  test('View as Student opens as the one selected in the list, or else the first, and shows nobody else (N4 N5 W8)', async ({
    page,
  }) => {
    const roster = page.getByRole('complementary', { name: 'Student roster' });
    const view = button(page, 'View as Student');
    const preview = page.getByRole('dialog', { name: /Previewing as/ });
    await expect(roster.locator('[aria-current]')).toHaveCount(0);
    await view.click();
    await expect(preview).toHaveAccessibleName(/Cece/);
    await expect(preview).toContainText('Read the Cell Theory'); // at Bulletins
    const says = await preview.innerHTML();
    expect(says).not.toMatch(/Seen by|Not Seen|Darius|Caleb/);
    await page.keyboard.press('Escape');
    await expect(view).toBeFocused();

    await roster.getByRole('link', { name: /Hannah Berg/ }).click();
    await expect(page).toHaveURL(/\/student/);
    await tab(page, 'Bulletins').click();
    await expect(roster.locator('[aria-current]')).toHaveText([/Hannah Berg/]);
    await view.click();
    await expect(preview).toHaveAccessibleName(/Hannah/);
  });

  test('an edit keeps who has seen it and their reactions (V8)', async ({ page }) => {
    const kept = () =>
      page.evaluate(() => {
        const { seen, reactions, bulletins } = JSON.parse(localStorage.getItem('gb-bulletins-sci8'));
        return { seen, reactions, words: bulletins.map(({ body }) => body).join() };
      });
    const { words: before, ...was } = await kept();
    expect(Object.values(was.seen).flat().length).toBeGreaterThan(0);
    await choose(page, 'Read the Cell Theory', 'Edit');
    await words(page).fill('Read it twice');
    await button(form(page), 'Save').click();
    await expect(card(page, 'Read it twice')).toContainText('❤️ 2 · 👍 14');
    const { words: after, ...now } = await kept();
    expect(after).not.toBe(before);
    expect(now).toEqual(was);
  });
});

test.describe('signed in', () => {
  const [CID, SID, OLD, OTHER] = [1, 2, 3, 4].map(n => `e2e00000-0000-4000-8000-00000000000${n}`);

  /** The server's own list, and what it answers to each write: `says` can refuse one. */
  test.beforeEach(async ({ page }) => {
    await mockAuth(page);
    await page.addInitScript(
      ([cid, course, student, old, other]) => {
        if (!localStorage.getItem('gb-courses')) {
          localStorage.setItem(
            'gb-courses',
            JSON.stringify({ [cid]: { ...course, id: cid }, [other]: { ...course, id: other, name: 'Math 9' } }),
          );
          localStorage.setItem('gb-students-' + other, JSON.stringify([]));
          localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
          localStorage.setItem('gb-students-' + cid, JSON.stringify([student]));
        }
        const posted = {
          kind: 'announcement',
          posted_at: '2026-10-17T04:00:00Z',
          visible: true,
          files: [],
          can_see: 1,
        };
        window.__sent = [];
        window.__says = {};
        const list = [{ ...posted, id: old, body: 'From before' }];
        const { rpc } = window._supabase;
        window._supabase.rpc = async (name, params) => {
          if (!/bulletin/.test(name)) return rpc(name, params);
          if (name === 'list_bulletins' && window.__silent) return new Promise(() => {});
          if (name === 'list_bulletins')
            return { data: { bulletins: list, can_see: 1, no_card: 0, paused: 0, page_on: true, more: false } };
          window.__sent.push(name);
          (window.__params ??= []).push(params);
          if (window.__says[name]) return { data: null, error: window.__says[name] };
          if (name !== 'post_bulletin') return { data: { bulletin: { ...list[0], ...params.p_patch } } };
          const bulletin = {
            ...posted,
            ...params.p_bulletin,
            id: crypto.randomUUID(),
            idempotency_key: params.p_idempotency_key,
          };
          list.push(bulletin);
          return { data: { bulletin } };
        };
      },
      [CID, TEST_COURSE, { ...TEST_STUDENTS[0], id: SID }, OLD, OTHER],
    );
    await page.goto(NEW_APP + '/bulletins');
    await expect(card(page, 'From before')).toBeVisible();
  });
});
