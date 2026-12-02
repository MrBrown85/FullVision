import { test, expect } from '@playwright/test';

/* Groups Asking on the phone (docs/plans/audio-submissions-plan.md, G3; artboard 72): the "3 Groups Asking" pill on
   the Grade tab's assignment row opens the list as a bottom sheet: OK All, and per group Say No, Change and OK.
   Demo Mode's Science 8, Light Refraction Lab. At 390 and 320 wide. */

const AID = 'sci8a21';

async function setUp(page, { flag = true } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(on => localStorage.setItem('fv-build-workTogether', on ? '1' : '0'), flag);
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  return errors;
}

test('flag off: the row has no pill', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await setUp(page, { flag: false });
  await expect(page.locator(`.m-tg-row[data-aid="${AID}"]`)).toBeVisible();
  await expect(page.locator('.m-tg-team')).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const width of [390, 320]) {
  test.describe(`at ${width} wide`, () => {
    test.use({ isMobile: true, hasTouch: true });

    test('the pill opens the sheet; OK one, Say No, Change, OK All', async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      const errors = await setUp(page);
      const pill = page.locator(`.m-tg-row[data-aid="${AID}"] .m-tg-team`);
      await expect(pill).toHaveText('3 Groups Asking');
      await pill.tap();
      const sheet = page.locator('#m-sheet-container .m-team-sheet');
      await expect(sheet).toBeVisible();
      // The row under the pill was not opened.
      await expect(page.locator('.m-tab-item[data-tab="grade"]')).toBeVisible();
      await expect(sheet.locator('.m-team-title')).toHaveText('3 Groups Asking');
      await expect(sheet.getByRole('button', { name: 'OK All 3' })).toBeVisible();
      const fit = await sheet.evaluate(el => ({ over: el.scrollWidth > el.clientWidth }));
      expect(fit.over).toBe(false);
      const heights = await sheet.locator('.m-team-btn').evaluateAll(b => b.map(x => x.getBoundingClientRect().height));
      heights.forEach(h => expect(h).toBeGreaterThanOrEqual(44));
      await expect(sheet.locator('.m-team-names').nth(2)).toHaveText('Tessa, Anisa, Marcus and 2 more');
      // OK the first; say no to the next.
      await sheet.locator('.m-team-group').first().getByRole('button', { name: 'OK', exact: true }).tap();
      await expect(sheet.locator('.m-team-title')).toHaveText('2 Groups Asking');
      await sheet.locator('.m-team-group').first().getByRole('button', { name: 'Say No' }).tap();
      await expect(sheet.locator('.m-team-title')).toHaveText('1 Group Asking');
      // Change: Ethan out of the five.
      await sheet.getByRole('button', { name: 'Change' }).tap();
      await page.locator('.m-team-pick', { hasText: 'Ethan Dubois' }).tap();
      await page.locator('.m-team-pick', { hasText: 'Not in a Group' }).tap();
      await expect(page.locator('#m-sheet-container .m-team-sheet')).toBeVisible();
      const left = await page.evaluate(
        id =>
          getAssessments('sci8')
            .find(a => a.id === id)
            .groups.flat(),
        AID,
      );
      expect(left).not.toContain('st6');
      expect(errors).toEqual([]);
    });
  });
}
