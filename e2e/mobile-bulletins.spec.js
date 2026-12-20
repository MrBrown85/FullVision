/**
 * Bulletins on the phone (slice B1f, docs/plans/bulletins-plan.md; boards
 * T1 to T4; on since B1g): Demo Mode, Science 8, 390 x 844. Post a Photo
 * takes a made-up picture through the camera's file input
 * (shared/photo-shrink.ts makes it smaller in the browser) and it shows
 * first in the feed; nothing is sent. A browser that still has
 * fv-build-bulletins set to 0 has the four tabs too. One run has motion on. The last three run signed in against a stand-in server
 * (the review's must-fixes 1 to 3: posted once, a desktop delete let go,
 * Take It Back while the post is on its way).
 */
import { test, expect } from '@playwright/test';
import { mockAuth } from './helpers.js';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

async function openPhone(page, { oldKey = null, tab = '', motion = false } = {}) {
  await page.emulateMedia({ reducedMotion: motion ? 'no-preference' : 'reduce' });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await page.evaluate(
    ({ oldKey, tab }) => {
      // What a phone that saw Bulletins before B1g may still have kept.
      if (oldKey != null) localStorage.setItem('fv-build-bulletins', oldKey);
      if (tab) localStorage.setItem('td-mobile-tab', tab);
    },
    { oldKey, tab },
  );
  await page.reload();
  await expect(page.locator('#m-tab-bar')).toBeVisible();
}

async function openTab(page) {
  await page.locator('.m-tab-item[data-tab="bulletins"]').click();
  await expect(page.locator('#m-screen-bulletins')).toBeVisible();
}

// A picture of a board, drawn in the page: a real JPEG for the camera's input.
async function boardPhoto(page) {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 1600;
    c.height = 1000;
    const g = c.getContext('2d');
    g.fillStyle = '#2f4f3a';
    g.fillRect(0, 0, 1600, 1000);
    g.fillStyle = '#fff';
    g.font = 'bold 90px sans-serif';
    g.fillText('If… then… because…', 80, 200);
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  });
  return { name: 'board.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') };
}

// What is out of sight at rest: no sheet, no camera screen, no file input showing.
async function atRest(page) {
  return page.evaluate(() => ({
    camera: !!document.getElementById('m-bulletin-camera'),
    sheet: !!document.querySelector('#m-sheet-container .m-sheet'),
    backdrop: getComputedStyle(document.getElementById('m-sheet-backdrop')).display,
    inputs: [...document.querySelectorAll('input[type=file]')].filter(i => getComputedStyle(i).display !== 'none')
      .length,
  }));
}

test('the fourth tab is last; Post a Photo shows the photo, a caption and the faces reminder, then posts it first', async ({
  page,
}) => {
  await openPhone(page);
  const tabs = page.locator('#m-tab-bar .m-tab-item');
  await expect(tabs).toHaveCount(4);
  expect(await tabs.evaluateAll(els => els.map(e => e.getAttribute('data-tab')))).toEqual([
    'students',
    'observe',
    'grade',
    'bulletins',
  ]);
  await expect(tabs.nth(3)).toBeVisible();
  await openTab(page);
  await expect(page.locator('#m-screen-bulletins .m-tabbar-name')).toHaveText('Science 8');
  await expect(page.locator('.m-bubble-item').first()).toBeVisible();
  expect(await atRest(page)).toEqual({ camera: false, sheet: false, backdrop: 'none', inputs: 0 });

  await page.locator('[data-m-bulletin="photo"]').click();
  const cam = page.locator('#m-bulletin-camera');
  await expect(cam).toBeVisible();
  await expect(cam.locator('.m-addwork-shutter')).toBeVisible();
  await expect(cam).not.toContainText('Posts to');
  const input = cam.locator('input[type=file]');
  await expect(input).toHaveAttribute('capture', 'environment');
  await expect(input).toBeHidden();
  await input.setInputFiles(await boardPhoto(page));
  await expect(cam.locator('.m-bulletin-shot-img')).toBeVisible({ timeout: 15000 });
  await expect(cam.locator('#m-bulletin-caption')).toBeVisible();
  await expect(cam).toContainText('Check the photo for students’ faces before you post.');
  await expect(cam.locator('.m-bulletin-retake')).toBeVisible();
  await cam.locator('#m-bulletin-caption').fill('Tonight’s question');
  await cam.locator('[data-m-bulletin-cam="post"]').click();
  await expect(cam).toHaveCount(0);

  // Posted just now: the newest, so the last bubble, under Today, as students see it.
  const first = page.locator('.m-bubble-item').last();
  await expect(page.locator('#m-bulletin-feed > .sp-bulletin-day').last()).toHaveText('Today');
  await expect(first.locator('.sp-bulletin-kind')).toHaveText('Photo of the Board');
  await expect(first.locator('.sp-bulletin-words')).toHaveText('Tonight’s question');
  await expect(first.locator('.sp-bulletin-file-img')).toHaveAttribute('src', /^data:image\/jpeg/);
  await expect(first.locator('.m-bulletin-seen')).toHaveText('Not Seen Yet');
  expect(await atRest(page)).toEqual({ camera: false, sheet: false, backdrop: 'none', inputs: 0 });
});

test('Write a Bulletin posts a reminder with its last day and its assignment', async ({ page }) => {
  await openPhone(page);
  await openTab(page);
  await page.locator('[data-m-bulletin="write"]').click();
  const sheet = page.locator('#m-bulletin-write');
  await expect(sheet).toBeVisible();
  // Quick Poll and Whiteboard are not offered.
  await expect(sheet.locator('[data-m-bulletin="kind"]')).toHaveText(['Announcement', 'Reminder']);
  await sheet.locator('[data-m-bulletin="kind"][data-kind="reminder"]').click();
  await sheet.locator('#m-bulletin-words').fill('Bring your signed lab safety form on Thursday.');
  const until = await page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return (
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    );
  });
  await sheet.locator('#m-bulletin-until').fill(until);
  const aid = await page.evaluate(() => getAssessments(getActiveCourse())[0].id);
  await sheet.locator('#m-bulletin-linked').selectOption(aid);
  await sheet.locator('#m-bulletin-react').check();
  await sheet.locator('[data-m-bulletin="post"]').click();
  await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);

  const card = page.locator('.m-bubble-item', { hasText: 'Bring your signed lab safety form' });
  await expect(card).toHaveCount(1);
  await expect(card.locator('.sp-bulletin-kind')).toHaveText(/^Reminder · Until /);
  const kept = await page.evaluate(
    () => getBulletins(getActiveCourse()).filter(b => b.body === 'Bring your signed lab safety form on Thursday.')[0],
  );
  expect(kept).toMatchObject({
    kind: 'reminder',
    pinned: true,
    pinned_until: until,
    assessment_id: aid,
    reactions_on: true,
  });
});

