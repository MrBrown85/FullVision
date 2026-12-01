/**
 * Grading a recording on the teacher's phone (docs/plans/audio-submissions-plan.md, slice A8; artboards 61, 62
 * and 13 of the Audio Submissions Board). Demo Mode, Science 8. Ines's Light Refraction Lab, which has photos
 * sent, also has a two-part recording (the same made-up clips as Priya's in Plate Tectonics Presentation), so the
 * card shows the recording first and the photos as also sent. Behind the build flag recordings.
 */
import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';
import { settled } from './phone-jump.js';

const SHOTS = process.env.FV_SHOTS || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const LIGHT = 'sci8a21';
const INES = 'st11';

// Ines's recording of Light Refraction Lab: two parts, the sample clips, one comment already at 0:06.
function addRecording() {
  const raw = localStorage.getItem('gb-student-recordings-sci8');
  const store = raw ? JSON.parse(raw) : { v: 1, items: [] };
  const priya = store.items.find(i => i.sid === 'st9').rec;
  const rec = JSON.parse(JSON.stringify(priya));
  rec.assessmentId = 'sci8a21';
  rec.members = [{ id: 'st11', name: 'Ines Larsen', initials: 'IL' }];
  rec.me = rec.sentBy = 'st11';
  rec.parts.forEach(p => {
    p.id = p.id.replace('st9', 'st11');
    p.by = 'st11';
    p.speakers = ['st11'];
  });
  store.items.push({
    aid: 'sci8a21',
    sid: 'st11',
    rec,
    comments: [{ id: 'rc-1', at: 6000, crit: null, text: 'Speak up here.' }],
    transcript: null,
  });
  localStorage.setItem('gb-student-recordings-sci8', JSON.stringify(store));
}

async function open(page, { flag = true } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(f => f && localStorage.setItem('fv-build-recordings', '1'), flag);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/teacher-mobile\//, { timeout: 20000 });
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  await page.evaluate(addRecording);
  await page.reload();
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await page.locator('#m-grade-list .m-tg-row[data-aid="' + LIGHT + '"]').click();
  await expect(page.locator('#m-swiper')).toBeVisible();
  const idx = await page.evaluate(
    sid => [...document.querySelectorAll('#m-grade-progress .m-prog-seg')].findIndex(t => t.dataset.sid === sid),
    INES,
  );
  await page.locator('#m-nav-bar-grade-swiper .m-nav-title-btn').click();
  await page.locator('#m-sheet-container .m-roster-row[data-idx="' + idx + '"]').click();
  await expect(page.locator('#m-sheet-container .m-roster')).toHaveCount(0);
  await settled(page);
  return page.locator('#m-swiper .m-swiper-card[data-sid="' + INES + '"]');
}

test('flag off: the card is the photos and nothing else', async ({ page }) => {
  const card = await open(page, { flag: false });
  await expect(card.locator('.m-work-page').first()).toBeVisible();
  await expect(card.locator('.m-ra')).toHaveCount(0);
  await expect(card.locator('.m-ra-moments')).toHaveCount(0);
});

test('the card for a recording (61): parts, wave, time, controls and Comment at', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const card = await open(page);
  const box = card.locator('.m-ra');
  await expect(box.locator('.m-ra-part')).toHaveCount(2);
  await expect(box.locator('.m-ra-part').first()).toContainText('1 · What Plates Are');
  await expect(box.locator('.m-ra-part').first()).toContainText('Ines · 0:11');
  await expect(box.locator('.m-ra-times')).toHaveText('0:000:22');
  await expect(box.locator('.m-ra-pin')).toHaveCount(1);
  await expect(box.locator('.m-ra-pin')).toHaveAttribute('aria-label', 'Comment at 0:06');
  await expect(box.locator('.m-ra-comment')).toHaveText('Comment at 0:00');
  // Thumb-size controls.
  for (const sel of ['.m-ra-speed', '[data-mga="back"]', '.m-ra-play', '[data-mga="fwd"]', '.m-ra-comment']) {
    const b = await box.locator(sel).boundingBox();
    expect(b.height, sel).toBeGreaterThanOrEqual(44);
    expect(b.width, sel).toBeGreaterThanOrEqual(44);
  }
  // Today's criteria and the photos still follow.
  await expect(card.locator('.m-crit-group').first()).toBeVisible();
  expect(await box.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await shot(page, '61');
  expect(errors).toEqual([]);
});
