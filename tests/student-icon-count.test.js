/**
 * The App Icon Count on the student page (docs/plans/badge-push-plan.md,
 * PR 1): s/icon-count.js puts everything new for the student on the
 * home-screen icon, from the numbers the page itself shows, and answers the
 * App Icon Count switch in Settings.
 *
 * The page runs as s/index.html loads it (tests/helpers/student-page-
 * context.js), on a device that says what the browser offers: the installed
 * home-screen app or a browser tab, the notifications permission, and the
 * icon's number (recorded in `icon`).
 */
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';
import { fakeStudentSubmit, sampleCard } from './helpers/fake-student-submit.js';

const TODAY = new Date().toLocaleDateString('en-CA');
const KEY = 'fv-s-session';
const DENIED = "Notifications are off for FullVision in your phone's Settings.";

function device(o = {}) {
  const icon = [];
  const state = { permission: o.permission || 'default', asked: 0 };
  const navigator = {
    serviceWorker: {},
    setAppBadge: n => (icon.push(n), Promise.resolve()),
    clearAppBadge: () => (icon.push('clear'), Promise.resolve()),
  };
  const Notification = {
    get permission() {
      return state.permission;
    },
    requestPermission: () => {
      state.asked++;
      state.permission = o.answer || state.permission;
      return Promise.resolve(state.permission);
    },
  };
  const installed = o.installed !== false;
  return {
    icon,
    state,
    globals: {
      navigator,
      Notification,
      matchMedia: q => ({ matches: installed && q === '(display-mode: standalone)' }),
    },
  };
}

async function demo(dev) {
  const page = openStudentPage({ device: dev.globals });
  page.ctx.URL = URL;
  await page.start('#demo-card');
  await page.submit('form[data-form="card"]');
  page.type('#sp-ident', page.T.DEMO.number);
  await page.click('[data-act="card-yes"]');
  await page.settle();
  return page;
}

// A real card, against the function's handler with a stand-in database.
async function signedIn(dev, store = {}) {
  const fn = fakeStudentSubmit({ cards: [sampleCard(TODAY)] });
  const page = openStudentPage({ device: dev.globals, store });
  page.server = body => fn.handle(body);
  await page.start('#P3R8-WDK4');
  page.type('#sp-ident', '0123456');
  await page.click('[data-act="card-yes"]');
  await page.settle();
  return page;
}

const settings = page => page.click('[data-act="settings-open"]');
const theSwitch = page => page.root().querySelector('.sp-set [data-act="icon-count"]');
const line = page => (page.root().querySelector('.sp-set-badge-line') || {}).textContent || '';

// What the page shows: each class's "to do", returned work not opened, bulletins not seen.
function shown(page) {
  const S = page.T.state();
  const toDo = S.page.classes.reduce((n, c) => n + (c.toDo > 0 ? c.toDo : 0), 0);
  const unseen = S.page.assessments.filter(a => a.unseen).length;
  const news = page.run('StudentPage.bulletinNews ? StudentPage.bulletinNews(StudentPage._test.state()) : null') || {};
  return toDo + unseen + Object.values(news).reduce((n, c) => n + c, 0);
}

describe('the App Icon Count switch in Settings', () => {
  it('is not there in a browser tab', async () => {
    const dev = device({ installed: false });
    const page = await demo(dev);
    await settings(page);
    expect(page.root().querySelector('.sp-set')).not.toBeNull();
    expect(theSwitch(page)).toBeNull();
    expect(page.root().textContent).not.toContain('App Icon Count');
  });

  it('is there in the installed app: off, with what it does', async () => {
    const dev = device();
    const page = await demo(dev);
    await settings(page);
    const sw = theSwitch(page);
    expect(sw.textContent).toBe('App Icon Count');
    expect(sw.getAttribute('role')).toBe('switch');
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(page.root().querySelector('#sp-set-badge-hint').textContent).toBe(
      'Shows how much is new for you on your home-screen icon each time you open FullVision.',
    );
    // Nothing asks on its own.
    expect(dev.state.asked).toBe(0);
    expect(dev.icon.filter(n => n !== 'clear')).toEqual([]);
  });

  it('a tap asks the permission, turns it on and puts the count on the icon', async () => {
    const dev = device({ answer: 'granted' });
    const page = await demo(dev);
    await settings(page);
    await page.click('[data-act="icon-count"]');
    await page.settle();
    expect(dev.state.asked).toBe(1);
    expect(theSwitch(page).getAttribute('aria-checked')).toBe('true');
    // Settings stays open. Nothing is pushed to a student, so Demo Mode has no limit to say.
    expect(page.root().querySelector('.sp-set')).not.toBeNull();
    expect(line(page)).toBe('');
    const n = shown(page);
    expect(n).toBeGreaterThan(0);
    expect(dev.icon[dev.icon.length - 1]).toBe(n);
    expect(page.T.iconCountOf(page.T.state())).toBe(n);
  });

  it('refused, it stays off and says where notifications are turned on', async () => {
    const dev = device({ answer: 'denied' });
    const page = await demo(dev);
    await settings(page);
    await page.click('[data-act="icon-count"]');
    await page.settle();
    expect(theSwitch(page).getAttribute('aria-checked')).toBe('false');
    expect(line(page)).toBe(DENIED);
    expect(dev.icon.filter(n => n !== 'clear')).toEqual([]);
  });

  it('a tap turns it off, and the icon has no number', async () => {
    const dev = device({ answer: 'granted' });
    const page = await demo(dev);
    await settings(page);
    await page.click('[data-act="icon-count"]');
    await page.settle();
    await page.click('[data-act="icon-count"]');
    await page.settle();
    expect(theSwitch(page).getAttribute('aria-checked')).toBe('false');
    expect(dev.icon[dev.icon.length - 1]).toBe('clear');
  });
});