test('who has seen it: the sheet lists the students not seen first, with Show It Again, and Done closes it', async ({
  page,
}) => {
  await openPhone(page);
  await openTab(page);
  const seen = page.locator('.m-bulletin-seen', { hasText: 'Not Seen' }).first();
  const label = await seen.innerText();
  const n = Number(/(\d+) Not Seen/.exec(label)[1]);
  await seen.click();
  const sheet = page.locator('#m-bulletin-seen-sheet');
  await expect(sheet).toBeVisible();
  // Headings and names, no counts and no grey lines (Colin, Dec 6 2026, the text audit).
  await expect(sheet.locator('.m-bulletin-hint')).toHaveCount(0);
  await expect(sheet.locator('.m-bulletin-sec').first()).toHaveText('Not Seen Yet');
  await expect(sheet.locator('.m-bulletin-names').first().locator('.m-cell')).toHaveCount(n);
  const names = await sheet.locator('.m-bulletin-names').first().locator('.m-cell-title').allTextContents();
  const again = sheet.locator('[data-m-bulletin="again"]');
  await expect(again).toHaveText('Show It Again');
  // A screen reader hears whom it is for.
  await expect(again).toHaveAttribute('aria-label', new RegExp('^Show It Again to ' + names[0]));
  await expect(sheet.locator('[data-m-bulletin="observe-these"]')).toHaveText('Record an Observation');
  await expect(sheet.locator('[data-m-bulletin="show-seen"]')).toHaveText('Show Who Has Seen It');
  await sheet.locator('[data-m-bulletin="again"]').click();
  await expect(sheet.locator('[data-m-bulletin="again"]')).toBeDisabled();
  await sheet.locator('[data-m-bulletin="close"]').click();
  await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);
  await expect(page.locator('#m-sheet-backdrop')).toBeHidden();
});

/* Fit and touch targets, in the page's own font and in a wider one (Verdana,
   with a little more space between letters, as CI's and some laptops' fonts
   draw it), at 320, 390 and 430 px: nothing scrolls sideways, no text is cut
   inside a card, a sheet or the camera screen, and every control a finger
   taps is at least 44 px each way. */
const FONTS = {
  own: '',
  wide: 'body, body * { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }',
};

async function setFont(page, css) {
  await page.evaluate(c => {
    let t = document.getElementById('__font');
    if (!t) {
      t = document.createElement('style');
      t.id = '__font';
      document.head.appendChild(t);
    }
    t.textContent = c;
  }, css);
}

// Problems in what is on screen under `root`: sideways scroll, text cut, controls under 44 px.
async function fitProblems(page, root, width) {
  return page.evaluate(
    ({ root, width }) => {
      const out = [];
      if (document.documentElement.scrollWidth > width)
        out.push('page scrolls sideways: ' + document.documentElement.scrollWidth);
      const box = document.querySelector(root);
      if (!box) return ['no ' + root];
      box.querySelectorAll('*').forEach(el => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') return;
        const cs = getComputedStyle(el);
        const clips = cs.overflowX === 'hidden' || cs.overflowX === 'clip' || cs.textOverflow === 'ellipsis';
        if (clips && el.scrollWidth > el.clientWidth + 1 && el.textContent.trim())
          out.push('cut: ' + el.className + ' "' + el.textContent.trim().slice(0, 30) + '"');
        if (r.right > width + 0.5 && el.textContent.trim()) out.push('off screen: ' + el.className);
      });
      box
        .querySelectorAll(
          'button, label.m-bulletin-btn, label.m-addwork-shutter, label.m-addwork-choice, select, input:not([type=file]):not([type=checkbox])',
        )
        .forEach(el => {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) return;
          if (r.height < 43.5 || r.width < 43.5)
            out.push('small: ' + (el.className || el.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
        });
      return out;
    },
    { root, width },
  );
}

for (const width of [320, 390, 430]) {
  test(`fit and touch targets at ${width} px, in the page font and a wide one`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openPhone(page);
    await openTab(page);
    const photo = await boardPhoto(page);
    for (const [name, css] of Object.entries(FONTS)) {
      await setFont(page, css);
      expect(await fitProblems(page, '#m-bulletin-feed', width), name + ' feed').toEqual([]);
      expect(await fitProblems(page, '#m-bulletin-head', width), name + ' buttons').toEqual([]);
      await page.locator('.m-bulletin-seen').first().click();
      await page.waitForTimeout(400);
      expect(await fitProblems(page, '#m-bulletin-seen-sheet', width), name + ' seen').toEqual([]);
      await page.locator('#m-bulletin-seen-sheet [data-m-bulletin="delete"]').click();
      await page.waitForTimeout(400);
      expect(await fitProblems(page, '.m-bulletin-confirm', width), name + ' confirm').toEqual([]);
      await page.locator('.m-bulletin-confirm-cancel').click();
      await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);
      await page.locator('[data-m-bulletin="more"]').last().click();
      await page.waitForTimeout(400);
      expect(await fitProblems(page, '.m-bulletin-menu', width), name + ' menu').toEqual([]);
      await page.locator('#m-sheet-container [data-m-bulletin="edit"]').click();
      await page.waitForTimeout(400);
      expect(await fitProblems(page, '#m-bulletin-write', width), name + ' edit').toEqual([]);
      await page.locator('#m-bulletin-write [data-m-bulletin="close"]').click();
      await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);
      await page.locator('[data-m-bulletin="write"]').click();
      await page.locator('#m-bulletin-write [data-m-bulletin="kind"][data-kind="reminder"]').click();
      // The box keeps its draft between the two fonts: the link field is open from the first pass.
      const addLink = page.locator('#m-bulletin-write [data-m-bulletin="add-link"]');
      if (await addLink.count()) await addLink.click();
      await expect(page.locator('#m-bulletin-link-url')).toBeVisible();
      await page.waitForTimeout(400);
      expect(await fitProblems(page, '#m-bulletin-write', width), name + ' write').toEqual([]);
      await page.locator('#m-bulletin-write [data-m-bulletin="close"]').click();
      await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);
      await page.locator('[data-m-bulletin="photo"]').click();
      expect(await fitProblems(page, '#m-bulletin-camera', width), name + ' camera').toEqual([]);
      await page.locator('#m-bulletin-camera input[type=file]').setInputFiles(photo);
      await expect(page.locator('#m-bulletin-caption')).toBeVisible({ timeout: 15000 });
      expect(await fitProblems(page, '#m-bulletin-camera', width), name + ' photo').toEqual([]);
      await page.locator('#m-bulletin-camera [data-m-bulletin-cam="close"]').click();
    }
  });
}

test("an old 'fv-build-bulletins' of 0 changes nothing: four tabs, and a remembered Bulletins opens on Bulletins", async ({
  page,
}) => {
  await openPhone(page, { oldKey: '0', tab: 'bulletins' });
  await expect(page.locator('#m-tab-bar .m-tab-item:visible')).toHaveCount(4);
  await expect(page.locator('#m-tab-bar .m-tab-item:visible').last()).toHaveAttribute('data-tab', 'bulletins');
  await expect(page.locator('.m-tab-item[data-tab="bulletins"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#m-screen-bulletins')).toBeVisible();
});

