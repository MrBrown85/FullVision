import { test, expect } from '@playwright/test';

/* The phone's content ends just above the tab bar (teacher-mobile/tab-room.js measures the room the bar takes), and
   its switches are FullVision's (Colin, Dec 6 2026, from the Home Screen: "the cards should re-size as to the size
   of available space. same with the button placement"; of App Icon Count's switch: "that's not FullVision design
   and looks janky"). Opened from the Home Screen there is no toolbar, and the room the bar took was summed about
   80 points too big; the spec stands in for that with a wrong first guess, which the measure must replace. */

test.use({ viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true });

async function openPhone(page) {
  await page.addInitScript(() => {
    // A first guess as wrong as the Home Screen's was.
    document.addEventListener('DOMContentLoaded', () => {
      const s = document.createElement('style');
      s.textContent = 'body.mobile-mode { --m-tab-under: 180px; }';
      document.head.appendChild(s);
    });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await expect(page.locator('#m-tab-bar')).toBeVisible();
}

const gap = (page, sel) =>
  page.evaluate(sel => {
    const el = [...document.querySelectorAll(sel)].filter(e => e.offsetParent).pop();
    return document.getElementById('m-tab-bar').getBoundingClientRect().top - el.getBoundingClientRect().bottom;
  }, sel);

test('the Students card and Bulletins’ two buttons end just above the tab bar', async ({ page }) => {
  await openPhone(page);
  await page.locator('.m-tab-item[data-tab="students"]').click();
  await expect(page.locator('.m-card-stack-item').first()).toBeVisible();
  await expect.poll(() => gap(page, '.m-card-stack-item')).toBeLessThan(24);
  expect(await gap(page, '.m-card-stack-item')).toBeGreaterThanOrEqual(0);
  await page.locator('.m-tab-item[data-tab="bulletins"]').click();
  await expect(page.locator('[data-m-bulletin="photo"]')).toBeVisible();
  await expect.poll(() => gap(page, '[data-m-bulletin="photo"]')).toBeLessThan(24);
  expect(await gap(page, '[data-m-bulletin="photo"]')).toBeGreaterThanOrEqual(0);
});

test('App Icon Count’s switch is the phone’s one switch: 51 by 31, FullVision blue when on', async ({ page }) => {
  await openPhone(page);
  await page.evaluate(() => {
    window.AppBadge = window.AppBadge || {};
    window.AppBadge.offered = () => true;
  });
  await page.locator('[data-action="m-settings"]').first().click();
  const sw = page.locator('.m-badge-row input[role="switch"]');
  await expect(sw).toBeVisible();
  const box = await sw.boundingBox();
  expect(Math.round(box.width)).toBe(51);
  expect(Math.round(box.height)).toBe(31);
  const active = await page.evaluate(() => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--active)';
    document.body.appendChild(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  });
  await sw.evaluate(el => {
    el.checked = true;
  });
  await expect(sw).toHaveCSS('background-color', active);
});
