// Print Reports in the rebuilt Reporting page, in Demo Mode, for its browser tests: opening it with the parts a test needs,
// the page's own places, and what comes out on paper.
import { execFileSync } from 'node:child_process';
import { expect } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

export const roster = page => page.getByRole('complementary', { name: 'Student roster' });
export const pages = page => page.locator('[data-pages]');
export const part = (page, key) => pages(page).locator(`[data-part="${key}"]`).first();
export const box = page => page.getByRole('dialog', { name: 'Print Reports' });
export const bar = page => page.locator('[data-print-button]');
export const copies = page => page.locator('select[aria-label="Copy"]');
export const undo = page => page.getByRole('button', { name: 'Undo', exact: true });
export const button = (page, name) => page.getByRole('button', { name, exact: true });

/** The report has these parts and no feedback pages, and `more` of its setup. */
export async function open(page, parts, more = {}) {
  await openDemo(page);
  const one = { v: 1, setup: '', parts, feedback: { rubrics: false, comments: false, observations: false }, ...more };
  await page.evaluate(text => localStorage.setItem('gb-report-config-sci8', text), JSON.stringify({ one }));
  await visit(page);
}
export async function visit(page) {
  await page.goto(NEW_APP + '/reports?course=sci8&tab=progress');
  await expect(pages(page)).toBeVisible();
  // Said once everyone's report is laid out.
  await expect(page.getByText('for the class, double-sided')).toBeVisible({ timeout: 30_000 });
  // The browser's print box can't be driven: this one waits until it is told it has closed.
  await page.evaluate(() => {
    window.print = () => {
      document.documentElement.dataset.printing = document.title;
    };
    // Making a PDF of the page says so too, and that print box hasn't closed.
    addEventListener('afterprint', event => event.isTrusted && event.stopImmediatePropagation(), true);
  });
}
export const student = (page, name) => roster(page).getByRole('link', { name });
export const pick = async (page, name) => {
  await student(page, name).click();
  await expect(pages(page).getByRole('heading', { level: 1 })).toHaveText(name);
};

/** Ticks one more student in the bar's list, beside those picked. */
export const tick = async (page, name) => {
  await page.getByRole('button', { name: /^Select Students/ }).click();
  const list = page.getByRole('listbox', { name: 'Select Students' });
  await list.getByRole('option', { name }).click();
  await expect(list.getByRole('option', { name })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
};

export const isPrinting = page =>
  expect(page.locator('html')).toHaveAttribute('data-printing', /./, { timeout: 30_000 });
/** The browser's print box closes. */
export const printed = page =>
  page.evaluate(() => {
    delete document.documentElement.dataset.printing;
    dispatchEvent(new Event('afterprint'));
  });
/** A PDF parts a word at a joined pair of letters, so words are compared without their spaces. */
export const close = words => words.normalize('NFKC').replace(/\s/g, '');
/** The words on each page of the paper. Playwright makes a PDF in Chromium alone: Safari's and Firefox's engines are asked
    what each side shows when the page is drawn for paper, so where a browser would cut the paper is not checked there. */
export async function paper(page) {
  if (page.context().browser().browserType().name() !== 'chromium') {
    await page.emulateMedia({ media: 'print' });
    const sides = await page.locator('[data-paper]').filter({ visible: true }).allInnerTexts();
    // Nothing outside the sides is on paper. A copy's own are in a shadow root, which these words leave out.
    expect(close(sides.join(''))).toContain(close(await page.locator('body').innerText()));
    await page.emulateMedia({ media: null });
    return sides.map(close);
  }
  const input = await page.pdf({ preferCSSPageSize: true, printBackground: false });
  const read = execFileSync('node', ['e2e/read-pdf.mjs'], { input, maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(read).map(({ words }) => close(words.map(({ str }) => str).join('')));
}
export const savedSetup = page => page.evaluate(() => JSON.parse(localStorage.getItem('gb-report-config-sci8')).one);