test('with motion on: a new photo comes in last, the feed stays at its newest, and nothing is drawn again for a read that changed nothing', async ({
  page,
}) => {
  await openPhone(page, { motion: true });
  await openTab(page);
  const last = page.locator('.m-bubble-item').last();
  await last.locator('.sp-bulletin').evaluate(el => (el.dataset.mark = 'kept'));
  await page.evaluate(() => MBulletins.refresh(true));
  await expect(page.locator('.m-bubble-item').last().locator('.sp-bulletin')).toHaveAttribute('data-mark', 'kept');
  await page.locator('[data-m-bulletin="photo"]').click();
  await page.locator('#m-bulletin-camera input[type=file]').setInputFiles(await boardPhoto(page));
  await expect(page.locator('#m-bulletin-caption')).toBeVisible({ timeout: 15000 });
  await page.locator('[data-m-bulletin-cam="post"]').click();
  const added = page.locator('.m-bubble-item').last();
  await expect(added.locator('.sp-bulletin-kind')).toHaveText('Photo of the Board');
  // The bubble that was last is the same element, now one up (it was not drawn again).
  await expect(page.locator('.sp-bulletin[data-mark="kept"]')).toHaveCount(1);
  // At the newest when it came in, the feed is still at its end.
  const feed = page.locator('#m-screen-bulletins .m-screen-content');
  await expect.poll(() => feed.evaluate(el => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(2);
});

test('the tab as the board draws it (B): the students’ bubbles, oldest first, opened at the newest; "8 Not Seen" and the answers under each', async ({
  page,
}) => {
  // Midday in Vancouver: the runners' browsers are on UTC, so from 4 p.m. in Vancouver a bulletin
  // posted on the class's today is the browser's yesterday, and the heading says Yesterday (Nov 29).
  const noon = new Date();
  noon.setUTCHours(19, 0, 0, 0);
  await page.clock.install({ time: noon });
  await openPhone(page);
  await openTab(page);
  // The top bar: the class's name, the Demo pill, the sync dot and ⋯. No large title.
  const bar = page.locator('#m-screen-bulletins .m-tabbar');
  await expect(bar.locator('.m-tabbar-demo')).toBeVisible();
  await expect(bar.locator('.m-tabbar-name')).toHaveText('Science 8');
  await expect(bar.locator('#sync-indicator-dot')).toBeVisible();
  await expect(bar.locator('[data-action="m-settings"]')).toBeVisible();
  await expect(page.locator('#m-screen-bulletins .m-title-large')).toHaveCount(0);
  // Drawn by the student page's own code: bubbles under day headings, the last day Today, oldest first.
  await expect(page.locator('#m-bulletin-feed .sp-bulletin').first()).toBeVisible();
  await expect(page.locator('#m-bulletin-feed > .sp-bulletin-day').last()).toHaveText('Today');
  const times = await page
    .locator('#m-bulletin-feed .sp-bulletin time')
    .evaluateAll(ts => ts.map(t => Date.parse(t.getAttribute('datetime'))));
  expect(times).toEqual([...times].sort((a, b) => a - b));
  // The active reminder's bar, held under the top bar, as students have it, with their tick (bulletins-pin-done.js).
  await expect(page.locator('.m-bubbles .sp-bulletin-pinbar')).toBeVisible();
  await expect(page.locator('.m-bubbles .sp-bulletin-pinbar-tick')).toHaveAttribute('aria-label', 'Hide This Reminder');
  // Opened at the newest, with Post a Photo and Write a Bulletin under it.
  const feed = page.locator('#m-screen-bulletins .m-screen-content');
  await expect.poll(() => feed.evaluate(el => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(2);
  await expect(page.locator('[data-m-bulletin="photo"]')).toBeInViewport();
  // Scrolled back to the oldest, Post a Photo and Write a Bulletin stay just above the tab bar, and no bubble
  // shows between them and it (Colin, Dec 6: scrolling down to them was a downgrade).
  await feed.evaluate(el => el.scrollTo(0, 0));
  await expect.poll(() => feed.evaluate(el => el.scrollTop)).toBe(0);
  const pinned = await page.evaluate(() => {
    const head = document.getElementById('m-bulletin-head').getBoundingClientRect();
    const tabs = document.getElementById('m-tab-bar').getBoundingClientRect();
    const x = innerWidth / 2;
    const between = document.elementFromPoint(x, (head.bottom + tabs.top) / 2);
    return {
      gap: tabs.top - head.bottom,
      photo: document.elementFromPoint(x / 2, head.bottom - 30)?.closest('[data-m-bulletin]')?.dataset.mBulletin,
      bubbleBetween: !!between?.closest('.sp-bulletin, .m-bubble-item'),
    };
  });
  expect(pinned.gap).toBeGreaterThanOrEqual(0);
  expect(pinned.gap).toBeLessThan(24);
  expect(pinned.photo).toBe('photo');
  expect(pinned.bubbleBetween).toBe(false);
  await feed.evaluate(el => el.scrollTo(0, el.scrollHeight));
  // No reaction buttons for the teacher, and no grey counts under a bubble (Colin, Dec 6 2026).
  await expect(page.locator('.m-bubbles .sp-bulletin-react')).toHaveCount(0);
  await expect(page.locator('.m-bubble-under', { hasText: /Heart|Thumbs Up/ })).toHaveCount(0);
  // Under a bubble: "8 Not Seen" as one button (read out in full), or "All Seen".
  const open = page.locator('.m-bulletin-seen:not(.is-all)', { hasText: 'Not Seen' }).last();
  await expect(open).toHaveText(/^\d+ Not Seen$/);
  await expect(open).toHaveAttribute('aria-label', /^Seen by \d+ of \d+ · \d+ Not Seen$/);
  await expect(page.locator('.m-bulletin-seen.is-all').first()).toHaveText('All Seen');
  // Who gave each reaction is in the Seen sheet, in Messages' order.
  const asked = await page.evaluate(() => {
    const b = getBulletins(getActiveCourse()).find(x => x.reactions_on && x.reactions && x.reactions.heart > 0);
    return b ? String(b.id) : '';
  });
  expect(asked).not.toBe('');
  await page.locator('.m-bulletin-seen[data-id="' + asked + '"]').click();
  const sheet = page.locator('#m-bulletin-seen-sheet');
  await expect(sheet.locator('.m-bulletin-sec', { hasText: 'Heart' })).toHaveCount(1);
  const heads = await sheet.locator('.m-bulletin-sec').allInnerTexts();
  expect(heads.findIndex(h => h.includes('Heart'))).toBeLessThan(heads.findIndex(h => h.includes('Thumbs Up')));
  await sheet.locator('[data-m-bulletin="close"]').click();
  // A page of a file opens full size, and Back closes it.
  await page.locator('.m-bubbles .sp-bulletin-file-slide').first().click();
  await expect(page.locator('#m-bubble-viewer .sp-bulletin-viewer-title')).toBeVisible();
  await page.locator('#m-bubble-viewer .sp-bulletin-viewer-back').click();
  await expect(page.locator('#m-bubble-viewer')).toHaveCount(0);
});

test('Write a Bulletin and Post a Photo say nothing of where they post; Let Students React is a row with its switch at the right', async ({
  page,
}) => {
  await openPhone(page);
  await openTab(page);
  await page.locator('[data-m-bulletin="write"]').click();
  const sheet = page.locator('#m-bulletin-write');
  await expect(sheet).not.toContainText('Posts to');
  const row = sheet.locator('.m-bulletin-switch');
  await expect(row).toBeVisible();
  const at = await row.evaluate(el => {
    const r = e => e.getBoundingClientRect();
    const box = r(el);
    return {
      words: r(el.querySelector('span')).left - box.left,
      input: box.right - r(el.querySelector('input')).right,
    };
  });
  expect(at.words).toBeLessThan(20);
  expect(at.input).toBeLessThan(20);
  const switchBox = row.locator('input');
  const was = await switchBox.isChecked();
  await switchBox.click();
  expect(await switchBox.isChecked()).toBe(!was);
  await sheet.locator('[data-m-bulletin="close"]').click();
  await page.locator('[data-m-bulletin="photo"]').click();
  await expect(page.locator('#m-bulletin-camera')).not.toContainText('Posts to');
});

test('the tick clears the reminder’s bar from this phone only, as a student’s does, and it stays gone', async ({
  page,
}) => {
  await openPhone(page);
  await openTab(page);
  const bar = page.locator('.m-bubbles .sp-bulletin-pinbar');
  const id = await bar.locator('.sp-bulletin-pinbar-tick').getAttribute('data-bulletin');
  await bar.locator('.sp-bulletin-pinbar-tick').click();
  await expect(bar).toHaveCount(0);
  // Still pinned for the students, and still in the feed.
  expect(await page.evaluate(id => getBulletins(getActiveCourse()).filter(b => b.id === id)[0].pinned, id)).toBe(true);
  await expect(page.locator('.m-bubble-item[data-id="' + id + '"]')).toHaveCount(1);
  // Kept on this phone: opened again, the bar stays gone.
  await page.reload();
  await expect(page.locator('#m-tab-bar')).toBeVisible();
  await openTab(page);
  await expect(page.locator('.m-bubbles .sp-bulletin-item, #m-bulletin-feed .sp-bulletin').first()).toBeVisible();
  await expect(bar).toHaveCount(0);
});

test('the Seen sheet opens with its names in, never a Loading line; a slow read opens it empty and fills it', async ({
  page,
}) => {
  await openPhone(page);
  await openTab(page);
  const id = await page.locator('.m-bulletin-seen').first().getAttribute('data-id');
  const ids = await page.evaluate(() => sortStudents(getStudents(getActiveCourse()), 'alpha').map(s => s.id));
  const answer = { ok: true, seen: ids.slice(2), not_seen: ids.slice(0, 2), paused: [], no_card: [] };
  const sheet = page.locator('#m-bulletin-seen-sheet');
  for (const ms of [200, 1500]) {
    await page.evaluate(
      ([ms, answer]) => {
        window.__sheets = [];
        new MutationObserver(() => {
          const s = document.getElementById('m-bulletin-seen-sheet');
          if (s) window.__sheets.push(s.textContent);
        }).observe(document.body, { childList: true, subtree: true, characterData: true });
        window.getBulletinSeen = () => new Promise(r => setTimeout(() => r(answer), ms));
      },
      [ms, answer],
    );
    // A new bulletin each time, so nothing read before is kept.
    await page.evaluate(
      id => MBulletins.openSeen(id),
      ms === 200 ? id : await page.locator('.m-bulletin-seen').nth(1).getAttribute('data-id'),
    );
    await expect(sheet.locator('.m-bulletin-names').first().locator('.m-cell')).toHaveCount(2);
    expect((await page.evaluate(() => window.__sheets)).some(t => /Loading/.test(t))).toBe(false);
    await sheet.locator('[data-m-bulletin="close"]').click();
    await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);
  }
});

test('the students not counted are named under Page Paused and No Card Yet, with no grey lines or counts', async ({
  page,
}) => {
  await openPhone(page);
  await openTab(page);
  const id = await page.locator('.m-bulletin-seen').first().getAttribute('data-id');
  const ids = await page.evaluate(() => sortStudents(getStudents(getActiveCourse()), 'alpha').map(s => s.id));
  await page.evaluate(
    ([id, ids]) => {
      window.getBulletinSeen = () =>
        Promise.resolve({ ok: true, seen: ids.slice(3), not_seen: [], paused: [ids[0]], no_card: ids.slice(1, 3) });
      MBulletins.openSeen(id);
    },
    [id, ids],
  );
  const sheet = page.locator('#m-bulletin-seen-sheet');
  await expect(sheet.locator('.m-bulletin-sec')).toHaveText(['Page Paused', 'No Card Yet']);
  await expect(sheet.locator('.m-bulletin-names').nth(0).locator('.m-cell')).toHaveCount(1);
  await expect(sheet.locator('.m-bulletin-names').nth(1).locator('.m-cell')).toHaveCount(2);
  await expect(sheet.locator('.m-bulletin-hint')).toHaveCount(0);
  await expect(sheet).not.toContainText('Everyone');
});

test('8 Not Seen: Record an Observation starts one observation on the students who have not seen it', async ({
  page,
}) => {
  await openPhone(page);
  await openTab(page);
  const seen = page.locator('.m-bulletin-seen:not(.is-all)', { hasText: 'Not Seen' }).last();
  const n = Number(/^(\d+) Not Seen$/.exec((await seen.innerText()).trim())[1]);
  await seen.click();
  const sheet = page.locator('#m-bulletin-seen-sheet');
  const names = await sheet.locator('.m-bulletin-names').first().locator('.m-cell-title').allTextContents();
  expect(names).toHaveLength(n);
  await sheet.locator('[data-m-bulletin="observe-these"]').click();
  const form = page.locator('#m-obs-edit');
  await expect(form).toBeVisible();
  await expect(form.locator('#m-obs-stu-row')).toContainText(String(n));
});

test('the confirm’s main button is never under the tap that opened it', async ({ page }) => {
  await openPhone(page);
  await openTab(page);
  const id = await page.locator('.m-bulletin-seen').first().getAttribute('data-id');
  for (const y of [680, 700, 720, 725, 740, 760]) {
    await page.evaluate(id => MBulletins.openSeen(id), id);
    const del = page.locator('#m-bulletin-seen-sheet [data-m-bulletin="delete"]');
    await expect(del).toBeVisible();
    // A tap at this height opens the question: the delete button is moved under the finger first.
    await del.evaluate((el, y) => {
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 195, clientY: y }));
    }, y);
    const ok = page.locator('#m-sheet-container .m-bulletin-confirm-ok');
    await expect(ok).toBeVisible();
    await page.waitForTimeout(400);
    const box = await ok.boundingBox();
    expect(y >= box.y && y <= box.y + box.height, 'tap at ' + y + ' is on the main button').toBe(false);
    await page.locator('#m-sheet-container .m-bulletin-confirm-cancel').click();
    await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);
  }
});

