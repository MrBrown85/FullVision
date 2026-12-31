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
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
  try {
    globalThis.location = { pathname: '/dashboard', hostname: 'fullvision.ca', href: '' };
  } catch {
    globalThis.location.pathname = '/dashboard';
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
