/** Tests of the old computer app (teacher/), from tests/signout-offline-queue.test.js. They go with it. */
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
});