test('⋯ under a bulletin: Edit fixes its words, Cancel keeps it as it was, and Delete asks first', async ({ page }) => {
  await openPhone(page);
  await openTab(page);
  const item = page.locator('.m-bubble-item:has(.sp-bulletin-words)').last();
  const id = await item.getAttribute('data-id');
  const was = (await item.locator('.sp-bulletin-words').textContent()).trim();
  const bubble = page.locator(`.m-bubble-item[data-id="${id}"]`);
  const more = bubble.locator('[data-m-bulletin="more"]');
  await expect(more).toHaveAttribute('aria-label', 'Edit or Delete This Bulletin');

  // The action sheet: Edit, then Delete This Bulletin, then Cancel.
  await more.click();
  const menu = page.locator('#m-sheet-container .m-bulletin-menu');
  await expect(menu).toBeVisible();
  await expect(menu.locator('.m-tg-menu-title')).toHaveText(['Edit', 'Delete This Bulletin']);
  await menu.locator('[data-m-bulletin="edit"]').click();

  // Write a Bulletin on that bulletin: its words in the box, no kind to change, Save.
  const sheet = page.locator('#m-bulletin-write');
  await expect(sheet.locator('#m-bulletin-write-title')).toHaveText('Edit Bulletin');
  await expect(sheet.locator('#m-bulletin-words')).toHaveValue(was);
  // Its kind and its files can change too (shared/data-bulletin-files.ts).
  await expect(sheet.locator('[data-m-bulletin="kind"]')).toHaveText(['Announcement', 'Reminder']);
  await expect(sheet.locator('input[type=file]')).toHaveCount(1);
  await expect(sheet.locator('[data-m-bulletin="save"]')).toHaveText('Save');
  await sheet.locator('#m-bulletin-words').fill('Not this, Cancel keeps the old words.');
  await sheet.locator('[data-m-bulletin="close"]').click();
  await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);
  await expect(bubble.locator('.sp-bulletin-words')).toHaveText(was);

  // Write a Bulletin still opens on a new bulletin, with nothing of the edit in it.
  await page.locator('[data-m-bulletin="write"]').click();
  await expect(sheet.locator('#m-bulletin-write-title')).toHaveText('Write a Bulletin');
  await expect(sheet.locator('#m-bulletin-words')).toHaveValue('');
  await sheet.locator('[data-m-bulletin="close"]').click();
  await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);

  await more.click();
  await page.locator('#m-sheet-container [data-m-bulletin="edit"]').click();
  await sheet.locator('#m-bulletin-words').fill('Read pages 4 to 9 tonight.');
  await sheet.locator('[data-m-bulletin="save"]').click();
  await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);
  await expect(bubble.locator('.sp-bulletin-words')).toHaveText('Read pages 4 to 9 tonight.');
  await expect(bubble.locator('.sp-bulletin-time')).toContainText('Edited');
  // Kept across a reload, as students see it.
  await page.reload();
  await expect(page.locator(`.m-bubble-item[data-id="${id}"] .sp-bulletin-words`)).toHaveText(
    'Read pages 4 to 9 tonight.',
  );

  // Delete asks first, then the bubble goes.
  const count = await page.locator('.m-bubble-item').count();
  await page.locator(`.m-bubble-item[data-id="${id}"] [data-m-bulletin="more"]`).click();
  await page.locator('#m-sheet-container [data-m-bulletin="delete"]').click();
  await expect(page.locator('#m-bulletin-confirm-title')).toHaveText('Delete This Bulletin?');
  await page.locator('.m-bulletin-confirm-ok').click();
  await expect(page.locator('.m-bubble-item')).toHaveCount(count - 1);
  await expect(page.locator(`.m-bubble-item[data-id="${id}"]`)).toHaveCount(0);
});

