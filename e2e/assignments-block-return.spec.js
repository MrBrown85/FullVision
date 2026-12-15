import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* A block's own Return on the Assignments page's class list (teacher/assign-block-return.js).

   Colin, Dec 15 2026, on a group piece with a three-criterion Advanced rubric: "there needs to be a button to
   return a grade/feedback on group assignments more easily. i had to scroll all the way to the top to return it.
   as soon as i start typing feedback or click a rubric or whatever, a button should appear either above or below
   the rubric for me to return."

   Demo Mode's Science 8 (its Student Page is on and it returns grades When I Return Them), with a new group piece
   on the Advanced lab rubric, so a group's block is taller than the window, and one graded by points, seven groups
   long. What needs a real browser is here: Return comes up in the window, under the last criterion, without the
   page or the comment's box moving; it is there at the first key; one click returns the group in place, with what
   was typed; the place stays under the pointer when a comment box closes above it; the keyboard reaches it, by Tab
   and by the comments' own walk; a ledger's rows are as wide as they were, a group's row has its Return on its
   members' line and the list ends with Return N Graded; a comment in one of a student's two blocks is not wiped
   by a Return in the other; a score saved at the limit is not returned on the same press; work out for revision
   shows no Return; To Return keeps the teacher's place; it works with the network off and shows no banner; a
   touch gets 44 px to press; it fits at each width and in a wide font; and the phone's Return never leaves the
   window. The states, who a Return returns and what a class that holds no grades
   draws are tests/assign-block-return.test.js. */

const AID = 'e2e-group-return';
// A wide face as a Chromebook, Windows or CI's Linux draws it, forced on every element (docs/testing.md).
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

/* The piece, by kind: 'group' (two groups of two on the Advanced lab rubric), 'points' (group work by points,
   seven groups of about four), 'ptsind' and 'ci' (each student their own row: points, Complete/Incomplete), 'two'
   (each student their own, on the rubric and a competency outside it: two blocks a student) and 'ind' (each
   student their own, on the rubric). */
const PIECE = ([aid, kind]) => {
  const cid = 'sci8';
  const list = getAssessments(cid);
  const lab = list.find(a => a.rubricId === 'rub_sci8_lab');
  const ids = sortStudents(getStudents(cid), 'lastName').map(s => s.id);
  const fours = [];
  for (let i = 0; i < ids.length; i += 4) fours.push(ids.slice(i, i + 4));
  const rubric = { tagIds: lab.tagIds.slice(), rubricId: lab.rubricId };
  const inRubric = new Set(getRubricById(cid, lab.rubricId).criteria.flatMap(c => c.tagIds || []));
  const outside = getAllTags(cid).find(t => !inRubric.has(t.id) && !lab.tagIds.includes(t.id));
  const kinds = {
    group: {
      title: 'Regions Presentation',
      ...rubric,
      collaboration: 'group',
      groups: [ids.slice(0, 2), ids.slice(2, 4)],
    },
    points: {
      title: 'Regions Poster',
      tagIds: lab.tagIds.slice(0, 1),
      scoreMode: 'points',
      maxPoints: 10,
      collaboration: 'group',
      groups: fours,
    },
    ptsind: { title: 'Regions Quiz', tagIds: lab.tagIds.slice(0, 1), scoreMode: 'points', maxPoints: 10 },
    ci: { title: 'Exit Ticket', tagIds: lab.tagIds.slice(0, 1), scoreMode: 'complete', maxPoints: 1 },
    two: { title: 'Regions Notes', tagIds: lab.tagIds.concat([outside.id]), rubricId: lab.rubricId },
    ind: { title: 'Regions Essay', ...rubric },
  };
  const piece = kinds[kind || 'group'];
  saveAssessments(
    cid,
    list.concat([{ id: aid, date: courseToday(cid), type: 'summative', created: new Date().toISOString(), ...piece }]),
  );
  return { cid, ids, groups: piece.groups || null, holds: GradeState.holds(getReturnSettings(cid)) };
};

async function openList(page, { wide, kind } = {}) {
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
  const info = await page.evaluate(PIECE, [AID, kind || 'group']);
  expect(info.holds).toBe(true);
  await page.goto('/assignments?course=sci8');
  await appBooted(page);
  if (wide) await page.addStyleTag({ content: WIDE });
  await page.locator(`[data-action="toggleAssess"][data-aid="${AID}"]`).click();
  await expect(card(page).locator('.rsg-student, .ldg-row').first()).toBeVisible();
  // The card's own opening has finished before anything is measured.
  await settled(page);
  // The page is loaded at full speed; what the test then does can run slowed (docs/testing.md, Timing).
  if (process.env.FV_SLOW && page.context().browser().browserType().name() === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_SLOW) });
  }
  return info;
}

const card = page => page.locator('#ac-' + AID);
const group = (page, n) =>
  card(page)
    .locator('.rsg-student')
    .nth(n - 1);
const place = block => block.locator('.rsg-return');
const lastRow = block => block.locator('.rsg-criterion-row').last();
const box = el => el.evaluate(e => e.getBoundingClientRect().toJSON());
const settled = page =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
        .map(a => a.finished.catch(() => {})),
    ),
  );
