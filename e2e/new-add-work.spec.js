// The rebuilt Add Work for the Class (features/add-work/): a pile dropped on the page finds its students. Nothing is
// saved yet. Each test names the lines of the Add Work list it holds.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mockAuth, TEST_COURSE, TEST_STUDENTS } from './helpers.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const PHOTO = 'assets/sample-work/cell-lab-cece-1.jpg';
const photo = (name, type = 'image/jpeg') => ({ name, mimeType: type, buffer: readFileSync(PHOTO) });
const rows = page => page.locator('[data-student]');
const row = (page, name) => rows(page).filter({ has: page.getByRole('rowheader', { name, exact: true }) });
const waiting = page => page.getByRole('region', { name: 'Waiting for a Student' });
const waits = (page, name) => waiting(page).locator('[data-file]').filter({ hasText: name });
const button = (within, name) => within.getByRole('button', { name, exact: true });

async function choose(page, opener, files) {
  const chooser = page.waitForEvent('filechooser');
  await opener.click();
  await (await chooser).setFiles(files);
}
/** Drops files on it, as a drag from the computer would. The page must stop the browser from opening them. */
async function drop(onto, names) {
  const isStopped = await onto.evaluate(
    (element, [photo, all]) => {
      const bytes = Uint8Array.from(atob(photo), each => each.charCodeAt(0));
      const dataTransfer = new DataTransfer();
      for (const name of all) dataTransfer.items.add(new File([bytes], name, { type: 'image/jpeg' }));
      const send = type =>
        !element.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }));
      return [send('dragover'), send('drop')];
    },
    [readFileSync(PHOTO).toString('base64'), names],
  );
  expect(isStopped).toEqual([true, true]);
}

