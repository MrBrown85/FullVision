import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { appBooted } from './app-booted.js';

/* Print Reports from One Student prints that student (report-print-box.js).
   Colin, on One Student with one student chosen, pressed Print Reports and
   the box offered only All 30: the whole class printed. Which Students now
   opens on This Student, named, with the class one choice away; from
   Everyone it opens on the class. The foot and Print N Pages count what
   the choice prints. Demo Mode's Science 8, 27 students. */

test.setTimeout(120_000);

test.beforeEach(({ page }) => demoStudentPageOff(page));

const STUDENTS = 27;

async function openReports(page) {
  await page.clock.setFixedTime(new Date('2026-11-12T12:00:00'));
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => getStudents('sci8').length > 0 && getAssessments('sci8').length > 0);
  await page.evaluate(r => window.Router.navigate(r), '/reports');
  await page.getByRole('tab', { name: 'Print Reports' }).click();
  await expect(page.locator('#studio.studio-one')).toBeVisible();
  await expect(page.locator('#studio-fit')).not.toBeEmpty({ timeout: 30_000 });
  // window.print, recorded: the students on the page when it is called.
  await page.evaluate(() => {
    window.__printed = [];
    window.print = () => {
      window.__printed.push([
        ...new Set([...document.querySelectorAll('#rb-preview .sheet-student')].map(s => s.dataset.sid)),
      ]);
    };
  });
}

// The student One Student shows.
const shownSid = page => page.evaluate(() => document.querySelector('#rb-preview .sheet-student').dataset.sid);

async function openBox(page) {
  await page.getByRole('button', { name: 'Print Reports' }).click();
  const box = page.locator('#issue-overlay');
  await expect(box).toBeVisible({ timeout: 30_000 });
  return box;
}

async function choose(box, label) {
  await box.getByRole('button', { name: /^Which Students / }).click();
  await box.page().getByRole('menuitemradio', { name: label }).click();
}

async function printFromBox(page, box) {
  const before = await page.evaluate(() => window.__printed.length);
  await box.locator('[data-pb="print"]').click();
  await expect(box).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__printed.length), { timeout: 30_000 }).toBe(before + 1);
  return page.evaluate(() => window.__printed[window.__printed.length - 1]);
}

test('from One Student the box opens on This Student, named, and prints only them', async ({ page }) => {
  await openReports(page);
  const sid = await shownSid(page);
  const name = await page.evaluate(id => fullName(getStudents('sci8').find(s => s.id === id)), sid);
  const box = await openBox(page);

  await expect(box.locator('#issue-title')).toHaveText('Print Reports');
  await expect(box.locator('#pb-who')).toHaveText('This Student · ' + name);
  await expect(box.locator('#pb-summary')).toHaveText(/^1 student · /);
  // The preview is this student's page, and Print names the pages.
  await expect(box.locator('.pb-at')).toHaveText(/^Page 1 of \d+$/);
  await expect(box.locator('[data-pb="print"]')).toHaveText(/^Print \d+ Pages?$/);
  // The class is the next choice.
  await box.getByRole('button', { name: /^Which Students / }).click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitemradio')).toHaveText(['This Student · ' + name, 'All Students · ' + STUDENTS]);
  await expect(menu.getByRole('menuitemradio', { checked: true })).toHaveText('This Student · ' + name);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  expect(await printFromBox(page, box)).toEqual([sid]);
  // Back on One Student, the same student, and the Students picker still holds the class.
  await expect(page.locator('#studio.studio-one')).toBeVisible();
  expect(await shownSid(page)).toBe(sid);
  const box2 = await openBox(page);
  await choose(box2, /^All Students/);
  await expect(box2.locator('#pb-who')).toHaveText('All Students · ' + STUDENTS);
  await box2.locator('[data-pb="cancel"]').click();
});

test('choosing All Students counts and prints the class', async ({ page }) => {
  await openReports(page);
  const box = await openBox(page);
  const one = await box.locator('[data-pb="print"]').innerText();
  await choose(box, /^All Students/);
  await expect(box.locator('#pb-summary')).toHaveText(/^27 students · /);
  await expect(box.locator('[data-pb="print"]')).not.toHaveText(one);
  // Back to This Student, and the counts follow.
  await choose(box, /^This Student/);
  await expect(box.locator('#pb-summary')).toHaveText(/^1 student · /);
  await expect(box.locator('[data-pb="print"]')).toHaveText(one);
  await choose(box, /^All Students/);
  expect((await printFromBox(page, box)).length).toBe(STUDENTS);
});

test('from Everyone the box opens on the class, with no This Student', async ({ page }) => {
  await openReports(page);
  await page.locator('[data-action="studioView"][data-view="all"]').click();
  await expect(page.locator('#rb-preview.studio-all')).toBeVisible();
  const box = await openBox(page);
  await expect(box.locator('#pb-who')).toHaveText('All Students · ' + STUDENTS);
  await box.getByRole('button', { name: /^Which Students / }).click();
  await expect(page.getByRole('menuitemradio', { name: /^This Student/ })).toHaveCount(0);
});
