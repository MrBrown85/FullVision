/**
 * The card session's rules on a shared device (S0-W1, after PR 998's
 * review and the owner's two rulings of Nov 10):
 *
 *  - any recognised card signs the last student out, a card that won't
 *    open included; a code that is no card (a slip, a typo) does not;
 *  - the card session never touches a slip's screens;
 *  - before the page knows whether a code is a card or a slip it speaks as
 *    neither;
 *  - a reply that arrives for a card or a session that is no longer the
 *    current one is dropped;
 *  - a session has no end: it lasts until Log Out, however long nobody
 *    touches it (Colin, Dec 7, 2026120701); one a server from before that
 *    gave an end ends then, and a page opened or shown again after that
 *    never draws the list;
 *  - a returned piece counts as opened only once its row has been on
 *    screen in a visible tab.
 *
 * The page runs against the function's real handler with a stand-in
 * database, as in tests/student-card-wired.test.js.
 */
import { sha256 } from './helpers/session-hash.js';
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';
import { CECE, OMAR, WORK, fakeStudentSubmit, id, sampleCard, samplePage } from './helpers/fake-student-submit.js';

const TODAY = new Date().toLocaleDateString('en-CA');
const KEY = 'fv-s-session';
const SIGNED_OUT = 'You are signed out. Scan or type your card to open your page again.';
const UNREACHED = 'FullVision could not be reached. Check the internet connection and try again.';
const MIN = 60 * 1000;
// All a device keeps of a sign-in that ended by itself: which one, by 8 of its token's 64 characters, until the next.
const ENDED = { 'fv-s-ended': expect.stringMatching(/^[0-9a-f]{8}$/) };

const text = page => page.root().textContent;
const routes = page => page.calls.map(c => c.body.route);
const alertText = page => (page.root().querySelector('[role="alert"]') || {}).textContent || '';
// The work on My Learning (its Your Work list, where returned work is): each row's title and line.
const rowSubs = async page => {
  await page.click('.sp-tabs-bottom [data-tab="learning"]');
  return Object.fromEntries(
    [...page.root().querySelectorAll('.sp-ml-work .sp-ml-row')].map(li => [
      li.querySelector('.sp-row-title').textContent,
      (li.querySelector('.sp-row-sub') || {}).textContent || '',
    ]),
  );
};
// What of the student's page is drawn: My Learning's rows or the cards on Assignments.
const LIST = '.sp-ml-row, .sp-piece';
// The student's page is up: its title is a tab's.
const PAGE_UP = /^(Assignments|My Learning)$/;
// My Learning, where the rows watched for "opened" are (the tab bar along the bottom).
const LEARNING = '.sp-tabs-bottom [data-tab="learning"]';
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Waits for what a held-up or slow reply leads to, however long a busy machine takes.
const big = page => (page.root().querySelector('.sp-big') || {}).textContent;
async function until(ok, what) {
  const giveUp = Date.now() + 10000;
  while (!ok()) {
    if (Date.now() > giveUp) throw new Error('never happened: ' + what);
    await sleep(5);
  }
}
const offline = () => {
  throw new Error('offline');
};

const SLIP = {
  ok: true,
  token: 'a'.repeat(64),
  student: { first_name: 'Cece' },
  course: { name: 'Science 8', block: 'B' },
  preview: [{ title: 'November Reflection', count: 1 }],
  check: 'identity',
  also_password: false,
};

function omarCard(more) {
  const page = samplePage(TODAY);
  page.student = { enrollment_id: OMAR, first_name: 'Omar' };
  return sampleCard(
    TODAY,
    Object.assign({ code: 'ABCDEFGH', enrollment: OMAR, first: 'Omar', birthday: null, number: '7654321', page }, more),
  );
}

function school(opts = {}) {
  const fn = fakeStudentSubmit(
    Object.assign({ cards: [sampleCard(TODAY, opts.card)].concat(opts.more || []), slips: { K7M4QX: SLIP } }, opts),
  );
  const store = {};
  const tab = server => {
    const page = openStudentPage({ store });
    page.server = server || (body => fn.handle(body));
    return page;
  };
  const open = async (hash, server) => {
    const page = tab(server);
    await page.start(hash || '');
    return page;
  };
  return { fn, store, tab, open, card: fn.state.cards.P3R8WDK4 };
}

async function signIn(dev, server) {
  const page = await dev.open('#P3R8-WDK4', server);
  page.type('#sp-ident', '0123456');
  await page.click('[data-act="card-yes"]');
  expect(page.root().querySelector('.sp-page-title').textContent).toBe('Assignments');
  // My Learning: the returned work, each row watched for "opened".
  await page.click(LEARNING);
  return page;
}

// Every row the page is watching comes on screen and stays there, and the page has told the server.
async function scrollThroughAll(page) {
  page.onScreen(() => true);
  await readFor(page, 700);
}
// The student looks at what is on screen for this long; then whatever is due is sent.
async function readFor(page, ms) {
  page.advance(ms);
  await page.T.tellSeen();
  await page.settle();
}

describe('any recognised card signs the last student out', () => {
  const WONT_OPEN = [
    [
      'is locked',
      { locked: true },
      'This card is locked after too many incorrect attempts. Ask your teacher to unlock it.',
    ],
    ['is past its last day', { expired: true }, 'This card has expired. Ask your teacher for a new card.'],
    [
      'is for a class with the page off',
      { closed: true },
      'The student page is turned off for this class. Ask your teacher.',
    ],
    [
      'has nothing on file to check',
      { birthday: null, number: null, password: null },
      'This card needs to be printed again. Ask your teacher for a new card.',
    ],
  ];

  it.each(WONT_OPEN)('Cece is signed in; Omar scans a card that %s', async (name, more, line) => {
    const dev = school({ more: [omarCard(more)] });
    await signIn(dev);
    const cece = JSON.parse(dev.store[KEY]).t;

    const omar = await dev.open('#ABCD-EFGH');
    expect(alertText(omar)).toBe(line);
    // Cece is signed out, on the device and on the server.
    expect(omar.calls.map(c => c.body)).toEqual([
      { route: 'card', code: 'ABCDEFGH' },
      { route: 'done', session: cece },
    ]);
    expect(dev.store).toEqual({});
    expect(dev.fn.state.sessions).toEqual({});
    // The next person to open the page gets nobody's list.
    const next = await dev.open('');
    expect(next.calls).toEqual([]);
    expect(text(next)).not.toContain('Energy Transfer Investigation');
    expect(next.root().querySelector('.sp-big').textContent).toBe('Answer Your Teacher’s Questions');
  });

  it('a tab still showing Cece’s list is taken down by it too', async () => {
    const dev = school({ more: [omarCard({ locked: true })] });
    const first = await signIn(dev);
    await dev.open('#ABCD-EFGH');
    first.fire('storage');
    expect(first.root().querySelector(LIST)).toBeNull();
    expect(text(first)).not.toContain('Cece');
  });

  /* Decided: a code that is no card leaves the last student signed in. A
     mistyped code tells the page nothing about who is holding the device. */
  it('a code nobody holds scanned on the device leaves Cece signed in', async () => {
    const dev = school();
    await signIn(dev);
    const kept = dev.store[KEY];
    const other = await dev.open('#XYZ-234');
    expect(text(other)).toContain('This code was not recognized.');
    expect(routes(other)).toEqual(['card']);
    expect(dev.store[KEY]).toBe(kept);
    expect(Object.keys(dev.fn.state.sessions)).toEqual([sha256(JSON.parse(kept).t)]);
  });

  it('too many wrong codes from this address is not a card either: nobody is signed out', async () => {
    const dev = school();
    await signIn(dev);
    const kept = dev.store[KEY];
    dev.fn.state.addressLocked = true;
    const other = await dev.open('#ABCD-EFGH');
    expect(alertText(other)).toBe('Too many attempts. Wait 15 minutes and try again.');
    expect(dev.store[KEY]).toBe(kept);
  });
});

