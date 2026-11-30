import { test, expect } from '@playwright/test';

/* A student's writing, read by the teacher (Write Your Work, W5; shared/writing-work.js), in Demo Mode with the
   build flag studentWriting on: Science 8's KMT & States of Matter Lab has three typed lab reports and no photos
   (shared/seed-data.js, DEMO_WRITING). The grader shows the writing as its first page, a white sheet that follows
   Fit Width, Whole Page and the zoom like a photo page; the Work Wall, See the Work's glance and the teacher's
   student page show its first lines where a photo's thumbnail would be. Nothing is asked of the server. */

const KMT = 'sci8a4';
const FATIMA = 'st8';
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function demo(page, flag = true) {
  const posts = [];
  page.on('request', r => {
    if (/\/rest\/v1\/|functions\/v1\//.test(r.url())) posts.push(r.url());
  });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (flag) await page.addInitScript(() => localStorage.setItem('fv-build-studentWriting', '1'));
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => getAssessments(getActiveCourse()).some(a => a.id === 'sci8a4'));
  const cid = await page.evaluate(() => {
    const cid = getActiveCourse();
    setStudentPageSwitch(cid, true, 'on_return');
    const work = getCourseSubmissions(cid);
    work.course.send_work = true;
    saveDemoStudentWork(cid, work);
    return cid;
  });
  return { cid, posts, errors };
}

