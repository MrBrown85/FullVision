/**
 * A save the server answers with the bare words "Auth session missing!" (no 401, no code) waits for the sign-in. Guards
 * scores, observations and bulletins: each was set aside as failed, signing in again did not send it, and a later page
 * load dropped it: a new observation unsent, a score if the teacher was still signed out (shared/offline-queue.ts). What is sent is
 * read at the server, and what is kept is read from this device's storage, across page loads.
 */
import { appScript } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolve } from 'node:path';
import { runInThisContext } from 'node:vm';

const OUTBOX = appScript(resolve(import.meta.dirname, '../shared/offline-queue.ts'));
const TEACHER = '11111111-1111-4111-8111-111111111111';
const COURSE = '22222222-2222-4222-8222-222222222222';
const SAVES = {
  'a score': [
    'upsert_score',
    {
      p_enrollment_id: '33333333-3333-4333-8333-333333333333',
      p_assessment_id: '44444444-4444-4444-8444-444444444444',
      p_value: 3,
    },
  ],
  'a new observation': ['create_observation', { p_course_id: COURSE, p_body: 'Asked a sharp question today' }],
  'a new bulletin': ['post_bulletin', { p_course_id: COURSE, p_bulletin: { body: 'Bring a pencil on Friday' } }],
};
const names = ['getSupabase', 'refreshSupabaseSession', 'showSessionExpiredToast'];

let isSignedIn;
let landed;
let page;
const real = {};

/* Opens the page (again): a fresh outbox over the same storage, sending as the data layer has it send. */
async function open() {
  page?.release();
  runInThisContext(OUTBOX, { filename: 'shared/offline-queue.ts' });
  page = window.v2Queue;
  page.configure({ send: (name, params, options) => _callRpcWithAuthGuard(name, params, options) });
  await page.ready();
  await page.flush();
}
/* The teacher signs in: shared/supabase.ts calls resume() then. */
async function signIn() {
  isSignedIn = true;
  await page.resume();
}

describe('a save answered "Auth session missing!"', () => {
  beforeEach(() => {
    for (const name of [...names, 'v2Queue']) real[name] = globalThis[name];
    localStorage.clear();
    localStorage.setItem('sb-example-auth-token', JSON.stringify({ user: { id: TEACHER } }));
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    isSignedIn = false;
    landed = [];
    globalThis.getSupabase = () => ({
      rpc: async (name, params) => {
        if (!isSignedIn) return { data: null, error: { message: 'Auth session missing!' } };
        landed.push([name, params]);
        return { data: null, error: null, status: 200 };
      },
    });
    globalThis.refreshSupabaseSession = async () => {
      throw new Error('Auth session missing!');
    };
    globalThis.showSessionExpiredToast = vi.fn();
  });

  afterEach(() => {
    page.clear();
    page.release();
    page = null;
    Object.assign(globalThis, real);
  });

  describe.each(Object.keys(SAVES))('%s', what => {
    const [name, params] = SAVES[what];
    const itself = [[name, expect.objectContaining(params)]];

    it('goes once the teacher signs in again', async () => {
      await open();
      page.enqueue(name, params);
      await page.flush();
      await signIn();
      expect(landed).toEqual(itself);
      expect(page.stats()).toMatchObject({ queued: 0, deadLettered: 0 });
    });

    it('is still here after two page loads signed out, and goes after signing in', async () => {
      await open();
      page.enqueue(name, params);
      await page.flush();
      await open();
      await open();
      await signIn();
      expect(landed).toEqual(itself);
      expect(page.stats()).toMatchObject({ queued: 0, deadLettered: 0 });
    });
  });
});