describe('before the page knows whether a code is a card or a slip, it speaks as neither', () => {
  function neither(page) {
    expect(alertText(page)).toBe(UNREACHED);
    expect(text(page)).not.toMatch(/slip|card|answers|Student Questions|Student Page/i);
    expect(page.root().querySelector('.sp-head-title').textContent).toBe('FullVision');
    expect(page.root().querySelector('#sp-code')).toBeNull();
    expect(page.root().querySelector('[data-act="code-retry"]').textContent).toBe('Try Again');
  }

  it('a scanned card with no internet: one neutral line and Try Again', async () => {
    const dev = school();
    let down = true;
    const page = await dev.open('#P3R8-WDK4', body => (down ? offline() : dev.fn.handle(body)));
    expect(routes(page)).toEqual(['card']);
    neither(page);
    // Still nothing: the same screen.
    await page.click('[data-act="code-retry"]');
    expect(routes(page)).toEqual(['card', 'card']);
    neither(page);
    // The internet is back: the card opens.
    down = false;
    await page.click('[data-act="code-retry"]');
    expect(page.root().querySelector('.sp-big').textContent).toBe('Is this you, Cece?');
  });

  it('while a scanned code is being looked up, the loading screen is neither’s', async () => {
    const dev = school();
    const page = dev.tab(async body => {
      await sleep(20);
      return dev.fn.handle(body);
    });
    page.T.start(page.root(), '#P3R8-WDK4');
    expect(page.root().querySelector('.sp-head-title').textContent).toBe('FullVision');
    expect(text(page)).not.toMatch(/Student Questions|Student Page|slip|card/i);
    await page.settle();
    expect(page.root().querySelector('.sp-big').textContent).toBe('Is this you, Cece?');
  });

  /* When the card route gives no answer the page can use, it is not known
     what the code is, so it is never "That code didn't work". */
  const UNWELL = [
    ['a server error (500)', () => ({ ok: false, error: 'server' })],
    ['a reply that says neither', () => ({ ok: true })],
    ['an error this page has no name for', () => ({ ok: false, error: 'teapot' })],
    ['nothing at all', () => undefined],
    ['no answer (a timeout)', offline],
  ];

  it.each(UNWELL)(
    'card answers %s for a real card: the neutral line, never "That code didn’t work"',
    async (name, says) => {
      const dev = school();
      let broken = true;
      const page = await dev.open('#P3R8-WDK4', body =>
        broken && body.route === 'card' ? says() : dev.fn.handle(body),
      );
      expect(routes(page)).toEqual(['card']);
      neither(page);
      expect(text(page)).not.toContain("didn't work");
      broken = false;
      await page.click('[data-act="code-retry"]');
      expect(page.root().querySelector('.sp-big').textContent).toBe('Is this you, Cece?');
    },
  );

  it('the card route is unwell and a code is typed on the card’s screen: the neutral line there, not "didn’t work"', async () => {
    const dev = school();
    const first = await signIn(dev);
    await first.click('[data-act="settings-open"]');
    await first.click('.sp-set [data-act="logout-ask"]');
    // Sign Out? takes presses once it has been up a moment (a double tap is not a yes).
    first.advance(500);
    await first.click('[data-act="card-done"]');
    await first.click('[data-act="card-restart"]');
    first.server = body => (body.route === 'card' ? { ok: false, error: 'server' } : dev.fn.handle(body));
    first.type('#sp-code', 'P3R8-WDK4');
    await first.submit('form[data-form="card"]');
    expect(alertText(first)).toBe(UNREACHED);
    expect(first.root().querySelector('form[data-form="card"]')).toBeTruthy();
  });

  it('the address is locked for cards and the code opens no slip: Too many tries, as neither’s', async () => {
    const dev = school();
    dev.fn.state.addressLocked = true;
    const page = await dev.open('#P3R8-WDK4');
    expect(alertText(page)).toBe('Too many attempts. Wait 15 minutes and try again.');
    expect(page.root().querySelector('.sp-head-title').textContent).toBe('FullVision');
    expect(text(page)).not.toMatch(/slip|Student Questions/i);
  });
});

