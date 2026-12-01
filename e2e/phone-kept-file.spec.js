/**
 * A .doc or Pages file a student handed in as it is, on the phone's grading card (teacher-mobile/grade-kept.js;
 * Colin, Dec 1 2026), in Demo Mode: Marcus Lee's older Word file on KMT & States of Matter Lab
 * (shared/seed-kept-file.js, seeded with the build flag keepFile on; with it off, put in by hand, as a server would
 * list it). The card says what it is, that it can't be marked up, and downloads it; its line says "Older Word File",
 * never "0 photos". At 375 × 812, and in a wide font.
 */
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function openCard(page, { flag = true, wide = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(on => localStorage.setItem('fv-build-keepFile', on ? '1' : '0'), flag);
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await page.waitForFunction(() => getAssessments('sci8').some(a => a.id === 'sci8a4'));
  await page.evaluate(flag => {
    const cid = getActiveCourse();
    setStudentPageSwitch(cid, true, 'on_return');
    const work = getCourseSubmissions(cid);
    work.course.send_work = true;
    if (!flag) {
      const at = new Date().toISOString();
      work.submissions.push({
        id: 'demo-sub-st12-kept',
        assessment_id: 'sci8a4',
        enrollment_id: 'st12',
        version: 1,
        state: 'sent',
        sent_by: 'student',
        on_paper: false,
        is_late: false,
        note: null,
        created_at: at,
        sent_at: at,
        files: [],
        writing: null,
        kept: { kind: 'doc', bytes: 19456 },
      });
    }
    saveDemoStudentWork(cid, work);
  }, flag);
  await page.reload();
  await expect(page.locator('.m-card-stack-item').first()).toBeVisible();
  if (wide) await page.addStyleTag({ content: WIDE });
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await page.locator('.m-seg-btn[data-val="all"]').click();
  await page.locator('#m-grade-list .m-tg-row[data-aid="sci8a4"]').click();
  await expect(page.locator('#m-screen-grade-swiper')).toBeVisible();
  await page.evaluate(() => {
    const swiper = document.querySelector('.m-swiper');
    const cards = [...swiper.children];
    const i = cards.findIndex(c => c.querySelector('.m-work[data-sid="st12"]'));
    swiper.scrollLeft = i * swiper.clientWidth;
  });
  const card = page.locator('.m-swiper-card', { has: page.locator('.m-work[data-sid="st12"]') });
  return { card, errors };
}

for (const flag of [true, false]) {
  test(`the card names the kept file, says it can't be marked up, and downloads it (keepFile ${flag ? 'on' : 'off'})`, async ({
    page,
  }) => {
    const { card, errors } = await openCard(page, { flag });
    const kept = card.getByRole('region', { name: 'Older Word File' });
    await expect(kept.getByRole('heading', { name: 'Older Word File' })).toBeVisible();
    await expect(kept.locator('.m-kept-line')).toHaveText(
      'It can’t be marked up in FullVision. Download it to read it in Word.',
    );
    await expect(card).toContainText('Older Word File');
    await expect(card).not.toContainText('0 photos');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      kept.getByRole('button', { name: 'Download the Word File' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.doc$/);
    const saved = readFileSync(await download.path());
    expect(Buffer.compare(saved, readFileSync('assets/sample-files/home-front-letter.doc'))).toBe(0);
    expect(errors).toEqual([]);
  });
}

test('in a wide font the kept file fits the card, its button whole', async ({ page }) => {
  const { card } = await openCard(page, { wide: true });
  const button = card.getByRole('button', { name: 'Download the Word File' });
  await expect(button).toBeVisible();
  const box = await button.boundingBox();
  const cardBox = await card.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(cardBox.x);
  expect(box.x + box.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 0.5);
  const fits = await button.evaluate(b => b.scrollWidth <= b.clientWidth + 1);
  expect(fits).toBe(true);
});