const states = (page, ids) =>
  page.evaluate(([aid, sids]) => sids.map(sid => GradeState.stateOf('sci8', sid, aid)), [AID, ids]);
const comments = (page, ids) =>
  page.evaluate(([aid, sids]) => sids.map(sid => getScoreComment('sci8', sid, aid)), [AID, ids]);
const returnedWords = (page, sid) =>
  page.evaluate(([aid, s]) => 'Returned ' + formatShortDate(getGradeReturn('sci8', s, aid).returned_at), [AID, sid]);
// Nothing may tell the teacher about a Return but the place itself (CLAUDE.md rule 5; design.md).
const noNotice = page => expect(page.locator('.confirm-overlay, #sync-toast, #undo-toast')).toHaveCount(0);
// What a screen reader is told: one quiet line for the page, and no place is a live region of its own.
const said = page => page.locator('#rsg-return-said');
const half = n => Math.round(n * 2) / 2;

/* Where things are in the window: the box just ticked, the block's height, where the next block starts, and how
   wide the comment's box is. None of them may change when Return comes or is pressed. */
async function still(page, ticked) {
  const g1 = await box(group(page, 1));
  return {
    ticked: half((await box(ticked)).top),
    height: half(g1.height),
    next: half((await box(group(page, 2))).top),
    comment: half((await box(group(page, 1).locator('.rsg-overall-comment'))).width),
  };
}

