import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* A student's two Overall Comment boxes on the Assignments page are one comment (teacher/assign-inputs.js,
   _overallCommentChanged).

   Demo Mode's Science 8, with a new piece on the lab rubric and a competency outside it: the class list draws two
   blocks a student, the rubric's and the competency's, and each ends with an Overall Comment box. They were not
   kept in step: a comment typed and saved in one left the other holding the old text, and a click into that one
   and out again saved the old text (nothing) over the comment. Here, with a real keyboard and real clicks: the
   other box shows each key as it is typed; a click into it and out writes nothing, in both directions; the
   comment is still there after a reload; clearing it on purpose still clears it; and the next student's boxes are
   never touched. The rest is tests/assign-overall-comment-twins.test.js. */

const AID = 'e2e-twin-boxes';
const TEXT = 'Clear labels on every part.';

const PIECE = aid => {
  const cid = 'sci8';
  const list = getAssessments(cid);
  const lab = list.find(a => a.rubricId === 'rub_sci8_lab');
  const ids = sortStudents(getStudents(cid), 'lastName').map(s => s.id);
  const inRubric = new Set(getRubricById(cid, lab.rubricId).criteria.flatMap(c => c.tagIds || []));
  const outside = getAllTags(cid).find(t => !inRubric.has(t.id) && !lab.tagIds.includes(t.id));
  saveAssessments(
    cid,
    list.concat([
      {
        id: aid,
        title: 'Regions Notes',
        date: courseToday(cid),
        type: 'summative',
        created: new Date().toISOString(),
        tagIds: lab.tagIds.concat([outside.id]),
        rubricId: lab.rubricId,
      },
    ]),
  );
  return { ids };
};

const card = page => page.locator('#ac-' + AID);
const blocks = (page, sid) => card(page).locator(`.rsg-student[data-status-student="${sid}"]`);
const boxOf = (page, sid, n) => blocks(page, sid).nth(n).locator('.rsg-overall-comment');
const saved = (page, sid) => page.evaluate(([aid, s]) => getScoreComment('sci8', s, aid), [AID, sid]);
// Out of a box the ordinary way: a click on the block's own name, which does nothing else.
const clickAway = (page, sid, n) => blocks(page, sid).nth(n).locator('.rsg-student-name').first().click();

async function openCard(page) {
  await page.goto('/assignments?course=sci8');
  await appBooted(page);
  if (!(await card(page).evaluate(el => el.classList.contains('open'))))
    await page.locator(`[data-action="toggleAssess"][data-aid="${AID}"]`).click();
  await expect(card(page).locator('.rsg-student').first()).toBeVisible();
}

async function openList(page) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0, null, {
    timeout: 15000,
  });
  const info = await page.evaluate(PIECE, AID);
  await openCard(page);
  return info;
}

for (const [typedIn, visited] of [
  [0, 1],
  [1, 0],
]) {
  test(`a comment typed in block ${typedIn + 1} is not wiped by a click into block ${visited + 1}’s box and out again`, async ({
    page,
  }) => {
    const info = await openList(page);
    const [sid, next] = info.ids;
    await expect(blocks(page, sid)).toHaveCount(2);
    const typed = boxOf(page, sid, typedIn);
    const other = boxOf(page, sid, visited);
    await typed.click();
    await page.keyboard.type(TEXT.slice(0, 5), { delay: 5 });
    // The other block's box is the same comment: it shows it as it is typed, marked as holding text.
    await expect(other).toHaveValue(TEXT.slice(0, 5));
    await expect(other).toHaveClass(/has-text/);
    await page.keyboard.type(TEXT.slice(5), { delay: 5 });
    await expect(other).toHaveValue(TEXT);
    // Left the ordinary way, and saved.
    await clickAway(page, sid, typedIn);
    await expect.poll(() => saved(page, sid)).toBe(TEXT);
    // Into the other box and out again without a key, then long enough for any save to have run.
    await other.click();
    await clickAway(page, sid, visited);
    await page.waitForTimeout(1200);
    expect(await saved(page, sid)).toBe(TEXT);
    await expect(typed).toHaveValue(TEXT);
    await expect(other).toHaveValue(TEXT);
    // And back through the first one.
    await typed.click();
    await clickAway(page, sid, typedIn);
    await page.waitForTimeout(1200);
    expect(await saved(page, sid)).toBe(TEXT);
    // The next student's boxes were never touched.
    await expect(boxOf(page, next, 0)).toHaveValue('');
    await expect(boxOf(page, next, 1)).toHaveValue('');
    expect(await saved(page, next)).toBe('');
    // It is there after a reload, in both boxes.
    await openCard(page);
    await expect(boxOf(page, sid, 0)).toHaveValue(TEXT);
    await expect(boxOf(page, sid, 1)).toHaveValue(TEXT);
    expect(await saved(page, sid)).toBe(TEXT);
  });
}

test('saved by the typing timer and left by Tab: the other box’s visit writes nothing, and clearing it on purpose clears both', async ({
  page,
}) => {
  const info = await openList(page);
  const sid = info.ids[0];
  const one = boxOf(page, sid, 0);
  const two = boxOf(page, sid, 1);
  await one.click();
  await page.keyboard.type(TEXT, { delay: 5 });
  // Still in the box: the timer saves what is typed.
  await expect.poll(() => saved(page, sid)).toBe(TEXT);
  await page.keyboard.press('Tab');
  await two.click();
  await clickAway(page, sid, 1);
  await page.waitForTimeout(1200);
  expect(await saved(page, sid)).toBe(TEXT);
  // Changed in the second box: the first follows key by key.
  await two.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Well done.', { delay: 5 });
  await expect(one).toHaveValue(TEXT + ' Well done.');
  await clickAway(page, sid, 1);
  await expect.poll(() => saved(page, sid)).toBe(TEXT + ' Well done.');
  // Emptied on purpose in the first: both are empty and the comment is gone.
  await one.fill('');
  await expect(two).toHaveValue('');
  await expect(two).not.toHaveClass(/has-text/);
  await clickAway(page, sid, 0);
  await expect.poll(() => saved(page, sid)).toBe('');
  await two.click();
  await clickAway(page, sid, 1);
  await page.waitForTimeout(1200);
  expect(await saved(page, sid)).toBe('');
});
