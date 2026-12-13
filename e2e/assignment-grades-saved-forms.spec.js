import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { appBooted } from './app-booted.js';

/* A report saved on main with Assignment Grades' Proficiency Word on, and
   one with it off, open on this build in each grading style. e2e/fixtures/
   report-config-main.json holds what main stored after the teacher's clicks
   in Page Studio (main 9953ecc3: Custom, then the Word box ticked, then
   unticked). Assignment Grades is the Assessments part now (Colin,
   2026-11-13; report-one.js _fold): the saved block opens as Assessments
   organized by month, with its choices.

   In a Proficiency or Both class the list has no word column and the panel
   does not offer Word; in a Letter class Word is offered with the saved
   choice and the column follows it. Opening the report, opening the part's
   options and printing it leave the stored report exactly as main stored
   it. */

const SAVED = JSON.parse(readFileSync(resolve('e2e/fixtures/report-config-main.json'), 'utf8'));
const stored = page => page.evaluate(() => localStorage.getItem('gb-report-config-sci8'));

for (const word of ['on', 'off']) {
  test(`a report saved on main with Proficiency Word ${word} loads, draws and prints in every grading style, unchanged`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const raw = JSON.stringify(SAVED[word]);
    expect(raw).toContain(`"word":${word === 'on'}`);
    await page.goto('/login.html?demo=1');
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await appBooted(page);
    await page.waitForFunction(() => getStudents('sci8').length > 0);
    await page.evaluate(r => localStorage.setItem('gb-report-config-sci8', r), raw);
    await page.reload();
    await page.waitForFunction(() => getStudents('sci8').length > 0);
    for (const mode of ['proficiency', 'both', 'letter']) {
      await page.evaluate(m => {
        COURSES.sci8.gradingSystem = m;
        window.Router.navigate('/dashboard');
      }, mode);
      await page.evaluate(r => window.Router.navigate(r), '/reports');
      await page.getByRole('tab', { name: 'Print Reports' }).click();
      const cell = page.locator('#rb-preview .sheet-cell[data-part="assessments"]').first();
      await expect(cell).toBeVisible();
      // By month: a heading over each month's first row.
      await expect(cell.locator('.gr-ghead').first()).toBeVisible();
      await expect(cell.locator('.gr-row:not(.gr-head)').first()).toBeVisible();
      // The part's options, in the panel. The panel keeps a part's options open from one visit to the next
      // (report-one-panel.js _open), so they are opened only when they are closed: a second click folds them, and the
      // bar was then seen only while it folded (under load it had gone, and the check failed).
      const opener = page.locator('#studio-palette [data-action="oneOpen"][data-part="assessments"]');
      if ((await opener.getAttribute('aria-expanded')) !== 'true') await opener.click();
      await expect(opener).toHaveAttribute('aria-expanded', 'true');
      const bar = page.locator('#one-opts-assessments');
      await expect(bar).toBeVisible();
      const box = bar.locator('[data-opt="word"]');
      const words = page.locator('#rb-preview .gr-row:not(.gr-head) .gr-word');
      if (mode === 'letter') {
        // The option and the column come back with the saved choice.
        await expect(box).toHaveCount(1);
        if (word === 'on') {
          await expect(box).toHaveAttribute('aria-pressed', 'true');
          await expect(words.first()).toBeAttached();
        } else {
          await expect(box).toHaveAttribute('aria-pressed', 'false');
          await expect(words).toHaveCount(0);
        }
      } else {
        await expect(box).toHaveCount(0);
        await expect(words).toHaveCount(0);
      }
      // Print it.
      await page.emulateMedia({ media: 'print' });
      const pdf = await page.pdf({ format: 'Letter', printBackground: true, preferCSSPageSize: true });
      await page.emulateMedia({ media: 'screen' });
      expect(pdf.length).toBeGreaterThan(1000);
      // Stored exactly as main stored it.
      expect(await stored(page)).toBe(raw);
    }
    expect(errors).toEqual([]);
  });
}
