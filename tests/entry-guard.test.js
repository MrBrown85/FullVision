/**
 * shared/entry-guard.js: what a page (the phone, the student page, the desktop, the sign-in and health pages) shows when its one entry module cannot run all its files
 * (docs/plans/es-modules-plan.md, "Slice 10, As It Runs"). Run in a page of its own, with its own window, timers
 * and Sentry stand-in. The `error` a failed download fires at the entry's tag is caught in the capture phase, which
 * linkedom does not have: e2e/entry-phone.spec.js and e2e/entry-student.spec.js cover that in Chromium and WebKit, and
 * the rest here: a throw, a slow load that keeps arriving, a hang, the page off screen or asleep, what the one report
 * names, and the student page's own words and screen.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';

const SRC = readFileSync(new URL('../shared/entry-guard.js', import.meta.url), 'utf-8');
const PAGE =
  '<!doctype html><html><body>' +
  '<div id="m-loading" class="app-loading" role="status" data-fv-loading="teacher">' +
  '<div class="app-loading-mark"><svg class="app-loading-logo"></svg></div>' +
  '<div class="app-loading-title">FullVision</div><div class="app-loading-text"></div></div>' +
  '</body></html>';

/* The guard's import() of the early list, given to the test instead (a vm context has no module loader). */
const IMPORT_CALL = 'import(url)';
if (!SRC.includes(IMPORT_CALL)) throw new Error('shared/entry-guard.js no longer says import(url): update this test');

function page(html = PAGE, { observer = true, words = null, early = null, importer = null, src = null } = {}) {
  const { window, document } = parseHTML(html);
  Object.defineProperty(document, 'baseURI', {
    get: () => 'https://fullvision.ca/teacher-mobile/',
    configurable: true,
  });
  // What the guard adds to window, and takes off: [type, capture, 'add' | 'remove'].
  const onWindow = [];
  const add = window.addEventListener.bind(window);
  const remove = window.removeEventListener.bind(window);
  window.addEventListener = (type, fn, capture) => onWindow.push([type, !!capture, 'add']) && add(type, fn, capture);
  window.removeEventListener = (type, fn, capture) =>
    onWindow.push([type, !!capture, 'remove']) && remove(type, fn, capture);
  const imports = [];
  // The guard's own tag, as the browser gives it while the guard runs (the student page's says data-fv-words).
  const me = document.createElement('script');
  if (words) me.setAttribute('data-fv-words', words);
  if (src) me.setAttribute('src', src);
  if (early) me.setAttribute('data-fv-early', early);
  Object.defineProperty(document, 'currentScript', { get: () => me, configurable: true });
  let clock = 0;
  let vis = 'visible';
  Object.defineProperty(document, 'visibilityState', { get: () => vis, configurable: true });
  let intervals = [];
  const sent = [];
  const reloads = [];
  const resources = [];
  const observers = [];
  class FakeObserver {
    constructor(fn) {
      this.fn = fn;
      this.on = false;
    }
    observe() {
      this.on = true;
      observers.push(this);
    }
    disconnect() {
      this.on = false;
    }
  }
  const ctx = {
    window,
    document,
    location: { href: 'https://fullvision.ca/teacher-mobile/', reload: () => reloads.push(1) },
    performance: { getEntriesByType: () => resources },
    PerformanceObserver: observer ? FakeObserver : undefined,
    Date: { now: () => clock },
    URL,
    setInterval: (fn, ms) => intervals.push({ fn, ms, next: clock + ms }) && intervals.length,
    clearInterval: id => id && (intervals[id - 1].fn = null),
  };
  window.Sentry = { captureMessage: (m, level) => sent.push(level + ': ' + m) };
  ctx.__fvImport = url => {
    imports.push(url);
    return importer ? importer(url) : Promise.resolve();
  };
  runInNewContext(SRC.replace(IMPORT_CALL, '__fvImport(url)'), ctx);
  const loaded = () => document.dispatchEvent(new window.Event('DOMContentLoaded'));
  /** Moves the clock on by `ms`, running each interval when it is due, as a browser on screen does. */
  const wait = ms => {
    const end = clock + ms;
    for (;;) {
      const due = intervals.filter(t => t.fn && t.next <= end).sort((a, b) => a.next - b.next)[0];
      if (!due) break;
      // One that fell due while the page was asleep runs late, once, as a browser's does.
      clock = Math.max(clock, due.next);
      due.next = clock + due.ms;
      due.fn();
    }
    clock = end;
  };
  /** A file finishes downloading. */
  const arrive = (name = 'https://fullvision.ca/shared/x.js') => {
    resources.push({ name, responseStatus: 200, responseEnd: clock + 1 });
    observers.filter(o => o.on).forEach(o => o.fn({ getEntries: () => [resources.at(-1)] }));
  };
  const hide = () => {
    vis = 'hidden';
    document.dispatchEvent(new window.Event('visibilitychange'));
  };
  const showPage = () => {
    vis = 'visible';
    document.dispatchEvent(new window.Event('visibilitychange'));
  };
  // The screen up: the page's own, or the guard's (after a throw).
  const failed = () => !!document.querySelector('[data-fv-loading].is-failed');
  return {
    document,
    sent,
    reloads,
    resources,
    intervals: () => intervals.filter(t => t.fn),
    loaded,
    wait,
    arrive,
    hide,
    showPage,
    failed,
    jump: ms => (clock += ms),
    screen: () => document.getElementById('m-loading'),
    imports,
    onWindow,
  };
}

