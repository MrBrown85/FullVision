import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* Take Back a returned grade (docs/plans/take-back-return-plan.md; teacher/take-back-ui.js), in Demo Mode's
   Science 8 (Student Page on, When I Return Them). What needs a real browser: the gradebook cell's Take Back shows
   the Undo toast and changes nothing until it closes; Undo takes nothing back; left alone, the student's piece is a
   draft and the returned-only numbers leave it out; the column's Take Back Returned Work… asks first, naming who, and
   Cancel takes nothing back; the grader's Take Back is there for a returned student. The rule and the data:
   tests/take-back-data.test.js and the shared cases. */

const CID = 'sci8';

async function openDemo(page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(
    cid =>
      typeof getAssessments === 'function' &&
      getAssessments(cid).length > 0 &&
      GradeState.holds(getReturnSettings(cid)),
    CID,
    { timeout: 15000 },
  );
  // A piece with at least two students who have it back.
  const at = await page.evaluate(cid => {
    const ids = getStudents(cid).map(s => s.id);
    for (const a of getAssessments(cid)) {
      if (isDibelsScored(a) || a.isDraft) continue;
      const back = ids.filter(sid => GradeState.stateOf(cid, sid, a.id) === 'returned');
      if (back.length >= 2)
        return { aid: a.id, back, first: displayNameFirst(getStudents(cid).find(s => s.id === back[0])) };
    }
    return null;
  }, CID);
  expect(at).not.toBe(null);
  await page.goto('/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  return at;
}

const state = (page, sid, aid) => page.evaluate(([c, s, a]) => GradeState.stateOf(c, s, a), [CID, sid, aid]);
const cellOf = (page, sid, aid) => page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + aid + '"]');

test('a cell’s Take Back waits on Undo, then the piece is a draft the student does not see', async ({ page }) => {
  test.setTimeout(60_000);
  const at = await openDemo(page);
  const sid = at.back[0];
  const cell = cellOf(page, sid, at.aid);
  await cell.scrollIntoViewIfNeeded();
  await cell.click({ button: 'right' });
  const item = page.locator('.gb-ctx-menu [data-take-back]');
  await expect(item).toHaveText('Take Back');
  await item.click();
  await expect(page.locator('.gb-ctx-menu')).toHaveCount(0);
  await expect(page.locator('#undo-toast')).toContainText('Taking back from ' + at.first);
  // Nothing changes until the toast closes.
  expect(await state(page, sid, at.aid)).toBe('returned');
  // Undo takes nothing back.
  await page.locator('#undo-toast .undo-toast-btn').click();
  await expect(page.locator('#undo-toast')).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(await state(page, sid, at.aid)).toBe('returned');

  await cell.click({ button: 'right' });
  await page.locator('.gb-ctx-menu [data-take-back]').click();
  await expect(page.locator('#undo-toast')).toHaveCount(0, { timeout: 9000 });
  await expect.poll(() => state(page, sid, at.aid)).toBe('draft');
  const seen = await page.evaluate(
    ([c, s, a]) => ({
      returned: (getReturnedScores(c)[s] || []).filter(e => e.assessmentId === a).length,
      working: (getScores(c)[s] || []).filter(e => e.assessmentId === a).length,
      taken: !!getGradeReturn(c, s, a).taken_back_at,
    }),
    [CID, sid, at.aid],
  );
  expect(seen).toEqual({ returned: 0, working: seen.working, taken: true });
  expect(seen.working).toBeGreaterThan(0);
});

test('the column’s Take Back Returned Work… asks first, naming who', async ({ page }) => {
  const at = await openDemo(page);
  const head = page.locator('.gb-grid-colhead[data-aid="' + at.aid + '"] .gb-grid-colhead-label');
  await head.scrollIntoViewIfNeeded();
  await head.focus();
  await page.keyboard.press('Shift+F10');
  const item = page.locator('.gb-ctx-menu [data-take-back]');
  await expect(item).toHaveText('Take Back Returned Work…');
  await item.click();
  const n = at.back.length;
  await expect(page.locator('#confirm-title')).toHaveText('Take Back ' + n + ' Grades?');
  await expect(page.locator('.confirm-message')).toContainText(at.first);
  await expect(page.locator('.confirm-message')).toContainText(
    "They won't see these grades or feedback until you return them again.",
  );
  await expect(page.locator('#confirm-ok-btn')).toHaveText('Take Back ' + n);
  await page.locator('#confirm-cancel-btn').click();
  expect(await state(page, at.back[0], at.aid)).toBe('returned');
  await head.focus();
  await page.keyboard.press('Shift+F10');
  await page.locator('.gb-ctx-menu [data-take-back]').click();
  await page.locator('#confirm-ok-btn').click();
  for (const sid of at.back) expect(await state(page, sid, at.aid)).toBe('draft');
});

test('the grader offers Take Back for a returned student', async ({ page }) => {
  const at = await openDemo(page);
  const cell = cellOf(page, at.back[0], at.aid);
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const btn = page.locator('#grader-overlay .grader-return-take-back');
  await expect(btn).toHaveText(/Take Back/);
  await expect(page.locator('#grader-overlay .grader-returned')).toBeVisible();
  await btn.click();
  await expect(page.locator('#undo-toast')).toContainText('Taking back from');
  // While it waits on Undo the grader offers it no more.
  await expect(btn).toHaveCount(0);
});