for (const size of [
  { width: 1280, height: 720 },
  { width: 1024, height: 768 },
]) {
  for (const wide of [false, true]) {
    test(`${size.width} wide${wide ? ', in a wide font' : ''}: Return comes up under the last criterion with nothing moving, and one click returns the group in place`, async ({
      page,
      browserName,
    }) => {
      await page.setViewportSize(size);
      const info = await openList(page, { wide });
      const g1 = group(page, 1);
      const end = place(g1);
      // The block is taller than the window, and nothing in it is graded: its place is there and empty, and there
      // is no Return anywhere.
      expect((await box(g1)).height).toBeGreaterThan(size.height);
      await expect(end).toBeEmpty();
      await expect(card(page).locator('.assess-return-btn, .rsg-return-btn')).toHaveCount(0);
      await expect(card(page).locator('.rsg-return[role], .rsg-return[aria-live], .rsg-return[hidden]')).toHaveCount(0);

      // The teacher is at the last criterion: the group's name and the card's header are out of sight above.
      const row = lastRow(g1);
      await row.scrollIntoViewIfNeeded();
      const tickBox = row.locator('.rsg-checklist input[type="checkbox"]').first();
      await expect(tickBox).toBeInViewport({ ratio: 1 });
      await expect(g1.locator('.rsg-student-name').first()).not.toBeInViewport();
      await expect(card(page).locator('.assess-title')).not.toBeInViewport();
      const before = await still(page, tickBox);

      await tickBox.check();
      const button = end.locator('button');
      await expect(button).toHaveText('Return');
      // In the window with no scrolling, under the criterion just graded, and nothing moved or changed width to
      // make room for it: the place was kept for it.
      await expect(button).toBeInViewport({ ratio: 1 });
      expect(await still(page, tickBox)).toEqual(before);
      const at = await box(button);
      const rowAt = await box(row);
      expect(at.top).toBeGreaterThanOrEqual(rowAt.bottom);
      expect(at.top - rowAt.bottom).toBeLessThan(40);
      // The card's own Return N Graded is where it always was: above, out of the window.
      await expect(card(page).locator('.assess-header .assess-return-btn')).toHaveText('Return 2 Graded');
      await expect(card(page).locator('.assess-header .assess-return-btn')).not.toBeInViewport();

      // It is the card's tinted button, 32 px high, ending where the levels end; its text is not cut.
      const look = el => {
        const cs = getComputedStyle(el);
        return { fill: cs.backgroundColor, ink: cs.color };
      };
      expect(await button.evaluate(look)).toEqual(
        await card(page).locator('.assess-header .assess-return-btn').evaluate(look),
      );
      expect(at.height).toBe(32);
      expect(await button.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      const levels = await box(row.locator('.rsg-levels'));
      expect(Math.abs(at.right - levels.right)).toBeLessThan(1);
      const comment = await box(g1.locator('.rsg-overall-comment'));
      expect(comment.right).toBeLessThan(at.left);
      expect(comment.width).toBeGreaterThan(300);
      await expect(button).toHaveAccessibleName('Return, Group 1, Regions Presentation');
      await noNotice(page);
      await expect(said(page)).toHaveText('');

      // One click: both members have their grade, the place says so, and still nothing has moved.
      await button.click();
      const words = await returnedWords(page, info.ids[0]);
      await expect(end).toHaveText(words);
      await expect(end.locator('button')).toHaveCount(0);
      await expect(g1.locator('.ret-mark').first()).toHaveText(words);
      expect(await states(page, info.ids.slice(0, 4))).toEqual(['returned', 'returned', null, null]);
      expect(await still(page, tickBox)).toEqual(before);
      await noNotice(page);
      await expect(said(page)).toHaveText('Returned to Group 1');
      // The words fit their place, inside the block.
      expect(await end.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect((await box(end)).right).toBeLessThanOrEqual((await box(g1)).right);
      await expect(card(page).locator('.assess-header .assess-return-btn')).toHaveCount(0);

      // The focus is where the button was, and the keyboard goes on into the next group.
      await expect(end).toBeFocused();
      // Safari's Tab passes buttons by unless the Mac is set to tab to every control, so the walk is Chromium's.
      if (browserName === 'chromium') {
        await page.keyboard.press('Tab');
        expect(await page.evaluate(() => !!document.activeElement.closest('.rsg-student'))).toBe(true);
        expect(await group(page, 2).evaluate(el => el.contains(document.activeElement))).toBe(true);
      }
    });
  }
}

test('Return is there at the first key, and the comment’s box never changes width: an overall comment, then a comment on a criterion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const info = await openList(page);
  const g1 = group(page, 1);
  const comment = g1.locator('.rsg-overall-comment');
  const wide = async () => half((await box(g1)).width);
  const boxWide = async () => half((await box(comment)).width);
  const width = await wide();
  const boxWidth = await boxWide();
  await comment.click();
  // The box grows to three lines when it is clicked, as it always has; measure once it has.
  await settled(page);
  // The rubric's bank offers its overall comments under the empty box. Their text is long, and it used to set how
  // narrow the card could be: the card grew past the window and every row above was laid out again.
  await expect(g1.locator('.rsg-overall .rsg-crit-bank-chip').first()).toBeVisible();
  expect(await wide()).toBe(width);
  expect((await box(card(page))).right).toBeLessThanOrEqual(1280);
  const where = async () => {
    const c = await box(comment);
    return {
      top: Math.round(c.top),
      left: Math.round(c.left),
      width: half(c.width),
      next: Math.round((await box(group(page, 2))).top),
    };
  };
  const before = await where();
  expect(before.width).toBe(boxWidth);
  await expect(place(g1)).toBeEmpty();

  // One key: Return is there before the box has saved anything (it saves 0.8 s after the last key).
  await page.keyboard.type('C');
  const first = await page.evaluate(
    ([aid, sid]) => ({
      button: !!document.querySelector('#ac-' + aid + ' .rsg-student .rsg-return .rsg-return-btn'),
      saved: getScoreComment('sci8', sid, aid),
    }),
    [AID, info.ids[0]],
  );
  expect(first.button).toBe(true);
  // A slowed machine can take longer than the save's delay to answer, so only a machine at speed is asked.
  if (!process.env.FV_SLOW) expect(first.saved).toBe('');
  expect(await where()).toEqual(before);
  // Deleted again: there is nothing to return.
  await page.keyboard.press('Backspace');
  await expect(place(g1)).toBeEmpty();

  // A long comment: the box keeps its width from the first key to the save, so no word moves to another line.
  const long =
    'Clear slides, and every picture earned its place. Next time keep each slide under twenty words so the room listens to you and not the screen behind you, and';
  await comment.pressSequentially(long, { delay: 5 });
  const button = place(g1).locator('button');
  await expect(button).toHaveText('Return');
  await button.evaluate(el => {
    el._same = true;
  });
  expect(await where()).toEqual(before);
  await expect.poll(async () => (await comments(page, info.ids.slice(0, 1)))[0]).toBe(long);
  // Saved: the very same button, the same width, and the typing still lands in the box.
  expect(await button.evaluate(el => el._same === true)).toBe(true);
  expect(await where()).toEqual(before);
  expect(await wide()).toBe(width);
  await expect(comment).toBeFocused();
  await expect(button).toBeInViewport({ ratio: 1 });
  await page.keyboard.type(' breathe.');
  await expect(comment).toHaveValue(long + ' breathe.');

  // Group 2: a comment on its last criterion.
  const g2 = group(page, 2);
  await expect(place(g2)).toBeEmpty();
  const row = lastRow(g2);
  await row.locator('[data-action="openCriterionComment"]').click();
  const input = row.locator('.rsg-crit-input');
  await input.pressSequentially('S', { delay: 5 });
  await expect(place(g2).locator('button')).toHaveText('Return');
  await input.pressSequentially('ay it to the back of the room.', { delay: 5 });
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('Say it to the back of the room.');
});

for (const how of ['the mouse', 'a press that leaves the box in use']) {
  test(`what is returned is what is typed: Return pressed inside the save’s delay, by ${how}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    const info = await openList(page);
    const g1 = group(page, 1);
    const pair = info.ids.slice(0, 2);
    await lastRow(g1).locator('.rsg-level.l3').click();
    await g1.locator('.rsg-overall-comment').click();
    await page.keyboard.type('Clear slides. Fewer words next time', { delay: 5 });
    const button = place(g1).locator('button');
    // At once: the comment's own save is still 0.8 s away.
    if (how === 'the mouse') await button.click();
    else await button.dispatchEvent('click');
    await expect(place(g1)).toHaveText(await returnedWords(page, info.ids[0]));
    expect(await comments(page, pair)).toEqual([
      'Clear slides. Fewer words next time',
      'Clear slides. Fewer words next time',
    ]);
    expect(await states(page, pair)).toEqual(['returned', 'returned']);
    // The save that was waiting finds nothing new: nothing turns into a draft again.
    await page.waitForTimeout(1300);
    expect(await states(page, pair)).toEqual(['returned', 'returned']);
    await expect(g1.locator('.ret-mark').first()).toHaveText(await returnedWords(page, info.ids[0]));
    await expect(place(g1).locator('button')).toHaveCount(0);
  });
}

test('a comment box open on a criterion closes on the click: the place stays under the pointer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const info = await openList(page);
  const g1 = group(page, 1);
  const row = lastRow(g1);
  await row.locator('.rsg-level.l3').click();
  await row.locator('[data-action="openCriterionComment"]').click();
  await row.locator('.rsg-crit-input').pressSequentially('Loud and clear', { delay: 5 });
  const button = place(g1).locator('button');
  await button.scrollIntoViewIfNeeded();
  await settled(page);
  const was = await box(button);
  const x = was.x + was.width / 2;
  const y = was.y + was.height / 2;
  await page.mouse.click(x, y);
  await expect(place(g1)).toHaveText(await returnedWords(page, info.ids[0]));
  // The box above has closed (the rows under it moved up), and the place is where the click was.
  await expect(row.locator('.rsg-crit-input')).toHaveCount(0);
  const now = await box(place(g1));
  expect(Math.abs(now.top + now.height / 2 - y)).toBeLessThan(2);
  const under = await page.evaluate(([px, py]) => !!document.elementFromPoint(px, py).closest('.rsg-return'), [x, y]);
  expect(under).toBe(true);
  expect(await states(page, info.ids.slice(0, 2))).toEqual(['returned', 'returned']);
  // The comment went back with the grade.
  expect(
    await page.evaluate(
      ([aid, sid]) => {
        const a = getAssessments('sci8').find(p => p.id === aid);
        const crit = getRubricById('sci8', a.rubricId).criteria.slice(-1)[0];
        return getRubricCriterionComment('sci8', sid, aid, crit);
      },
      [AID, info.ids[1]],
    ),
  ).toBe('Loud and clear');
});

test('the keyboard: from a box that was clicked into, Tab goes through the bank’s row to Return, and Enter returns the group', async ({
  page,
  browserName,
}) => {
  // Safari's Tab passes buttons by unless the Mac is set to tab to every control.
  test.skip(browserName !== 'chromium', 'Tab reaches buttons in Chromium; Safari follows the Mac’s keyboard setting');
  await page.setViewportSize({ width: 1280, height: 720 });
  const info = await openList(page);
  const g1 = group(page, 1);
  await g1.locator('.rsg-overall-comment').click();
  await page.keyboard.type('Clear slides.', { delay: 5 });
  const button = place(g1).locator('button');
  await expect(button).toBeVisible();
  // The comment, then its bank's controls, then Return: the order they are in on the page.
  const order = await g1
    .locator('.rsg-overall')
    .evaluate(el => Array.from(el.children).map(c => c.className.split(' ')[0]));
  expect(order).toEqual(['rsg-overall-comment', 'rsg-crit-bank-box', 'rsg-return']);
  const met = [];
  for (let i = 0; i < 12 && !(await button.evaluate(el => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
    met.push(await page.evaluate(() => document.activeElement.className.split(' ')[0]));
    expect(await g1.evaluate(el => el.contains(document.activeElement))).toBe(true);
  }
  await expect(button).toBeFocused();
  expect(met.slice(0, 2)).toEqual(['rsg-crit-bank-label', 'rsg-crit-bank-add']);
  expect(met[met.length - 1]).toBe('rsg-return-btn');
  // The bank's row is still there: going on to Return is not leaving the comment's line.
  await expect(g1.locator('.rsg-overall .rsg-crit-bank-box')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(place(g1)).toHaveText(await returnedWords(page, info.ids[0]));
  await expect(place(g1)).toBeFocused();
  expect(await states(page, info.ids.slice(0, 2))).toEqual(['returned', 'returned']);
  expect(await comments(page, info.ids.slice(0, 2))).toEqual(['Clear slides.', 'Clear slides.']);
  await noNotice(page);
  // Returned: the bank's row has gone with the button.
  await expect(g1.locator('.rsg-overall .rsg-crit-bank-box')).toHaveCount(0);

  // Group 2: from the bank's own button, the focus goes off the comment's line: the row goes too.
  const g2 = group(page, 2);
  await g2.locator('.rsg-overall-comment').click();
  await page.keyboard.type('Louder.', { delay: 5 });
  await page.keyboard.press('Tab');
  await expect(g2.locator('.rsg-crit-bank-label')).toBeFocused();
  await expect(g2.locator('.rsg-overall .rsg-crit-bank-box')).toHaveCount(1);
  await lastRow(g2).locator('.rsg-level.l2').click();
  await expect(g2.locator('.rsg-overall .rsg-crit-bank-box')).toHaveCount(0);
});

test('the comments’ own Tab walk stops at Return: the last criterion’s comment, the Overall Comment, Return, then the next group', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openList(page);
  const g1 = group(page, 1);
  const row = lastRow(g1);
  await row.locator('.rsg-level.l3').click();
  await row.locator('[data-action="openCriterionComment"]').click();
  await expect(row.locator('.rsg-crit-input')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(g1.locator('.rsg-overall-comment')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(place(g1).locator('button')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(g1.locator('.rsg-overall-comment')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(group(page, 2).locator('.rsg-criterion-row').first().locator('.rsg-crit-input')).toBeFocused();
});

/* A ledger's rows. The rule: at every width and in both fonts the comment's box is exactly as wide as it is in a
   class that holds no grades (which draws what main draws), nothing is covered and nothing is cut. */
const LEDGER_WIDTHS = [1280, 1024, 820, 744];
// True when the middle of `el` is `el` itself (nothing lies over it) and it is inside the card.
const clear = (page, el) =>
  el.evaluate((e, aid) => {
    const r = e.getBoundingClientRect();
    const c = document.getElementById('ac-' + aid).getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      onTop: top === e || e.contains(top),
      inside: r.left >= c.left && r.right <= c.right + 0.5,
      whole: e.scrollWidth <= e.clientWidth,
    };
  }, AID);
const ALL_CLEAR = { onTop: true, inside: true, whole: true };
// The same rows drawn as main draws them (a class that holds no grades), measured, and the class put back.
// The same rows drawn as main draws them (a class that holds no grades), read by `read`, and the class put back.
const asOnMain = (page, read) =>
  page.evaluate(
    ([fn, aid]) => {
      const draw = when => {
        saveReturnSettings('sci8', { return_grades: when });
        window.PageAssignments.render();
      };
      draw('on_save');
      const out = new Function('aid', 'return (' + fn + ')(aid)')(aid);
      draw('on_return');
      return out;
    },
    [read.toString(), AID],
  );
// Each comment's box: how wide it is, whether it can be clicked at its middle, and whether it is inside the card.
const boxes = aid => {
  const c = document.getElementById('ac-' + aid).getBoundingClientRect();
  return Array.from(document.querySelectorAll('#ac-' + aid + ' .ldg-row .rsg-overall-comment')).map(el => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      width: Math.round(r.width * 2) / 2,
      left: Math.round(r.left * 2) / 2,
      onTop: !top || top === el || !document.getElementById('ac-' + aid).contains(top),
      inside: r.right <= c.right + 0.5,
    };
  });
};

for (const kind of ['points', 'ptsind', 'ci']) {
  for (const width of LEDGER_WIDTHS) {
    test(`a ledger (${kind}) ${width} wide, in both fonts: every comment’s box is as wide as it was, and nothing is covered or cut`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await openList(page, { kind });
      const first = card(page).locator('.ldg-row').first();
      for (const wide of [false, true]) {
        if (wide) await page.addStyleTag({ content: WIDE });
        const held = await page.evaluate(boxes, AID);
        expect(held.length).toBeGreaterThan(0);
        if (kind === 'points') {
          // A group's row: the place is on its members' line, always there, whole and inside the card.
          const end = first.locator('xpath=following-sibling::*[1]').locator('.rsg-return');
          await expect(end).toHaveCount(1);
          const [at, c] = [await box(end), await box(card(page))];
          expect(at.left).toBeGreaterThanOrEqual(c.left);
          expect(at.right).toBeLessThanOrEqual(c.right + 0.5);
          expect(at.width).toBeGreaterThanOrEqual(136);
        } else {
          await expect(card(page).locator('.rsg-return')).toHaveCount(0);
        }
        // In a class that holds no grades the rows are main's rows: every box is exactly as wide, in the same
        // place, and no more covered or cut than it is there.
        expect(await asOnMain(page, boxes)).toEqual(held);
      }
    });
  }
}

for (const width of [1280, 820, 744]) {
  for (const wide of [false, true]) {
    test(`group work graded by points, ${width} wide${wide ? ', in a wide font' : ''}: the last group’s Return is on its members’ line, whole and inside the card, at the first digit`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: width > 1000 ? 720 : 1100 });
      const info = await openList(page, { kind: 'points', wide });
      const rows = card(page).locator('.ldg-row');
      await expect(rows).toHaveCount(info.groups.length);
      const last = rows.last();
      const strip = last.locator('xpath=following-sibling::*[1]');
      const end = strip.locator('.rsg-return');
      await expect(end).toBeEmpty();
      const points = last.locator('.gb-pts-input');
      await end.scrollIntoViewIfNeeded();
      const shape = async () => {
        const [r, c, m, e] = [
          await box(last),
          await box(last.locator('.rsg-overall-comment')),
          await box(strip),
          await box(end),
        ];
        return {
          top: half(r.top),
          height: half(r.height),
          comment: half(c.width),
          strip: half(m.height),
          end: [half(e.left), half(e.top)],
        };
      };
      const before = await shape();
      await points.click();
      await page.keyboard.type('8');
      const button = end.locator('button');
      await expect(button).toHaveText('Return');
      await expect(button).toBeInViewport({ ratio: 1 });
      // Nothing moved or changed size to make room: the place was kept on the members' line.
      expect(await shape()).toEqual(before);
      expect(await clear(page, button)).toEqual(ALL_CLEAR);
      expect((await box(button)).height).toBe(32);
      await expect(button).toHaveAccessibleName('Return, Group ' + info.groups.length + ', Regions Poster');
      // Pressed with the points box still in use: saved, then returned to every member of the group.
      await button.click();
      const mine = info.groups[info.groups.length - 1];
      await expect(end).toHaveText(await returnedWords(page, mine[0]));
      expect(await states(page, mine)).toEqual(mine.map(() => 'returned'));
      expect(await page.evaluate(([aid, sid]) => getPointsScore('sci8', sid, aid), [AID, mine[1]])).toBe(8);
      expect(await shape()).toEqual(before);
      expect(await end.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await expect(said(page)).toHaveText('Returned to Group ' + info.groups.length);
      await expect(end).toBeFocused();
      await noNotice(page);
    });
  }
}

test('a score typed over the limit is saved at the limit and not returned by the same click: the toast is seen first', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const info = await openList(page, { kind: 'points' });
  const last = card(page).locator('.ldg-row').last();
  const end = last.locator('xpath=following-sibling::*[1]').locator('.rsg-return');
  const mine = info.groups[info.groups.length - 1];
  await last.locator('.gb-pts-input').click();
  // 45 on a 10-point piece, meant as 4.5.
  await page.keyboard.type('45');
  await end.locator('button').click();
  await expect(page.locator('#undo-toast')).toContainText('saved as 20');
  expect(await page.evaluate(([aid, sid]) => getPointsScore('sci8', sid, aid), [AID, mine[0]])).toBe(20);
  // Nothing went to the students, and Return is still there.
  expect(await states(page, mine)).toEqual(mine.map(() => 'draft'));
  await expect(end.locator('button')).toHaveText('Return');
  await expect(said(page)).toHaveText('');
  // Undo puts the score back to none: there is nothing to return.
  await page.locator('#undo-toast button', { hasText: 'Undo' }).click();
  await expect(
    card(page).locator('.ldg-row').last().locator('xpath=following-sibling::*[1]').locator('.rsg-return'),
  ).toBeEmpty();
  expect(await states(page, mine)).toEqual(mine.map(() => null));
});

test('a ledger of one-line rows: the list ends with the card’s Return N Graded, in the window at the last row', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const info = await openList(page, { kind: 'ptsind' });
  const rows = card(page).locator('.ldg-row');
  await expect(rows).toHaveCount(info.ids.length);
  const foot = card(page).locator('.ldg-return-foot');
  await expect(foot).toBeHidden();
  const last = rows.last();
  await last.locator('.gb-pts-input').scrollIntoViewIfNeeded();
  await expect(card(page).locator('.assess-title')).not.toBeInViewport();
  await last.locator('.gb-pts-input').click();
  await page.keyboard.type('7');
  await page.keyboard.press('Tab');
  // The same button as the header's, which is out of the window above.
  const again = foot.locator('button');
  await expect(again).toHaveText('Return 1 Graded');
  await expect(again).toBeInViewport({ ratio: 1 });
  await expect(card(page).locator('.assess-header .assess-return-btn')).toHaveText('Return 1 Graded');
  await expect(card(page).locator('.assess-header .assess-return-btn')).not.toBeInViewport();
  expect(await clear(page, again)).toEqual(ALL_CLEAR);
  // The header's action: it asks first.
  await again.click();
  await expect(page.locator('.confirm-overlay .confirm-title')).toHaveText('Return 1 Grade Now?');
  await page.locator('#confirm-ok-btn').click();
  await expect(foot).toBeHidden();
  expect(await states(page, info.ids.slice(-1))).toEqual(['returned']);
});

for (const [typedIn, pressedIn] of [
  [0, 1],
  [1, 0],
]) {
  test(`a student’s two blocks: a comment typed in block ${typedIn + 1} is not wiped by Return in block ${pressedIn + 1}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const info = await openList(page, { kind: 'two' });
    const sid = info.ids[0];
    const blocks = card(page).locator(`.rsg-student[data-status-student="${sid}"]`);
    await expect(blocks).toHaveCount(2);
    await blocks.nth(0).locator('.rsg-criterion-row').first().locator('.rsg-level.l3').click();
    const typed = blocks.nth(typedIn).locator('.rsg-overall-comment');
    await typed.click();
    await page.keyboard.type('Typed in one block', { delay: 5 });
    // The other block's box is the same comment: it shows it as it is typed.
    await expect(blocks.nth(pressedIn).locator('.rsg-overall-comment')).toHaveValue('Typed in one block');
    // Left the ordinary way, and saved.
    await blocks.nth(typedIn).locator('.rsg-student-name').first().click();
    await expect.poll(async () => (await comments(page, [sid]))[0]).toBe('Typed in one block');
    const button = blocks.nth(pressedIn).locator('.rsg-return button');
    await button.scrollIntoViewIfNeeded();
    await button.click();
    await expect(blocks.nth(pressedIn).locator('.rsg-return')).toHaveText(await returnedWords(page, sid));
    await page.waitForTimeout(1300);
    expect(await comments(page, [sid])).toEqual(['Typed in one block']);
    expect(await states(page, [sid])).toEqual(['returned']);
    await expect(blocks.nth(0).locator('.rsg-overall-comment')).toHaveValue('Typed in one block');
    await expect(blocks.nth(1).locator('.rsg-overall-comment')).toHaveValue('Typed in one block');
    // Into the other box and out again, without a key: the comment is still there.
    await blocks.nth(pressedIn).locator('.rsg-overall-comment').click();
    await blocks.nth(pressedIn).locator('.rsg-student-name').first().click();
    await page.waitForTimeout(1000);
    expect(await comments(page, [sid])).toEqual(['Typed in one block']);
  });
}