describe('a reply for a card or a session that is no longer the current one is dropped', () => {
  it('Cece’s page is on its way when Omar’s code arrives in the same tab: her list is never drawn', async () => {
    const dev = school({ more: [omarCard()] });
    await signIn(dev);
    let releaseCard, releasePage, pageAnswered;
    const slowCard = new Promise(r => (releaseCard = r));
    const slowPage = new Promise(r => (releasePage = r));
    const answered = new Promise(r => (pageAnswered = r));
    const tab = dev.tab(async body => {
      if (body.route === 'card') await slowCard;
      if (body.route !== 'page') return dev.fn.handle(body);
      await slowPage;
      const reply = await dev.fn.handle(body);
      pageAnswered();
      return reply;
    });
    const drawn = [];
    const watch = setInterval(() => drawn.push(text(tab).includes('Energy Transfer Investigation')), 5);
    tab.T.start(tab.root(), ''); // the device is signed in: Cece's page is asked for
    await until(() => routes(tab).includes('page'), 'Cece’s page asked for');
    tab.T.start(tab.root(), '#ABCD-EFGH'); // the address changes to Omar's code
    // Cece's page arrives while Omar's code is still being looked up.
    releasePage();
    await answered;
    // Her page's reply has been handed to the page and handled: only Omar's card is still out.
    await until(() => tab.inFlight() === 1, 'Cece’s page reply handled');
    expect(text(tab)).not.toContain('Energy Transfer Investigation');
    expect(text(tab)).not.toContain('8 / 10');
    releaseCard();
    await tab.settle();
    clearInterval(watch);
    expect(drawn.some(Boolean)).toBe(false);
    expect(tab.root().querySelector('.sp-big').textContent).toBe('Is this you, Omar?');
  });

  it('Try Again is on its way, then Use Different Code: the list does not appear under the code box', async () => {
    const dev = school();
    await signIn(dev);
    let down = true;
    let release;
    const gate = new Promise(r => (release = r));
    const tab = await dev.open('', async body => {
      if (body.route === 'page' && down) offline();
      if (body.route === 'page') await gate;
      return dev.fn.handle(body);
    });
    expect(alertText(tab)).toBe(UNREACHED);
    down = false;
    tab.tap('[data-act="page-retry"]');
    await until(() => routes(tab).filter(r => r === 'page').length >= 2, 'Try Again on its way');
    tab.tap('[data-act="card-restart"]');
    await until(() => tab.root().querySelector('form[data-form="card"]'), 'the code box');
    expect(tab.root().querySelector('form[data-form="card"]')).toBeTruthy();
    release();
    await tab.settle();
    expect(tab.root().querySelector('form[data-form="card"]')).toBeTruthy();
    expect(tab.root().querySelector(LIST)).toBeNull();
  });

  it('the check is on its way, then No: the page does not open behind Give This Card Back', async () => {
    const dev = school();
    let release;
    const gate = new Promise(r => (release = r));
    const tab = await dev.open('#P3R8-WDK4', async body => {
      if (body.route === 'verify') await gate;
      return dev.fn.handle(body);
    });
    tab.type('#sp-ident', '0123456');
    tab.tap('[data-act="card-yes"]');
    await until(() => routes(tab).includes('verify'), 'the check on its way');
    tab.tap('[data-act="card-notme"]');
    await until(() => big(tab) === 'Give This Card Back', 'Give This Card Back');
    expect(tab.root().querySelector('.sp-big').textContent).toBe('Give This Card Back');
    release();
    await tab.settle();
    expect(tab.root().querySelector('.sp-big').textContent).toBe('Give This Card Back');
    expect(tab.root().querySelector(LIST)).toBeNull();
    // Whatever the server started for that answer, this device holds no token for it.
    expect(dev.store).toEqual({});
  });

  it('the check has passed and the page is on its way, then No: that student is signed out, as Done does', async () => {
    const dev = school();
    let release;
    const gate = new Promise(r => (release = r));
    const tab = await dev.open('#P3R8-WDK4', async body => {
      if (body.route === 'page') await gate;
      return dev.fn.handle(body);
    });
    tab.type('#sp-ident', '0123456');
    tab.tap('[data-act="card-yes"]');
    await until(() => Object.keys(dev.store).length > 0, 'the session kept');
    const token = JSON.parse(dev.store[KEY]).t;
    tab.tap('[data-act="card-notme"]');
    await until(() => big(tab) === 'Give This Card Back', 'Give This Card Back');
    expect(tab.root().querySelector('.sp-big').textContent).toBe('Give This Card Back');
    release();
    await tab.settle();
    expect(tab.root().querySelector(LIST)).toBeNull();
    // Nothing of hers is left on the device, and the server has ended her session.
    expect(dev.store).toEqual({});
    expect(tab.calls.map(c => c.body)).toContainEqual({ route: 'done', session: token });
    expect(dev.fn.state.sessions).toEqual({});
    // The next person to open the page gets nobody's list.
    const next = await dev.open('');
    expect(next.calls).toEqual([]);
    expect(text(next)).not.toContain('Energy Transfer Investigation');
  });

  it.each([
    ['assessments', 'x'],
    ['rubrics', 7],
  ])('a page whose %s is not a list: the plain message and Try Again, not Checking… for good', async (field, value) => {
    const dev = school();
    const tab = await dev.open('#P3R8-WDK4', async body => {
      const res = await dev.fn.handle(body);
      if (body.route === 'page' && res && res.ok) return Object.assign({}, res, { [field]: value });
      return res;
    });
    tab.type('#sp-ident', '0123456');
    await tab.click('[data-act="card-yes"]');
    await tab.settle();
    expect(alertText(tab)).toBe(UNREACHED);
    expect(tab.root().querySelector('[data-act="page-retry"]')).toBeTruthy();
    expect(text(tab)).not.toContain('Checking');
  });

  it('Try Again on results, then Sign Out: the signed-out screen is not drawn again when the results arrive', async () => {
    const dev = school();
    const page = dev.tab();
    page.net.fail = src => /student-grades\.ts$/.test(src);
    await page.start('#P3R8-WDK4');
    page.type('#sp-ident', '0123456');
    await page.click('[data-act="card-yes"]');
    // My Learning, where the results would be, offers Try Again.
    await page.click(LEARNING);
    expect(page.root().querySelector('[data-act="grades-retry"]')).toBeTruthy();
    page.net.fail = () => false;
    page.tap('[data-act="grades-retry"]');
    // Sign Out, and Sign Out on its sheet, before the results are in.
    page.tap('[data-act="settings-open"]');
    page.tap('.sp-set [data-act="logout-ask"]');
    // Sign Out? takes presses once it has been up a moment (a double tap is not a yes).
    page.advance(500);
    page.tap('[data-act="card-done"]');
    const shown = page.root().firstElementChild;
    await page.settle();
    // The screen Done drew is the one still showing, untouched.
    expect(page.root().firstElementChild).toBe(shown);
    expect(page.root().querySelector(LIST)).toBeNull();
  });

  it('another tab signs Omar in: the tab still showing Cece’s list takes it down', async () => {
    const dev = school({ more: [omarCard()] });
    const first = await signIn(dev);
    const omar = await dev.open('#ABCD-EFGH');
    omar.type('#sp-ident', '7654321');
    await omar.click('[data-act="card-yes"]');
    expect(JSON.parse(dev.store[KEY]).e).toBe(OMAR);
    first.fire('storage');
    first.T.checkSession();
    await first.settle();
    expect(first.root().querySelector(LIST)).toBeNull();
    // Omar stays signed in: Cece's tab leaves without touching his session.
    expect(JSON.parse(dev.store[KEY]).e).toBe(OMAR);
  });

  it('another code typed under Is This You? while the check is on its way: the new card’s screen is ready to answer', async () => {
    const dev = school({ more: [omarCard()] });
    let release;
    const gate = new Promise(r => (release = r));
    const tab = await dev.open('#P3R8-WDK4', async body => {
      if (body.route === 'verify' && body.code === 'P3R8WDK4') await gate;
      return dev.fn.handle(body);
    });
    tab.type('#sp-ident', '0123456');
    tab.tap('[data-act="card-yes"]');
    await until(() => routes(tab).includes('verify'), 'Cece’s check on its way');
    tab.type('#sp-code', 'ABCD-EFGH');
    tab.send('form[data-form="card"]');
    // Cece's check is still held up.
    await until(() => big(tab) === 'Is this you, Omar?', 'Omar’s card');
    expect(tab.root().querySelector('.sp-big').textContent).toBe('Is this you, Omar?');
    const yes = tab.root().querySelector('[data-act="card-yes"]');
    expect(yes.textContent).toBe('Yes');
    expect(yes.hasAttribute('disabled')).toBe(false);
    release();
    await tab.settle();
    expect(tab.root().querySelector('.sp-big').textContent).toBe('Is this you, Omar?');
    expect(text(tab)).not.toContain('Energy Transfer Investigation');
  });
});

