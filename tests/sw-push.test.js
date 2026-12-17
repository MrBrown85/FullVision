/**
 * The App Icon Count's push handlers (docs/plans/badge-push-plan.md, PR 1)
 * in sw.js. Push is for teachers only (Colin, Nov 30): the student page has
 * no worker.
 *
 * The rule that matters most: every push shows a notification, inside
 * event.waitUntil, whatever it carries. iPhone ends a push subscription
 * after three pushes that show nothing, so a push with no count, a count it
 * cannot read, a count of 0 or an icon that refuses its number still shows
 * one. Each notification says FullVision and a number only ("4 to grade"),
 * with the one tag, so the phone holds one at a time.
 *
 * The worker is run whole, in a stand-in worker scope that records what it
 * was asked to show and to put on the icon.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { entryWithLine, studentPageFiles } from './helpers/student-page-context.js';

const read = file => readFileSync(file, 'utf8');
const BLOCK = /\/\/ ── The App Icon Count: push[\s\S]*?\/\/ ── End of the App Icon Count ──/;
const FILE = 'sw.js';
const START = '/launch.html';

function worker(file, o = {}) {
  const listeners = {};
  const shown = [];
  const icon = [];
  const opened = [];
  const focused = [];
  const order = [];
  const subscribed = [];
  const nav = {};
  if (o.badge !== false) {
    nav.setAppBadge = n => {
      order.push('icon');
      icon.push(n);
      if (o.iconThrows) throw new Error('no badge');
      if (o.iconRefuses) return Promise.reject(new Error('no badge'));
      return Promise.resolve();
    };
    nav.clearAppBadge = () => {
      order.push('icon');
      icon.push('clear');
      return Promise.resolve();
    };
  }
  const self = {
    location: { origin: 'https://fullvision.ca' },
    addEventListener: (name, fn) => (listeners[name] = fn),
    skipWaiting: () => {},
    navigator: nav,
    registration: {
      showNotification: (title, options) => {
        order.push('shown');
        shown.push({ title, ...options });
        // The phone takes a moment to show it: waitUntil must wait for it.
        return new Promise(resolve => setTimeout(() => (order.push('shown done'), resolve()), 5));
      },
      pushManager: {
        subscribe: options => {
          subscribed.push(options);
          if (o.subscribeFails) return Promise.reject(new Error('no'));
          return Promise.resolve({ endpoint: 'https://fcm.googleapis.com/fcm/send/new' });
        },
      },
    },
    clients: {
      claim: () => {},
      matchAll: async () => (o.windows || []).map(url => ({ url, focus: async () => (focused.push(url), 'focused') })),
      openWindow: async url => (opened.push(url), 'opened'),
    },
  };
  vm.runInContext(read(file), vm.createContext({ self, console, URL, Response, Request, caches: {}, fetch() {} }), {
    filename: file,
  });
  // A push as the browser hands it over: `data` is null with no payload.
  async function push(data) {
    let waited = null;
    const payload =
      data === undefined
        ? null
        : {
            json: () => (typeof data === 'string' ? JSON.parse(data) : data),
          };
    listeners.push({ data: payload, waitUntil: p => (waited = p) });
    // A promise from the worker's own realm: a thenable.
    expect(typeof (waited && waited.then), 'the push is handled inside event.waitUntil').toBe('function');
    await waited;
  }
  async function tap() {
    let waited = null;
    let closed = false;
    listeners.notificationclick({ notification: { close: () => (closed = true) }, waitUntil: p => (waited = p) });
    await waited;
    return closed;
  }
  async function changed(oldSubscription) {
    let waited = null;
    listeners.pushsubscriptionchange({ oldSubscription, waitUntil: p => (waited = p) });
    await waited;
  }
  return { listeners, shown, icon, opened, focused, order, subscribed, push, tap, changed };
}

const one = (body, start) => ({
  title: 'FullVision',
  body,
  tag: 'fv-count',
  icon: '/assets/icons/icon-192.png',
  badge: '/assets/icons/icon-192.png',
  data: { url: start },
});

describe('the push handler', () => {
  it('shows the notification first, before anything that could fail', () => {
    const block = read(FILE).match(BLOCK)[0];
    expect(block).toMatch(
      /async function showPush\(count\) \{\n {2}const shown = pushScope\.registration\.showNotification\(/,
    );
    expect(block).toMatch(/\n {2}await shown;\n\}/);
  });

  /* The files the student page runs (its tags and what s/entry.js imports) that register a worker or load the
     updater. shared/app-badge.ts reads navigator.serviceWorker for a teacher's push; it registers nothing. */
  const registering = rd =>
    studentPageFiles(rd).filter(f => /(^|\/)auto-update\.(js|ts)$/.test(f) || /serviceWorker\.register/.test(rd(f)));

  it('the student page has no worker of its own, by a tag or by an import from its entry', () => {
    expect(existsSync('s/sw.js')).toBe(false);
    expect(read('s/index.html')).not.toMatch(/serviceWorker/);
    expect(registering(read)).toEqual([]);
    expect(registering(entryWithLine("import '../shared/auto-update.ts';", read))).toEqual(['shared/auto-update.ts']);
  });
});