describe('the count follows what the page shows', () => {
  it('drops when a returned piece is opened, the next time the page is drawn or left', async () => {
    const dev = device({ answer: 'granted' });
    const page = await signedIn(dev);
    await settings(page);
    await page.click('[data-act="icon-count"]');
    await page.settle();
    await page.click('[data-act="settings-close"]');
    await page.settle();
    const before = shown(page);
    expect(before).toBeGreaterThan(0);
    expect(dev.icon[dev.icon.length - 1]).toBe(before);
    // My Learning's returned rows on screen long enough: they are opened.
    await page.click('.sp-tabs-bottom [data-tab="learning"]');
    page.onScreen(() => true);
    page.advance(700);
    await page.T.tellSeen();
    await page.settle();
    expect(shown(page)).toBeLessThan(before);
    page.hide();
    // 0 clears the icon.
    expect(dev.icon[dev.icon.length - 1]).toBe(shown(page) || 'clear');
  });
});

describe('the switch follows the permission; Off goes with the session', () => {
  it('a new sign-in with the permission already given: On, the number set, nothing asked', async () => {
    const dev = device({ permission: 'granted' });
    const store = {};
    const page = await signedIn(dev, store);
    // Nothing kept for this session: the permission decides.
    expect(JSON.parse(store[KEY]).b).toBeUndefined();
    const n = shown(page);
    expect(n).toBeGreaterThan(0);
    expect(dev.icon[dev.icon.length - 1]).toBe(n);
    await settings(page);
    expect(theSwitch(page).getAttribute('aria-checked')).toBe('true');
    expect(dev.state.asked).toBe(0);
  });

  it('without the permission a new sign-in starts Off, and the icon has no number', async () => {
    const dev = device({ permission: 'default' });
    const page = await signedIn(dev);
    await settings(page);
    expect(theSwitch(page).getAttribute('aria-checked')).toBe('false');
    expect(dev.icon.filter(n => n !== 'clear')).toEqual([]);
  });

  it('turned Off is kept in the session’s one entry; the next sign-in is On again; Sign Out takes it', async () => {
    const dev = device({ permission: 'granted' });
    const store = {};
    const page = await signedIn(dev, store);
    await settings(page);
    await page.click('[data-act="icon-count"]');
    await page.settle();
    expect(theSwitch(page).getAttribute('aria-checked')).toBe('false');
    expect(JSON.parse(store[KEY]).b).toBe(false);
    expect(dev.icon[dev.icon.length - 1]).toBe('clear');
    // Opened again in the same session on this device: still Off, and no number.
    const again = openStudentPage({ device: dev.globals, store });
    again.server = page.server;
    await again.start('');
    await again.settle();
    expect(again.run('StudentPage.iconCount()')).toBe(false);
    expect(dev.icon[dev.icon.length - 1]).toBe('clear');
    // Sign Out takes the choice with the session.
    await page.click('[data-act="settings-open"]');
    await page.click('.sp-set [data-act="logout-ask"]');
    page.advance(500);
    await page.click('[data-act="card-done"]');
    await page.settle();
    expect(store[KEY]).toBeUndefined();
    expect(page.run('StudentPage.iconCount()')).toBe(null);
    // The next sign-in on this device: On again, from the permission.
    const next = await signedIn(dev, store);
    await settings(next);
    expect(theSwitch(next).getAttribute('aria-checked')).toBe('true');
    expect(dev.icon[dev.icon.length - 1]).toBe(shown(next));
  });

  it('turned back On is kept for the session too', async () => {
    const dev = device({ permission: 'granted' });
    const store = {};
    const page = await signedIn(dev, store);
    await settings(page);
    await page.click('[data-act="icon-count"]');
    await page.settle();
    await page.click('[data-act="icon-count"]');
    await page.settle();
    expect(theSwitch(page).getAttribute('aria-checked')).toBe('true');
    expect(JSON.parse(store[KEY]).b).toBe(true);
  });
});
