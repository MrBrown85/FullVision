/**
 * Nothing sits under the phone's tab bar (Colin, Dec 8 2026, from the Home Screen on his iPhone: on Bulletins,
 * Post a Photo and Write a Bulletin were drawn under the floating tab bar, a blue half and a grey half showing below
 * it). Each screen's content leaves --m-tab-under clear at its bottom (teacher-mobile/tab-room.js measures it). A
 * measure taken while iOS had the page scrolled up to show a field above the keyboard came out as the bar's room
 * less that scroll, and it stayed until the next resize. Playwright has no keyboard and no safe area, so the spec
 * stands in for both: an iPhone's Home bar as the gap iOS gives the bar (34 pt of safe area: 26 px), and the
 * keyboard as a focused field, the page scrolled 77 px and a resize, as iOS does them. Before the fix, Bulletins'
 * two buttons ended 71 px under the bar, Grade's last row 25 px and, at 390 px, the Students card 45 px.
 */
import { test, expect } from '@playwright/test';

test.use({ isMobile: true, hasTouch: true });

const FONTS = {
  own: '',
  wide: '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }',
};

async function openPhone(page, width, height, font) {
  await page.setViewportSize({ width, height });
  await page.addInitScript(css => {
    document.addEventListener('DOMContentLoaded', () => {
      const s = document.createElement('style');
      // An iPhone's Home bar: env(safe-area-inset-bottom) is 34 pt, so the bar floats 26 px up (styles.css).
      s.textContent = 'body.mobile-mode { --m-tab-gap: 26px; } ' + css;
      document.head.appendChild(s);
    });
  }, font);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await expect(page.locator('#m-tab-bar')).toBeVisible();
  await expect(page.locator('#m-loading')).toBeHidden({ timeout: 15000 });
}

async function openTab(page, tab) {
  await page.locator(`#m-tab-bar [data-tab="${tab}"]`).click();
  await expect(page.locator(`#m-tab-bar [data-tab="${tab}"]`)).toHaveClass(/m-tab-active/);
  await page.waitForTimeout(300);
}

/* What on the open screen reaches below the top of the tab bar, scrolled to the end: each button of Bulletins' two
   (where they stick), and the last thing in the content. */
function under(page) {
  return page.evaluate(async () => {
    const top = document.getElementById('m-tab-bar').getBoundingClientRect().top;
    const content = [...document.querySelectorAll('.m-screen-content')].filter(c => c.offsetParent).pop();
    content.scrollTop = content.scrollHeight;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const out = [];
    // How far down an element shows: cut off where a box inside the content that scrolls or clips it ends (the
    // Students card scrolls its own rows).
    const shownBottom = el => {
      let b = el.getBoundingClientRect().bottom;
      for (let p = el.parentElement; p && p !== content; p = p.parentElement)
        if (getComputedStyle(p).overflowY !== 'visible') b = Math.min(b, p.getBoundingClientRect().bottom);
      return b;
    };
    const below = (el, name) => {
      const b = shownBottom(el);
      if (el.getBoundingClientRect().height && b > top + 0.5)
        out.push(name + ' ends ' + Math.round(b - top) + ' px under the bar');
    };
    content.querySelectorAll('#m-bulletin-head button').forEach(b => below(b, b.textContent.trim()));
    // The lowest thing that shows in the content, outside the two buttons: words, a button, a picture.
    const shown = [...content.querySelectorAll('*')].filter(
      el =>
        !el.closest('#m-bulletin-head') &&
        el.getBoundingClientRect().height &&
        (/^(BUTTON|IMG|svg|INPUT|SELECT|TEXTAREA)$/.test(el.tagName) ||
          [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())),
    );
    if (!shown.length) out.push('nothing shows');
    const last = shown.reduce((a, b) => (shownBottom(b) > shownBottom(a) ? b : a));
    below(last, 'the last ' + (last.className.baseVal ?? last.className).split(' ')[0]);
    // Scrolled back to the start, Bulletins' two buttons stay above the bar too.
    content.scrollTop = 0;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    content
      .querySelectorAll('#m-bulletin-head button')
      .forEach(b => below(b, b.textContent.trim() + ' (at the start)'));
    return out;
  });
}

/* The keyboard, as iOS does it from the Home Screen: Words is being typed in, the page is scrolled up to show it and
   the window resizes; then Cancel, and the page goes back. */
async function typeAndCancel(page) {
  await page.locator('[data-m-bulletin="write"]').click();
  const words = page.locator('#m-bulletin-write textarea').first();
  await expect(words).toBeVisible();
  await words.focus();
  await page.evaluate(async () => {
    const room = document.createElement('div');
    room.id = '__kb-room';
    room.style.height = '400px';
    document.documentElement.appendChild(room);
    window.scrollTo(0, 77);
    window.dispatchEvent(new Event('resize'));
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  await page.locator('#m-bulletin-write [data-m-bulletin="close"]').click();
  await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.evaluate(() => document.getElementById('__kb-room').remove());
  await page.waitForTimeout(100);
}

for (const [width, height] of [
  [390, 844],
  [430, 932],
]) {
  for (const [name, css] of Object.entries(FONTS)) {
    test(`${width} px, ${name} font: nothing on any tab sits under the tab bar, before and after the keyboard`, async ({
      page,
    }) => {
      await openPhone(page, width, height, css);
      for (const tab of ['bulletins', 'students', 'observe', 'grade']) {
        await openTab(page, tab);
        expect.soft(await under(page), tab).toEqual([]);
      }
      await openTab(page, 'bulletins');
      await typeAndCancel(page);
      for (const tab of ['bulletins', 'students', 'observe', 'grade']) {
        await openTab(page, tab);
        expect.soft(await under(page), tab + ', after the keyboard').toEqual([]);
      }
      // And the room is the bar and its gap, no more: Bulletins' buttons still sit just above it.
      await openTab(page, 'bulletins');
      const gap = await page.evaluate(() => {
        const bar = document.getElementById('m-tab-bar').getBoundingClientRect();
        const head = document.querySelector('#m-bulletin-head .m-bulletin-actions').getBoundingClientRect();
        return bar.top - head.bottom;
      });
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThan(24);
    });
  }
}