test('work out for revision: typing in its block brings no Return that would return nothing', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const info = await openList(page, { kind: 'ind' });
  const sid = info.ids[0];
  const mine = () => card(page).locator(`.rsg-student[data-status-student="${sid}"]`).first();
  await lastRow(mine()).locator('.rsg-level.l3').click();
  await place(mine()).locator('button').click();
  await expect(place(mine())).toHaveText(await returnedWords(page, sid));
  // Returned for revision, nothing in yet.
  const held = await page.evaluate(
    async ([aid, s]) => {
      const ask = { what_to_fix: 'Fix the labels', revise_by: null, criterion_ids: [], keep_grade: true };
      await returnForRevision('sci8', s, aid, ask, crypto.randomUUID());
      return GraderWork.heldForRevision('sci8', s, aid);
    },
    [AID, sid],
  );
  expect(held).toBe(true);
  await page.goto('/assignments?course=sci8');
  await appBooted(page);
  if (!(await card(page).evaluate(el => el.classList.contains('open'))))
    await page.locator(`[data-action="toggleAssess"][data-aid="${AID}"]`).click();
  await expect(mine()).toBeVisible();
  await mine().locator('.rsg-overall-comment').click();
  await page.keyboard.type('F');
  await expect(place(mine()).locator('button')).toHaveCount(0);
  await page.keyboard.type('ix the labels first.', { delay: 5 });
  // Saved: a draft now, but not one a Return returns. The place says what the mark by the name says.
  await expect.poll(async () => (await comments(page, [sid]))[0]).toBe('Fix the labels first.');
  await page.waitForTimeout(300);
  await expect(place(mine()).locator('button')).toHaveCount(0);
  expect(await place(mine()).innerText()).toBe(await mine().locator('.ret-mark').first().innerText());
  // Another student's block still gets its Return at the first key.
  const other = card(page).locator(`.rsg-student[data-status-student="${info.ids[1]}"]`).first();
  await other.locator('.rsg-overall-comment').click();
  await page.keyboard.type('G');
  await expect(place(other).locator('button')).toHaveText('Return');
});

