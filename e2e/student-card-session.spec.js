import { test, expect } from '@playwright/test';
import { OMAR, id, sampleCard, samplePage } from '../tests/helpers/fake-student-submit.js';
import {
  ENDED,
  TODAY,
  KEY,
  PHONE,
  CHROMEBOOK,
  SIGNED_OUT,
  serve,
  routes,
  school,
  row,
  stored,
  fits,
  named,
  shot,
  contrast,
  signIn as signInCard,
  openLearning,
  logOut,
} from './student-card-fake.js';

/* The card session's rules in a real browser (S0-W1, after PR 998's review
   and the owner's rulings of Nov 10): who is signed out by a scanned card,
   what the page says before it knows whether a code is a card or a slip,
   replies that arrive too late, the session's end (Sign Out, or an end a
   server from before Dec 7 gave it; nothing on the device ends a session
   with none) checked before the list can be seen again, and what counts
   as a piece being opened. tests/student-card-session.test.js has each
   rule's cases; this is the browser's own events, layout and clock.

   The function is answered in the test by its own handler over a stand-in
   database (e2e/student-card-fake.js). Nothing real is called. */

const UNREACHED = 'FullVision could not be reached. Check the internet connection and try again.';
// What of the student's page is drawn: My Learning's rows or the cards on Assignments.
const LIST = '.sp-ml-row, .sp-piece';

/* Signed in, on My Learning: the returned work, each row watched for
   "opened" (the redesign of 2026-11-14 moved it there from Back). */
async function signIn(page) {
  await signInCard(page);
  await openLearning(page);
}
const MIN = 60 * 1000;
const omar = more =>
  sampleCard(TODAY, {
    code: 'ABCDEFGH',
    enrollment: OMAR,
    first: 'Omar',
    birthday: null,
    number: '7654321',
    page: { ...samplePage(TODAY), student: { enrollment_id: OMAR, first_name: 'Omar' } },
    ...more,
  });

/* The tab is hidden or shown, as switching tabs or closing a lid does. A
   test cannot hide a real tab, so the page is told it is hidden the way
   the browser tells it: document.visibilityState and its event. */