async function openGrader(page, sid) {
  await page.evaluate(r => window.Router.navigate(r), '/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const cell = page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + KMT + '"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toHaveClass(/has-work/);
  await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  return dialog;
}

const sheetSize = dialog =>
  dialog.locator('.grader-work-sheet.is-writing').evaluate(s => ({
    width: s.getBoundingClientRect().width,
    font: parseFloat(getComputedStyle(s.querySelector('.grader-work-writing')).fontSize),
  }));

test.describe('on a Dell', () => {
  test.use({ viewport: { width: 1366, height: 657 } });

  test('the grader: the writing is the first page, follows the fit and the zoom, and has no Mark Up', async ({
    page,
  }) => {
    const { posts, errors } = await demo(page);
    const dialog = await openGrader(page, FATIMA);
    const sheet = dialog.locator('.grader-work-sheet.is-writing');
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAccessibleName('Writing');
    const words = sheet.locator('.grader-work-writing');
    await expect(words.locator('h1')).toHaveText('Heating and Cooling Curves of Water');
    await expect(words.locator('h2')).toHaveCount(3);
    await expect(words.locator('table tr')).toHaveCount(6);
    await expect(words.locator('strong')).toHaveText([
      'Time (min)',
      'Temperature (°C)',
      'What we saw',
      '0 °C',
      '99 °C',
    ]);
    // Handed in, never "on paper", and its line names the writing.
    await expect(dialog.getByText('Handed in on paper')).toHaveCount(0);
    await expect(dialog.locator('.grader-work-line'))
      .toHaveAttribute('title', /Writing/, { timeout: 2000 })
      .catch(async () => expect(await dialog.locator('.grader-work-line').innerHTML()).toMatch(/Writing/));
    // Mark Up is the photos': with writing alone it is not offered.
    await expect(dialog.locator('[data-grader="work-markup"]')).toHaveCount(0);

    // Fit Width, then + : the sheet and its words grow together.
    await dialog.locator('[data-grader="work-fit"][data-fit="width"]').click();
    await page.waitForTimeout(300);
    const fit = await sheetSize(dialog);
    const room = await dialog.locator('.grader-work-scroll').evaluate(s => s.clientWidth);
    expect(fit.width).toBeLessThanOrEqual(room);
    expect(fit.width).toBeGreaterThan(room * 0.8);
    await dialog.locator('[data-grader="work-zoom"][data-step="1"]').click();
    await page.waitForTimeout(400);
    const zoomed = await sheetSize(dialog);
    expect(zoomed.width / fit.width).toBeCloseTo(1.25, 1);
    expect(zoomed.font / fit.font).toBeCloseTo(1.25, 1);
    // Whole Page: a letter page's width for the pane's height.
    await dialog.locator('[data-grader="work-fit"][data-fit="page"]').click();
    await page.waitForTimeout(400);
    const whole = await sheetSize(dialog);
    expect(whole.width).toBeLessThan(fit.width);
    // Nothing in the writing runs past its sheet.
    expect(await words.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect(posts).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('the Work Wall and See the Work’s glance show the writing’s first lines', async ({ page }) => {
    const { cid, errors } = await demo(page);
    await page.goto('/assignments?open=' + KMT);
    await page.waitForSelector('#dock-mount nav');
    const see = page.locator('#ac-' + KMT + ' .rsg-see-work[data-sid="' + FATIMA + '"]');
    await see.hover();
    const glance = page.locator('.ww-glance .ww-glance-writing');
    await expect(glance).toBeVisible();
    await expect(glance.locator('.wr-thumb-title')).toHaveText('Heating and Cooling Curves of Water');
    const box = await page.locator('.ww-glance').boundingBox();
    const view = page.viewportSize();
    expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= view.width && box.y + box.height <= view.height).toBe(true);
    await page.mouse.move(5, 5);

    expect(await page.evaluate(({ cid, KMT }) => WorkWall.open(cid, KMT), { cid, KMT })).toBe(true);
    const card = page.locator('#work-wall-overlay .ww-card[data-sid="' + FATIMA + '"]');
    await expect(card).not.toHaveClass(/is-empty/);
    await expect(card.locator('.wr-thumb')).toHaveAccessibleName(/writing/);
    await expect(card.locator('.wr-thumb-title')).toHaveText('Heating and Cooling Curves of Water');
    await expect(card.locator('.wr-thumb-line').first()).toHaveText('Question');
    // A card opens the grader on that student's writing.
    await card.click();
    await expect(page.locator('#grader-overlay .grader-work-sheet.is-writing h1')).toHaveText(
      'Heating and Cooling Curves of Water',
    );
    expect(errors).toEqual([]);
  });

  test('the teacher’s student page: the Work tab’s card and the piece’s pages', async ({ page }) => {
    const { cid } = await demo(page);
    await page.goto('/student?id=' + FATIMA + '&course=' + cid + '&tab=work');
    const card = page.locator('.sw-card[data-aid="' + KMT + '"]');
    await expect(card.locator('.wr-thumb-title')).toHaveText('Heating and Cooling Curves of Water');
    await expect(card).not.toHaveClass(/is-empty/);
  });

  test('with the build flag off, the sample class has no writing', async ({ page }) => {
    const { cid } = await demo(page, false);
    expect(
      await page.evaluate(
        ({ cid, KMT }) =>
          getCourseSubmissions(cid).submissions.filter(s => s.assessment_id === KMT && s.writing).length,
        { cid, KMT },
      ),
    ).toBe(0);
  });
});

/* The writing's sheet fits its pane on a Dell, an iPad and a phone-width window, in the page's font and a wide one,
   and its zoom holds under a 4× slower CPU. */
for (const [size, viewport] of [
  ['a Dell', { width: 1366, height: 657 }],
  ['an iPad', { width: 1024, height: 768 }],
  ['an iPad mini', { width: 744, height: 1133 }],
]) {
  for (const wide of [false, true]) {
    test(`the writing fits its pane on ${size}${wide ? ' in a wide font' : ''}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await demo(page);
      if (wide) await page.addStyleTag({ content: WIDE });
      const dialog = await openGrader(page, FATIMA);
      await dialog.locator('[data-grader="work-fit"][data-fit="width"]').click();
      await page.waitForTimeout(300);
      const fit = await dialog.evaluate(d => {
        const scroll = d.querySelector('.grader-work-scroll');
        const words = d.querySelector('.grader-work-writing');
        return {
          pane: scroll.scrollWidth <= scroll.clientWidth + 1,
          words: words.scrollWidth <= words.clientWidth + 1,
          cells: [...words.querySelectorAll('td')].every(td => td.scrollWidth <= td.clientWidth + 1),
        };
      });
      expect(fit).toEqual({ pane: true, words: true, cells: true });
    });
  }
}

test('three quick zooms under a 4× slower CPU land at 175%, the words with the sheet', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'the slowdown is Chromium’s (CDP)');
  await page.setViewportSize({ width: 1366, height: 657 });
  await demo(page);
  const dialog = await openGrader(page, FATIMA);
  await dialog.locator('[data-grader="work-fit"][data-fit="width"]').click();
  await page.waitForTimeout(300);
  const fit = await sheetSize(dialog);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  for (let i = 0; i < 3; i++) await dialog.locator('[data-grader="work-zoom"][data-step="1"]').click();
  await page.waitForTimeout(1500);
  const zoomed = await sheetSize(dialog);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  expect(zoomed.width / fit.width).toBeCloseTo(1.75, 1);
  expect(zoomed.font / fit.font).toBeCloseTo(1.75, 1);
});