test('⋯ on a reminder: Unpin takes the amber bar down, Pin puts it back, and Share hands its words to the phone', async ({
  page,
}) => {
  await openPhone(page);
  await page.evaluate(() => {
    window.__shared = [];
    navigator.share = d => (window.__shared.push(d), Promise.resolve());
  });
  await openTab(page);
  const bar = page.locator('#m-screen-bulletins .sp-bulletin-pinbar');
  await expect(bar).toBeVisible();
  const id = await bar.locator('[data-act="bulletin-pin"]').getAttribute('data-bulletin');
  const more = page.locator(`.m-bubble-item[data-id="${id}"] [data-m-bulletin="more"]`);
  const menu = page.locator('#m-sheet-container .m-bulletin-menu');

  await more.click();
  await expect(menu.locator('.m-tg-menu-title')).toHaveText(['Edit', 'Unpin', 'Share', 'Delete This Bulletin']);
  await menu.locator('[data-m-bulletin="pin"]').click();
  await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);
  await expect(bar).toHaveCount(0);
  // Kept across a reload: it is the bulletin's own, not this phone's.
  await page.reload();
  await expect(page.locator(`.m-bubble-item[data-id="${id}"]`)).toBeVisible();
  await expect(bar).toHaveCount(0);

  await more.click();
  await expect(menu.locator('.m-tg-menu-title')).toHaveText(['Edit', 'Pin', 'Share', 'Delete This Bulletin']);
  await menu.locator('[data-m-bulletin="pin"]').click();
  await expect(bar).toBeVisible();

  await page.evaluate(() => {
    window.__shared = [];
    navigator.share = d => (window.__shared.push(d), Promise.resolve());
  });
  const words = (await page.locator(`.m-bubble-item[data-id="${id}"] .sp-bulletin-words`).textContent()).trim();
  await more.click();
  await menu.locator('[data-m-bulletin="share"]').click();
  await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);
  const shared = await page.evaluate(() => window.__shared);
  expect(shared).toHaveLength(1);
  expect(shared[0].title).toBe('Reminder');
  expect(shared[0].text.startsWith(words)).toBe(true);
});

test('Edit on the phone changes the kind and the files: a photo added, the PDF taken off, made a reminder', async ({
  page,
}) => {
  await openPhone(page);
  await openTab(page);
  const item = page.locator('.m-bubble-item:has(.sp-bulletin-file)', { hasText: 'Cell Theory' }).first();
  const id = await item.getAttribute('data-id');
  const bubble = page.locator(`.m-bubble-item[data-id="${id}"]`);
  await bubble.locator('[data-m-bulletin="more"]').click();
  await page.locator('#m-sheet-container [data-m-bulletin="edit"]').click();
  const sheet = page.locator('#m-bulletin-write');
  await sheet.locator('[data-m-bulletin="kind"][data-kind="reminder"]').click();
  await expect(sheet.locator('#m-bulletin-until')).toBeVisible();
  await expect(sheet.locator('[data-m-bulletin="drop-kept"]')).toHaveCount(1);
  await sheet.locator('[data-m-bulletin="drop-kept"]').click();
  await expect(sheet.locator('[data-m-bulletin="drop-kept"]')).toHaveCount(0);
  await sheet.locator('.m-bulletin-file-input').setInputFiles(await boardPhoto(page));
  await expect(sheet.locator('[data-m-bulletin="drop-file"]')).toHaveCount(1, { timeout: 15000 });
  await sheet.locator('[data-m-bulletin="save"]').click();
  await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);
  await expect(bubble.locator('.sp-bulletin-kind')).toContainText('Reminder');
  await expect(bubble.locator('.sp-bulletin-file-img').first()).toHaveAttribute('src', /^data:image\/jpeg/);
  await expect(bubble).not.toContainText('Cell Theory Reading');
  await expect(page.locator('#m-screen-bulletins .sp-bulletin-pinbar')).toBeVisible();
});