describe('a session’s end is checked before the list can be drawn again', () => {
  it('at its end time the page takes itself down, with nobody touching it', async () => {
    // A server from before 2026120701, whose sessions end.
    const dev = school({ lasts: 10 * MIN });
    const page = await signIn(dev);
    page.advance(10 * MIN + 1000);
    page.runTimers(); // the page's own timer, on time; no tick, no event
    await page.settle();
    expect(page.root().querySelector(LIST)).toBeNull();
    expect(page.root().querySelector('.sp-msg').textContent).toBe(SIGNED_OUT);
    expect(dev.store).toEqual(ENDED);
  });

  /* A device that slept with the list open: the clock has moved and no
     timer ran, no tab was hidden or shown, and nobody has touched it. The
     page looks at the clock every second while a list is up. */
  it('the clock jumps past the session’s end with no event at all: the next tick takes the list down', async () => {
    const dev = school({ lasts: 3 * 60 * MIN });
    const page = await signIn(dev);
    page.advance(10 * MIN);
    page.fire('pointerdown'); // still in use
    page.runTicks();
    expect(page.root().querySelector('.sp-page-title').textContent).toMatch(PAGE_UP);
    page.advance(4 * 60 * MIN); // asleep four hours
    page.runTicks();
    await page.settle();
    expect(page.root().querySelector(LIST)).toBeNull();
    expect(page.root().querySelector('.sp-msg').textContent).toBe(SIGNED_OUT);
    expect(text(page)).not.toMatch(/Cece|Energy Transfer/);
    expect(dev.store).toEqual(ENDED);
  });

  it('an entry kept by the page before Dec 7 (a last-touched time, a midnight end) still opens the page', async () => {
    const dev = school({ lasts: 3 * 60 * MIN });
    await signIn(dev);
    const kept = JSON.parse(dev.store[KEY]);
    dev.store[KEY] = JSON.stringify(Object.assign(kept, { a: Date.now() - 5 * 60 * MIN }));
    const page = await dev.open('');
    expect(page.root().querySelector('.sp-page-title').textContent).toMatch(PAGE_UP);
  });

  it('a hidden tab is covered, and uncovered only after the session has been checked', async () => {
    const dev = school();
    const page = await signIn(dev);
    const covered = () => page.ctx.document.documentElement.classList.contains('sp-away');
    expect(covered()).toBe(false);
    page.hide();
    expect(covered()).toBe(true);
    // Nothing uncovers it while it is still hidden.
    page.fire('pageshow');
    page.fire('focus');
    expect(covered()).toBe(true);
    page.show();
    expect(covered()).toBe(false);
    expect(page.root().querySelector('.sp-page-title').textContent).toMatch(PAGE_UP);
  });

  it.each(['pageshow', 'show', 'focus'])(
    'a lid opened after midnight (%s): the list is gone before it is uncovered',
    async how => {
      const dev = school({ lasts: 10 * MIN });
      const page = await signIn(dev);
      // The tab is hidden, or (pageshow) the page is left and kept for Back.
      if (how === 'pageshow') page.fire('pagehide');
      else page.hide();
      page.advance(11 * MIN); // the timer could not run
      // What is on the page at the moment it is uncovered.
      let atUncover = null;
      const html = page.ctx.document.documentElement;
      const remove = html.classList.remove.bind(html.classList);
      html.classList.remove = name => {
        if (name === 'sp-away') atUncover = page.root().querySelectorAll(LIST).length;
        return remove(name);
      };
      if (how === 'show') page.show();
      else page.fire(how);
      expect(page.root().querySelector(LIST)).toBeNull();
      expect(page.root().querySelector('.sp-msg').textContent).toBe(SIGNED_OUT);
      if (how === 'focus') page.show();
      expect(atUncover).toBe(0);
      expect(dev.store).toEqual(ENDED);
    },
  );

  it('the device opened again after midnight draws nothing of the list and asks nothing', async () => {
    // A server from before 2026120701, whose sessions end.
    const dev = school({ lasts: 10 * MIN });
    await signIn(dev);
    const page = dev.tab();
    page.advance(11 * MIN); // the device is opened again eleven minutes later
    const seen = [];
    page.T.start(page.root(), '');
    seen.push(page.root().querySelectorAll(LIST).length);
    await page.settle();
    seen.push(page.root().querySelectorAll(LIST).length);
    expect(seen).toEqual([0, 0]);
    expect(page.calls).toEqual([]);
    expect(page.root().querySelector('.sp-msg').textContent).toBe(SIGNED_OUT);
    expect(dev.store).toEqual(ENDED);
  });
});

describe('signed out in another tab: every screen closes but the few that show nobody’s work', () => {
  // Typing or scanning a code, and what a code that opens nothing says. A new screen isn't one of these: it closes.
  const STAY = [
    'cardcheck',
    'cardmessage',
    'cardnotme',
    'cardscan',
    'cardstart',
    'loading',
    'message',
    'signedout',
    'unreached',
  ];

  it('each screen of the page, asked in turn', async () => {
    const dev = school();
    const stayed = [];
    const names = openStudentPage({ store: {} }).T.screens();
    expect(names).toEqual(expect.arrayContaining(['send', 'writing', 'reflect', 'part', 'quiz', 'team', 'rec']));
    for (const name of names) {
      delete dev.store[KEY];
      const page = await signIn(dev);
      const state = page.T.state();
      Object.assign(state, { screen: name, heading: '' });
      delete dev.store[KEY];
      page.T.checkSession();
      if (page.T.state() === state) stayed.push(name);
    }
    expect(stayed.sort()).toEqual(STAY);
  });

  it('a hidden tab is covered on every screen that closes', async () => {
    const dev = school();
    const page = await signIn(dev);
    page.T.state().screen = 'reflect';
    page.hide();
    expect(page.ctx.document.documentElement.classList.contains('sp-away')).toBe(true);
  });
});