{
  const file = FILE;
  const start = START;
  const said = n => n + ' to grade';

  describe(file + ': every push shows one notification', () => {
    it('a count: the number in words, then on the icon', async () => {
      const w = worker(file);
      await w.push({ count: 4 });
      expect(w.shown).toEqual([one(said(4), start)]);
      expect(w.icon).toEqual([4]);
      expect(w.order).toEqual(['shown', 'icon', 'shown done']);
    });

    it('each push replaces the last: the same tag', async () => {
      const w = worker(file);
      await w.push({ count: 2 });
      await w.push({ count: 3 });
      expect(w.shown.map(s => s.body)).toEqual(['2 to grade', '3 to grade']);
      expect(w.shown.every(s => s.tag === 'fv-count')).toBe(true);
    });

    it('0 still shows, and clears the icon', async () => {
      const w = worker(file);
      await w.push({ count: 0 });
      expect(w.shown).toEqual([one(said(0), start)]);
      expect(w.icon).toEqual(['clear']);
    });

    for (const [what, data] of [
      ['no payload', undefined],
      ['a payload that is not JSON', 'not json {'],
      ['no count', {}],
      ['a negative count', { count: -1 }],
      ['a count that is not a whole number', { count: 2.5 }],
      ['a count that is words', { count: 'four' }],
      ['null', 'null'],
    ]) {
      it(what + ': shows FullVision, and leaves the icon alone', async () => {
        const w = worker(file);
        await w.push(data);
        expect(w.shown).toEqual([one('', start)]);
        expect(w.icon).toEqual([]);
      });
    }

    it('an icon that refuses its number, or throws, or is missing: still shows', async () => {
      for (const o of [{ iconRefuses: true }, { iconThrows: true }, { badge: false }]) {
        const w = worker(file, o);
        await w.push({ count: 5 });
        expect(w.shown).toEqual([one(said(5), start)]);
      }
    });

    it('carries nothing but the number: no name, class or title from the payload', async () => {
      const w = worker(file);
      await w.push({ count: 1, title: 'Cell Lab', name: 'Cece', class: 'Science 8' });
      expect(JSON.stringify(w.shown)).not.toMatch(/Cell Lab|Cece|Science 8/);
    });
  });

  describe(file + ': what badge-push sends', () => {
    it('reads {count, kind: teacher}, the payload supabase/functions/badge-push sends', async () => {
      const w = worker(file);
      await w.push({ count: 7, kind: 'teacher' });
      expect(w.shown).toEqual([one(said(7), start)]);
      expect(w.icon).toEqual([7]);
    });
  });

  describe(file + ': the browser replaces the subscription', () => {
    it("subscribes again with the old one's server key; the app tells the server when it opens", async () => {
      const key = new Uint8Array([4, 1, 2]).buffer;
      const w = worker(file);
      await w.changed({ options: { applicationServerKey: key } });
      expect(w.subscribed).toEqual([{ userVisibleOnly: true, applicationServerKey: key }]);
    });

    it('with no old key, or a subscribe that fails, it ends quietly', async () => {
      const w = worker(file, { subscribeFails: true });
      await w.changed(null);
      expect(w.subscribed).toEqual([]);
      await w.changed({ options: { applicationServerKey: new Uint8Array([4]).buffer } });
      expect(w.subscribed).toHaveLength(1);
    });
  });

  describe(file + ': a tap on the notification', () => {
    it('brings an open window forward', async () => {
      const w = worker(file, { windows: ['https://fullvision.ca' + start] });
      expect(await w.tap()).toBe(true);
      expect(w.focused).toEqual(['https://fullvision.ca' + start]);
      expect(w.opened).toEqual([]);
    });

    it('opens the app at its start when none is open', async () => {
      const w = worker(file);
      expect(await w.tap()).toBe(true);
      expect(w.opened).toEqual([start]);
    });
  });
}
