import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* A rubric block's own Return on the Assignments page's class list, with Undo (teacher/assign-block-return.js).

   Colin, Dec 15 2026: "if a button that says 'return' is below one rubric, the user expects it to only return that
   rubric to that group or student ... include an undo button there if the teacher changes their mind."

   Demo Mode's Science 8 (its Student Page is on and it returns grades When I Return Them), with a new group piece
   on the Advanced lab rubric: groups of four, so the card is far taller than the window. What needs a real browser
   is here: after grading the last group its Return is in the window with no scrolling; the comment's box is as
   wide before the button shows as after; a press shows the Undo toast and sends nothing; Undo leaves the group a
   draft; left alone, only that group is returned and the other graded group is still a draft; the page does not
   move on a press, with a criterion's comment open too; ordinary Tab reaches Return after the comment bank; and it
   all fits at 1280 and 820 px in a wide font. Who is returned and when Return shows: tests/assign-block-return.test.js. */

const AID = 'e2e-block-return';
// A wide face as a Chromebook, Windows or CI's Linux draws it, forced on every element (docs/testing.md).
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function openCard(page, { wide = false, width = 1280 } = {}) {
  await page.setViewportSize({ width, height: 720 });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(
    () =>
      typeof getAssessments === 'function' &&
      getAssessments('sci8').length > 0 &&
      getReturnSettings('sci8').student_page === true,
    null,
    { timeout: 15000 },
  );
  const groups = await page.evaluate(aid => {
    const cid = 'sci8';
    const list = getAssessments(cid);
    const lab = list.find(a => a.rubricId === 'rub_sci8_lab');
    const ids = sortStudents(getStudents(cid), 'lastName').map(s => s.id);
    const fours = [];
    for (let i = 0; i < ids.length; i += 4) fours.push(ids.slice(i, i + 4));
    saveAssessments(
      cid,
      list.concat([
        {
          id: aid,
          title: 'Regions Presentation',
          date: courseToday(cid),
          type: 'summative',
          created: new Date().toISOString(),
          tagIds: lab.tagIds.slice(),
          rubricId: lab.rubricId,
          collaboration: 'group',
          groups: fours,
        },
      ]),
    );
    return GradeState.holds(getReturnSettings(cid)) ? fours : null;
  }, AID);
  expect(groups).not.toBe(null);
  await page.goto('/assignments?course=sci8');
  await appBooted(page);
  if (wide) await page.addStyleTag({ content: WIDE });
  await page.locator(`[data-action="toggleAssess"][data-aid="${AID}"]`).click();
  await expect(card(page).locator('.rsg-student').first()).toBeVisible();
  // The card's own opening has finished before anything is measured.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
        .map(a => a.finished.catch(() => {})),
    ),
  );
  return groups;
}

const card = page => page.locator('#ac-' + AID);
const group = (page, n) =>
  card(page)
    .locator('.rsg-student')
    .nth(n - 1);
const place = block => block.locator('.rsg-return');
const button = block => place(block).locator('button');
const mark = block => block.locator('.rsg-student-head .ret-mark');
const toast = page => page.locator('#undo-toast');
const box = el => el.evaluate(e => e.getBoundingClientRect().toJSON());
const states = (page, ids) =>
  page.evaluate(([aid, sids]) => sids.map(sid => GradeState.stateOf('sci8', sid, aid)), [AID, ids]);
const grade = block => block.locator('.rsg-criterion-row').last().locator('.rsg-level.l3').click();

test('the last group of a tall card: Return is in the window; Undo leaves it a draft; left alone, only that group is returned', async ({
  page,
}) => {
  const groups = await openCard(page);
  const n = groups.length;
  const first = group(page, 1);
  const last = group(page, n);
  // Another group is graded first, and stays a draft to the end.
  await grade(first);
  await expect(button(first)).toHaveText('Return');
  // Every block has its place from the start: empty, and as wide as it will be with the button in it.
  await expect(place(last)).toHaveCount(1);
  await expect(button(last)).toHaveCount(0);
  await last.locator('.rsg-criterion-row').last().scrollIntoViewIfNeeded();
  const before = { comment: await box(last.locator('.rsg-overall-comment')), place: await box(place(last)) };
  await grade(last);
  // Return came up in the window, with nothing scrolled and nothing moved.
  await expect(button(last)).toHaveText('Return');
  await expect(button(last)).toBeInViewport({ ratio: 1 });
  expect(await box(last.locator('.rsg-overall-comment'))).toEqual(before.comment);
  expect(await box(place(last))).toEqual(before.place);
  await expect(button(first)).not.toBeInViewport();
  await expect(mark(last)).toHaveText('Draft');

  // A press sends nothing: the Undo toast names the group, and the button waits.
  await button(last).click();
  await expect(toast(page)).toContainText('Returning to Group ' + n);
  await expect(page.locator('.confirm-overlay')).toHaveCount(0);
  await expect(button(last)).toHaveText('Returning…');
  await expect(button(last)).toBeDisabled();
  expect(await box(place(last))).toEqual(before.place);
  expect(await states(page, groups[n - 1])).toEqual(groups[n - 1].map(() => 'draft'));
  // Undo: still a draft, and Return is back.
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(toast(page)).toHaveCount(0);
  await expect(button(last)).toHaveText('Return');
  await expect(button(last)).toBeEnabled();
  await page.waitForTimeout(300);
  expect(await states(page, groups[n - 1])).toEqual(groups[n - 1].map(() => 'draft'));

  // Pressed again and left alone: the toast closes by itself and that group is returned.
  await button(last).click();
  await expect(toast(page)).toBeVisible();
  await expect(toast(page)).toHaveCount(0, { timeout: 9000 });
  await expect(mark(last)).toHaveText(/^Returned/);
  await expect(button(last)).toHaveCount(0);
  expect(await states(page, groups[n - 1])).toEqual(groups[n - 1].map(() => 'returned'));
  // Its place is still there, empty, and nothing on the page moved.
  expect(await box(place(last))).toEqual(before.place);
  expect(await box(last.locator('.rsg-overall-comment'))).toEqual(before.comment);
  // The other graded group is still a draft, with its own Return.
  expect(await states(page, groups[0])).toEqual(groups[0].map(() => 'draft'));
  await expect(button(first)).toHaveText('Return');
  await expect(mark(first)).toHaveText('Draft');
});

