import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { findLowContrastText } from './contrast-check.js';
import { appBooted } from './app-booted.js';

// S1-F2: in a class whose student page is on (the hidden build switch) and
// that returns grades When I Return Them, the Assignments page shows what
// is waiting to return. The counts, marks, filter, Return buttons, dialog
// bar and the switch-off case are pinned in tests/assignments-return.test.js,
// tests/grader-dialog-return.test.js and tests/assignments-return-counts.test.js.
// What stays here needs a real browser: the apostrophe click, the button's
// fit and place on screen, and the text contrast in each state. Demo Mode
// only: no server knows the rule yet.

test.beforeEach(({ page }) => demoStudentPageOff(page));

const AID = 'e2e-draft';

// A piece nobody is graded on yet, added to the Demo class.
async function demoWithNewPiece(page) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  // The sample class is seeded a moment after the dashboard opens.
  await page.waitForFunction(
    () => {
      var cid = typeof getActiveCourse === 'function' && getActiveCourse();
      return !!cid && getStudents(cid).length > 0 && getAllTags(cid).length > 0;
    },
    null,
    { timeout: 15000 },
  );
  return page.evaluate(aid => {
    var cid = getActiveCourse();
    var students = sortStudents(getStudents(cid), 'lastName');
    var tag = getAllTags(cid)[0];
    saveAssessments(
      cid,
      getAssessments(cid).concat([
        { id: aid, title: 'Tide Pool Notes', date: courseToday(cid), type: 'summative', tagIds: [tag.id] },
      ]),
    );
    return {
      cid: cid,
      tag: tag.id,
      sids: students.slice(0, 3).map(s => s.id),
      names: students.slice(0, 3).map(s => s.preferred || s.firstName),
      roster: students.length,
      pieces: getAssessments(cid).length,
    };
  }, AID);
}

async function openAssignments(page) {
  await page.goto('/assignments');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  await page.waitForSelector('#ac-' + AID);
}

const card = page => page.locator('#ac-' + AID);
// To Return on the Show bar; its amber badge holds the count.
const pill = page => page.locator('.atb-show [data-show="toreturn"]');
const row = (page, sid) => card(page).locator('.rsg-student[data-status-student="' + sid + '"]');
const mark = (page, sid) => row(page, sid).locator('.ret-mark');

test('a title with an apostrophe: Return N Graded is not swapped out under the mouse, and one click asks', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const at = await demoWithNewPiece(page);
  await page.evaluate(a => {
    setStudentPageSwitch(a.cid, true);
    // The browser writes an apostrophe and a < in an attribute its own way.
    saveAssessments(
      a.cid,
      getAssessments(a.cid).map(x =>
        x.id === 'e2e-draft' ? Object.assign({}, x, { title: "Newton’s & Sam's <Laws>" }) : x,
      ),
    );
    Grader.setLevel(a.cid, a.sids[0], 'e2e-draft', a.tag, 3, 0);
  }, at);
  await openAssignments(page);
  await card(page).locator('.assess-title').click();
  // The header's: an open card ends with the same button again (e2e/assignments-return-at-end.spec.js).
  const give = card(page).locator('.assess-header .assess-return-btn');
  await expect(give).toHaveAttribute('aria-label', "Return 1 Graded, Newton’s & Sam's <Laws>");
  // In view at 1280×720 with the card open, and nothing pushed out of the card.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(pill(page)).toBeInViewport({ ratio: 1 });
  await expect(give).toBeInViewport({ ratio: 1 });
  expect(
    await give.evaluate(el => {
      const box = el.getBoundingClientRect();
      const head = el.closest('.assess-card').getBoundingClientRect();
      return box.left >= head.left && box.right <= head.right && el.scrollWidth <= el.clientWidth;
    }),
  ).toBe(true);
  // A draft's mark has a dashed border.
  expect(
    await mark(page, at.sids[0])
      .locator('.ret-draft')
      .evaluate(el => getComputedStyle(el).borderTopStyle),
  ).toBe('dashed');
  await give.evaluate(el => {
    el._same = true;
  });
  // Events that save nothing leave the very same button in place.
  await page.locator('.assess-search-input').focus();
  await page.locator('.assess-search-input').blur();
  await card(page).locator('.rsg-student-name').first().click();
  await page.waitForTimeout(50);
  expect(await give.evaluate(el => el._same === true)).toBe(true);
  // So one real click (press, then release) reaches it.
  await give.click();
  await expect(page.locator('.confirm-overlay .confirm-title')).toHaveText('Return 1 Grade Now?');
  await page.locator('#confirm-ok-btn').click();
  await expect(card(page).locator('.assess-return-btn')).toHaveCount(0);
  // The card is still open: the click did not fall through to its header.
  await expect(card(page)).toHaveClass(/open/);
});

/* Small text is readable in each new state, in light and dark mode
   (e2e/contrast.spec.js's rule and its exemptions). */
const CONTRAST = { skip: ['.gb-grid'] };

