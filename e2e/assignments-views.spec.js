/**
 * The Assignments page's views, Assess | Calendar | Bulk Edit (teacher/assign-views.ts; Colin, Dec 2 2026,
 * docs/decisions/2026-12-02-assignments-views-switch.md): "Switch, then button", "Plan for two digits", "Try a
 * narrower button". Demo Mode, Science 8 with its Student Page on, so Show has all five options (Assess, the
 * tightest view, alone has Show).
 *
 * - At each window size, in the page's font and in the wide stand-in (e2e/wide-font.js): which control shows
 *   (the switch; the button with "+ New"; or the button's icon alone with "+ New"), the same one in all three
 *   views, and the rows each view's toolbar takes. The sizes: 1366 × 640 and 1280 (the button: Show's counts are
 *   planned at two digits), 1536 and 1920 (the switch), 910 × 427 and 1093 (the icon), and iPads (the desktop app
 *   with html.fv-tablet) on their side and upright.
 * - A count crossing 9, and To Return coming or going without a draw, give the control a fresh draw would.
 * - It never flips on the first draw, and it follows the window when it is resized.
 * - The button's menu: under the button from its left edge, three rows with icons, the view shown ticked;
 *   keys; the button keeps one width through the views. The switch's keys and focus.
 * - Under a CPU slowed five times, the first draw and a change of view land as at full speed.
 */
import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';
import { openView } from './helpers.js';
import { appBooted } from './app-booted.js';

// No script error anywhere in this file: each page's errors are kept and checked when its test ends.
const ERRORS = new WeakMap();
const watchErrors = page => {
  if (ERRORS.has(page)) return;
  ERRORS.set(page, []);
  page.on('pageerror', e => ERRORS.get(page).push(String(e)));
};
const noErrors = page => expect(ERRORS.get(page) || []).toEqual([]);
test.beforeEach(({ page }) => watchErrors(page));
test.afterEach(({ page }) => noErrors(page));

// The wide stand-in is a style the page's own CSP would refuse.
test.use({ bypassCSP: true });

// iPadOS asks for desktop sites with a Mac's user agent; the touch points tell it from a Mac (shared/device.js).
const IPAD_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

async function ipad(browser, width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    screen: { width, height },
    hasTouch: true,
    userAgent: IPAD_UA,
    bypassCSP: true,
  });
  await context.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
  return context;
}

/* Demo Mode on the Assignments page; `before` runs on the page before Assignments opens (a view to remember). */
async function openDemo(page, before, arg) {
  watchErrors(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => {
    const cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).length > 0;
  });
  if (before) await page.evaluate(before, arg);
  await page.goto('/assignments');
  await expect(page.locator('.assess-toolbar :is(.atb-views, .atb-view-btn)')).toHaveCount(1);
}

/* The page's font or the wide one, the page drawn again in it (as a page opened in that font is). */
async function font(page, which) {
  await useFont(page, which);
  await page.evaluate(() => PageAssignments.render());
}

/* The toolbar as drawn: which control, the rows its parts take, Search's width, + New's words and name. */
const read = page =>
  page.evaluate(() => {
    const tb = document.querySelector('.assess-toolbar');
    const parts = [];
    for (const k of tb.children) {
      if (getComputedStyle(k).display === 'contents') parts.push(...k.children);
      else parts.push(k);
    }
    const mids = parts
      .map(el => el.getBoundingClientRect())
      .filter(r => r.width > 0 && r.height > 0)
      .map(r => r.top + r.height / 2);
    const add = tb.querySelector('.atb-new-main');
    return {
      control: tb.querySelector('.atb-views')
        ? 'switch'
        : tb.querySelector('.atb-view-icon')
          ? 'icon'
          : tb.querySelector('.atb-view-btn')
            ? 'button'
            : 'none',
      rows: Math.max(...mids) - Math.min(...mids) > 16 ? 2 : 1,
      search: Math.round(tb.querySelector('.atb-search').getBoundingClientRect().width),
      shows: tb.querySelectorAll('.atb-show [data-show]').length,
      add: add.textContent,
      addName: add.getAttribute('aria-label') || add.textContent,
      sideways: tb.scrollWidth - tb.clientWidth,
    };
  });

/* Each view in turn: what its toolbar is. */
async function everyView(page) {
  const out = {};
  for (const view of ['assess', 'calendar', 'bulk']) {
    await openView(page, view);
    await expect(
      page.locator(view === 'calendar' ? '.acal-page' : view === 'bulk' ? '.alv-page' : '.assess-card').first(),
    ).toBeVisible();
    out[view] = await read(page);
  }
  await openView(page, 'assess');
  return out;
}