describe('nobody touching the page never ends the session (Colin, Dec 7: until Log Out)', () => {
  it('a session with no end sets no timer and no tick, and a day untouched leaves it signed in', async () => {
    const dev = school();
    const page = await signIn(dev);
    expect(JSON.parse(dev.store[KEY]).x).toBe('');
    page.advance(24 * 60 * MIN);
    page.runTimers();
    page.runTicks();
    page.T.checkSession();
    page.fire('pageshow');
    page.fire('focus');
    page.hide();
    page.show();
    await page.settle();
    expect(page.root().querySelector('.sp-page-title').textContent).toMatch(PAGE_UP);
    expect(page.root().querySelector(LIST)).not.toBeNull();
    expect(routes(page)).not.toContain('done');
    expect(dev.store[KEY]).toBeTruthy();
    expect(Object.keys(dev.fn.state.sessions)).toHaveLength(1);
  });

  it.each(['pointerdown', 'keydown', 'scroll', 'touchstart', 'pointermove', 'wheel'])(
    '%s is nothing to the session: it writes nothing to the device',
    async name => {
      const dev = school();
      const page = await signIn(dev);
      const before = dev.store[KEY];
      page.advance(10 * MIN);
      page.fire(name);
      expect(dev.store[KEY]).toBe(before);
      expect(page.root().querySelector('.sp-page-title').textContent).toMatch(PAGE_UP);
    },
  );

  it('the token, any end and the class are kept with the session, and nothing else is', async () => {
    const dev = school();
    const page = await signIn(dev);
    const kept = () => JSON.parse(dev.store[KEY]);
    expect(Object.keys(kept()).sort()).toEqual(['e', 't', 'x']);
    page.advance(3 * MIN);
    page.fire('keydown');
    expect(Object.keys(kept()).sort()).toEqual(['e', 't', 'x']);
    expect(Object.keys(dev.store)).toEqual([KEY]);
  });

  it.each(['load', 'pageshow', 'show'])(
    'reopened a week later (%s): the student’s page again, and nothing sent to end it',
    async how => {
      const dev = school();
      const first = await signIn(dev);
      const token = JSON.parse(dev.store[KEY]).t;
      let page = first;
      if (how === 'load') {
        page = dev.tab();
        page.advance(7 * 24 * 60 * MIN);
        await page.start('');
      } else {
        if (how === 'pageshow') page.fire('pagehide');
        else page.hide();
        page.advance(7 * 24 * 60 * MIN); // the lid was closed: no timer ran
        if (how === 'show') page.show();
        else page.fire('pageshow');
        await page.settle();
      }
      expect(page.root().querySelector('.sp-page-title').textContent).toMatch(PAGE_UP);
      expect(page.calls.filter(c => c.body.route === 'done')).toHaveLength(0);
      expect(JSON.parse(dev.store[KEY]).t).toBe(token);
      expect(Object.keys(dev.fn.state.sessions)).toHaveLength(1);
    },
  );

  it('two tabs left a day: both stay signed in; Log Out in one signs the other out, and the server is told once', async () => {
    const dev = school();
    const one = await signIn(dev);
    const two = await dev.open('');
    expect(two.root().querySelector('.sp-page-title').textContent).toMatch(PAGE_UP);
    const token = JSON.parse(dev.store[KEY]).t;
    one.advance(24 * 60 * MIN);
    two.advance(24 * 60 * MIN);
    one.T.checkSession();
    two.T.checkSession();
    one.runTicks();
    two.runTicks();
    for (const tab of [one, two]) expect(tab.root().querySelector('.sp-page-title').textContent).toMatch(PAGE_UP);

    // Log Out in tab one; tab two hears of it through the device's storage.
    await one.click('[data-act="settings-open"]');
    await one.click('.sp-set [data-act="logout-ask"]');
    one.advance(500); // Sign Out? takes presses once it has been up a moment
    await one.click('[data-act="card-done"]');
    two.fire('storage');
    await one.settle();
    await two.settle();
    for (const tab of [one, two]) expect(tab.root().querySelector(LIST)).toBeNull();
    expect(two.root().querySelector('.sp-msg').textContent).toBe(SIGNED_OUT);
    const done = one.calls.concat(two.calls).filter(c => c.body.route === 'done');
    expect(done.map(c => c.body)).toEqual([{ route: 'done', session: token }]);
    expect(dev.store).toEqual({});
  });

  it('Demo Mode is not timed', async () => {
    const page = openStudentPage();
    await page.start('#demo-card');
    await page.submit('form[data-form="card"]');
    page.type('#sp-ident', page.T.DEMO.number);
    await page.click('[data-act="card-yes"]');
    page.advance(60 * MIN);
    page.T.checkSession();
    page.fire('pointerdown');
    page.hide();
    page.show();
    // Still on the tab it opened on: the sample class has bulletins (B1g).
    expect(page.root().querySelector('.sp-page-title').textContent).toBe('Bulletins');
    expect(page.calls).toEqual([]);
    expect(page.store).toEqual({});
  });
});

