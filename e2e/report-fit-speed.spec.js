import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { appBooted } from './app-booted.js';

/* The fit line's count of every student's sheets (speed assessment R1).
   A tick used to lay the whole class out again in one task straight after
   the click (28 layouts for Demo Mode's 27 students). Each student's
   layout is now kept by what it reads: a tick put back, or a change for
   one student, lays out only what changed. Counted, not timed. */

test.setTimeout(120_000);

test.beforeEach(({ page }) => demoStudentPageOff(page));

async function open(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => getStudents('sci8').length > 0 && getAssessments('sci8').length > 0);
  await page.evaluate(r => window.Router.navigate(r), '/reports');
  await page.getByRole('tab', { name: 'Print Reports' }).click();
  await expect(page.locator('#studio.studio-one')).toBeVisible();
  // Every student's layout, counted, with the time of the last one.
  await page.evaluate(() => {
    window.__layouts = 0;
    window.__lastLayout = performance.now();
    const layoutWith = ReportOne.layoutWith;
    ReportOne.layoutWith = function (m) {
      const lay = layoutWith(m);
      return function () {
        window.__layouts++;
        window.__lastLayout = performance.now();
        return lay.apply(this, arguments);
      };
    };
  });
  await quiet(page);
  return errors;
}

/* Waits until no layout has run for a second and the fit line is in. */
async function quiet(page) {
  await page.waitForFunction(() => performance.now() - window.__lastLayout > 1000, null, { timeout: 60000 });
  await expect(page.locator('#studio-fit')).not.toBeEmpty();
}

async function counted(page, act) {
  await page.evaluate(() => (window.__layouts = 0));
  await act();
  await page.evaluate(() => (window.__lastLayout = performance.now()));
  await quiet(page);
  return page.evaluate(() => window.__layouts);
}

const part = page => page.locator('#studio-palette [data-action="oneSwitch"]').first();

test('a tick lays the class out once, and the tick put back lays out nothing', async ({ page }) => {
  const errors = await open(page);
  const key = await part(page).getAttribute('data-part');
  const sw = page.locator('#studio-palette [data-action="oneSwitch"][data-part="' + key + '"]');
  const students = await page.evaluate(() => getStudents('sci8').length);
  // A part turned off moves to Add a Part, folded shut: the button's own click.
  const tick = () => sw.evaluate(b => b.click());
  // Off: every student, once. The canvas's student is the fit line's own layout (one keeper since the
  // canvas, like the fit, measures on the page, #2163): it used to be laid out twice, students + 1.
  expect(await counted(page, tick)).toBe(students);
  const fitOff = await page.locator('#studio-fit').textContent();
  // On again. (The class's attendance and Student Voice arrive after it
  // opens and redraw the page: what was laid out before they came is not
  // used again, so this tick may lay the class out too.)
  await counted(page, tick);
  // Off again: every layout is the one kept from the first tick.
  expect(await counted(page, tick)).toBe(0);
  await expect(page.locator('#studio-fit')).toHaveText(fitOff);
  expect(errors).toEqual([]);
});

test('a change for one student lays out that student only', async ({ page }) => {
  const errors = await open(page);
  await page.locator('#studio-palette [data-action="oneScope"][data-value="student"]').click();
  await quiet(page);
  // Hidden for this student: once, for their canvas and their line in the fit alike (it was 2).
  expect(await counted(page, () => part(page).click())).toBe(1);
  await expect(page.locator('#studio-palette .one-scope-note')).toContainText('1 change for');
  expect(errors).toEqual([]);
});

/* Next and Previous Student (R5) draw the panel and the sheet, never the
   whole tab; a student shown before is not laid out again. */
test('Next Student redraws the sheet, not the tab', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => {
    window.__tabs = 0;
    const count = ms => ms.forEach(m => m.addedNodes.forEach(n => n.id === 'studio' && window.__tabs++));
    new MutationObserver(count).observe(document.getElementById('report-output'), { childList: true });
  });
  const name = () => page.locator('#rb-preview .sheet-student').first().getAttribute('data-sid');
  const first = await name();
  // The next student was laid out already, for the fit line: nothing is laid out (it was 1).
  expect(await counted(page, () => page.getByRole('button', { name: 'Next Student' }).click())).toBe(0);
  await expect.poll(name).not.toBe(first);
  // Back: the layout kept from before.
  expect(await counted(page, () => page.getByRole('button', { name: 'Previous Student' }).click())).toBe(0);
  await expect.poll(name).toBe(first);
  expect(await page.evaluate(() => window.__tabs)).toBe(0);
  expect(errors).toEqual([]);
});