test('Edit: an empty bulletin is not saved, and the sentence says why', async ({ page }) => {
  await openPhone(page);
  await openTab(page);
  const item = page
    .locator('.m-bubble-item:has(.sp-bulletin-words):not(:has(.sp-bulletin-file)):not(:has(.sp-bulletin-link))')
    .last();
  test.skip((await item.count()) === 0, 'no bulletin with words only in the sample class');
  const was = (await item.locator('.sp-bulletin-words').textContent()).trim();
  await item.locator('[data-m-bulletin="more"]').click();
  await page.locator('#m-sheet-container [data-m-bulletin="edit"]').click();
  const sheet = page.locator('#m-bulletin-write');
  await sheet.locator('#m-bulletin-words').fill('   ');
  await sheet.locator('[data-m-bulletin="save"]').click();
  await expect(sheet.locator('.m-bulletin-msg')).toHaveText('Write something, add a link or add a file.');
  await sheet.locator('[data-m-bulletin="close"]').click();
  await expect(item.locator('.sp-bulletin-words')).toHaveText(was);
});

/* ── Signed in, against a stand-in server (must-fixes 1 to 3) ─────────────── */

const sid = n => 'e2e00000-0000-4000-8000-' + String(n).padStart(12, '0');
const SCID = sid(1);

async function signedIn(page) {
  await mockAuth(page);
  await page.addInitScript(cid => {
    const KEY = 'e2e-blt-server';
    if (!localStorage.getItem(KEY)) {
      const course = { id: cid, name: 'Science 8', gradingSystem: 'proficiency', calcMethod: 'mostRecent' };
      const st = (n, first) => ({ id: 'e2e00000-0000-4000-8000-0000000000' + n, firstName: first, lastName: 'Test' });
      localStorage.setItem('gb-courses', JSON.stringify({ [cid]: course }));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
      localStorage.setItem('gb-lastActiveCourse', cid);
      localStorage.setItem('gb-students-' + cid, JSON.stringify([st(11, 'Alice'), st(12, 'Bob')]));
      localStorage.setItem('gb-assessments-' + cid, JSON.stringify([]));
      localStorage.setItem('td-mobile-tab', 'bulletins');
      localStorage.setItem(KEY, JSON.stringify({ rows: {}, byKey: {}, stored: [], n: 0 }));
    }
    window.__e2eRpcLog = window.__e2eRpcLog || [];
    const read = () => JSON.parse(localStorage.getItem(KEY));
    const write = s => localStorage.setItem(KEY, JSON.stringify(s));
    const ok = data => Promise.resolve({ data, error: null });
    const log = (name, params) => window.__e2eRpcLog.push({ name, params });
    const fresh = s => 'e2e00000-0000-4000-9000-' + String(++s.n).padStart(12, '0');
    const client = window._supabase;
    const real = client.rpc;
    client.rpc = function (name, params) {
      params = params || {};
      const s = read();
      if (name === 'list_bulletins') {
        log(name, params);
        return ok({ bulletins: Object.values(s.rows), more: false, can_see: 2, no_card: 0, paused: 0, page_on: true });
      }
      if (name === 'post_bulletin') {
        log(name, params);
        const answer = () => {
          const t = read();
          if (t.byKey[params.p_idempotency_key]) return ok(t.byKey[params.p_idempotency_key]);
          const id = fresh(t);
          const files = (params.p_files || []).map((f, i) => {
            const fid = fresh(t);
            return {
              id: fid,
              kind: f.kind,
              title: f.title,
              page_count: f.pages,
              status: 'uploading',
              position: i + 1,
              bytes: null,
              finish_by: new Date(Date.now() + 7200000).toISOString(),
              paths: Array.from({ length: f.pages }, (_, n) => cid + '/' + fid + '/' + (n + 1) + '.jpg'),
            };
          });
          const now = new Date().toISOString();
          const row = Object.assign({}, params.p_bulletin, {
            id,
            visible: !files.length,
            posted_at: files.length ? null : now,
            created_at: now,
            idempotency_key: params.p_idempotency_key,
            files,
            seen: 0,
            can_see: 2,
            reactions: { heart: 0, thumbs_up: 0, thumbs_down: 0, haha: 0, emphasize: 0, question: 0 },
          });
          t.rows[id] = row;
          t.byKey[params.p_idempotency_key] = { bucket: 'bulletin-files', bulletin: row };
          write(t);
          return ok({ bucket: 'bulletin-files', bulletin: row });
        };
        // __bltHoldAnswer: the server makes it at once, and its answer reaches the phone late.
        if (window.__bltHoldAnswer) {
          const made = answer();
          return window.__bltHoldAnswer.then(() => made);
        }
        return window.__bltHoldPost ? window.__bltHoldPost.then(answer) : answer();
      }
      if (name === 'finish_bulletin_file') {
        log(name, params);
        const row = Object.values(s.rows).find(r => r.files.some(f => f.id === params.p_bulletin_file_id));
        if (!row) return ok({ file_id: params.p_bulletin_file_id, status: 'gone' });
        const f = row.files.find(x => x.id === params.p_bulletin_file_id);
        const missing = f.paths.map((p, i) => (s.stored.indexOf(p) < 0 ? i + 1 : 0)).filter(Boolean);
        if (missing.length) return ok({ file_id: f.id, bulletin: row, missing, bad: [] });
        f.status = 'ready';
        if (row.files.every(x => x.status === 'ready')) {
          row.visible = true;
          row.posted_at = new Date().toISOString();
        }
        write(s);
        return ok({ file_id: f.id, bulletin: row });
      }
      if (name === 'delete_bulletin') {
        log(name, params);
        // e2e-delete-hold: the delete waits (as offline) until it is cleared; e2e-delete-refuse: then it is refused.
        if (localStorage.getItem('e2e-delete-hold')) {
          return new Promise(r => {
            const t = setInterval(() => {
              if (localStorage.getItem('e2e-delete-hold')) return;
              clearInterval(t);
              r(client.rpc(name, params));
            }, 100);
          });
        }
        if (localStorage.getItem('e2e-delete-refuse'))
          return Promise.resolve({ data: null, error: { code: '42501', message: 'permission denied' } });
        delete s.rows[params.p_bulletin_id];
        write(s);
        return ok({ deleted: true, id: params.p_bulletin_id });
      }
      if (name === 'edit_bulletin') {
        log(name, params);
        // e2e-edit-refuse: the server says no.
        if (localStorage.getItem('e2e-edit-refuse'))
          return Promise.resolve({ data: null, error: { code: '42501', message: 'permission denied' } });
        const row = s.rows[params.p_bulletin_id];
        Object.assign(row, params.p_patch, { edited_at: new Date().toISOString() });
        write(s);
        return ok({ bulletin: row });
      }
      if (name === 'add_bulletin_file') {
        log(name, params);
        const row = s.rows[params.p_bulletin_id];
        const fid = fresh(s);
        const f = params.p_file;
        row.files.push({
          id: fid,
          kind: f.kind,
          title: f.title,
          page_count: f.pages,
          status: 'uploading',
          position: row.files.length + 1,
          bytes: null,
          finish_by: new Date(Date.now() + 7200000).toISOString(),
          paths: Array.from({ length: f.pages }, (_, n) => cid + '/' + fid + '/' + (n + 1) + '.jpg'),
        });
        write(s);
        return ok({ bulletin: row, file_id: fid, bucket: 'bulletin-files' });
      }
      if (name === 'remove_bulletin_file') {
        log(name, params);
        const row = Object.values(s.rows).find(r => r.files.some(f => f.id === params.p_bulletin_file_id));
        row.files = row.files.filter(f => f.id !== params.p_bulletin_file_id);
        row.edited_at = new Date().toISOString();
        write(s);
        return ok({ bulletin: row });
      }
      if (name === 'list_bulletin_seen')
        return ok({
          bulletin_id: params.p_bulletin_id,
          not_seen: [],
          seen: [],
          reactions: {},
          paused: [],
          no_card: [],
        });
      return real(name, params);
    };
    client.storage = {
      from: bucket => ({
        upload: (p, blob, opts) => {
          log('storage.upload', { bucket, path: p, contentType: opts.contentType });
          if (window.__bltUploadFail) return Promise.resolve({ error: { message: 'network: failed to fetch' } });
          const s = read();
          if (!Object.values(s.rows).some(r => r.files.some(f => f.paths.indexOf(p) >= 0)))
            return Promise.resolve({
              error: { message: 'new row violates row-level security policy', statusCode: '403' },
            });
          s.stored.push(p);
          write(s);
          return Promise.resolve({ data: { path: p }, error: null });
        },
        createSignedUrl: (p, seconds) =>
          Promise.resolve({ data: { signedUrl: 'https://e2e-test.supabase.co/storage/sign/' + p }, error: null }),
      }),
    };
  }, SCID);
  await page.route('https://e2e-test.supabase.co/storage/sign/**', route =>
    route.fulfill({ status: 200, contentType: 'image/jpeg', body: Buffer.from('ffd8ffd9', 'hex') }),
  );
  await page.goto('/teacher-mobile/');
  await expect(page.locator('#m-screen-bulletins')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('[data-m-bulletin="photo"]')).toBeVisible();
}