test('the first key in the Overall Comment shows Return, and what is typed goes with the grade', async ({
  page,
  browserName,
}) => {
  const groups = await openCard(page);
  const g2 = group(page, 2);
  const comment = g2.locator('.rsg-overall-comment');
  await comment.click();
  const wide = (await box(comment)).width;
  await page.keyboard.type('C');
  await expect(button(g2)).toHaveText('Return');
  expect((await box(comment)).width).toBe(wide);
  await page.keyboard.type('lear slides.');
  if (browserName === 'chromium') {
    // Ordinary Tab goes through the comment bank under the box, then to Return, and Enter presses it. (Safari's
    // Tab skips every button unless the Mac's Keyboard Navigation is on, so there the button is clicked.)
    const stops = [];
    for (let i = 0; i < 8 && !stops.includes('return'); i++) {
      await page.keyboard.press('Tab');
      stops.push(
        await page.evaluate(() => {
          const el = document.activeElement;
          return el.classList.contains('rsg-return-btn')
            ? 'return'
            : el.closest('.rsg-crit-bank-box')
              ? 'bank'
              : 'other';
        }),
      );
    }
    expect(stops[stops.length - 1]).toBe('return');
    expect(stops.slice(0, -1).every(s => s === 'bank')).toBe(true);
    await page.keyboard.press('Enter');
  } else await button(g2).click();
  await expect(toast(page)).toContainText('Returning to Group 2');
  await expect(toast(page)).toHaveCount(0, { timeout: 9000 });
  expect(await states(page, groups[1])).toEqual(groups[1].map(() => 'returned'));
  expect(await page.evaluate(([aid, sid]) => getScoreComment('sci8', sid, aid), [AID, groups[1][0]])).toBe(
    'Clear slides.',
  );
  expect(await states(page, groups[0])).not.toContain('returned');
});

test('with a criterion’s comment open in the block, a press does not move the page or the button', async ({ page }) => {
  await openCard(page);
  const g2 = group(page, 2);
  await g2.locator('.rsg-criterion-row').last().locator('.rsg-crit-comment').click();
  await page.locator('#crit-comment-input').fill('Label the axes.');
  // The first key in the criterion's box showed Return.
  await expect(button(g2)).toHaveText('Return');
  await button(g2).scrollIntoViewIfNeeded();
  const at = (await box(button(g2))).top;
  await button(g2).click();
  await expect(toast(page)).toContainText('Returning to Group 2');
  await page.waitForTimeout(300);
  expect(Math.abs((await box(button(g2))).top - at)).toBeLessThanOrEqual(1);
  // Still in the window (to the pixel the page's scroll can be set to).
  await expect(button(g2)).toBeInViewport({ ratio: 0.9 });
  await expect(page.locator('.rsg-crit-edit')).toHaveCount(0);
});

for (const width of [1280, 820]) {
  test(`in a wide font at ${width} px the button fits its place, and the comment’s box never changes width`, async ({
    page,
  }) => {
    await openCard(page, { wide: true, width });
    const g1 = group(page, 1);
    const comment = g1.locator('.rsg-overall-comment');
    const was = await box(comment);
    await grade(g1);
    await expect(button(g1)).toHaveText('Return');
    const fits = () =>
      button(g1).evaluate(b => {
        const p = b.closest('.rsg-return').getBoundingClientRect();
        const c = b.closest('.assess-card').getBoundingClientRect();
        const r = b.getBoundingClientRect();
        return {
          words: b.scrollWidth <= b.clientWidth,
          inPlace: r.left >= p.left - 0.5 && r.right <= p.right + 0.5,
          inCard: p.right <= c.right,
          page: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        };
      });
    expect(await fits()).toEqual({ words: true, inPlace: true, inCard: true, page: true });
    expect((await box(comment)).width).toBe(was.width);
    await button(g1).click();
    await expect(button(g1)).toHaveText('Returning…');
    expect(await fits()).toEqual({ words: true, inPlace: true, inCard: true, page: true });
    expect((await box(comment)).width).toBe(was.width);
    // The toast is inside the window and over nothing of the block's line.
    expect(
      await toast(page).evaluate(t => {
        const r = t.getBoundingClientRect();
        return r.left >= 0 && r.right <= document.documentElement.clientWidth;
      }),
    ).toBe(true);
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(button(g1)).toHaveText('Return');
  });
}