test('with To Return pressed the card stays while it has a draft: the Return is made in place and nothing moves', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const info = await openList(page);
  const g1 = group(page, 1);
  await lastRow(g1).locator('.rsg-level.l3').click();
  await lastRow(group(page, 2)).locator('.rsg-level.l2').click();
  await page.locator('.atb-show [data-show="toreturn"]').click();
  await expect(page.locator('.atb-show [data-show="toreturn"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(card(page)).toHaveClass(/open/);
  const row = lastRow(g1);
  await row.scrollIntoViewIfNeeded();
  await settled(page);
  const top = async () => Math.round((await box(row)).top);
  const before = await top();
  // The block is the one that was drawn: a list drawn again would flash, and in Safari it moves the page.
  await g1.evaluate(el => {
    el._same = true;
  });
  await place(g1).locator('button').click();
  await expect(place(g1)).toHaveText(await returnedWords(page, info.ids[0]));
  expect(await g1.evaluate(el => el._same === true)).toBe(true);
  expect(await top()).toBe(before);
  await expect(place(g1)).toBeFocused();
  await expect(place(group(page, 2)).locator('button')).toHaveText('Return');
});

test('with To Return pressed, the card’s last draft returned: the card leaves, the next card is in the window and has the focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const info = await openList(page);
  await page.locator('.atb-show [data-show="toreturn"]').waitFor();
  await lastRow(group(page, 1)).locator('.rsg-level.l3').click();
  await page.locator('.atb-show [data-show="toreturn"]').click();
  await expect(page.locator('.atb-show [data-show="toreturn"]')).toHaveAttribute('aria-pressed', 'true');
  // The card listed after this one, and one more opened further down so the list is longer than the window.
  const around = await page.evaluate(aid => {
    const ids = Array.from(document.querySelectorAll('#main .assess-card')).map(c => c.id);
    const at = ids.indexOf('ac-' + aid);
    return { next: ids[at + 1] || ids[at - 1], count: ids.length };
  }, AID);
  expect(around.count).toBeGreaterThan(1);
  const g1 = group(page, 1);
  await lastRow(g1).scrollIntoViewIfNeeded();
  await settled(page);
  expect(await page.evaluate(() => document.querySelector('main.page-main, #main').scrollTop)).toBeGreaterThanOrEqual(
    0,
  );
  await place(g1).locator('button').click();
  await expect(card(page)).toHaveCount(0);
  expect(await states(page, info.ids.slice(0, 2))).toEqual(['returned', 'returned']);
  // The teacher is not thrown to the top of nothing: the card that followed is on screen and holds the focus.
  const next = page.locator('#' + around.next);
  await expect(next.locator('.assess-header')).toBeInViewport();
  expect(await next.locator('.assess-header').evaluate(el => el.contains(document.activeElement))).toBe(true);
  await expect(said(page)).toHaveText('Returned to Group 1');
});