describe('shared/entry-guard.js', () => {
  it('stays out of the way when the entry ran: nothing drawn, nothing sent, its timer stopped', () => {
    const p = page();
    p.document.documentElement.setAttribute('data-fv-entry-ran', '');
    p.loaded();
    p.wait(600_000);
    expect(p.failed()).toBe(false);
    expect(p.screen().getAttribute('role')).toBe('status');
    expect(p.sent).toEqual([]);
    expect(p.intervals()).toEqual([]);
  });

  /* After a throw the files before it have run and may still be at work on the page's loading screen (the desktop's
     router fades #app-loading out once it has drawn), so the guard draws its own, over everything. */
  it('a file that stopped as it ran: its own screen, Could Not Open with Try Again, no second report (sentry-init sent one)', () => {
    const p = page();
    p.loaded();
    const s = p.document.querySelector('body > .app-loading.is-failed');
    expect(s).not.toBe(p.screen());
    expect(s.getAttribute('data-fv-loading')).toBe('teacher');
    // The page's own screen is left as it was, and quiet under the guard's.
    expect(p.screen().classList.contains('is-failed')).toBe(false);
    expect(p.screen().hasAttribute('inert')).toBe(true);
    p.screen().classList.add('is-done');
    p.screen().remove();
    expect(s.isConnected).toBe(true);
    expect(s.classList.contains('is-failed')).toBe(true);
    expect(s.getAttribute('role')).toBe('alert');
    expect(s.querySelector('.app-loading-logo')).not.toBeNull();
    expect(s.querySelector('.app-loading-title').textContent).toBe('FullVision Could Not Open');
    expect(s.querySelector('.app-loading-message').textContent).toBe(
      'Something went wrong while FullVision was opening. Try again.',
    );
    expect(s.querySelector('.app-loading-text')).toBeNull();
    s.querySelector('.app-loading-retry').click();
    expect(p.reloads).toEqual([1]);
    p.wait(600_000);
    expect(p.sent).toEqual([]);
  });

  it('a load slower than two minutes that keeps arriving never shows the screen', () => {
    const p = page();
    for (let i = 0; i < 12; i++) {
      p.wait(40_000);
      p.arrive();
    }
    expect(p.failed()).toBe(false);
    p.document.documentElement.setAttribute('data-fv-entry-ran', '');
    p.loaded();
    expect(p.failed()).toBe(false);
    expect(p.sent).toEqual([]);
  });

  it('the same without an observer: the timing buffer growing is progress', () => {
    const p = page(PAGE, { observer: false });
    for (let i = 0; i < 12; i++) {
      p.wait(40_000);
      p.arrive();
    }
    expect(p.failed()).toBe(false);
    p.wait(50_000);
    expect(p.failed()).toBe(true);
  });

  it('45 s with nothing arriving: the screen and one report naming the preloaded file that never came', () => {
    const p = page(
      PAGE.replace(
        '<body>',
        '<body><link rel="modulepreload" href="/shared/x.js"><link rel="modulepreload" href="/teacher-mobile/tab-bar.ts">',
      ),
    );
    p.wait(20_000);
    p.arrive('https://fullvision.ca/shared/x.js');
    p.wait(40_000);
    expect(p.failed()).toBe(false);
    p.wait(10_000);
    expect(p.failed()).toBe(true);
    expect(p.screen().querySelector('.app-loading-message').textContent).toBe(
      'Check your internet connection, then try again.',
    );
    p.wait(600_000);
    expect(p.sent).toEqual([
      'error: FullVision could not open: nothing arrived for 45 s while it was on screen (/teacher-mobile/tab-bar.ts)',
    ]);
  });

  it('off screen, or asleep, does not count; the clock starts again on screen', () => {
    const p = page();
    p.hide();
    p.wait(600_000);
    expect(p.failed()).toBe(false);
    p.showPage();
    p.wait(40_000);
    expect(p.failed()).toBe(false);
    // An iPhone resuming the app: the next tick comes ten minutes late.
    p.jump(600_000);
    p.wait(5_000);
    expect(p.failed()).toBe(false);
    p.wait(45_000);
    expect(p.failed()).toBe(true);
  });

  it('after a hang, the logo again if the files come after all', () => {
    const p = page();
    p.wait(50_000);
    expect(p.failed()).toBe(true);
    p.document.documentElement.setAttribute('data-fv-entry-ran', '');
    p.loaded();
    const s = p.screen();
    expect(s.classList.contains('is-failed')).toBe(false);
    expect(s.getAttribute('role')).toBe('status');
    expect(s.querySelector('.app-loading-title').textContent).toBe('FullVision');
    expect(s.querySelector('.app-loading-text')).not.toBeNull();
    expect(s.querySelector('.app-loading-retry')).toBeNull();
    expect(p.sent).toHaveLength(1);
    expect(p.intervals()).toEqual([]);
  });

  it('names a file that came back with an error status', () => {
    const p = page();
    p.resources.push({ name: 'https://fullvision.ca/teacher-mobile/tab-bar.ts', responseStatus: 404, responseEnd: 5 });
    p.wait(50_000);
    expect(p.sent).toEqual([
      'error: FullVision could not open: nothing arrived for 45 s while it was on screen (/teacher-mobile/tab-bar.ts)',
    ]);
  });

  it('names three files that never came, and how many more', () => {
    const links = ['a', 'b', 'c', 'd', 'e'].map(n => `<link rel="modulepreload" href="/shared/${n}.js">`).join('');
    const p = page(PAGE.replace('<body>', '<body>' + links));
    p.wait(50_000);
    expect(p.sent).toEqual([
      'error: FullVision could not open: nothing arrived for 45 s while it was on screen (/shared/a.js, /shared/b.js, /shared/c.js, and 2 more)',
    ]);
  });

  describe('the student page\'s words (data-fv-words="student" on the guard\'s tag)', () => {
    /* s/index.html's first frame, inside #app, which s/student.ts draws over: the guard draws its own screen. */
    const STUDENT =
      '<!doctype html><html><body><div id="app" class="sp-app" aria-live="polite">' +
      '<div class="app-loading fv-first-frame"><div class="app-loading-mark"><svg class="app-loading-logo"></svg></div>' +
      '<div class="app-loading-title">FullVision</div><div class="app-loading-text"></div></div></div></body></html>';
    const own = p => p.document.querySelector('body > [data-fv-loading]');

    it('a file that stopped as it ran: its own screen over #app, the logo standing still, words for a student', () => {
      const p = page(STUDENT, { words: 'student' });
      p.loaded();
      const s = own(p);
      expect(s.getAttribute('data-fv-loading')).toBe('student');
      expect(s.className).toBe('app-loading is-failed');
      expect(s.getAttribute('role')).toBe('alert');
      expect(s.querySelector('.app-loading-logo')).not.toBeNull();
      expect(s.querySelector('.app-loading-title').textContent).toBe('This Page Could Not Open');
      expect(s.querySelector('.app-loading-message').textContent).toBe('Something went wrong. Ask your teacher.');
      // The page behind it goes quiet: #app inert, its live region off, so nothing drawn there is reached or read.
      const app = p.document.getElementById('app');
      expect(app.hasAttribute('inert')).toBe(true);
      expect(app.getAttribute('aria-live')).toBe('off');
      expect(s.hasAttribute('inert')).toBe(false);
      // The first frame is left as it was, under the guard's screen; a page drawn over #app later cannot take it.
      expect(p.document.querySelector('#app .fv-first-frame .app-loading-title').textContent).toBe('FullVision');
      p.document.getElementById('app').textContent = '';
      expect(own(p).querySelector('.app-loading-retry')).not.toBeNull();
      own(p).querySelector('.app-loading-retry').click();
      expect(p.reloads).toEqual([1]);
    });

    it('a hang: the words say to wait and tell the teacher, nothing about a network; no Sentry, so nothing sent', () => {
      const p = page(STUDENT, { words: 'student' });
      p.wait(50_000);
      const msg = own(p).querySelector('.app-loading-message').textContent;
      expect(msg).toBe('Try again in a moment. If it still won’t open, ask your teacher.');
      expect(msg).not.toMatch(/internet|network|connection|wi-?fi/i);
      // The test page has a Sentry stand-in; the real student page loads none (student-page-build-plan.md).
      expect(p.sent).toHaveLength(1);
    });

    it('the files arrive after a hang: its screen goes, and the first frame is as it was', () => {
      const p = page(STUDENT, { words: 'student' });
      p.wait(50_000);
      expect(own(p)).not.toBeNull();
      p.document.documentElement.setAttribute('data-fv-entry-ran', '');
      p.loaded();
      expect(own(p)).toBeNull();
      expect(p.document.querySelector('.fv-first-frame').classList.contains('is-failed')).toBe(false);
      // The page is itself again: not inert, its live region as it was.
      const app = p.document.getElementById('app');
      expect(app.hasAttribute('inert')).toBe(false);
      expect(app.getAttribute('aria-live')).toBe('polite');
    });

    it("a page with no words on the guard's tag keeps the teacher's", () => {
      const p = page(STUDENT);
      p.loaded();
      expect(own(p).querySelector('.app-loading-title').textContent).toBe('FullVision Could Not Open');
    });
  });

  it('a page with no loading screen gets one of its own', () => {
    const p = page('<!doctype html><html><body><main></main></body></html>');
    p.loaded();
    const own = p.document.querySelector('[data-fv-loading]');
    expect(own.className).toBe('app-loading is-failed');
    expect(own.querySelector('.app-loading-title').textContent).toBe('FullVision Could Not Open');
  });

  /* login.html and health.html have no loading screen: their heads link shared/loading-screen.css, which styles the
     guard's, up front (scripts/modules/entry.mjs writes it), so a dropped connection still shows a styled screen. The
     guard fetches nothing when it fails. */
  it('adds no stylesheet when it fails: the page has it already', () => {
    const SIGN_IN = '<!doctype html><html><head></head><body><main class="auth-card"></main></body></html>';
    const p = page(SIGN_IN, { src: 'https://fullvision.ca/shared/entry-guard.js' });
    p.loaded();
    expect(p.document.querySelectorAll('link')).toHaveLength(0);
    expect(p.document.querySelector('[data-fv-loading]').parentNode).toBe(p.document.body);
  });
});