const rpcs = async (page, name) =>
  page.evaluate(n => window.__e2eRpcLog.filter(c => c.name === n).map(c => c.params), name);
const serverRows = page => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('e2e-blt-server')).rows));

async function postPhoto(page, caption) {
  await page.locator('[data-m-bulletin="photo"]').click();
  await page.locator('#m-bulletin-camera input[type=file]').setInputFiles(await boardPhoto(page));
  await expect(page.locator('#m-bulletin-caption')).toBeVisible({ timeout: 15000 });
  await page.locator('#m-bulletin-caption').fill(caption);
  await page.locator('[data-m-bulletin-cam="post"]').click();
  await expect(page.locator('#m-bulletin-camera')).toHaveCount(0);
}

test('signed in: posted offline, then three hours later back online, it posts once and shows once', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signedIn(page);
  await context.setOffline(true);
  await postPhoto(page, 'From the bus');
  await expect(page.locator('.m-bubble-item').first()).toContainText('Not Sent Yet');
  await page.evaluate(cid => {
    const k = 'gb-bulletins-pending-' + cid;
    const list = JSON.parse(localStorage.getItem(k));
    list[0].at = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
    localStorage.setItem(k, JSON.stringify(list));
  }, SCID);
  await context.setOffline(false);
  await page.reload();
  await expect.poll(async () => (await serverRows(page)).filter(r => r.visible).length, { timeout: 15000 }).toBe(1);
  await page.evaluate(() => window.v2Queue.flush());
  await page.evaluate(() => MBulletins.refresh(true));
  // Every post the server took, by its key (the page's own log does not outlive the reload).
  const taken = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('e2e-blt-server')).byKey));
  expect(taken.length).toBe(1);
  expect((await serverRows(page)).length).toBe(1);
  await expect(page.locator('.m-bubble-item')).toHaveCount(1);
  await expect(page.locator('.m-bubble-item').first()).toContainText('Not Seen Yet');
});

test('signed in: deleted on the desktop while its photo was on its way, the phone lets it go and gives the words back', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signedIn(page);
  await page.evaluate(() => (window.__bltUploadFail = true));
  await postPhoto(page, 'Wrong photo');
  await expect.poll(async () => (await serverRows(page)).length, { timeout: 15000 }).toBe(1);
  // Delete on the desktop.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('e2e-blt-server'));
    s.rows = {};
    localStorage.setItem('e2e-blt-server', JSON.stringify(s));
    window.__bltUploadFail = false;
  });
  await page.evaluate(() => window.PhotoQueue.send({ force: true }));
  await page.evaluate(() => MBulletins.refresh(true));
  await expect(page.locator('.m-bubble-item')).toHaveCount(0, { timeout: 15000 });
  expect((await rpcs(page, 'post_bulletin')).length).toBe(1);
  expect(await serverRows(page)).toEqual([]);
  await page.locator('[data-m-bulletin="write"]').click();
  await expect(page.locator('#m-bulletin-words')).toHaveValue('Wrong photo');
});

test('signed in: Take It Back while the post is on its way: the card goes at once, nothing uploads, and the bulletin is deleted', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signedIn(page);
  await page.evaluate(() => {
    window.__bltHoldPost = new Promise(r => (window.__bltReleasePost = r));
  });
  await postPhoto(page, 'Not this one');
  await expect.poll(async () => (await rpcs(page, 'post_bulletin')).length).toBe(1);
  const card = page.locator('.m-bubble-item').first();
  await card.locator('[data-m-bulletin="take-back"]').click();
  await page.locator('#m-sheet-container .m-bulletin-confirm-ok').click();
  await expect(page.locator('.m-bubble-item')).toHaveCount(0);
  await page.evaluate(() => window.__bltReleasePost());
  await expect.poll(async () => (await rpcs(page, 'delete_bulletin')).length, { timeout: 15000 }).toBe(1);
  expect((await rpcs(page, 'delete_bulletin'))[0].p_idempotency_key).toMatch(/^[0-9a-f-]{36}$/);
  await page.evaluate(() => MBulletins.refresh(true));
  await expect(page.locator('.m-bubble-item')).toHaveCount(0);
  expect(await rpcs(page, 'storage.upload')).toEqual([]);
  expect(await serverRows(page)).toEqual([]);
});

test('signed in: the post held, a list read took its row, its photo went up and was finished; Take It Back then says it will be deleted, and it is', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signedIn(page);
  await page.evaluate(() => {
    window.__bltHoldAnswer = new Promise(r => (window.__bltReleaseAnswer = r));
  });
  await postPhoto(page, 'Reached students');
  await expect.poll(async () => (await serverRows(page)).length).toBe(1);
  // The question opens while it is still on its way.
  await page.locator('[data-m-bulletin="take-back"]').first().click();
  await expect(page.locator('.m-bulletin-confirm')).toContainText('It will not be posted');
  // Meanwhile a list read takes the server's row, and its photo goes up and is finished.
  await page.evaluate(() => MBulletins.refresh(true));
  await expect.poll(async () => (await serverRows(page)).filter(r => r.visible).length, { timeout: 15000 }).toBe(1);
  // OK: the words were no longer true, so the question is asked again, truly.
  const first = await page.locator('.m-bulletin-confirm-ok').boundingBox();
  const tapY = first.y + first.height / 2;
  await page.mouse.click(first.x + first.width / 2, tapY);
  await expect(page.locator('.m-bulletin-confirm')).toContainText(
    'Students may already have seen it. It will be deleted.',
  );
  // Asked again: red, for a delete, and its main button not where the first OK was tapped.
  const again = page.locator('.m-bulletin-confirm-ok');
  await expect(again).toHaveClass(/is-danger/);
  await page.waitForTimeout(450);
  const box = await again.boundingBox();
  expect(tapY >= box.y && tapY <= box.y + box.height).toBe(false);
  await page.locator('.m-bulletin-confirm-ok').click();
  await expect.poll(async () => (await rpcs(page, 'delete_bulletin')).length, { timeout: 15000 }).toBe(1);
  expect(await serverRows(page)).toEqual([]);
  await page.evaluate(() => window.__bltReleaseAnswer());
  await page.evaluate(() => MBulletins.refresh(true));
  await expect(page.locator('.m-bubble-item')).toHaveCount(0);
  expect((await rpcs(page, 'post_bulletin')).length).toBe(1);
});