test('with the network off the Return is made here at once, and no banner or toast says anything', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const info = await openList(page);
  const dot = () => page.locator('#sync-indicator-dot').getAttribute('class');
  const was = await dot();
  await context.setOffline(true);
  const g1 = group(page, 1);
  await lastRow(g1).locator('.rsg-level.l4').click();
  await place(g1).locator('button').click();
  await expect(place(g1)).toHaveText(await returnedWords(page, info.ids[0]));
  expect(await states(page, info.ids.slice(0, 2))).toEqual(['returned', 'returned']);
  await noNotice(page);
  // Demo Mode sends nothing, so its dot has nothing to say either.
  expect(await dot()).toBe(was);
  await context.setOffline(false);
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, viewport: { width: 820, height: 1180 } });

  test('Return takes a press 44 px high and looks the same; a tap with the comment still in use returns what is typed', async ({
    page,
  }) => {
    const info = await openList(page);
    test.skip(
      !(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)),
      'this browser does not say the pointer is coarse with touch on',
    );
    const g1 = group(page, 1);
    await lastRow(g1).locator('.rsg-level.l3').tap();
    const button = place(g1).locator('button');
    await expect(button).toBeVisible();
    const at = await box(button);
    expect(at.height).toBe(32);
    // 6 px above and below the button are the button's too.
    const hit = await button.evaluate(el => {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const on = y => document.elementFromPoint(x, y) === el;
      return { above: on(r.top - 5), below: on(r.bottom + 5), beyond: on(r.top - 8) };
    });
    expect(hit).toEqual({ above: true, below: true, beyond: false });
    await g1.locator('.rsg-overall-comment').tap();
    await page.keyboard.type('Clear slides. Fewer words next time', { delay: 5 });
    await button.tap();
    await expect(place(g1)).toHaveText(await returnedWords(page, info.ids[0]));
    expect(await comments(page, info.ids.slice(0, 2))).toEqual([
      'Clear slides. Fewer words next time',
      'Clear slides. Fewer words next time',
    ]);
    await page.waitForTimeout(1300);
    expect(await states(page, info.ids.slice(0, 2))).toEqual(['returned', 'returned']);
  });
});

