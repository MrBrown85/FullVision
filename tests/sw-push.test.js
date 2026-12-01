/**
 * The App Icon Count's push handlers (docs/plans/badge-push-plan.md, PR 1),
 * in the teacher's worker (sw.js) and the student page's (s/sw.js).
 *
 * The rule that matters most: every push shows a notification, inside
 * event.waitUntil, whatever it carries. iPhone ends a push subscription
 * after three pushes that show nothing, so a push with no count, a count it
 * cannot read, a count of 0 or an icon that refuses its number still shows
 * one. Each notification says FullVision and a number only ("4 to grade",
 * "3 new"), with the one tag, so the phone holds one at a time.
 *
 * Each worker is run whole, in a stand-in worker scope that records what it
 * was asked to show and to put on the icon.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = file => readFileSync(file, 'utf8');
const BLOCK = /\/\/ ── The App Icon Count: push[\s\S]*?\/\/ ── End of the App Icon Count ──/;

function worker(file, o = {}) {
  const listeners = {};
  const shown = [];
  const icon = [];
  const opened = [];
  const focused = [];
  const order = [];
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
  return { listeners, shown, icon, opened, focused, order, push, tap };
}

const one = (body, start) => ({
  title: 'FullVision',
  body,
  tag: 'fv-count',
  icon: '/assets/icons/icon-192.png',
  badge: '/assets/icons/icon-192.png',
  data: { url: start },
});

describe('the push handlers are the same in both workers', () => {
  it('sw.js and s/sw.js hold the same block; only the kind and the start differ', () => {
    const teacher = read('sw.js');
    const student = read('s/sw.js');
    expect(teacher.match(BLOCK)[0]).toBe(student.match(BLOCK)[0]);
    expect(teacher).toContain("const PUSH_KIND = 'teacher';");
    expect(teacher).toContain("const PUSH_START = '/launch.html';");
    expect(student).toContain("const PUSH_KIND = 'student';");
    expect(student).toContain("const PUSH_START = '/s/';");
  });

  it('shows the notification first, before anything that could fail', () => {
    const block = read('sw.js').match(BLOCK)[0];
    expect(block).toMatch(
      /async function showPush\(push\) \{\n {2}const shown = pushScope\.registration\.showNotification\(/,
    );
    expect(block).toMatch(/\n {2}await shown;\n\}/);
  });

  it('s/sw.js keeps no saved copies and answers no requests', () => {
    const student = worker('s/sw.js');
    expect(Object.keys(student.listeners).sort()).toEqual(['notificationclick', 'push']);
  });
});

for (const [file, kind, start] of [
  ['sw.js', 'teacher', '/launch.html'],
  ['s/sw.js', 'student', '/s/'],
]) {
  const said = n => (kind === 'student' ? n + ' new' : n + ' to grade');

  describe(file + ': every push shows one notification', () => {
    it('a count: the number in words, then on the icon', async () => {
      const w = worker(file);
      await w.push({ count: 4, kind });
      expect(w.shown).toEqual([one(said(4), start)]);
      expect(w.icon).toEqual([4]);
      expect(w.order).toEqual(['shown', 'icon', 'shown done']);
    });

    it("each push's kind says its words", async () => {
      const w = worker(file);
      await w.push({ count: 2, kind: 'teacher' });
      await w.push({ count: 3, kind: 'student' });
      expect(w.shown.map(s => s.body)).toEqual(['2 to grade', '3 new']);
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
      ['no count', { kind }],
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
        await w.push({ count: 5, kind });
        expect(w.shown).toEqual([one(said(5), start)]);
      }
    });

    it('carries nothing but the number: no name, class or title from the payload', async () => {
      const w = worker(file);
      await w.push({ count: 1, kind, title: 'Cell Lab', name: 'Cece', class: 'Science 8' });
      expect(JSON.stringify(w.shown)).not.toMatch(/Cell Lab|Cece|Science 8/);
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