/* What each size shows, in the page's font and the wide one: the control, and the rows Assess takes (Calendar and
   Bulk Edit always take one). Main took the same rows or more at each (measured Dec 2 2026; the decision): Assess
   is two rows upright on an iPad, and at 910 and 1093 in the wide font, as it was before. */
const SIZES = [
  { name: 'a laptop, 1366 × 640', w: 1366, h: 640, page: ['button', 1], wide: ['button', 1] },
  { name: 'a laptop, 1280 × 800', w: 1280, h: 800, page: ['button', 1], wide: ['button', 1] },
  { name: 'a laptop, 1536 × 740', w: 1536, h: 740, page: ['switch', 1], wide: ['switch', 1] },
  { name: 'a desktop, 1920 × 950', w: 1920, h: 950, page: ['switch', 1], wide: ['switch', 1] },
  // Opened at that size Demo Mode starts the phone app; a desktop window is narrowed to it.
  { name: 'a small window, 910 × 427', w: 910, h: 427, resize: true, page: ['icon', 1], wide: ['icon', 2] },
  { name: 'a window 1093 wide', w: 1093, h: 800, page: ['icon', 1], wide: ['icon', 2] },
  { name: 'iPad Pro 13 on its side', w: 1376, h: 1032, ipad: true, page: ['button', 1], wide: ['button', 1] },
  // In the page's font this size has 15 px to spare for the named button on a Mac (and in Safari, which draws text
  // the same way); the named button comes at 1118. GitHub's Linux Chromium draws the same text a few percent wider
  // (Show alone is 9 px wider there), so it gets the icon. Either is right for the text as drawn; what must hold
  // on every machine is the rest: the same control in all three views, Assess on one row, Search at its floor.
  { name: 'iPad mini on its side', w: 1133, h: 744, ipad: true, page: [['button', 'icon'], 1], wide: ['icon', 1] },
  { name: 'iPad Pro 11 on its side', w: 1210, h: 834, ipad: true, page: ['button', 1], wide: ['icon', 1] },
  { name: 'iPad mini upright', w: 744, h: 1133, ipad: true, page: ['icon', 2], wide: ['icon', 2] },
  { name: 'iPad Air upright', w: 834, h: 1210, ipad: true, page: ['icon', 2], wide: ['icon', 2] },
  { name: 'iPad Pro 13 upright', w: 1032, h: 1376, ipad: true, page: ['icon', 2], wide: ['icon', 2] },
];

for (const size of SIZES)
  for (const which of FONTS)
    test(`${size.name}, ${which} font: one control in all three views, and the rows each takes`, async ({
      page: plain,
      browser,
    }) => {
      const context = size.ipad ? await ipad(browser, size.w, size.h) : null;
      const page = context ? await context.newPage() : plain;
      if (!context && !size.resize) await page.setViewportSize({ width: size.w, height: size.h });
      try {
        await openDemo(page);
        if (size.resize) await page.setViewportSize({ width: size.w, height: size.h });
        expect(await page.evaluate(() => document.documentElement.classList.contains('fv-tablet'))).toBe(!!size.ipad);
        await font(page, which);
        const [want, rows] = size[which];
        const views = await everyView(page);
        const control = views.assess.control;
        expect([].concat(want)).toContain(control);
        expect(views.assess.shows).toBe(5);
        for (const [view, t] of Object.entries(views)) {
          expect(t.control, view).toBe(control);
          expect(t.rows, view).toBe(view === 'assess' ? rows : 1);
          expect(t.sideways, view).toBeLessThanOrEqual(0);
          // Beside the button, New is "+ New", named New Assessment.
          expect(t.add, view).toBe(control === 'switch' ? '+ New Assessment' : '+ New');
          expect(t.addName, view).toBe(control === 'switch' ? '+ New Assessment' : 'New Assessment');
          // Search never drops under its floor.
          expect(t.search, view).toBeGreaterThanOrEqual(180);
        }
        // Calendar and Bulk Edit have no Show.
        expect(views.calendar.shows).toBe(0);
        expect(views.bulk.shows).toBe(0);
      } finally {
        if (context) {
          noErrors(page);
          await context.close();
        }
      }
    });