for (const size of [
  { width: 820, height: 1180 },
  { width: 744, height: 1133 },
]) {
  for (const wide of [false, true]) {
    test(`an iPad ${size.width} wide${wide ? ', in a wide font' : ''}: Return and Returned fit on the comment’s line`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      const info = await openList(page, { wide });
      const g1 = group(page, 1);
      const shape = async () => ({
        height: Math.round((await box(g1)).height),
        comment: half((await box(g1.locator('.rsg-overall-comment'))).width),
      });
      const before = await shape();
      await lastRow(g1).locator('.rsg-level.l3').click();
      const button = place(g1).locator('button');
      await expect(button).toBeVisible();
      const inside = async el => {
        const [b, g] = [await box(el), await box(g1)];
        return b.left >= g.left && b.right <= g.right + 0.5;
      };
      expect(await inside(button)).toBe(true);
      expect(await button.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      const comment = await box(g1.locator('.rsg-overall-comment'));
      const at = await box(button);
      // On the comment's own line, to its right, and the comment still has room to be read.
      expect(comment.right).toBeLessThan(at.left);
      expect(at.top).toBeGreaterThanOrEqual(comment.top);
      expect(at.bottom).toBeLessThanOrEqual(comment.bottom + 0.5);
      expect(comment.width).toBeGreaterThan(240);
      expect(await shape()).toEqual(before);
      await button.click();
      await expect(place(g1)).toHaveText(await returnedWords(page, info.ids[0]));
      expect(await inside(place(g1))).toBe(true);
      expect(await place(g1).evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await shape()).toEqual(before);
    });
  }
}

