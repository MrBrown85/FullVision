import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* An open card on the Assignments page ends with its Return N Graded again (teacher/assign-return-ends.js).

   Colin, Dec 15 2026, on a long group piece: after grading the last group he "had to scroll all the way to the top
   to return it". The header's button is drawn a second time at the end of the card's list, under the same rule.

   Demo Mode's Science 8 (its Student Page is on and it returns grades When I Return Them), with a new piece added.
   What needs a real browser is here: at the end of a card taller than the window the button is in view with no
   scroll up, one click and the question return the drafts, and the page stays where the teacher is; a card with
   nothing to return ends with nothing and no gap; every kind of card has it, at the right, and its words fit in a
   wide font; and an empty Overall Comment with the comment bank under it leaves the card inside the window. When
   the two buttons come, change and go, and who is returned: tests/assignments-return.test.js. */

const AID = 'e2e-return-at-end';
// A wide face as a Chromebook, Windows or CI's Linux draws it, forced on every element (docs/testing.md).
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

/* The piece, by kind: 'group' (groups of four on the Advanced lab rubric: taller than any window), 'points' (group
   work by points), 'ptsind' and 'ci' (each student their own row: points, Complete/Incomplete) and 'ind' (each
   student their own, on the rubric). */
const PIECE = ([aid, kind]) => {
  const cid = 'sci8';
  const list = getAssessments(cid);
  const lab = list.find(a => a.rubricId === 'rub_sci8_lab');
  const ids = sortStudents(getStudents(cid), 'lastName').map(s => s.id);
  const fours = [];
  for (let i = 0; i < ids.length; i += 4) fours.push(ids.slice(i, i + 4));
  const rubric = { tagIds: lab.tagIds.slice(), rubricId: lab.rubricId };
  const points = { tagIds: lab.tagIds.slice(0, 1), scoreMode: 'points', maxPoints: 10 };
  const kinds = {
    group: { title: 'Regions Presentation', ...rubric, collaboration: 'group', groups: fours },
    points: { title: 'Regions Poster', ...points, collaboration: 'group', groups: fours },
    ptsind: { title: 'Regions Quiz', ...points },
    ci: { title: 'Exit Ticket', tagIds: lab.tagIds.slice(0, 1), scoreMode: 'complete', maxPoints: 1 },
    ind: { title: 'Regions Essay', ...rubric },
  };
  const piece = kinds[kind];
  saveAssessments(
    cid,
    list.concat([{ id: aid, date: courseToday(cid), type: 'summative', created: new Date().toISOString(), ...piece }]),
  );
  return { ids, groups: piece.groups || null, holds: GradeState.holds(getReturnSettings(cid)) };
};

async function openCard(page, kind, wide) {
  await page.setViewportSize({ width: 1280, height: 720 });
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
  const info = await page.evaluate(PIECE, [AID, kind]);
  expect(info.holds).toBe(true);
  await page.goto('/assignments?course=sci8');
  await appBooted(page);
  if (wide) await page.addStyleTag({ content: WIDE });
  await page.locator(`[data-action="toggleAssess"][data-aid="${AID}"]`).click();
  await expect(card(page).locator('.rsg-student, .ldg-row').first()).toBeVisible();
  // The card's own opening has finished before anything is measured.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
        .map(a => a.finished.catch(() => {})),
    ),
  );
  return info;
}

const card = page => page.locator('#ac-' + AID);
const top = page => card(page).locator('.assess-header .assess-return-btn');
const foot = page => card(page).locator('.assess-body > .assess-return-foot');
const end = page => foot(page).locator('.assess-return-btn');
const topOf = el => el.evaluate(e => e.getBoundingClientRect().top);
const states = (page, ids) =>
  page.evaluate(([aid, sids]) => sids.map(sid => GradeState.stateOf('sci8', sid, aid)), [AID, ids]);