test.describe('the first draw and the window', () => {
  /* Records, at the end of every task, which control the toolbar holds: what can be painted. */
  const recordControls = page =>
    page.addInitScript(() => {
      window.__controls = [];
      new MutationObserver(() => {
        const tb = document.querySelector('#page-toolbar-mount .assess-toolbar');
        if (!tb) return;
        const now = tb.querySelector('.atb-views') ? 'switch' : tb.querySelector('.atb-view-btn') ? 'button' : 'none';
        if (window.__controls[window.__controls.length - 1] !== now) window.__controls.push(now);
      }).observe(document, { childList: true, subtree: true });
    });

  for (const [w, want] of [
    [1280, 'button'],
    [1536, 'switch'],
  ])
    for (const view of ['assess', 'calendar', 'bulk'])
      test(`at ${w} wide, opened in ${view}: the ${want} from the first draw, never the other`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: 800 });
        await recordControls(page);
        await openDemo(
          page,
          v => {
            if (v === 'calendar') localStorage.setItem('fv-assign-calendar', '1');
            if (v === 'bulk') localStorage.setItem('fv-assign-view', 'list');
          },
          view,
        );
        await page.reload();
        await expect(page.locator('.assess-toolbar :is(.atb-views, .atb-view-btn)')).toHaveCount(1);
        await expect(
          page
            .locator('#main ' + (view === 'calendar' ? '.acal-page' : view === 'bulk' ? '.alv-page' : '.assess-card'))
            .first(),
        ).toBeVisible();
        await page.waitForTimeout(300);
        expect(await page.evaluate(() => window.__controls)).toEqual([want]);
      });

  test('follows the window: the switch, the button when it is narrowed, the switch again; in every view', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1536, height: 800 });
    await openDemo(page);
    for (const view of ['assess', 'calendar', 'bulk']) {
      await openView(page, view);
      await expect(page.locator('.assess-toolbar .atb-views')).toBeVisible();
      await page.setViewportSize({ width: 1280, height: 800 });
      await expect(page.locator('.assess-toolbar .atb-view-btn')).toBeVisible();
      await expect(page.locator('.atb-new-main')).toHaveText('+ New');
      await page.setViewportSize({ width: 1536, height: 800 });
      await expect(page.locator('.assess-toolbar .atb-views')).toBeVisible();
      await expect(page.locator('.atb-new-main')).toHaveText('+ New Assessment');
    }
  });
});

test.describe('the button', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('its menu: from the button’s left edge, three views with icons, the one shown ticked and bold', async ({
    page,
  }) => {
    await openDemo(page);
    const btn = page.locator('.assess-toolbar .atb-view-btn');
    await expect(btn).toHaveAccessibleName('View: Assess');
    await expect(btn).toHaveText('AssessCalendarBulk Edit');
    // Its icon, its name, ▾; the toolbar's 32 px; grey.
    expect(await btn.evaluate(b => [...b.children].map(c => c.tagName.toLowerCase()))).toEqual(['svg', 'span', 'svg']);
    expect((await btn.boundingBox()).height).toBe(32);
    await expect(btn).toHaveClass(/tb-action-grey/);
    await btn.click();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    const menu = page.locator('.atb-view-wrap .assess-menu');
    await expect(menu).toBeVisible();
    const b = await btn.boundingBox();
    const m = await menu.boundingBox();
    expect(Math.abs(m.x - b.x)).toBeLessThanOrEqual(1);
    expect(m.y).toBeGreaterThan(b.y + b.height);
    const items = menu.getByRole('menuitemradio');
    await expect(items).toHaveText(['Assess', 'Calendar', 'Bulk Edit']);
    expect(await items.evaluateAll(els => els.map(el => el.firstElementChild.tagName.toLowerCase()))).toEqual([
      'svg',
      'svg',
      'svg',
    ]);
    await expect(items.nth(0)).toHaveAttribute('aria-checked', 'true');
    await expect(items.nth(1)).toHaveAttribute('aria-checked', 'false');
    expect(await items.nth(0).evaluate(el => getComputedStyle(el).fontWeight)).toBe('600');
    expect(await items.nth(1).evaluate(el => getComputedStyle(el).fontWeight)).toBe('500');
    await expect(items.nth(0).locator('.atb-view-tick svg')).toHaveCount(1);
    await expect(items.nth(1).locator('.atb-view-tick')).toHaveCount(0);
    // The first item has the keyboard; ↓ moves; Escape closes and gives it back to the button.
    await expect(items.nth(0)).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(items.nth(1)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(btn).toBeFocused();
  });

  test('choosing a view opens it, names it on the button, keeps the button’s width and its focus', async ({ page }) => {
    await openDemo(page);
    const btn = page.locator('.assess-toolbar .atb-view-btn');
    const width = (await btn.boundingBox()).width;
    for (const [view, label, root] of [
      ['calendar', 'Calendar', '.acal-page'],
      ['bulk', 'Bulk Edit', '.alv-page'],
      ['assess', 'Assess', '.assess-card'],
    ]) {
      await btn.focus();
      await page.keyboard.press('Enter');
      const item = page.locator('.atb-view-wrap .assess-menu [data-aview="' + view + '"]');
      await item.focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('#main ' + root).first()).toBeVisible();
      await expect(btn).toHaveAccessibleName('View: ' + label);
      await expect(page.locator('.atb-view-wrap .assess-menu')).toBeHidden();
      await expect(btn).toBeFocused();
      expect((await btn.boundingBox()).width).toBe(width);
    }
  });
});

