/**
 * A link a student handed in, on the phone's grading card: the teacher sees its address and opens it, whether it is all
 * that came in or is beside other work. Demo Mode's sample class.
 */
import { test, expect } from '@playwright/test';
import { settled } from './phone-jump.js';

test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

const LINK = 'https://example.com/plates-talk?take=2';

/** A student with each kind of work in, on a piece, and where the card shows it. */
const WITH = {
  'on its own': { sid: 'st4', aid: 'sci8a5' },
  'beside writing': { sid: 'st8', aid: 'sci8a4', seen: '.m-wr' },
  'beside photos': { sid: 'st11', aid: 'sci8a21', seen: '.m-work-page' },
  'beside a file': { sid: 'st12', aid: 'sci8a4', seen: '.m-kept' },
  'beside a recording': { sid: 'st9', aid: 'sci8a5', seen: '.m-ra-play' },
};

/** The grading card of a student who handed in `url` too. */
async function cardWith(page, { sid, aid }, url) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/teacher-mobile\//);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  await page.evaluate(
    ([sid, aid, url]) => {
      const key = 'gb-student-recordings-sci8';
      const store = JSON.parse(localStorage.getItem(key));
      const link = { url, at: '2026-12-03T21:30:00.000Z' };
      const own = store.items.find(each => each.sid === sid && each.aid === aid);
      const { rec } = own ?? structuredClone(store.items.find(each => each.sid === 'st4'));
      Object.assign(rec, { link, assessmentId: aid });
      if (!own) {
        Object.assign(rec, { me: sid, sentBy: sid, members: [{ id: sid, name: 'A Student', initials: 'AS' }] });
        store.items.push({ aid, sid, rec, comments: [], transcript: null });
      }
      localStorage.setItem(key, JSON.stringify(store));
    },
    [sid, aid, url],
  );
  await page.reload();
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await page.locator('.m-seg-btn[data-val="all"]').click();
  await page.locator(`#m-grade-list .m-tg-row[data-aid="${aid}"]`).click();
  await expect(page.locator('#m-swiper')).toBeVisible();
  const card = page.locator(`#m-swiper .m-swiper-card[data-sid="${sid}"]`);
  await card.evaluate(each => (each.parentElement.scrollLeft = each.offsetLeft));
  await settled(page);
  return card;
}

for (const [where, work] of Object.entries(WITH))
  test(`a link handed in ${where}: the teacher sees it and opens it`, async ({ page, context }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await context.route('https://example.com/**', route => route.fulfill({ body: 'The talk' }));
    const card = await cardWith(page, work, LINK);
    await expect(card).toContainText(LINK);
    if (work.seen) await expect(card.locator(work.seen).first()).toBeVisible();
    const [opened] = await Promise.all([
      context.waitForEvent('page'),
      card.getByRole('link', { name: 'Open in a New Tab' }).click(),
    ]);
    await expect(opened).toHaveURL(LINK);
    expect(await opened.evaluate(() => window.opener)).toBeNull();
    expect(errors).toEqual([]);
  });

for (const url of ['javascript:alert(1)', 'data:text/html,<b>x</b>'])
  test(`an address that is not a web page is only words: ${url}`, async ({ page }) => {
    const card = await cardWith(page, WITH['on its own'], url);
    await expect(card).toContainText(url);
    await expect(card.getByRole('link')).toHaveCount(0);
  });