async function setHidden(page, hidden) {
  await page.evaluate(h => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

/* From now on, every time the browser is about to draw, note whether a row
   of the list could be seen. Read back with `drewTheList`. */
const WATCH_FRAMES = () => {
  window.__drew = [];
  const look = () => {
    const rowEl = document.querySelector('.sp-ml-row, .sp-piece');
    const seen = !!rowEl && getComputedStyle(rowEl).visibility !== 'hidden' && rowEl.getClientRects().length > 0;
    window.__drew.push(seen);
  };
  new MutationObserver(look).observe(document.documentElement, { childList: true, subtree: true, attributes: true });
  const frame = () => {
    look();
    window.requestAnimationFrame(frame);
  };
  window.requestAnimationFrame(frame);
};
const drewTheList = page => page.evaluate(() => (window.__drew || []).some(Boolean));

test.describe('a shared Chromebook: who a scanned card signs out', () => {
  /* No service worker: a tab here visits /login.html, which registers /sw.js, and in WebKit
     Playwright's routes do not see the requests of a page that worker controls (as in
     student-card-wired.spec.js, a shared Chromebook). */
  test.use({ ...CHROMEBOOK, serviceWorkers: 'block' });

  for (const [name, more, line] of [
    [
      'locked',
      { locked: true },
      'This card is locked after too many incorrect attempts. Ask your teacher to unlock it.',
    ],
    ['past its last day', { expired: true }, 'This card has expired. Ask your teacher for a new card.'],
    [
      'for a class with the page off',
      { closed: true },
      'The student page is turned off for this class. Ask your teacher.',
    ],
    [
      'with nothing on file',
      { birthday: null, number: null, password: null },
      'This card needs to be printed again. Ask your teacher for a new card.',
    ],
  ]) {
    test(`Cece is signed in; Omar’s card is ${name}: he is told why, and she is signed out`, async ({ page }) => {
      const fn = school();
      fn.state.cards.ABCDEFGH = omar(more);
      await serve(page, fn);
      await signIn(page);
      const cece = JSON.parse((await stored(page)).local[KEY]).t;

      const tab = await page.context().newPage();
      const posts = await serve(tab, fn);
      await tab.goto('/s/#ABCD-EFGH');
      await expect(tab.getByRole('alert')).toHaveText(line);
      await expect
        .poll(() => posts.map(p => p.body))
        .toEqual([
          { route: 'card', code: 'ABCDEFGH' },
          { route: 'done', session: cece },
        ]);
      expect((await stored(tab)).local).toEqual({});
      expect(fn.state.sessions).toEqual({});
      // The next person to open the page gets nobody's list.
      await tab.goto('/login.html');
      await tab.goto('/s/');
      await expect(tab.getByRole('heading', { name: 'Answer Your Teacher’s Questions' })).toBeVisible();
      // And Cece's own tab, still open, is taken down.
      await page.bringToFront();
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await expect(page.locator(LIST)).toHaveCount(0);
      expect(await page.locator('body').innerText()).not.toMatch(/Cece|Extending/);
    });
  }

  test('a mistyped code is no card: Cece stays signed in', async ({ page }) => {
    const fn = school();
    await serve(page, fn);
    await signIn(page);
    const kept = (await stored(page)).local[KEY];
    const tab = await page.context().newPage();
    await serve(tab, fn);
    await tab.goto('/s/#XYZ-234');
    await expect(tab.getByRole('alert')).toContainText('This code was not recognized.');
    expect(JSON.parse((await stored(tab)).local[KEY]).t).toBe(JSON.parse(kept).t);
  });
});

test.describe('before the page knows whether a code is a card', () => {
  /* No service worker: a tab here visits /login.html, which registers /sw.js, and in WebKit
     Playwright's routes do not see the requests of a page that worker controls (as in
     student-card-wired.spec.js, a shared Chromebook). */
  test.use({ ...PHONE, serviceWorkers: 'block' });

  test('a scanned code with no internet: one line that fits both, and Try Again', async ({ page }) => {
    const fn = school();
    let down = true;
    const posts = await serve(page, fn, { fail: () => down });
    await page.goto('/s/#P3R8-WDK4');
    await expect(page.getByRole('alert')).toHaveText(UNREACHED);
    await expect(page.locator('.sp-head-title')).toHaveText('FullVision');
    expect(await page.locator('#app').innerText()).not.toMatch(/slip|card|answers|Student Questions|Student Page/i);
    await expect(page.getByRole('button', { name: 'Try Again' })).toBeFocused();
    await expect(page.locator('#sp-code')).toHaveCount(0);
    expect(routes(posts)).toEqual(['card']);
    await fits(page);
    await named(page);
    await contrast(page);
    await shot(page, '15-code-not-looked-up');
    down = false;
    await page.getByRole('button', { name: 'Try Again' }).tap();
    await expect(page.getByRole('heading', { name: 'Is this you, Cece?' })).toBeVisible();
    expect(routes(posts)).toEqual(['card', 'card']);
  });

  test('a server error on a real card is not "That code didn’t work"', async ({ page }) => {
    const fn = school();
    let broken = true;
    const posts = await serve(page, fn, {
      answer: body => (broken && body.route === 'card' ? { status: 500, json: { ok: false, error: 'server' } } : null),
    });
    await page.goto('/s/#P3R8-WDK4');
    await expect(page.getByRole('alert')).toHaveText(UNREACHED);
    expect(await page.locator('#app').innerText()).not.toMatch(/didn't work|slip/i);
    expect(routes(posts)).toEqual(['card']);
    broken = false;
    await page.getByRole('button', { name: 'Try Again' }).tap();
    await expect(page.getByRole('heading', { name: 'Is this you, Cece?' })).toBeVisible();
  });

  test('Is This You? on a phone leaves the pickers shut, and a wrong answer is read out from it', async ({ page }) => {
    const fn = school();
    await serve(page, fn);
    await page.goto('/s/#P3R8-WDK4');
    await expect(page.getByRole('heading', { name: 'Is this you, Cece?' })).toBeVisible();
    // A focused picker opens by itself on a phone and covers the screen (Dec 5 2026).
    await expect(page.getByLabel('Month')).not.toBeFocused();
    await page.getByLabel('Student Number').fill('999');
    await page.getByRole('button', { name: 'Yes' }).tap();
    await expect(page.getByRole('alert')).toContainText('4 tries left.');
    await expect(page.getByLabel('Student Number')).toBeFocused();
    await expect(page.getByLabel('Student Number')).toHaveAccessibleDescription(
      'The information does not match. Check your birthday or student number. 4 tries left.',
    );
    await expect(page.getByLabel('Student Number')).toHaveAttribute('aria-invalid', 'true');
    // The old answer is selected: typing the right one replaces it, and does not make "9990123456".
    expect(await page.evaluate(() => String(window.getSelection()))).toBe('999');
    await page.keyboard.type('0000000');
    await expect(page.getByLabel('Student Number')).toHaveValue('0000000');
    await page.getByRole('button', { name: 'Yes' }).tap();
    await expect(page.getByRole('alert')).toContainText('3 tries left.');
    // A birthday that is wrong: read out, and the picker is not opened over it.
    await page.getByLabel('Student Number').fill('');
    await page.getByLabel('Month').selectOption('1');
    await page.getByLabel('Day').selectOption('1');
    await page.getByLabel('Year').selectOption('2012');
    await page.getByRole('button', { name: 'Yes' }).tap();
    await expect(page.getByRole('alert')).toContainText('2 tries left.');
    await expect(page.getByLabel('Month')).not.toBeFocused();
    // A picker holds one choice: choosing again replaces it.
    await page.getByLabel('Month').selectOption('5');
    await page.getByLabel('Day').selectOption('15');
    await page.getByRole('button', { name: 'Yes' }).tap();
    await expect(page.getByRole('heading', { name: 'Assignments' })).toBeAttached();
    await openLearning(page);
    await named(page);
  });

  test('after a wrong student number, the right one typed straight in opens the page', async ({ page }) => {
    const fn = school();
    await serve(page, fn);
    await page.goto('/s/#P3R8-WDK4');
    await page.getByLabel('Student Number').fill('999');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toContainText('4 tries left.');
    await expect(page.getByLabel('Student Number')).toBeFocused();
    await page.keyboard.type('0123456');
    await expect(page.getByLabel('Student Number')).toHaveValue('0123456');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Assignments' })).toBeAttached();
    await openLearning(page);
    // Every call the page makes on opening has been answered (questionnaires, `forms`, come last).
    await expect.poll(() => fn.logs.map(l => l.route)).toContain('forms');
    // One wrong try was counted, not two; every other call was answered.
    expect(fn.logs.map(l => l.outcome).filter(o => o !== 'ok')).toEqual(['wrong_identity']);
  });

  test('a card that asks for its password opens with the password box in focus', async ({ page }) => {
    const fn = school({ birthday: null, number: null, password: '4821' });
    await serve(page, fn);
    await page.goto('/s/#P3R8-WDK4');
    await expect(page.getByLabel('Password')).toBeFocused();
    await page.keyboard.type('0000');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toContainText('4 tries left.');
    await expect(page.getByLabel('Password')).toBeFocused();
    // The wrong password is selected: the right one replaces it.
    await page.keyboard.type('4821');
    await expect(page.getByLabel('Password')).toHaveValue('4821');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Assignments' })).toBeAttached();
    await openLearning(page);
  });
});

test.describe('a reply that comes too late is dropped', () => {
  test.use(PHONE);

  test('Cece is signed in; Omar’s card arrives in the same tab and its check is slow: her list is never drawn again', async ({
    page,
  }) => {
    const fn = school();
    fn.state.cards.ABCDEFGH = omar();
    await serve(page, fn, { delay: { card: 600, page: 200 } });
    await signIn(page);
    // The device is signed in. Opened again, her page is asked for; before it arrives the address changes.
    await page.reload();
    await page.evaluate(WATCH_FRAMES);
    await page.evaluate(() => (location.hash = '#ABCD-EFGH'));
    await expect(page.getByRole('heading', { name: 'Is this you, Omar?' })).toBeVisible();
    await page.waitForTimeout(400);
    expect(await drewTheList(page)).toBe(false);
    await expect(page.getByRole('heading', { name: 'Is this you, Omar?' })).toBeVisible();
    expect((await stored(page)).local).toEqual({});
  });

  test('the list is up when Omar’s code arrives: it comes down at once, not when the answer does', async ({ page }) => {
    const fn = school();
    fn.state.cards.ABCDEFGH = omar();
    await serve(page, fn, { delay: { card: 800 } });
    await signIn(page);
    await page.evaluate(() => (location.hash = '#ABCD-EFGH'));
    await page.evaluate(WATCH_FRAMES);
    await expect(page.locator(LIST)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Is this you, Omar?' })).toBeVisible();
    expect(await drewTheList(page)).toBe(false);
  });
});

test.describe('the session’s end is checked before the list can be seen again', () => {
  test.use(CHROMEBOOK);

  test('at its end time the page takes itself down with nobody touching it', async ({ page }) => {
    // Three seconds long stands in for one that ends at midnight.
    const fn = school(null, { lasts: 3000 });
    await serve(page, fn);
    await signIn(page);
    const started = Date.now();
    await expect(page.getByRole('status')).toHaveText(SIGNED_OUT, { timeout: 6000 });
    // On its own timer, at the end time: not on a slow sweep.
    expect(Date.now() - started).toBeLessThan(5000);
    await expect(page.locator(LIST)).toHaveCount(0);
    expect((await stored(page)).local).toEqual(ENDED);
  });

  /* A laptop that slept with the list open. The clock is four hours on;
     no timer ran, the tab was never hidden, and nobody touches it. */
  test('woken four hours later, past an end a server gave, with no event: the list comes down by itself', async ({
    page,
  }) => {
    await page.clock.install();
    const fn = school(null, { lasts: 2 * 60 * MIN });
    const posts = await serve(page, fn);
    await signIn(page);
    await page.mouse.move(600, 500);
    await page.clock.setSystemTime(Date.now() + 4 * 60 * MIN);
    await expect(page.getByRole('status')).toHaveText(SIGNED_OUT, { timeout: 4000 });
    await expect(page.locator(LIST)).toHaveCount(0);
    expect(await page.locator('body').innerText()).not.toMatch(/Cece|Extending|8 \/ 10/);
    expect((await stored(page)).local).toEqual(ENDED);
    // A session past its end is already over on the server.
    await page.waitForTimeout(300);
    expect(posts.filter(p => p.body.route === 'done')).toHaveLength(0);
  });

  test('a hidden tab is covered; shown again after its midnight, the list is never on screen', async ({ page }) => {
    await page.clock.install();
    const fn = school(null, { lasts: 10 * MIN });
    await serve(page, fn);
    await signIn(page);
    await setHidden(page, true);
    await expect(page.locator('html')).toHaveClass(/sp-away/);
    await expect(page.locator('#app')).toHaveCSS('visibility', 'hidden');
    // The lid is closed for eleven minutes: the clock moves and no timer runs.
    await page.clock.setSystemTime(Date.now() + 11 * MIN);
    await page.evaluate(WATCH_FRAMES);
    await setHidden(page, false);
    await expect(page.getByRole('status')).toHaveText(SIGNED_OUT);
    await expect(page.locator('html')).not.toHaveClass(/sp-away/);
    expect(await drewTheList(page)).toBe(false);
    expect((await stored(page)).local).toEqual(ENDED);
  });

  test('shown again while the session is live, the list is uncovered as it was', async ({ page }) => {
    const fn = school();
    await serve(page, fn);
    await signIn(page);
    await setHidden(page, true);
    await expect(page.locator('#app')).toHaveCSS('visibility', 'hidden');
    await setHidden(page, false);
    await expect(page.locator('#app')).toHaveCSS('visibility', 'visible');
    await expect(row(page, 'Cell Structure Quiz').locator('.sp-level')).toHaveText('8 / 10');
  });
});

test.describe('nobody touching the page never ends the session (Colin, Dec 7: until Log Out)', () => {
  test.use(CHROMEBOOK);

  test('an hour untouched, then a day: the list is still up, and nothing is sent to end it', async ({ page }) => {
    await page.clock.install();
    const fn = school();
    const posts = await serve(page, fn);
    await signIn(page);
    const kept = JSON.parse((await stored(page)).local[KEY]);
    expect(Object.keys(kept).sort()).toEqual(['e', 't', 'x']);
    expect(kept.x).toBe('');
    await page.clock.fastForward(60 * MIN);
    await expect(row(page, 'Cell Structure Quiz')).toBeVisible();
    // A laptop asleep a day: the clock moves with no timer run.
    await page.clock.setSystemTime(Date.now() + 24 * 60 * MIN);
    await page.clock.fastForward(5000);
    await page.evaluate(() => {
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('pageshow'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(row(page, 'Cell Structure Quiz')).toBeVisible();
    await expect(page.getByRole('status')).toHaveCount(0);
    expect(JSON.parse((await stored(page)).local[KEY]).t).toBe(kept.t);
    expect(posts.filter(p => p.body.route === 'done')).toEqual([]);
    expect(Object.keys(fn.state.sessions)).toHaveLength(1);
  });

  test('a phone left a day: still signed in', async ({ browser }) => {
    const context = await browser.newContext(PHONE);
    const page = await context.newPage();
    await page.clock.install();
    const fn = school();
    await serve(page, fn);
    await signIn(page);
    await page.clock.fastForward(30 * MIN);
    await page.clock.setSystemTime(Date.now() + 24 * 60 * MIN);
    await page.clock.fastForward(5000);
    await expect(row(page, 'Cell Structure Quiz')).toBeVisible();
    await context.close();
  });

  test('the page opened again a week later: the student’s page, with no card', async ({ page }) => {
    await page.clock.install();
    const fn = school();
    const posts = await serve(page, fn);
    await signIn(page);
    const token = JSON.parse((await stored(page)).local[KEY]).t;
    await page.clock.setSystemTime(Date.now() + 7 * 24 * 60 * MIN);
    posts.length = 0;
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Assignments' })).toBeAttached();
    await expect(page.getByLabel('Card Code')).toHaveCount(0);
    expect(posts.filter(p => p.body.route === 'done')).toEqual([]);
    expect(posts.find(p => p.body.route === 'page').body.session).toBe(token);
  });

  test('a lid opened a day later: the list is uncovered as it was', async ({ page }) => {
    await page.clock.install();
    const fn = school();
    await serve(page, fn);
    await signIn(page);
    await setHidden(page, true);
    await page.clock.setSystemTime(Date.now() + 24 * 60 * MIN);
    await setHidden(page, false);
    await expect(page.locator('html')).not.toHaveClass(/sp-away/);
    await expect(row(page, 'Cell Structure Quiz').locator('.sp-level')).toHaveText('8 / 10');
  });

  test('two tabs left a day: both stay; Log Out in one signs the other out, and the server is told once', async ({
    page,
  }) => {
    await page.clock.install();
    const fn = school();
    const posts = await serve(page, fn);
    await signIn(page);
    const token = JSON.parse((await stored(page)).local[KEY]).t;
    const two = await page.context().newPage();
    await two.clock.install();
    const twoPosts = await serve(two, fn);
    await two.goto('/s/');
    await expect(two.getByRole('heading', { name: 'Assignments' })).toBeAttached();
    await openLearning(two);
    await page.clock.fastForward(60 * MIN);
    await two.clock.fastForward(60 * MIN);
    await expect(row(page, 'Cell Structure Quiz')).toBeVisible();
    await expect(row(two, 'Cell Structure Quiz')).toBeVisible();
    await logOut(two);
    await page.bringToFront();
    await expect(page.getByRole('status')).toHaveText(SIGNED_OUT);
    await expect(page.locator(LIST)).toHaveCount(0);
    await expect
      .poll(() =>
        posts
          .concat(twoPosts)
          .filter(p => p.body.route === 'done')
          .map(p => p.body),
      )
      .toEqual([{ route: 'done', session: token }]);
    expect((await stored(page)).local).toEqual({});
  });
});

test.describe('"opened" means the row was on screen', () => {
  test.use(PHONE);

  /* A class with 39 pieces, every one returned. The one at the bottom of
     the list was changed and returned again since it was last opened. */
  function longPage() {
    const page = samplePage(TODAY);
    const base = page.assessments.find(a => a.title === 'KMT & States of Matter Lab');
    page.assessments = Array.from({ length: 39 }, (_, i) => ({
      ...JSON.parse(JSON.stringify(base)),
      id: id(700 + i),
      title: 'Piece ' + String(i + 1).padStart(2, '0'),
      status: null,
      // Newest first on the list: piece 01 is at the top, piece 39 at the bottom.
      date: new Date(Date.parse(TODAY) - (i + 2) * 864e5).toISOString().slice(0, 10),
      due_date: new Date(Date.parse(TODAY) - (i + 1) * 864e5).toISOString().slice(0, 10),
    }));
    const last = page.assessments[38];
    last.updated_at = last.returned_at;
    last.seen_at = new Date(Date.parse(last.returned_at) - 864e5).toISOString();
    last.previous = {
      ...last.grade,
      tags: Object.fromEntries(Object.keys(last.grade.tags).map(k => [k, { value: 2, modifier: 0, comment: null }])),
    };
    return page;
  }

  // The rows the student can see now: most of the row below the header and above the bottom of the screen.
  const onScreen = page =>
    page.evaluate(() => {
      // My Learning's Your Work rows.
      const top = document.querySelector('.sp-head').getBoundingClientRect().bottom;
      // On a phone the tabs sit over the bottom of the screen.
      const tabs = document.querySelector('.sp-tabs-bottom').getBoundingClientRect();
      const bottom = tabs.top > window.innerHeight / 2 ? tabs.top : window.innerHeight;
      return [...document.querySelectorAll('.sp-ml-work .sp-ml-row')]
        .filter(el => {
          const b = el.getBoundingClientRect();
          const seen = Math.min(b.bottom, bottom) - Math.max(b.top, top);
          return seen >= b.height * 0.6;
        })
        .map(el => el.querySelector('.sp-row-title').textContent);
    });
  const sent = (fn, posts) => {
    const titles = Object.fromEntries(fn.state.cards.P3R8WDK4.page.assessments.map(a => [a.id, a.title]));
    return posts.filter(p => p.body.route === 'seen').map(p => p.body.assessment_ids.map(a => titles[a]));
  };

  test('39 rows at 375 px: only the rows on screen are sent, then more as the page scrolls', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === 'webkit', 'Playwright has no mouse wheel in mobile WebKit');
    const fn = school({ page: longPage() });
    const posts = await serve(page, fn);
    await signIn(page);
    await expect(page.locator('.sp-ml-work .sp-ml-row')).toHaveCount(39);
    const first = await onScreen(page);
    // Fewer than a whole screen of rows: the heading over the list (Your Work) takes some room.
    expect(first.length).toBeGreaterThan(4);
    expect(first.length).toBeLessThan(20);
    expect(first[0]).toBe('Piece 01');
    await expect.poll(() => sent(fn, posts)).toEqual([first]);
    // Nothing more while the page sits still.
    await page.waitForTimeout(1200);
    expect(sent(fn, posts)).toEqual([first]);
    await fits(page);

    // Scroll one screen down.
    await page.mouse.wheel(0, 600);
    await expect.poll(() => sent(fn, posts).length).toBe(2);
    const second = await onScreen(page);
    const all = sent(fn, posts).flat();
    expect(new Set(all).size).toBe(all.length); // each piece once
    second.forEach(title => expect(all).toContain(title));
    expect(all.length).toBeLessThan(39);
    expect(all).not.toContain('Piece 39');

    // To the bottom.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect.poll(() => sent(fn, posts).flat()).toContain('Piece 39');
    const done = sent(fn, posts).flat();
    expect(new Set(done).size).toBe(done.length);
    // Settings, with Sign Out in it, stays in reach all the way down.
    await expect(page.getByRole('button', { name: 'Settings' })).toBeInViewport();
  });

  test('a flick to the bottom: the rows that flew past are not sent, the ones it rests on are', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === 'webkit', 'Playwright has no mouse wheel in mobile WebKit');
    const fn = school({ page: longPage() });
    const posts = await serve(page, fn);
    await signIn(page);
    await expect(page.locator('.sp-ml-work .sp-ml-row')).toHaveCount(39);
    const top = await onScreen(page);
    await expect.poll(() => sent(fn, posts)).toEqual([top]);
    // The whole list in about half a second.
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.mouse.move(180, 400);
    for (let i = 0; i < 25; i++) {
      await page.mouse.wheel(0, Math.ceil(height / 25));
      await page.waitForTimeout(16);
    }
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const bottom = await onScreen(page);
    expect(bottom).toContain('Piece 39');
    await expect.poll(() => sent(fn, posts).length).toBe(2);
    await page.waitForTimeout(1200);
    const all = sent(fn, posts).flat();
    expect(new Set(all).size).toBe(all.length);
    // Only what was read at the top and what the flick came to rest on.
    all.forEach(title => expect(top.concat(bottom)).toContain(title));
    expect(all).not.toContain('Piece 20');
    expect(all.length).toBeLessThan(30);
    await expect(row(page, 'Piece 39').locator('.sp-row-sub')).toHaveText(/^Updated /);

    // A row that flew past can still count on a later look: scroll back to it and stay.
    await row(page, 'Piece 20').scrollIntoViewIfNeeded();
    await expect.poll(() => sent(fn, posts).flat()).toContain('Piece 20');
  });

  test('a flick past the changed grade and away again: it is not marked opened, and Updated is still there next time', async ({
    page,
  }) => {
    // The row's time on screen is measured by the page's clock, which stands still here and moves only when the
    // test moves it. On a busy runner the browser's frames come late, so a flick timed in real milliseconds could
    // leave the row drawn past 600 ms, and counting it would be right (issue 2638: the observer is never late, the
    // frames are). Each step instead waits for the browser to have drawn it, however long that takes.
    await page.clock.install();
    const fn = school({ page: longPage() });
    const posts = await serve(page, fn);
    await signIn(page);
    await expect.poll(() => sent(fn, posts).length).toBe(1);
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 2000);
    // What the watcher hears, heard the same way: an observer on Piece 39 with s/seen-watch.ts's own margins
    // (the header over the top, the phone's tabs over the bottom) and threshold.
    await page.evaluate(() => {
      const top = document.querySelector('.sp-head').getBoundingClientRect().height;
      const tabs = document.querySelector('.sp-tabs-bottom').getBoundingClientRect();
      const bottom = tabs.top > innerHeight / 2 ? Math.max(innerHeight - tabs.top, 0) : 0;
      const el = [...document.querySelectorAll('.sp-ml-work .sp-ml-row')].find(r => /Piece 39/.test(r.textContent));
      window.__piece39 = [];
      new IntersectionObserver(entries => entries.forEach(e => window.__piece39.push(e.isIntersecting)), {
        rootMargin: '-' + top + 'px 0px -' + bottom + 'px 0px',
        threshold: 0.6,
      }).observe(el);
    });
    const onScreenNow = () => page.evaluate(() => window.__piece39[window.__piece39.length - 1]);
    await expect.poll(onScreenNow, { timeout: 30_000 }).toBe(false);
    // To the bottom, on screen 300 ms by the page's clock (well inside the 600 ms a row must stay), and back up.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect.poll(onScreenNow, { timeout: 30_000 }).toBe(true);
    await page.clock.runFor(300);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(onScreenNow, { timeout: 30_000 }).toBe(false);
    await page.clock.runFor(1500);
    expect(sent(fn, posts).flat()).not.toContain('Piece 39');
    await page.clock.resume();
    await page.reload();
    await openLearning(page);
    await expect(page.locator('.sp-ml-work .sp-ml-row')).toHaveCount(39);
    await expect(row(page, 'Piece 39').locator('.sp-row-sub')).toHaveText(/^Updated /);
  });

  test('Updated stays on a changed grade never scrolled to, and goes once it has been on screen', async ({ page }) => {
    const fn = school({ page: longPage() });
    const posts = await serve(page, fn);
    await signIn(page);
    await expect.poll(() => sent(fn, posts).length).toBe(1);
    await expect(row(page, 'Piece 39').locator('.sp-row-sub')).toHaveText(/^Updated /);
    // The list is loaded again: still marked, never having been on screen.
    await page.reload();
    await openLearning(page);
    await expect(page.locator('.sp-ml-work .sp-ml-row')).toHaveCount(39);
    await expect(row(page, 'Piece 39').locator('.sp-row-sub')).toHaveText(/^Updated /);
    // Scrolled to: told to the server; the mark stays for this visit.
    posts.length = 0;
    await row(page, 'Piece 39').scrollIntoViewIfNeeded();
    await expect.poll(() => sent(fn, posts).flat()).toContain('Piece 39');
    await expect(row(page, 'Piece 39').locator('.sp-row-sub')).toHaveText(/^Updated /);
    // The next time the list is loaded, it is gone.
    await page.reload();
    await openLearning(page);
    await expect(page.locator('.sp-ml-work .sp-ml-row')).toHaveCount(39);
    await expect(row(page, 'Piece 39').locator('.sp-row-sub')).not.toHaveText(/Updated/);
  });

  test('a tab loaded in the background sends nothing until it is shown', async ({ page }) => {
    const fn = school();
    const posts = await serve(page, fn);
    await signIn(page);
    await expect.poll(() => sent(fn, posts).length).toBe(1);
    // A second return, so there is something new to open.
    const contract = fn.state.cards.P3R8WDK4.page.assessments.find(a => a.title === 'Lab Safety Contract');
    fn.state.seen = {};
    contract.seen_at = null;
    // The page is opened in a tab nobody is looking at.
    await page.addInitScript(() => {
      window.__hidden = true;
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => (window.__hidden ? 'hidden' : 'visible'),
      });
    });
    posts.length = 0;
    await page.reload();
    // My Learning, pressed while the tab is still covered: one Missing row and the six returned.
    await page.locator('.sp-tabs-bottom [data-tab="learning"]').waitFor({ state: 'attached' });
    await page.evaluate(() => document.querySelector('.sp-tabs-bottom [data-tab="learning"]').click());
    await expect(page.locator('.sp-ml-work .sp-ml-row')).toHaveCount(7);
    await expect(page.locator('#app')).toHaveCSS('visibility', 'hidden');
    await page.waitForTimeout(1500);
    // Only the page's reads (its questionnaires come in `forms`); no "opened" mark yet.
    expect(routes(posts)).toEqual(['page', 'bulletins', 'quiz-list', 'rec-list', 'work', 'forms']);
    // It is switched to.
    await page.evaluate(() => {
      window.__hidden = false;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.locator('#app')).toHaveCSS('visibility', 'visible');
    // The student scrolls to the last row.
    await page.evaluate(() =>
      [...document.querySelectorAll('.sp-ml-work .sp-ml-row')].pop().scrollIntoView({ block: 'center' }),
    );
    await expect.poll(() => sent(fn, posts).length).toBe(1);
    expect(sent(fn, posts)[0]).toContain('Lab Safety Contract');
  });

  test('Demo Mode sends nothing', async ({ page }) => {
    const fn = school();
    const posts = await serve(page, fn);
    await page.goto('/s/#demo-card');
    await page.getByRole('button', { name: 'Continue' }).tap();
    await page.getByLabel('Student Number').fill('1234567');
    await page.getByRole('button', { name: 'Yes' }).tap();
    // The sample class has bulletins, so the page opens on them (B1g); Assignments is the next tab.
    await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().tap();
    await expect(page.getByRole('heading', { name: 'Assignments' })).toBeAttached();
    await openLearning(page);
    await page.waitForTimeout(1200);
    expect(routes(posts)).toEqual([]);
  });
});