test.describe('the switch', () => {
  test.use({ viewport: { width: 1536, height: 800 } });

  test('Tab reaches the view shown; ← → move along; Return opens one and the keyboard stays on it', async ({
    page,
  }) => {
    await openDemo(page);
    const tab = v => page.locator('.assess-toolbar .atb-views [data-aview="' + v + '"]');
    await expect(page.locator('.assess-toolbar .atb-views')).toHaveAttribute('role', 'tablist');
    await tab('assess').focus();
    await page.keyboard.press('ArrowRight');
    await expect(tab('calendar')).toBeFocused();
    // Moving opens nothing.
    await expect(page.locator('#main .assess-card').first()).toBeVisible();
    await expect(tab('assess')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');
    await expect(page.locator('#main .acal-page')).toBeVisible();
    await expect(tab('calendar')).toHaveAttribute('aria-selected', 'true');
    await expect(tab('calendar')).toBeFocused();
    await page.keyboard.press('End');
    await expect(tab('bulk')).toBeFocused();
    await page.keyboard.press(' ');
    await expect(page.locator('#main .alv-page')).toBeVisible();
    await expect(tab('bulk')).toBeFocused();
    await page.keyboard.press('Home');
    await page.keyboard.press('Enter');
    await expect(page.locator('#main .assess-card').first()).toBeVisible();
    await expect(tab('assess')).toBeFocused();
    // Shift+Tab out and Tab back: the view shown is the one stop.
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(tab('assess')).toBeFocused();
  });

  test('changing view keeps the switch’s width, and moves it only with the class picker', async ({ page }) => {
    await openDemo(page);
    const box = async () => {
      const r = await page.locator('.assess-toolbar .atb-views').boundingBox();
      return { x: Math.round(r.x), w: r.width };
    };
    const seen = { assess: await box() };
    for (const v of ['calendar', 'bulk', 'assess']) {
      await openView(page, v);
      const now = await box();
      // Each label holds room for its bold ("Plan for two digits"), so the width never moves; where it sits
      // changes only as the class picker comes and goes.
      expect(now.w, v).toBe(seen.assess.w);
      if (seen[v]) expect(now.x, v).toBe(seen[v].x);
      seen[v] = now;
    }
    expect(seen.bulk.x).toBe(seen.calendar.x);
  });
});

test.describe('the icon alone, where the button’s name would take Assess to two rows', () => {
  test.use({ viewport: { width: 1093, height: 800 } });

  test('shows the view’s icon and ▾, named and titled with the view; its menu works as the button’s', async ({
    page,
  }) => {
    await openDemo(page);
    const btn = page.locator('.assess-toolbar .atb-view-btn');
    await expect(btn).toHaveClass(/atb-view-icon/);
    await expect(btn).toHaveAccessibleName('View: Assess');
    await expect(btn).toHaveAttribute('title', 'View: Assess');
    await expect(btn.locator('.atb-view-lab')).toBeHidden();
    expect(await btn.evaluate(b => [...b.children].filter(c => c.getBoundingClientRect().width > 0).length)).toBe(2);
    await expect(page.locator('.atb-new-main')).toHaveText('+ New');
    await expect(page.locator('.atb-new-main')).toHaveAccessibleName('New Assessment');
    for (const [view, label] of [
      ['calendar', 'Calendar'],
      ['bulk', 'Bulk Edit'],
      ['assess', 'Assess'],
    ]) {
      await btn.click();
      await page.locator('.atb-view-wrap .assess-menu [data-aview="' + view + '"]').click();
      await expect(btn).toHaveAccessibleName('View: ' + label);
      await expect(btn).toHaveAttribute('title', 'View: ' + label);
      await expect(btn).toHaveClass(/atb-view-icon/);
      await expect(btn).toBeFocused();
    }
  });
});

test.describe('counts and To Return', () => {
  /* Which control a fresh draw gives, for the toolbar as it is now. */
  const fresh = async page => {
    const was = (await read(page)).control;
    await page.evaluate(() => PageAssignments.render());
    const now = (await read(page)).control;
    return [was, now];
  };

  test('a count crossing 9 changes no control: the fit plans for two digits, at every width from 1360 to 1460', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1360, height: 800 });
    // One digit to start: the sample's work alone, without the sample quizzes the quizCard switch counts.
    await openDemo(page, () =>
      saveAssessments(
        'sci8',
        getAssessments('sci8').filter(a => !/^sci8-quiz-/.test(a.id)),
      ),
    );
    expect(await page.locator('.atb-show .assess-tograde-n').innerText()).toMatch(/^\d$/);
    for (let w = 1360; w <= 1460; w += 2) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.evaluate(() => PageAssignments.render());
      const one = await read(page);
      // Ten more waiting: the badges read two digits, and the fit is worked out again.
      await page.evaluate(() => {
        for (const b of document.querySelectorAll('.atb-show .atb-badge'))
          b.textContent = String(Number(b.textContent) + 10);
        AssignViews.fit();
      });
      const two = await read(page);
      expect(two.control, String(w)).toBe(one.control);
      expect(two.rows, String(w)).toBe(1);
    }
  });

  for (const w of [1300, 1366, 1440, 1480])
    test(`at ${w} wide: To Return gone and back without a draw gives the control a draw would, in every view`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: 800 });
      await openDemo(page);
      // A piece nobody is graded on, every draft returned, then the page drawn: no To Return.
      const at = await page.evaluate(() => {
        const cid = getActiveCourse();
        const sids = getStudents(cid).map(s => s.id);
        const tag = getAllTags(cid)[0].id;
        const aid = 'e2e-views-draft';
        saveAssessments(
          cid,
          getAssessments(cid).concat([
            { id: aid, title: 'Tide Pool Notes', date: courseToday(cid), type: 'summative', tagIds: [tag] },
          ]),
        );
        for (const a of getAssessments(cid)) {
          const waiting = GraderWork.draftsIn(cid, a.id, sids);
          if (waiting.length) Grader.returnGrades(cid, a.id, GradeState.returnTogether(cid, a.id, waiting));
        }
        PageAssignments.render();
        return { cid, aid, tag, sid: sids[0] };
      });
      await expect(page.locator('.atb-show [data-show="toreturn"]')).toHaveCount(0);
      const before = await read(page);
      expect(before.rows).toBe(1);
      // One student graded: a draft, and To Return comes back without a draw.
      // As the card's grader does: the score, then the page's To Return refresh.
      await page.evaluate(a => {
        Grader.setLevel(a.cid, a.sid, a.aid, a.tag, 3, 0);
        AssignReturns._returnsAfterEvent();
      }, at);
      await expect(page.locator('.atb-show [data-show="toreturn"]')).toHaveCount(1);
      const after = await read(page);
      expect(after.rows).toBe(1);
      const [was, now] = await fresh(page);
      expect(was).toBe(now);
      // Calendar and Bulk Edit show that control too.
      for (const view of ['calendar', 'bulk']) {
        await openView(page, view);
        expect((await read(page)).control, view).toBe(now);
      }
      await openView(page, 'assess');
      // And To Return gone again, without a draw.
      await page.evaluate(a => {
        const sids = getStudents(a.cid).map(s => s.id);
        const waiting = GraderWork.draftsIn(a.cid, a.aid, sids);
        Grader.returnGrades(a.cid, a.aid, GradeState.returnTogether(a.cid, a.aid, waiting));
        AssignReturns._returnsAfterEvent();
      }, at);
      await expect(page.locator('.atb-show [data-show="toreturn"]')).toHaveCount(0);
      expect((await read(page)).rows).toBe(1);
      const [was2, now2] = await fresh(page);
      expect(was2).toBe(now2);
    });
});

test('under a CPU slowed five times: the first draw and every change of view land as at full speed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemo(page, () => localStorage.setItem('fv-assign-calendar', '1'));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 5 });
  await page.reload();
  await expect(page.locator('#main .acal-page')).toBeVisible();
  await expect(page.locator('.assess-toolbar .atb-view-btn')).toHaveAccessibleName('View: Calendar');
  await expect(page.locator('.assess-toolbar .atb-views')).toHaveCount(0);
  for (const [view, root] of [
    ['bulk', '.alv-page'],
    ['assess', '.assess-card'],
    ['calendar', '.acal-page'],
  ]) {
    await openView(page, view);
    await expect(page.locator('#main ' + root).first()).toBeVisible();
    await expect(page.locator('.assess-toolbar .atb-view-btn')).toBeFocused();
    await expect(page.locator('.assess-toolbar .atb-views')).toHaveCount(0);
  }
  await page.setViewportSize({ width: 1536, height: 800 });
  await expect(page.locator('.assess-toolbar .atb-views')).toBeVisible();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});