test.describe('in Demo Mode', () => {
  test.beforeEach(async ({ page }) => {
    await openDemo(page);
    await page.goto(NEW_APP + '/add-work?class=sci8&assessment=sci8a1');
    await expect(rows(page).first()).toBeVisible();
  });

  test('opens on the assessment’s students, with what each has in, and goes back to Assignments (A8 A9 B6)', async ({
    page,
  }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add Work for the Class');
    await expect(page.getByText(/ · \d+ Students$/)).toBeVisible();
    await expect(page.getByText(/\d+ Photos?, \w+/).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to Assignments' })).toHaveAttribute('href', '/assignments');
    await expect(page.getByText('This page can’t save work yet.')).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(violations.map(({ id, nodes }) => `${id} ${nodes[0].target}`)).toEqual([]);
  });

  test('files find their students by name, and the rest wait to be placed by hand (F11 H1 H3)', async ({ page }) => {
    const [first, second] = await page.getByRole('rowheader').allTextContents();
    await choose(page, button(page, 'Choose Files…'), [photo(`${first}.jpg`), photo('IMG_4471.jpg')]);
    await expect(row(page, first).getByText(`${first}.jpg`)).toBeVisible();
    await expect(waits(page, 'IMG_4471.jpg')).toContainText('No name in the file name.');
    await expect(waits(page, 'IMG_4471.jpg').locator('img')).toHaveJSProperty('complete', true);
    await expect(page.getByText('1 ready to add · 1 file waiting')).toBeVisible();

    await button(waits(page, 'IMG_4471.jpg'), 'Choose a Student').click();
    const box = page.getByRole('textbox', { name: 'Type to find a student' });
    await expect(box).toBeFocused();
    await box.fill(second);
    await box.press('Enter');
    await expect(row(page, second).getByText('IMG_4471.jpg')).toBeVisible();
    await expect(waits(page, 'IMG_4471.jpg')).toHaveCount(0);
  });

  test('a file dropped on a student is theirs, moves by the menu or a drag, and comes off (C6 C7 C8)', async ({
    page,
  }) => {
    const names = await page.getByRole('rowheader').allTextContents();
    const [first, second] = names;
    // The menu scrolls, or the last of a whole class can't be reached.
    const [near, last] = names.slice(-2);
    await drop(row(page, first), [`${second}.jpg`]);
    const file = `${second}.jpg`;
    await expect(row(page, first).getByText(file)).toBeVisible();
    await button(row(page, first), `Move to… ${file}`).click();
    await page.getByRole('menuitemradio', { name: last, exact: true }).click();
    await expect(row(page, last).getByText(file)).toBeVisible();
    await expect(button(row(page, last), `Move to… ${file}`)).toBeFocused();
    await row(page, last).getByText(file).dragTo(row(page, near));
    await expect(row(page, near).getByText(file)).toBeVisible();
    await button(row(page, near), `Take this file off: ${file}`).click();
    await expect(page.getByText(file)).toHaveCount(0);
    await expect(button(row(page, near), /^Choose files for /)).toBeFocused();
  });

  test('files dropped off every student are matched, and none opens in the browser (F3 F4)', async ({ page }) => {
    const [first] = await page.getByRole('rowheader').allTextContents();
    await drop(page.getByRole('heading', { level: 1 }), [`${first}.jpg`]);
    await expect(row(page, first).getByText(`${first}.jpg`)).toBeVisible();
    await expect(page).toHaveURL(/add-work/);
  });

  test('a PDF becomes pages in the built app, and its reader is not kept on every device', async ({
    page,
    browser,
  }) => {
    const paper = await browser.newPage();
    await paper.setContent('<p>One</p><p style="break-before: page">Two</p>');
    const pdf = await paper.pdf();
    await paper.close();
    const [first] = await page.getByRole('rowheader').allTextContents();
    await choose(page, button(page, 'Choose Files…'), [
      { name: `${first}.pdf`, mimeType: 'application/pdf', buffer: pdf },
    ]);
    await expect(row(page, first).getByText('2 Pages')).toBeVisible();
    const worker = await (await page.request.get(NEW_APP + '/sw.js')).text();
    expect(worker).toContain('/vendor/exceljs.min.js');
    expect(worker).not.toContain('pdfjs');
  });

  test('with no internet the PDF reader’s own line shows, not one that blames the file', async ({ page }) => {
    await page.route('**/vendor/pdfjs/**', route => route.abort());
    const [first] = await page.getByRole('rowheader').allTextContents();
    await choose(page, button(page, 'Choose Files…'), [
      { name: `${first}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
    ]);
    await expect(waits(page, `${first}.pdf`)).toContainText("The PDF reader couldn't load. Check the connection");
  });

  test('one PDF named for nobody is the scan: it isn’t read, and today’s app can split it', async ({ page }) => {
    await choose(page, button(page, 'Choose Files…'), [photo('Period 2.pdf', 'application/pdf')]);
    await expect(page.getByText('That looks like a scan of the whole pile.')).toBeVisible();
    await expect(waiting(page).locator('[data-file]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Split a Scan in Today’s FullVision' })).toHaveAttribute(
      'href',
      /\/assignments\?course=sci8/,
    );
  });

  test('an assessment that isn’t there says so, not that there are no students', async ({ page }) => {
    await page.goto(NEW_APP + '/add-work?class=sci8&assessment=gone');
    await expect(page.getByText('Work Can’t Be Added Here')).toBeVisible();
  });
});

test('a class that didn’t load is not called one with no students, and Try Again brings it', async ({ page }) => {
  // Server ids: only those are sent.
  const [cid, sid, aid] = [1, 2, 3].map(n => `e2e00000-0000-4000-8000-00000000000${n}`);
  await mockAuth(page);
  await page.addInitScript(
    ([course, student, lab]) => {
      window.__e2eFailReads = true;
      localStorage.setItem('gb-courses', JSON.stringify({ [course.id]: course }));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: course.id }));
      localStorage.setItem('gb-students-' + course.id, JSON.stringify([student]));
      localStorage.setItem('gb-assessments-' + course.id, JSON.stringify([lab]));
    },
    [
      { ...TEST_COURSE, id: cid },
      { ...TEST_STUDENTS[0], id: sid },
      { id: aid, title: 'Leaf Lab', date: '2026-10-20' },
    ],
  );
  await page.goto(`${NEW_APP}/add-work?class=${cid}&assessment=${aid}`);
  await expect(page.getByRole('alert')).toContainText('This Class Didn’t Load');
  await expect(page.getByText('No Students Yet')).toHaveCount(0);
  await page.evaluate(() => (window.__e2eFailReads = false));
  await button(page, 'Try Again').click();
  await expect(rows(page)).toHaveCount(1);
  // This server has no answer yet for what is in, so nobody is said to have nothing.
  await expect(page.getByRole('alert')).toContainText('What’s already in didn’t load.');
  await expect(page.getByText('Nothing in')).toHaveCount(0);
  await page.evaluate(() => {
    const { rpc } = window._supabase;
    window._supabase.rpc = (name, params) =>
      name === 'list_course_submissions_since'
        ? Promise.resolve({ data: { course: {}, assessments: [], submissions: [], version: 'v1' }, error: null })
        : rpc(name, params);
  });
  await button(page, 'Try Again').click();
  await expect(page.getByText('Nothing in')).toHaveCount(1);
  await expect(page.getByRole('alert')).toHaveCount(0);
});