test('signed in: Delete This Bulletin hides it at once and while it waits, across a reload; a refused delete brings it back with its sentence', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signedIn(page);
  await postPhoto(page, 'Delete me');
  await expect.poll(async () => (await serverRows(page)).filter(r => r.visible).length, { timeout: 15000 }).toBe(1);
  await page.evaluate(() => MBulletins.refresh(true));
  await page.evaluate(() => localStorage.setItem('e2e-delete-hold', '1'));
  await page.locator('.m-bulletin-seen').first().click();
  await page.locator('#m-bulletin-seen-sheet [data-m-bulletin="delete"]').click();
  await page.locator('.m-bulletin-confirm-ok').click();
  await expect(page.locator('.m-bubble-item')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#m-screen-bulletins')).toBeVisible({ timeout: 15000 });
  await page.evaluate(() => MBulletins.refresh(true));
  await expect(page.locator('.m-bubble-item')).toHaveCount(0);
  // The server refuses it: the card comes back with the refusal's plain sentence, and the failed write is let go.
  await page.evaluate(() => {
    localStorage.setItem('e2e-delete-refuse', '1');
    localStorage.removeItem('e2e-delete-hold');
  });
  await expect(page.locator('.m-bubble-item')).toHaveCount(1, { timeout: 15000 });
  await expect(page.locator('.m-bulletin-note-line')).toHaveText(
    'Bulletins could not be saved. Try again in a moment.',
  );
  expect(await page.evaluate(() => window.v2Queue.deadLetter().filter(e => e.endpoint === 'delete_bulletin'))).toEqual(
    [],
  );
});

test('signed in: Edit sends only what changed, once; a refused edit says so on the bubble and is back in the box', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signedIn(page);
  await postPhoto(page, 'Bring yuor lab book');
  await expect.poll(async () => (await serverRows(page)).filter(r => r.visible).length, { timeout: 15000 }).toBe(1);
  await page.evaluate(() => MBulletins.refresh(true));
  const bubble = page.locator('.m-bubble-item').first();
  await bubble.locator('[data-m-bulletin="more"]').click();
  await page.locator('#m-sheet-container [data-m-bulletin="edit"]').click();
  const sheet = page.locator('#m-bulletin-write');
  await expect(sheet.locator('#m-bulletin-words')).toHaveValue('Bring yuor lab book');
  // The photo stays: listed, with nothing to remove.
  await expect(sheet.locator('.m-bulletin-file-row')).toHaveCount(1);
  await expect(sheet.locator('[data-m-bulletin="drop-file"]')).toHaveCount(0);
  await sheet.locator('#m-bulletin-words').fill('Bring your lab book');
  await sheet.locator('[data-m-bulletin="save"]').click();
  await expect(bubble.locator('.sp-bulletin-words')).toHaveText('Bring your lab book');
  await expect.poll(async () => (await rpcs(page, 'edit_bulletin')).length, { timeout: 15000 }).toBe(1);
  const [sent] = await rpcs(page, 'edit_bulletin');
  expect(sent.p_patch).toEqual({ body: 'Bring your lab book' });
  expect(sent.p_idempotency_key).toMatch(/^[0-9a-f-]{36}$/);
  expect((await serverRows(page))[0].body).toBe('Bring your lab book');

  // Refused: the bubble shows the old words again with a sentence, and Edit opens on what was typed.
  await page.evaluate(() => localStorage.setItem('e2e-edit-refuse', '1'));
  await bubble.locator('[data-m-bulletin="more"]').click();
  await page.locator('#m-sheet-container [data-m-bulletin="edit"]').click();
  await sheet.locator('#m-bulletin-words').fill('Bring your lab book and a pencil');
  await sheet.locator('[data-m-bulletin="save"]').click();
  await expect(bubble.locator('.m-bulletin-note-line')).toHaveText(
    'Your edit was not saved. Bulletins could not be saved. Try again in a moment.',
    { timeout: 15000 },
  );
  await expect(bubble.locator('.sp-bulletin-words')).toHaveText('Bring your lab book');
  await page.evaluate(() => localStorage.removeItem('e2e-edit-refuse'));
  await bubble.locator('[data-m-bulletin="more"]').click();
  await page.locator('#m-sheet-container [data-m-bulletin="edit"]').click();
  await expect(sheet.locator('#m-bulletin-words')).toHaveValue('Bring your lab book and a pencil');
  await sheet.locator('[data-m-bulletin="save"]').click();
  await expect(bubble.locator('.sp-bulletin-words')).toHaveText('Bring your lab book and a pencil');
  await expect(bubble.locator('.m-bulletin-note-line')).toHaveCount(0);
  await expect
    .poll(async () => (await serverRows(page))[0].body, { timeout: 15000 })
    .toBe('Bring your lab book and a pencil');
});

test('signed in: Edit swaps a photo: add_bulletin_file, its page up, finish, then remove_bulletin_file', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signedIn(page);
  await postPhoto(page, 'Tonight');
  await expect.poll(async () => (await serverRows(page)).filter(r => r.visible).length, { timeout: 15000 }).toBe(1);
  await page.evaluate(() => MBulletins.refresh(true));
  const oldFile = (await serverRows(page))[0].files[0].id;
  const bubble = page.locator('.m-bubble-item').first();
  await bubble.locator('[data-m-bulletin="more"]').click();
  await page.locator('#m-sheet-container [data-m-bulletin="edit"]').click();
  const sheet = page.locator('#m-bulletin-write');
  await sheet.locator('[data-m-bulletin="drop-kept"]').click();
  await sheet.locator('.m-bulletin-file-input').setInputFiles(await boardPhoto(page));
  await expect(sheet.locator('[data-m-bulletin="drop-file"]')).toHaveCount(1, { timeout: 15000 });
  await sheet.locator('[data-m-bulletin="save"]').click();
  await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0, { timeout: 15000 });
  const names = await page.evaluate(() => window.__e2eRpcLog.map(c => c.name).filter(n => /bulletin_file/.test(n)));
  expect(names.slice(-3)).toEqual(['add_bulletin_file', 'finish_bulletin_file', 'remove_bulletin_file']);
  expect((await rpcs(page, 'remove_bulletin_file'))[0].p_bulletin_file_id).toBe(oldFile);
  const files = (await serverRows(page))[0].files;
  expect(files.map(f => f.status)).toEqual(['ready']);
  expect(files[0].id).not.toBe(oldFile);
});