describe('"opened" means the row was on screen in a visible tab', () => {
  const unseenRows = page =>
    [...page.root().querySelectorAll('[data-unseen]')].map(el => el.getAttribute('data-unseen'));
  const seenCalls = page => page.calls.filter(c => c.body.route === 'seen').map(c => c.body.assessment_ids);

  /* A row counts only if it is still on screen, in a visible tab, when
     0.6 s is up. A false "opened" would lose Updated for good. */
  it('a flick: rows that pass through and are gone inside 0.6 s are not sent', async () => {
    const dev = school();
    const page = await signIn(dev);
    // Down the whole list and off the end in under half a second.
    page.onScreen(el => [WORK.energy, WORK.quiz].includes(el.getAttribute('data-unseen')));
    page.advance(150);
    page.onScreen(el => [WORK.lab, WORK.essay].includes(el.getAttribute('data-unseen')));
    page.advance(150);
    page.onScreen(el => [WORK.kmt, WORK.contract].includes(el.getAttribute('data-unseen')));
    page.advance(150);
    page.onScreen(() => false);
    await readFor(page, 2000);
    expect(seenCalls(page)).toEqual([]);
    expect((await rowSubs(page))['Lab Safety Contract']).toMatch(/^Updated /);
    // The list loaded again: every one of them can still be opened, and the mark is still there.
    const next = await dev.open('');
    await next.click(LEARNING);
    expect(next.root().querySelectorAll('[data-unseen]')).toHaveLength(6);
    expect((await rowSubs(next))['Lab Safety Contract']).toMatch(/^Updated /);
  });

  it('a flick that stops: only the rows it comes to rest on are sent', async () => {
    const dev = school();
    const page = await signIn(dev);
    page.onScreen(el => [WORK.energy, WORK.quiz].includes(el.getAttribute('data-unseen')));
    page.advance(200);
    page.onScreen(el => [WORK.kmt, WORK.contract].includes(el.getAttribute('data-unseen')));
    await readFor(page, 500); // 0.7 s since the top rows came on, 0.5 s since the bottom ones did
    expect(seenCalls(page)).toEqual([]);
    await readFor(page, 200);
    expect(seenCalls(page)).toEqual([[WORK.kmt, WORK.contract]]);
  });

  it('a row read for a second is sent', async () => {
    const dev = school();
    const page = await signIn(dev);
    page.onScreen(el => el.getAttribute('data-unseen') === WORK.quiz);
    await readFor(page, 500);
    expect(seenCalls(page)).toEqual([]);
    await readFor(page, 500);
    expect(seenCalls(page)).toEqual([[WORK.quiz]]);
  });

  it('a row that leaves and comes back starts again, and counts on the later look', async () => {
    const dev = school();
    const page = await signIn(dev);
    const only = id_ => el => el.getAttribute('data-unseen') === id_;
    page.onScreen(only(WORK.quiz));
    page.advance(400);
    page.onScreen(() => false);
    await readFor(page, 1000);
    expect(seenCalls(page)).toEqual([]);
    // Back on screen: 0.4 s earlier does not count toward this look.
    page.onScreen(only(WORK.quiz));
    await readFor(page, 300);
    expect(seenCalls(page)).toEqual([]);
    await readFor(page, 400);
    expect(seenCalls(page)).toEqual([[WORK.quiz]]);
  });

  it('time in a hidden tab does not count: the 0.6 s starts when the tab is shown', async () => {
    const dev = school();
    const page = await signIn(dev);
    page.onScreen(el => el.getAttribute('data-unseen') === WORK.quiz);
    page.advance(300);
    page.hide();
    await readFor(page, 5000);
    expect(seenCalls(page)).toEqual([]);
    page.show();
    await readFor(page, 300);
    expect(seenCalls(page)).toEqual([]);
    await readFor(page, 400);
    expect(seenCalls(page)).toEqual([[WORK.quiz]]);
  });

  it('drawing the list tells the server nothing; a row that comes on screen is told, once', async () => {
    const dev = school();
    const page = await signIn(dev);
    expect(routes(page)).toEqual(['card', 'verify', 'page', 'bulletins', 'quiz-list', 'rec-list', 'work', 'forms']);
    // The rows that could be opened: returned, with a result drawn, not opened since they came back.
    expect(unseenRows(page)).toEqual([WORK.energy, WORK.quiz, WORK.lab, WORK.essay, WORK.kmt, WORK.contract]);

    // Only the first two are in view.
    page.onScreen(el => [WORK.energy, WORK.quiz].includes(el.getAttribute('data-unseen')));
    await readFor(page, 700);
    expect(seenCalls(page)).toEqual([[WORK.energy, WORK.quiz]]);
    expect(page.calls[page.calls.length - 1].body).toEqual({
      route: 'seen',
      session: JSON.parse(dev.store[KEY]).t,
      enrollment_id: CECE,
      assessment_ids: [WORK.energy, WORK.quiz],
    });

    // The page scrolls: the same two and two more.
    page.onScreen(el => [WORK.energy, WORK.quiz, WORK.lab, WORK.essay].includes(el.getAttribute('data-unseen')));
    await readFor(page, 700);
    expect(seenCalls(page)).toEqual([
      [WORK.energy, WORK.quiz],
      [WORK.lab, WORK.essay],
    ]);
    // Nothing new on screen: nothing more is sent.
    page.onScreen(el => [WORK.lab].includes(el.getAttribute('data-unseen')));
    await readFor(page, 700);
    expect(seenCalls(page)).toHaveLength(2);
  });

  it('rows on screen are batched into one call a moment later, not one each', async () => {
    const dev = school();
    const page = await signIn(dev);
    page.onScreen(el => el.getAttribute('data-unseen') === WORK.energy);
    page.onScreen(el => [WORK.energy, WORK.quiz].includes(el.getAttribute('data-unseen')));
    page.onScreen(el => [WORK.energy, WORK.quiz, WORK.lab].includes(el.getAttribute('data-unseen')));
    expect(seenCalls(page)).toEqual([]);
    page.advance(900);
    page.runTimers(); // the page's own timer, on time
    await page.settle();
    expect(seenCalls(page)).toEqual([[WORK.energy, WORK.quiz, WORK.lab]]);
  });

  it('a tab loaded in the background sends nothing until it is shown', async () => {
    const dev = school();
    await signIn(dev);
    const page = dev.tab();
    page.hide();
    await page.start('');
    expect(page.root().querySelector('.sp-page-title').textContent).toBe('Assignments');
    await page.click(LEARNING);
    // The browser reports the rows in view, but nobody is looking.
    page.onScreen(() => true);
    await readFor(page, 2000);
    expect(routes(page)).toEqual(['page', 'bulletins', 'quiz-list', 'rec-list', 'work', 'forms']);
    page.show();
    await readFor(page, 700);
    expect(seenCalls(page)).toEqual([[WORK.energy, WORK.quiz, WORK.lab, WORK.essay, WORK.kmt, WORK.contract]]);
  });

  it('a row that left the screen before the tab was shown is not counted', async () => {
    const dev = school();
    await signIn(dev);
    const page = dev.tab();
    page.hide();
    await page.start('');
    await page.click(LEARNING);
    page.onScreen(() => true);
    page.onScreen(el => el.getAttribute('data-unseen') === WORK.quiz);
    page.show();
    await readFor(page, 700);
    expect(seenCalls(page)).toEqual([[WORK.quiz]]);
  });

  it('Updated stays on a changed grade never scrolled to, and goes once it has been on screen and the list is loaded again', async () => {
    const dev = school();
    const page = await signIn(dev);
    expect((await rowSubs(page))['Lab Safety Contract']).toMatch(/^Updated /);
    // Everything but the contract, at the bottom, is looked at.
    page.onScreen(el => el.getAttribute('data-unseen') !== WORK.contract);
    await readFor(page, 700);
    const second = await dev.open('');
    expect((await rowSubs(second))['Lab Safety Contract']).toMatch(/^Updated /);
    expect(second.root().querySelectorAll('[data-unseen]')).toHaveLength(1);
    // Now it is scrolled to. The mark stays for this visit…
    await scrollThroughAll(second);
    expect(seenCalls(second)).toEqual([[WORK.contract]]);
    expect((await rowSubs(second))['Lab Safety Contract']).toMatch(/^Updated /);
    // …and is gone the next time the list is loaded.
    const third = await dev.open('');
    expect((await rowSubs(third))['Lab Safety Contract']).not.toMatch(/Updated/);
    expect(third.root().querySelectorAll('[data-unseen]')).toHaveLength(0);
    await scrollThroughAll(third);
    expect(routes(third)).toEqual(['page', 'bulletins', 'quiz-list', 'rec-list', 'work', 'forms']);
  });

  it('a piece is sent once per session, whatever the answer', async () => {
    const dev = school();
    let down = true;
    const page = await signIn(dev, body => (down && body.route === 'seen' ? offline() : dev.fn.handle(body)));
    await scrollThroughAll(page);
    down = false;
    await scrollThroughAll(page);
    page.hide();
    page.show();
    await readFor(page, 700);
    expect(seenCalls(page)).toHaveLength(1);
  });

  it('nothing is watched or sent while the results have not loaded', async () => {
    const dev = school();
    const page = dev.tab();
    page.net.fail = src => /student-grades\.ts$/.test(src);
    await page.start('#P3R8-WDK4');
    page.type('#sp-ident', '0123456');
    await page.click('[data-act="card-yes"]');
    await page.click(LEARNING);
    expect(page.root().querySelector('.sp-no-results')).toBeTruthy();
    expect(unseenRows(page)).toEqual([]);
    await scrollThroughAll(page);
    expect(routes(page)).toEqual(['card', 'verify', 'page', 'bulletins', 'quiz-list', 'rec-list', 'work', 'forms']);
    page.net.fail = () => false;
    await page.click('[data-act="grades-retry"]');
    await page.click(LEARNING);
    expect(unseenRows(page)).toHaveLength(6);
    await scrollThroughAll(page);
    expect(seenCalls(page)).toHaveLength(1);
  });

  it('a row with no result to see is never watched: not graded, a draft, Missing, Excused, a comment alone', async () => {
    const piece = (n, title, more) =>
      Object.assign(
        {
          id: id(300 + n),
          title,
          date: '2026-10-0' + n,
          due_date: null,
          score_mode: 'proficiency',
          max_points: null,
          weight: 1,
          rubric_id: null,
          tag_ids: [],
          status: null,
          returned_at: null,
          updated_at: null,
          seen_at: null,
          grade: null,
          previous: null,
        },
        more,
      );
    const at = '2026-11-03T20:00:00+00:00';
    const copy = part =>
      Object.assign({ v: 1, value: null, modifier: 0, comment: null, tags: {}, criteria: {}, checks: [] }, part);
    const dev = school({
      card: {
        page: Object.assign(samplePage(TODAY), {
          assessments: [
            piece(1, 'Not Graded'),
            piece(2, 'Missing', { status: 'NS', returned_at: at }),
            piece(3, 'Excused', { status: 'EXC', returned_at: at }),
            piece(4, 'Comment Only', { returned_at: at, grade: copy({ comment: 'See me.' }) }),
            piece(5, 'Seen Already', {
              returned_at: at,
              seen_at: '2026-11-04T20:00:00+00:00',
              grade: copy({ value: 3 }),
            }),
            piece(6, 'New', { returned_at: at, grade: copy({ value: 2 }) }),
          ],
        }),
      },
    });
    const page = await signIn(dev);
    expect(unseenRows(page)).toEqual([id(306)]);
    // Only the new result's row is marked: the rest carry no mark. Work never returned is not on My Learning, nor
    // a comment with no grade, which stays on Assignments (docs/decisions/2026-12-03-comment-only-feedback.md).
    const li = title =>
      [...page.root().querySelectorAll('.sp-ml-work li')].find(
        el => el.querySelector('.sp-row-title').textContent === title,
      );
    expect(li('Not Graded')).toBeUndefined();
    expect(li('Comment Only')).toBeUndefined();
    for (const title of ['Missing', 'Excused', 'Seen Already']) {
      expect(li(title).attributes.length, title).toBe(0);
      expect(li(title).querySelector('.sp-ml-new-on'), title).toBeNull();
    }
    expect(li('New').getAttribute('data-unseen')).toBe(id(306));
    expect(li('New').querySelector('.sp-ml-new-on')).toBeTruthy();
    await scrollThroughAll(page);
    expect(seenCalls(page)).toEqual([[id(306)]]);
  });

  /* The grade kept under Excused (docs/decisions/2026-12-16-student-sees-excused-score.md): shown, never marked
     New, so not on the icon either; opening its feedback tells the server, as for any returned piece. */
  it('an Excused piece with a grade: no New mark, not counted on the icon, and seen once its feedback is opened', async () => {
    const at = '2026-11-03T20:00:00+00:00';
    const excused = {
      id: id(301),
      title: 'Kept Quiz',
      date: '2026-11-01',
      due_date: null,
      score_mode: 'points',
      max_points: 10,
      weight: 1,
      rubric_id: null,
      tag_ids: [],
      status: 'EXC',
      returned_at: at,
      updated_at: null,
      seen_at: null,
      grade: { v: 1, value: 7, modifier: 0, comment: 'Kept.', tags: {}, criteria: {}, checks: [] },
      previous: null,
    };
    const dev = school({ card: { page: Object.assign(samplePage(TODAY), { assessments: [excused] }) } });
    const page = await signIn(dev);
    const li = page.root().querySelector('.sp-ml-work li');
    expect(li.textContent).toContain('7 / 10');
    expect(li.textContent).toContain('Excused');
    expect(unseenRows(page)).toEqual([]);
    const counted = page.T.iconCountOf(page.T.state());
    page.T.state().page.assessments[0].status = null;
    expect(page.T.iconCountOf(page.T.state())).toBe(counted + 1);
    page.T.state().page.assessments[0].status = 'EXC';
    await scrollThroughAll(page);
    expect(seenCalls(page)).toEqual([]);
    await page.click('[data-act="feedback"]');
    await scrollThroughAll(page);
    expect(seenCalls(page)).toEqual([[id(301)]]);
  });

  it('with no way to tell what is on screen (a very old browser), nothing is sent and the marks stay', async () => {
    const dev = school();
    const page = openStudentPage({ store: dev.store, noObserver: true });
    page.server = body => dev.fn.handle(body);
    await page.start('#P3R8-WDK4');
    page.type('#sp-ident', '0123456');
    await page.click('[data-act="card-yes"]');
    await readFor(page, 2000);
    expect(routes(page)).toEqual(['card', 'verify', 'page', 'bulletins', 'quiz-list', 'rec-list', 'work', 'forms']);
    expect((await rowSubs(page))['Lab Safety Contract']).toMatch(/^Updated /);
  });

  it('Demo Mode sends nothing: its sample is marked opened on the device', async () => {
    const page = openStudentPage();
    await page.start('#demo-card');
    await page.submit('form[data-form="card"]');
    page.type('#sp-ident', page.T.DEMO.number);
    await page.click('[data-act="card-yes"]');
    expect((await rowSubs(page))['Lab Safety Contract']).toMatch(/^Updated /);
    await scrollThroughAll(page);
    expect(page.calls).toEqual([]);
    const contract = page.T.demoPage('proficiency').assessments.find(a => a.id === 'demo-contract');
    expect(Date.parse(contract.seen_at)).toBeGreaterThan(Date.parse(contract.updated_at));
  });

  it('Done stops the watching: a row reported afterwards sends nothing', async () => {
    const dev = school();
    const page = await signIn(dev);
    page.onScreen(() => true);
    await page.click('[data-act="settings-open"]');
    await page.click('.sp-set [data-act="logout-ask"]');
    // Sign Out? takes presses once it has been up a moment (a double tap is not a yes).
    page.advance(500);
    await page.click('[data-act="card-done"]');
    page.advance(800);
    page.runTimers(); // any timer left behind
    await readFor(page, 2000);
    expect(routes(page)).toEqual([
      'card',
      'verify',
      'page',
      'bulletins',
      'quiz-list',
      'rec-list',
      'work',
      'forms',
      'done',
    ]);
    expect(page.observers).toEqual([]);
  });
});