test('the phone, 375 wide: a group’s Return is in the bar under the card, in the window however far the card is scrolled', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await appBooted(page);
  await page.waitForFunction(
    () =>
      typeof getAssessments === 'function' &&
      getAssessments('sci8').length > 0 &&
      getReturnSettings('sci8').student_page === true,
    null,
    { timeout: 15000 },
  );
  await page.evaluate(PIECE, [AID, 'group']);
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  // The list opens on To Grade, the pieces with work in; this one has none.
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.locator('text=Regions Presentation').first().click();
  await expect(page.locator('#m-screen-grade-swiper')).toBeVisible();
  const first = page.locator('.m-swiper-card').first();
  // The first card is the group's: one card for its two members, which the phone calls Both.
  await expect(first.locator('.m-overall-label')).toHaveText('Comment for Both');
  await first.locator('.m-score-btn[data-score="3"]').first().click();
  const button = page.locator('#m-grade-return [data-action="m-grade-return-next"]');
  await expect(button).toBeEnabled();
  await expect(button).toBeInViewport({ ratio: 1 });
  // The bar is under the cards, not inside one, so it cannot scroll away with a long card.
  expect(await button.evaluate(el => !el.closest('.m-swiper, .m-swiper-card'))).toBe(true);
  // A shorter window, so the card is longer than its room: scrolled to its end, the bar has not gone anywhere.
  await page.setViewportSize({ width: 375, height: 520 });
  const scrolled = await first.evaluate(el => {
    let s = el;
    while (s && !(s.scrollHeight > s.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(s).overflowY)))
      s = s.parentElement;
    if (!s) return 0;
    s.scrollTop = s.scrollHeight;
    return s.scrollTop;
  });
  expect(scrolled).toBeGreaterThan(0);
  await expect(button).toBeInViewport({ ratio: 1 });
});
