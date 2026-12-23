/**
 * signOut() and the offline write queue — shared/supabase.ts.
 *
 * The queue (fv-sync-queue-v1 / fv-sync-dead-letter-v1) holds student names
 * and observation text, so a sign-out clears it. But clearing it throws
 * away changes that never reached the server, so a sign-out stops and
 * reports them first. A sign-out ends this device's session only, and
 * nothing signs a teacher out for being idle (teachers use their own
 * devices).
 */
import { appSource } from './helpers/app-source.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import * as appLevel from '../shared/app-level.ts';

// shared/supabase.ts imports these; run as text here, it reads them as globals.
Object.assign(globalThis, appLevel);

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function loadSupabase(queueStats) {
  globalThis.window = globalThis;
  globalThis.localStorage = {
    _store: {},
    getItem(k) {
      return this._store[k] ?? null;
    },
    setItem(k, v) {
      this._store[k] = String(v);
    },
    removeItem(k) {
      delete this._store[k];
    },
    clear() {
      this._store = {};
    },
    key(i) {
      return Object.keys(this._store)[i] ?? null;
    },
    get length() {
      return Object.keys(this._store).length;
    },
  };
  globalThis.sessionStorage = { clear() {} };
  globalThis.__docListeners = [];
  globalThis.document = {
    cookie: '',
    addEventListener(evt) {
      globalThis.__docListeners.push(evt);
    },
  };
  globalThis.addEventListener = () => {};
  // teacher/ui.ts (loaded by the test setup) closes the Undo toast; no toast here.
  globalThis.dismissUndoToast = () => {};
  try {
    globalThis.location = { pathname: '/teacher/app.html', hostname: 'fullvision.ca', href: '' };
  } catch {
    globalThis.location.pathname = '/teacher/app.html';
    globalThis.location.hostname = 'fullvision.ca';
    globalThis.location.href = '';
  }
  if (!globalThis.navigator) globalThis.navigator = { userAgent: 'test' };
  globalThis.__ENV = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_KEY: 'sbp_example_key' };
  globalThis.supabase = {
    createClient() {
      return {
        auth: {
          async signOut(opts) {
            globalThis.__signOutOpts = opts;
            return { error: null };
          },
          onAuthStateChange() {
            return { data: { subscription: { unsubscribe() {} } } };
          },
        },
      };
    },
  };
  runInThisContext(appSource(resolve(root, 'shared/supabase.ts')), { filename: 'shared/supabase.ts' });

  globalThis.v2Queue = {
    stats: () => queueStats,
    flush: async () => ({}),
  };
  localStorage.setItem('fv-sync-queue-v1', '{"entries":[{"id":"q1"}]}');
  localStorage.setItem('fv-sync-dead-letter-v1', '[]');
  localStorage.setItem('gb-students-c1', '[]');
  localStorage.setItem('sb-example-auth-token', '{}');
  localStorage.setItem('unrelated', 'kept');
}