for (const colorScheme of ['light', 'dark']) {
  test.describe(`text contrast, ${colorScheme} mode`, () => {
    test.use({ colorScheme });

    test('the count, the chips, the marks, the question, one student’s row and the dialog’s bar', async ({ page }) => {
      // Fades and other finite transitions settle first, as in e2e/contrast.spec.js.
      const readable = async () => {
        await page.evaluate(() =>
          Promise.all(
            document
              .getAnimations()
              .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
              .map(a => a.finished.catch(() => {})),
          ),
        );
        const failures = await findLowContrastText(page, CONTRAST);
        expect(failures, JSON.stringify(failures, null, 1)).toEqual([]);
      };
      await page.setViewportSize({ width: 1440, height: 900 });
      const at = await demoWithNewPiece(page);
      await page.evaluate(a => {
        setStudentPageSwitch(a.cid, true);
        Grader.setLevel(a.cid, a.sids[0], 'e2e-draft', a.tag, 3, 0);
        Grader.setLevel(a.cid, a.sids[1], 'e2e-draft', a.tag, 2, 0);
        Grader.setLevel(a.cid, a.sids[2], 'e2e-draft', a.tag, 4, 0);
        Grader.returnGrades(a.cid, 'e2e-draft', [a.sids[2]]);
      }, at);
      await openAssignments(page);
      await card(page).locator('.assess-title').click();
      await expect(mark(page, at.sids[0])).toHaveText('Draft');
      await expect(mark(page, at.sids[2])).toHaveText(/^Returned/);
      await expect(pill(page)).toHaveText(/^To Return\s*2$/);
      // The marks and the pill take their colours from the theme's tokens.
      expect(
        await page.evaluate(() => {
          const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
          const probe = document.createElement('span');
          document.body.appendChild(probe);
          const rgb = value => {
            probe.style.color = value;
            return getComputedStyle(probe).color;
          };
          const out = {
            draft:
              getComputedStyle(document.querySelector('.ret-draft')).color === rgb(css('--score-3-text')) &&
              getComputedStyle(document.querySelector('.ret-draft')).borderTopColor === rgb(css('--score-3')),
            pill:
              getComputedStyle(document.querySelector('.atb-show [data-show="toreturn"] .atb-badge')).color ===
              rgb(css('--demo-pill-text')),
          };
          probe.remove();
          return out;
        }),
      ).toEqual({ draft: true, pill: true });
      await readable();
      await pill(page).click();
      await expect(pill(page)).toHaveAttribute('aria-pressed', 'true');
      await readable();
      await card(page).locator('.assess-header .assess-return-btn').click();
      await expect(page.locator('.confirm-overlay')).toBeVisible();
      await readable();
      await page.locator('#confirm-cancel-btn').click();
      // One student: Return beside the Draft mark.
      await page.locator('#gb-roster-list .student-row[data-sid="' + at.sids[0] + '"]').click();
      await expect(card(page).locator('.grader-return-inline .grader-draft-mark')).toBeVisible();
      await readable();
      // The dialog's bar, over the gradebook (whose own grid the rule leaves out).
      await page.goto('/gradebook');
      await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
      const cell = page.locator('.gb-scores-cell[data-sid="' + at.sids[0] + '"][data-aid="' + AID + '"]');
      await cell.scrollIntoViewIfNeeded();
      await cell.click();
      await expect(page.locator('#grader-overlay .grader-show')).toBeVisible();
      await readable();
      // Show is a menu on the top bar (the board "The Grader With Mark Up Built In", Nov 29 2026).
      await page.locator('.grader-show-btn').click();
      await readable();
      await page.locator('.grader-show [data-show="returned"]').click();
      await expect(page.locator('#grader-overlay .grader-returned')).toBeVisible();
      await readable();
    });
  });
}

/* Return N Graded is the last item of the grader's Show menu, under a line, only while graded drafts wait, and asks
   first as it always has (Colin, Nov 29 2026; DECISIONS, "A Return that reaches past the student on screen asks
   first"). Cancel returns nothing and gives the keys back to Show's button. */
test('the grader’s Return N Graded: last in Show’s menu, and it asks first', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => getAssessments(getActiveCourse()).some(a => a.id === 'sci8a1'));
  const at = await page.evaluate(() => {
    const cid = getActiveCourse();
    setStudentPageSwitch(cid, true, 'on_return');
    const ids = sortStudents(getStudents(cid), 'lastName').map(s => s.id);
    // Two drafts, neither the student the dialog opens on.
    ids.slice(1, 3).forEach(sid => Grader.setOverallComment(cid, sid, 'sci8a3', 'Draft ' + sid));
    return { cid, first: ids[0], waiting: GraderWork.draftsReturned(cid, 'sci8a3', ids) };
  });
  expect(at.waiting.length).toBeGreaterThan(1);
  await page.goto('/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  await page.locator('.gb-scores-cell[data-sid="' + at.first + '"][data-aid="sci8a3"]').click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await dialog.locator('.grader-show-btn').click();
  const menu = dialog.locator('.grader-show-menu');
  const item = menu.locator('.grader-return-all');
  await expect(item).toHaveText('Return ' + at.waiting.length + ' Graded');
  expect(
    await menu.evaluate(m => [
      m.lastElementChild.className,
      m.lastElementChild.previousElementSibling.getAttribute('role'),
    ]),
  ).toEqual(['grader-menu-item grader-return-all', 'separator']);
  await expect(dialog.locator('.grader-more-menu .grader-return-all')).toHaveCount(0);
  await item.click();
  const confirm = page.locator('.confirm-overlay');
  await expect(confirm.locator('.confirm-title')).toHaveText('Return ' + at.waiting.length + ' Grades Now?');
  await page.locator('#confirm-cancel-btn').click();
  await expect(dialog.locator('.grader-show-btn')).toBeFocused();
  expect(await page.evaluate(a => GraderWork.draftsReturned(a.cid, 'sci8a3', [a.first, ...a.waiting]).length, at)).toBe(
    at.waiting.length,
  );
  await dialog.locator('.grader-show-btn').click();
  await item.click();
  await page.locator('#confirm-ok-btn').click();
  await expect.poll(() => page.evaluate(a => GraderWork.draftsReturned(a.cid, 'sci8a3', a.waiting).length, at)).toBe(0);
  // Nothing waits: the item and its line are gone.
  await dialog.locator('.grader-show-btn').click();
  await expect(menu.locator('.grader-return-all')).toHaveCount(0);
  await expect(menu.locator('[role="separator"]')).toHaveCount(0);
});