/* The early list (docs/plans/es-modules-plan.md, "Early files"): the guard starts it the moment it runs. */
describe('the early list', () => {
  it('starts the list its tag names, read against the page, once', () => {
    const p = page(PAGE, { early: '../teacher-mobile/entry-early.js' });
    expect(p.imports).toEqual(['https://fullvision.ca/teacher-mobile/entry-early.js']);
    p.loaded();
    expect(p.imports).toHaveLength(1);
  });

  it('starts nothing on a page with no list', () => {
    expect(page().imports).toEqual([]);
  });

  it('swallows a failed import (the entry reports it), and an address it cannot read stops nothing', async () => {
    const failing = page(PAGE, { early: 'entry-early.js', importer: () => Promise.reject(new Error('offline')) });
    await new Promise(r => setTimeout(r, 0));
    expect(failing.imports).toHaveLength(1);
    expect(failing.sent).toEqual([]);
    const bad = page(PAGE, { early: 'http://[' });
    expect(bad.imports).toEqual([]);
    bad.loaded();
    expect(bad.failed()).toBe(true);
  });
});

/* A page's loading screen the guard reuses (the phone's #m-loading): the page's own first frame on it, the page
   around it, and the keys. */
describe('a reused loading screen', () => {
  const AROUND =
    '<!doctype html><html><body><a id="skip" href="#main">Skip to Main Content</a>' +
    '<div id="shell"><nav id="bar"><button>Tab</button></nav>' +
    '<div id="m-loading" class="app-loading" role="status" data-fv-loading="teacher" data-fv-drawn>' +
    '<div class="app-loading-mark"><svg class="app-loading-logo"></svg></div></div></div>' +
    '<main id="main" aria-live="polite"></main></body></html>';
  // The files arrive after all, and the entry runs to its end.
  const recover = p => {
    p.arrive();
    p.document.documentElement.setAttribute('data-fv-entry-ran', '');
    p.loaded();
  };
  const hung = () => {
    const p = page(AROUND);
    p.wait(50_000);
    expect(p.failed()).toBe(true);
    return p;
  };

  it('takes data-fv-drawn off while its screen is up (an early loading-screen.js must not fill it), and puts it back', () => {
    const p = hung();
    expect(p.screen().hasAttribute('data-fv-drawn')).toBe(false);
    recover(p);
    expect(p.failed()).toBe(false);
    expect(p.screen().hasAttribute('data-fv-drawn')).toBe(true);
  });

  it('makes everything beside the screen and beside its ancestors inert, and wakes it after a hang', () => {
    const p = hung();
    const inert = id => p.document.getElementById(id).hasAttribute('inert');
    expect(['skip', 'bar', 'main'].map(inert)).toEqual([true, true, true]);
    expect(['shell', 'm-loading'].map(inert)).toEqual([false, false]);
    expect(p.document.getElementById('main').getAttribute('aria-live')).toBe('off');
    recover(p);
    expect(['skip', 'bar', 'main', 'shell'].map(inert)).toEqual([false, false, false, false]);
    expect(p.document.getElementById('main').getAttribute('aria-live')).toBe('polite');
  });

  it('stops keys on window in the capture phase while the screen is up, and lets them go after', () => {
    const p = hung();
    const keys = p.onWindow.filter(([type]) => type === 'keydown' || type === 'keyup');
    expect(keys).toEqual([
      ['keydown', true, 'add'],
      ['keyup', true, 'add'],
    ]);
    recover(p);
    expect(p.onWindow.filter(([type]) => type === 'keydown' || type === 'keyup').slice(2)).toEqual([
      ['keydown', true, 'remove'],
      ['keyup', true, 'remove'],
    ]);
  });

  /* The guard's key listener is on window in the capture phase, added when the screen shows: one an app file had
     added there first would run before it. Two add one, each only while a view of theirs is open (a drag of report
     words, the page view), which cannot be before the app has opened; none adds one as it loads. */
  it('no app file adds a key listener on window in the capture phase but the two that do it from an open view', () => {
    const own = /window\.addEventListener\(\s*['"]key(?:down|up|press)['"][^)]*,\s*(?:true|\{[^}]*capture:\s*true)/g;
    const files = ['shared', 'teacher', 'teacher-mobile', 's'].flatMap(dir =>
      readdirSync(new URL('../' + dir + '/', import.meta.url))
        .filter(f => /\.(js|ts)$/.test(f) && !f.endsWith('.d.ts'))
        .map(f => dir + '/' + f),
    );
    const found = files.flatMap(f => {
      const text = readFileSync(new URL('../' + f, import.meta.url), 'utf-8');
      return /^shared\/entry-guard\.(js|ts)$/.test(f)
        ? []
        : [...text.matchAll(own)].map(m => {
            const line = text.slice(text.lastIndexOf('\n', m.index) + 1, m.index);
            // Inside a function: the line is indented (a file's top level is not, nor its IIFE's first level).
            return `${f} ${line.length > 2 ? 'inside a function' : 'as it loads'}`;
          });
    });
    expect(files.length).toBeGreaterThan(500);
    expect(found.sort()).toEqual([
      'teacher/add-work-page-view.ts inside a function',
      'teacher/report-one-words.ts inside a function',
    ]);
  });
});