test('a group piece taller than the window: after grading the last group, Return N Graded is in view at the end, returns the group, and the page stays put', async ({
  page,
}) => {
  const at = await openCard(page, 'group');
  const members = at.groups[at.groups.length - 1];
  const last = card(page).locator('.rsg-student').last();
  const row = last.locator('.rsg-criterion-row').last();
  // Nothing to return yet: neither end has a button.
  await expect(card(page).locator('.assess-return-btn')).toHaveCount(0);
  await row.locator('.rsg-level.l3').click();
  await expect(end(page)).toHaveText('Return ' + members.length + ' Graded');
  await expect(top(page)).toHaveText('Return ' + members.length + ' Graded');
  // The card's header, with the button there was before, is far above the window; the one at the end is in it,
  // and bringing it into view never moved the page up.
  const before = await topOf(row);
  await end(page).scrollIntoViewIfNeeded();
  expect(await topOf(row)).toBeLessThanOrEqual(before);
  await expect(end(page)).toBeInViewport({ ratio: 1 });
  await expect(top(page)).not.toBeInViewport();
  expect(await topOf(card(page).locator('.assess-header'))).toBeLessThan(-720);
  // It is the header's button: tinted, as high, and at the right of the card's body.
  const look = el =>
    el.evaluate(e => {
      const s = getComputedStyle(e);
      return [s.backgroundColor, s.color, s.height, s.borderRadius, s.fontSize, s.fontWeight].join(' ');
    });
  expect(await look(end(page))).toBe(await look(top(page)));
  expect(
    await end(page).evaluate(e => {
      const body = e.closest('.assess-body');
      const inner = body.getBoundingClientRect().right - parseFloat(getComputedStyle(body).paddingRight);
      return Math.abs(e.getBoundingClientRect().right - inner) <= 1 && e.scrollWidth <= e.clientWidth;
    }),
  ).toBe(true);

  const here = await topOf(row);
  await end(page).click();
  await expect(page.locator('.confirm-overlay .confirm-title')).toHaveText('Return ' + members.length + ' Grades Now?');
  await page.locator('#confirm-ok-btn').click();
  await expect(card(page).locator('.assess-return-btn')).toHaveCount(0);
  expect(await states(page, members)).toEqual(members.map(() => 'returned'));
  // The page is where the teacher was: the row just graded has moved by no more than the button's own line (it
  // went, and a page scrolled to its very end closes up by that much), and the header is still far above.
  await expect(row).toBeInViewport();
  expect(Math.abs((await topOf(row)) - here)).toBeLessThanOrEqual(44);
  expect(await topOf(card(page).locator('.assess-header'))).toBeLessThan(-600);
  // The keys are on the card's next button, without the page going to it.
  expect(await page.evaluate(() => !!document.activeElement.closest('.assess-header-actions'))).toBe(true);
  await expect(card(page)).toHaveClass(/open/);
});

test('a card with nothing to return ends with nothing: no button and no gap', async ({ page }) => {
  await openCard(page, 'group');
  await expect(card(page).locator('.assess-return-btn')).toHaveCount(0);
  await expect(foot(page)).toHaveCount(1);
  await expect(foot(page)).toBeHidden();
  // The list ends where it did: the body's last drawn part is the grading, 16 px from the card's edge.
  expect(
    await card(page).evaluate(c => {
      const body = c.querySelector('.assess-body');
      const lastDrawn = [...body.children].filter(el => el.getBoundingClientRect().height > 0).pop();
      return Math.round(body.getBoundingClientRect().bottom - lastDrawn.getBoundingClientRect().bottom);
    }),
  ).toBe(16);
});

/* One grade given in the card's last row, by kind. */
const GRADE = {
  points: c => c.locator('.ldg-pts-input').last(),
  ptsind: c => c.locator('.ldg-pts-input').last(),
  ci: c => c.locator('[data-action="setCompletion"][data-mark="complete"]').last(),
  ind: c => c.locator('.rsg-student').last().locator('.rsg-criterion-row').last().locator('.rsg-level.l3'),
};
for (const wide of [false, true]) {
  for (const kind of Object.keys(GRADE)) {
    test(
      (wide ? 'In a wide font, ' : '') + kind + ': the card ends with the header’s Return N Graded, at the right',
      async ({ page }) => {
        await openCard(page, kind, wide);
        await expect(card(page).locator('.assess-return-btn')).toHaveCount(0);
        const control = GRADE[kind](card(page));
        if (kind === 'points' || kind === 'ptsind') {
          await control.fill('7');
          await control.press('Tab');
        } else await control.click();
        await expect(card(page).locator('.assess-return-btn')).toHaveCount(2);
        await expect(end(page)).toHaveText(await top(page).textContent());
        await expect(end(page)).toHaveText(/^Return \d+ Graded$/);
        expect(
          await end(page).evaluate(e => {
            const body = e.closest('.assess-body');
            const box = e.getBoundingClientRect();
            const inner = body.getBoundingClientRect().right - parseFloat(getComputedStyle(body).paddingRight);
            return {
              last: e.parentNode === body.lastElementChild,
              right: Math.abs(box.right - inner) <= 1,
              inside: box.left >= body.getBoundingClientRect().left,
              fits: e.scrollWidth <= e.clientWidth,
              page: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
            };
          }),
        ).toEqual({ last: true, right: true, inside: true, fits: true, page: true });
        await end(page).click();
        await page.locator('#confirm-ok-btn').click();
        await expect(card(page).locator('.assess-return-btn')).toHaveCount(0);
      },
    );
  }
}

/* The live bug of Dec 15 2026: the comment bank's chips under an empty Overall Comment counted as the narrowest
   the card could be, so the card grew wider than the window (1,334 px in a 1,280 px window). Demo Mode's lab
   rubric holds two overall comments. */
for (const wide of [false, true]) {
  test(
    (wide ? 'In a wide font, a' : 'A') + ' click into an empty Overall Comment leaves the card inside the window',
    async ({ page }) => {
      await openCard(page, 'group', wide);
      const widths = () =>
        card(page).evaluate(c => ({
          card: Math.round(c.getBoundingClientRect().width),
          inside: c.getBoundingClientRect().right <= document.documentElement.clientWidth,
          page: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        }));
      const was = await widths();
      expect(was).toMatchObject({ inside: true, page: true });
      const box = card(page).locator('.rsg-overall-comment').first();
      await box.click();
      await expect(card(page).locator('.rsg-overall .rsg-crit-bank-box').first()).toBeVisible();
      expect(await widths()).toEqual(was);
    },
  );
}