describe('signOut and unsent offline changes', () => {
  beforeEach(() => {
    delete globalThis.window;
    delete globalThis._supabase;
    delete globalThis.v2Queue;
  });

  it('stops and reports unsent and failed changes instead of wiping them', async () => {
    loadSupabase({ queued: 2, deadLettered: 1 });
    const res = await window.signOut();
    expect(res).toEqual({ unsent: 3 });
    expect(localStorage.getItem('fv-sync-queue-v1')).not.toBeNull();
    expect(localStorage.getItem('gb-students-c1')).not.toBeNull();
    expect(window.location.href).toBe('');
  });

  it('clears the queue with the rest of the local data when forced', async () => {
    loadSupabase({ queued: 2, deadLettered: 1 });
    await window.signOut({ force: true });
    expect(localStorage.getItem('fv-sync-queue-v1')).toBeNull();
    expect(localStorage.getItem('fv-sync-dead-letter-v1')).toBeNull();
    expect(localStorage.getItem('gb-students-c1')).toBeNull();
    expect(localStorage.getItem('sb-example-auth-token')).toBeNull();
    expect(localStorage.getItem('unrelated')).toBe('kept');
    expect(window.location.href).toBe('/login.html');
  });

  it('stops for a mark typed while the server signs out, and wipes it only when forced', async () => {
    const stats = { queued: 0, deadLettered: 0 };
    loadSupabase(stats);
    window._supabase.auth.signOut = async () => {
      stats.queued = 1;
      return { error: null };
    };
    expect(await window.signOut()).toEqual({ unsent: 1 });
    expect(localStorage.getItem('fv-sync-queue-v1')).not.toBeNull();
    expect(localStorage.getItem('gb-students-c1')).not.toBeNull();
    expect(window.location.href).toBe('');
    await window.signOut({ force: true });
    expect(localStorage.getItem('fv-sync-queue-v1')).toBeNull();
    expect(window.location.href).toBe('/login.html');
  });

  it('clears the queue when nothing is waiting', async () => {
    loadSupabase({ queued: 0, deadLettered: 0 });
    await window.signOut();
    expect(localStorage.getItem('fv-sync-queue-v1')).toBeNull();
    expect(window.location.href).toBe('/login.html');
  });

  it("removes the outbox's notes (fv-oq-j:<id>, docs/plans/outbox-indexeddb-plan.md) with the rest", async () => {
    loadSupabase({ queued: 0, deadLettered: 0 });
    localStorage.setItem('fv-oq-j:abc', JSON.stringify({ id: 'abc', endpoint: 'upsert_score', payload: {} }));
    await window.signOut();
    expect(localStorage.getItem('fv-oq-j:abc')).toBeNull();
  });

  // The second review of outbox slice 2 (#2680), finding 3: a page that cannot read fv-outbox (IndexedDB did not
  // answer, the switch off with a tab on IndexedDB open, a page cached before the store) counted nothing there and
  // deleted the database without a word.
  it('warns, and deletes nothing, when the outbox may hold saves this page cannot read', async () => {
    loadSupabase({ queued: 0, deadLettered: 0, unread: true });
    const deleted = [];
    globalThis.indexedDB = { deleteDatabase: name => (deleted.push(name), {}) };
    try {
      expect(await window.signOut()).toEqual({ unsent: 1 });
      expect(deleted).toEqual([]);
      expect(localStorage.getItem('fv-sync-queue-v1')).not.toBeNull();
      expect(window.location.href).toBe('');
    } finally {
      delete globalThis.indexedDB;
    }
  });

  it('counts what it can read, and no more, beside saves it cannot read', async () => {
    loadSupabase({ queued: 2, deadLettered: 1, unread: true });
    expect(await window.signOut()).toEqual({ unsent: 3 });
  });

  // A full or stale device now keeps what is only here and the copies with device-only data
  // (shared/saved-copy-cleanup.ts, Dec 15 2026); signing out still takes every one (FOIPPA, shared computers).
  it('leaves no gb- key, including the ones a full or stale device keeps', async () => {
    loadSupabase({ queued: 0, deadLettered: 0 });
    const cid = '11111111-1111-4111-8111-111111111111';
    [
      'bulletins-pending',
      'bulletins-returned',
      'quiz-unsent',
      'quiz-pictures',
      'assign-cal-noschool',
      'mig-bak-statuses',
    ]
      .concat(['category-draft', 'grade-filters', 'term-ratings', 'courseconfig', 'withdrawn', 'bundle-meta'])
      .forEach(part => localStorage.setItem('gb-' + part + '-' + cid, '{}'));
    localStorage.setItem('gb_rowStatus_' + cid, '{}');
    await window.signOut();
    const left = Object.keys(localStorage._store).filter(key => key.startsWith('gb-') || key.startsWith('gb_'));
    expect(left).toEqual([]);
    expect(window.location.href).toBe('/login.html');
  });

  it('signs out this device only, so the phone and other computers stay signed in', async () => {
    loadSupabase({ queued: 0, deadLettered: 0 });
    await window.signOut();
    expect(globalThis.__signOutOpts).toEqual({ scope: 'local' });
  });

  it('deletes the printed report copies in IndexedDB before leaving', async () => {
    loadSupabase({ queued: 0, deadLettered: 0 });
    const queue = globalThis.PhotoQueue;
    delete globalThis.PhotoQueue;
    const deleted = [];
    globalThis.indexedDB = {
      deleteDatabase(name) {
        const req = {};
        setTimeout(() => {
          deleted.push(name);
          req.onsuccess && req.onsuccess();
        }, 0);
        return req;
      },
    };
    try {
      await window.signOut();
      // The outbox's database goes too, and the photo queue's, on a page without photo-queue.js.
      expect(deleted.filter(name => name !== 'fv-class-copies')).toEqual([
        'fv-outbox',
        'fv-report-issues',
        'fv-photo-queue',
      ]);
      // The saved class copies' database goes with them (docs/plans/class-copies-indexeddb-plan.md, slice A).
      expect(deleted).toContain('fv-class-copies');
      expect(window.location.href).toBe('/login.html');
    } finally {
      delete globalThis.indexedDB;
      if (queue) globalThis.PhotoQueue = queue;
    }
  });

  it('empties the photo queue through PhotoQueue.wipe before leaving', async () => {
    loadSupabase({ queued: 0, deadLettered: 0 });
    const order = [];
    globalThis.PhotoQueue = {
      async wipe() {
        order.push('wipe');
        return { ok: true, error: null };
      },
    };
    try {
      await window.signOut({ force: true });
      expect(order).toEqual(['wipe']);
      expect(window.location.href).toBe('/login.html');
    } finally {
      delete globalThis.PhotoQueue;
    }
  });

  it('counts Add Work photos still uploading as unsent, one per piece of work, and keeps them', async () => {
    loadSupabase({ queued: 0, deadLettered: 0 });
    const queue = globalThis.PhotoQueue;
    let wiped = false;
    let sent = 0;
    globalThis.PhotoQueue = {
      stats: () => ({ queued: 3, demo: false }),
      pages: () => [
        { id: 'p1', batch: 'b1' },
        { id: 'p2', batch: 'b1' },
        { id: 'p3', batch: 'b2' },
      ],
      send: async () => {
        sent++;
        return {};
      },
      wipe: async () => {
        wiped = true;
        return { ok: true };
      },
    };
    const onLine = Object.getOwnPropertyDescriptor(navigator, 'onLine');
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    try {
      const res = await window.signOut();
      expect(res).toEqual({ unsent: 2 });
      expect(sent).toBe(1); // tried once before asking
      expect(wiped).toBe(false);
      expect(window.location.href).toBe('');
      // Demo Mode's sample photos never count.
      globalThis.PhotoQueue.stats = () => ({ queued: 3, demo: true });
      await window.signOut();
      expect(wiped).toBe(true);
    } finally {
      if (onLine) Object.defineProperty(navigator, 'onLine', onLine);
      else delete navigator.onLine;
      globalThis.PhotoQueue = queue;
      if (!queue) delete globalThis.PhotoQueue;
    }
  });

  describe('a quiz picture waiting on its quiz’s save', () => {
    const online = Object.getOwnPropertyDescriptor(navigator, 'onLine');
    let order;
    let photos;
    let started;
    beforeEach(() => {
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
      order = [];
      photos = 1; // the picture, blocked in the photo queue until its start names its path
      started = false;
    });
    afterEach(() => {
      vi.useRealTimers();
      if (online) Object.defineProperty(navigator, 'onLine', online);
      else delete navigator.onLine;
      delete globalThis.PhotoQueue;
      delete globalThis.QuizPictures;
    });
    function photoQueue() {
      globalThis.PhotoQueue = {
        stats: () => ({ queued: photos, demo: false }),
        pages: () => (photos ? [{ id: 'p1', batch: 'b1' }] : []),
        send: async () => {
          order.push('send');
          if (started) photos = 0; // its start answered: it goes up
          return {};
        },
        wipe: async () => ({ ok: true }),
      };
    }

    it('waits for the save in the outbox, then the picture’s start, then sends it, and leaves', async () => {
      const stats = { queued: 1, deadLettered: 0 };
      loadSupabase(stats);
      globalThis.v2Queue.flush = () =>
        new Promise(go =>
          setTimeout(() => {
            order.push('save_quiz');
            stats.queued = 0;
            go({});
          }, 20),
        );
      photoQueue();
      globalThis.QuizPictures = {
        drain: async () => {
          order.push('drain');
          started = true;
          return 1;
        },
        unkept: () => 0,
      };
      const res = await window.signOut();
      expect(res).toBeUndefined();
      // The photo queue's first pass finds the picture blocked; its second goes once the picture has started.
      expect(order).toEqual(['send', 'save_quiz', 'drain', 'send']);
      expect(window.location.href).toBe('/login.html');
    });

    it('stops at the 8-second limit with the picture counted, and Sign Out Anyway still leaves', async () => {
      vi.useFakeTimers();
      loadSupabase({ queued: 0, deadLettered: 0 });
      photoQueue();
      globalThis.QuizPictures = { drain: () => new Promise(() => {}), unkept: () => 0 };
      const leaving = window.signOut();
      await vi.advanceTimersByTimeAsync(7999);
      let res = 'waiting';
      leaving.then(r => (res = r));
      await vi.advanceTimersByTimeAsync(0);
      expect(res).toBe('waiting');
      await vi.advanceTimersByTimeAsync(1);
      expect(await leaving).toEqual({ unsent: 1 });
      expect(window.location.href).toBe('');
      vi.useRealTimers();
      await window.signOut({ force: true });
      expect(window.location.href).toBe('/login.html');
    });

    it('counts a picture saved and not yet in the photo queue', async () => {
      loadSupabase({ queued: 0, deadLettered: 0 });
      photos = 0;
      photoQueue();
      globalThis.QuizPictures = { drain: async () => 0, unkept: () => 1 };
      expect(await window.signOut()).toEqual({ unsent: 1 });
      expect(order).toEqual([]);
    });
  });

  it('still leaves when the photo queue cannot be emptied', async () => {
    loadSupabase({ queued: 0, deadLettered: 0 });
    globalThis.PhotoQueue = { wipe: () => Promise.reject(new Error('blocked')) };
    try {
      await window.signOut();
      expect(window.location.href).toBe('/login.html');
    } finally {
      delete globalThis.PhotoQueue;
    }
  });

  describe('a delete still in its Undo window', () => {
    it('commits before the wipe, so nothing it saves stays on the device', async () => {
      loadSupabase({ queued: 0, deadLettered: 0 });
      let pending = true;
      globalThis.dismissUndoToast = () => {
        if (!pending) return;
        pending = false;
        localStorage.setItem('gb-scores-c1', '{"s1":[]}');
      };
      await window.signOut();
      // The Gradebook's pagehide listener closes the toast as the page goes.
      globalThis.dismissUndoToast();
      expect(localStorage.getItem('gb-scores-c1')).toBeNull();
      expect(window.location.href).toBe('/login.html');
    });

    it('counts as unsent when the delete has not reached the server', async () => {
      const stats = { queued: 0, deadLettered: 0 };
      loadSupabase(stats);
      globalThis.dismissUndoToast = () => {
        stats.queued = 1;
      };
      const res = await window.signOut();
      expect(res).toEqual({ unsent: 1 });
      expect(window.location.href).toBe('');
    });
  });

  describe('other open tabs', () => {
    const RealChannel = globalThis.BroadcastChannel;
    let channels;
    beforeEach(() => {
      channels = [];
      globalThis.BroadcastChannel = class {
        constructor(name) {
          this.name = name;
          this.onmessage = null;
          channels.push(this);
        }
        postMessage(data) {
          channels.filter(c => c !== this && c.name === this.name && c.onmessage).forEach(c => c.onmessage({ data }));
        }
        close() {}
      };
    });
    afterEach(() => {
      globalThis.BroadcastChannel = RealChannel;
    });

    it('tells the other tabs when this tab signs out', async () => {
      loadSupabase({ queued: 0, deadLettered: 0 });
      const heard = [];
      const otherTab = new BroadcastChannel('fv-auth');
      otherTab.onmessage = e => heard.push(e.data);
      await window.signOut();
      expect(heard).toEqual([{ type: 'signed-out' }]);
    });

    it('leaves for sign-in and clears what the page saves on its way out', () => {
      loadSupabase({ queued: 0, deadLettered: 0 });
      const pagehide = [];
      globalThis.addEventListener = (evt, fn) => evt === 'pagehide' && pagehide.push(fn);
      new BroadcastChannel('fv-auth').postMessage({ type: 'signed-out' });
      expect(localStorage.getItem('gb-students-c1')).toBeNull();
      expect(localStorage.getItem('fv-sync-queue-v1')).toBeNull();
      expect(localStorage.getItem('unrelated')).toBe('kept');
      expect(window.location.href).toBe('/login.html');
      // A delete still in its Undo window commits on pagehide and saves the class.
      localStorage.setItem('gb-scores-c1', '{"s1":[]}');
      localStorage.setItem('fv-sync-queue-v1', '{"entries":[{"id":"q2"}]}');
      pagehide.forEach(fn => fn());
      expect(localStorage.getItem('gb-scores-c1')).toBeNull();
      expect(localStorage.getItem('fv-sync-queue-v1')).toBeNull();
    });

    it('does nothing on the sign-in page', () => {
      loadSupabase({ queued: 0, deadLettered: 0 });
      window.location.pathname = '/login.html';
      new BroadcastChannel('fv-auth').postMessage({ type: 'signed-out' });
      expect(localStorage.getItem('gb-students-c1')).not.toBeNull();
      expect(window.location.href).toBe('');
    });
  });

  it('never signs a teacher out for being idle', () => {
    loadSupabase({ queued: 0, deadLettered: 0 });
    ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'].forEach(evt =>
      expect(globalThis.__docListeners).not.toContain(evt),
    );
  });
});