/* A DIBELS benchmark is a reading record, not work a student gets back
   (Colin, Nov 9, ruling 15). Since S0-M4b the server lists the piece with
   no grade, reads no row for it and marks none seen. The page leaves it
   off the Assignments list, as it has since PR 965. */
describe('a DIBELS benchmark on a student’s page', () => {
  const dibels = more =>
    Object.assign(
      {
        id: id(400),
        title: 'Fall Reading Benchmark',
        date: '2026-10-05',
        due_date: null,
        created_at: '2026-10-01T16:00:00+00:00',
        score_mode: 'dibels',
        max_points: null,
        weight: 1,
        rubric_id: null,
        tag_ids: [],
        status: null,
        returned_at: null,
        updated_at: null,
        seen_at: null,
        grade: null,
        previous: null,
      },
      more,
    );
  const copy = part =>
    Object.assign({ v: 1, value: null, modifier: 0, comment: null, tags: {}, criteria: {}, checks: [] }, part);

  it.each([
    ['as the server sends it', {}],
    // What the server no longer sends for one; the page does not lean on that.
    [
      'with a grade, a change and a status the server should not have sent',
      {
        status: 'LATE',
        returned_at: '2026-11-03T20:00:00+00:00',
        updated_at: '2026-11-04T20:00:00+00:00',
        grade: copy({ value: 41, comment: 'Words correct per minute' }),
        previous: copy({ value: 38 }),
      },
    ],
  ])('%s: no row, no result, no Updated, and never told to the server as opened', async (name, more) => {
    const page0 = samplePage(TODAY);
    page0.assessments.push(dibels(more));
    const dev = school({ card: { page: page0 } });
    const page = await signIn(dev);
    // Nine pieces: two still due on Assignments, and on My Learning one Missing and six returned.
    expect(page.T.viewOf(page.T.state()).work).toHaveLength(9);
    expect(page.root().querySelectorAll('.sp-ml-work .sp-ml-row')).toHaveLength(7);
    expect(text(page)).not.toMatch(/Reading Benchmark|41|Words correct/);
    expect(Object.keys(await rowSubs(page))).not.toContain('Fall Reading Benchmark');
    const held = page.T.state().page;
    expect(held.assessments.map(a => a.id)).not.toContain(id(400));
    expect(held.grades[id(400)]).toBeUndefined();
    expect(JSON.stringify(held)).not.toMatch(/Benchmark|Words correct/);
    expect(JSON.stringify(page.run('getScores("class")'))).not.toContain(id(400));
    // Every row on screen, and Updated only where it was before.
    await scrollThroughAll(page);
    const seen = page.calls.filter(c => c.body.route === 'seen');
    expect(seen).toHaveLength(1);
    expect(seen[0].body.assessment_ids).not.toContain(id(400));
    expect(
      Object.entries(await rowSubs(page))
        .filter(([, sub]) => /Updated/.test(sub))
        .map(([t]) => t),
    ).toEqual(['Lab Safety Contract']);
  });

  it('a class with nothing but a benchmark reads as a class with nothing yet', async () => {
    const dev = school({ card: { page: Object.assign(samplePage(TODAY), { assessments: [dibels()] }) } });
    const page = await signIn(dev);
    expect(page.root().querySelector('.sp-page-title').textContent).toBe('No Work Yet');
    await page.click('.sp-tabs-bottom [data-tab="assignments"]');
    expect(page.root().querySelector('.sp-caught-up-words').textContent).toBe('Nothing Due');
    expect(page.root().querySelector('.sp-caught-up button')).toBeNull();
    expect(text(page)).not.toContain('Benchmark');
    await scrollThroughAll(page);
    expect(routes(page)).toEqual(['card', 'verify', 'page', 'bulletins', 'quiz-list', 'rec-list', 'work', 'forms']);
  });
});

describe('Is This You? says a wrong answer where a screen reader will read it', () => {
  it('the fields point at the message, and are marked wrong', async () => {
    const dev = school();
    const page = await dev.open('#P3R8-WDK4');
    const field = sel => page.root().querySelector(sel);
    expect(field('#sp-ident').hasAttribute('aria-describedby')).toBe(false);
    page.type('#sp-ident', '999');
    await page.click('[data-act="card-yes"]');
    const msg = page.root().querySelector('.sp-msg');
    expect(msg.getAttribute('role')).toBe('alert');
    expect(msg.getAttribute('id')).toBe('sp-check-msg');
    for (const sel of ['#sp-ident', '#sp-bm', '#sp-bd', '#sp-by']) {
      expect(field(sel).getAttribute('aria-describedby'), sel).toBe('sp-check-msg');
      expect(field(sel).getAttribute('aria-invalid'), sel).toBe('true');
    }
  });
});