/* Everyone and One Student are changes of view: the class is laid out once,
   by the fit line, and Everyone draws those layouts. The Print dialog is
   not: what it shows is what prints, laid out afresh, and the same pages. */
test('Everyone lays out no student the fit line laid out; the Print dialog lays out every one, the same', async ({
  page,
}) => {
  const errors = await open(page);
  const view = v => page.locator('[data-action="studioView"][data-view="' + v + '"]').click();
  const sheets = () => page.locator('#rb-preview .sheet-student').evaluateAll(els => els.map(e => e.outerHTML));
  const students = await page.evaluate(() => getStudents('sci8').length);
  expect(await counted(page, () => view('all'))).toBe(0);
  const first = await sheets();
  expect(first).toHaveLength(students);
  await counted(page, () => view('one'));
  expect(await counted(page, () => view('all'))).toBe(0);
  // The same pages as the first time.
  expect(await sheets()).toEqual(first);
  await counted(page, () => view('one'));
  expect(await counted(page, () => page.locator('#tb-print-btn').click())).toBeGreaterThanOrEqual(students);
  // Laid out afresh from the data, the pages are the ones Everyone drew from the fit line's layouts.
  expect(await sheets()).toEqual(first);
  // Opened from One Student it offers that student first; every student is laid out all the same.
  await expect(page.locator('#pb-who')).toHaveText(/^This Student · /);
  await page
    .locator('#issue-overlay')
    .getByRole('button', { name: /^Which Students / })
    .click();
  await page
    .locator('#issue-overlay')
    .page()
    .getByRole('menuitemradio', { name: /^All Students/ })
    .click();
  await expect(page.locator('#pb-who')).toHaveText('All Students · ' + students);
  await page.locator('[data-pb="cancel"]').click();
  expect(errors).toEqual([]);
});

/* Every print path lays out from the data as it is now, as before layouts
   were kept. A comment saved behind the page's back (the Questionnaire's
   Undo saves through upsertTermRating and tells Reports nothing) is in the
   Print dialog's pages, in what prints and in the copy saved. */
test('the Print dialog, the print and the saved copy are laid out fresh', async ({ page }) => {
  const errors = await open(page);
  const view = v => page.locator('[data-action="studioView"][data-view="' + v + '"]').click();
  const comment = page.locator('#studio-palette [data-action="oneSwitch"][data-part="teacher-narrative"]');
  if ((await comment.getAttribute('aria-checked')) !== 'true')
    await counted(page, () => comment.evaluate(b => b.click()));
  await counted(page, () => view('all'));
  await counted(page, () => view('one'));
  const sid = await page.locator('#rb-preview .sheet-student').first().getAttribute('data-sid');
  const say = text =>
    page.evaluate(
      ([sid, text]) => upsertTermRating('sci8', sid, ReportBlocks.reportContext().termId, { narrative: text }),
      [sid, text],
    );
  const sheet = page.locator('#rb-preview .sheet-student[data-sid="' + sid + '"]');
  await say('Written behind the page once.');
  await page.locator('#tb-print-btn').click();
  await expect(page.locator('#issue-title')).toBeVisible();
  await expect(sheet).toContainText('Written behind the page once.');
  // A paper changed and put back in the dialog keeps nothing from before either.
  await say('Written behind the page twice.');
  const paper = p => page.locator('#pb-paper [data-value="' + p + '"]').click();
  await paper('legal');
  await expect(page.locator('#pb-paper [data-value="legal"]')).toHaveAttribute('aria-checked', 'true');
  await paper('letter');
  await expect(page.locator('#pb-paper [data-value="letter"]')).toHaveAttribute('aria-checked', 'true');
  await expect(sheet).toContainText('Written behind the page twice.');
  await page.evaluate(sid => {
    window.__printed = [];
    window.print = () => window.__printed.push(document.getElementById('rb-preview').innerHTML);
    const issue = ReportIssues.issue;
    ReportIssues.issue = o => ((window.__issued = o.students.find(s => s.sid === sid).html), issue(o));
  }, sid);
  await page.locator('#issue-overlay [data-pb="print"]').click();
  await expect.poll(() => page.evaluate(() => window.__printed.length)).toBe(1);
  expect(await page.evaluate(() => window.__printed[0])).toContain('Written behind the page twice.');
  expect(await page.evaluate(() => window.__issued)).toContain('Written behind the page twice.');
  expect(errors).toEqual([]);
});
