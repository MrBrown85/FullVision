/**
 * A save the server refused is not a sign-in that ended (shared/data-server-errors.ts). Guards the saves: one taken for
 * the other was sent twice, asked the teacher to sign in for nothing, and beside an open report or observation held back
 * every save after it. The answers below are PostgREST's and PostgreSQL's own (the first is run 52600189631's), and the
 * codes are those of docs.postgrest.org's error list and of our functions (PT401).
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolve } from 'node:path';
import { runInThisContext } from 'node:vm';

runInThisContext(appSource(resolve(import.meta.dirname, '../shared/offline-queue.ts')), {
  filename: 'shared/offline-queue.ts',
});
_outbox(); // the data layer's own sender, not the outbox's bare one
const outbox = window.v2Queue;

const CHECK = 'new row for relation "bulletin" violates check constraint "bulletin_body_check"';
const row = words => ({
  status: 400,
  error: { code: '23514', message: CHECK, details: `Failing row contains (e19523d5, ${words}).`, hint: null },
});
const REFUSED = {
  'an id with 401 in it': row('Refused once e3940a7a-ca9d-43f4-8401-3af7f185ce86'),
  'a time with 401 in it': row('2026-12-29 12:01:40.140133-08'),
  'a teacher’s own "unauthorized"': row('Two unauthorized absences this week'),
  'a teacher’s own "session expired"': row('The lab session time expired'),
  'an id with 401 in it, already there': {
    status: 409,
    error: {
      code: '23505',
      message: 'duplicate key value violates unique constraint "bulletin_pkey"',
      details: 'Key (id)=(e3940a7a-ca9d-43f4-8401-3af7f185ce86) already exists.',
    },
  },
  'an id with 401 in it, not an id at all': {
    status: 400,
    error: { code: '22P02', message: 'invalid input syntax for type uuid: "c401"', details: null },
  },
};
const ENDED = {
  'PostgREST: the token ran out': { status: 401, error: { code: 'PGRST303', message: 'JWT expired', details: null } },
  'PostgREST, before version 13': { status: 401, error: { code: 'PGRST301', message: 'JWT expired', details: null } },
  'PostgREST: no token taken': { status: 401, error: { code: 'PGRST302', message: 'Anonymous access is disabled' } },
  'our functions': { status: 401, error: { code: 'PT401', message: 'not authenticated', details: null } },
  'a visitor, whom no function answers': {
    status: 401,
    error: { code: '42501', message: 'permission denied for function update_student', details: null },
  },
  'the gateway, whose answer is not JSON': { status: 401, error: { message: 'Unauthorized' } },
  'only its words': { error: { message: 'Auth session missing!' } },
};

let sent;
let answers;
const push = (p_id, p_patch = {}) => outbox.push('update_student', { p_id, p_patch });

describe('a refused save and an ended sign-in', () => {
  const real = {};

  beforeEach(() => {
    for (const name of ['getSupabase', 'refreshSupabaseSession', 'showSessionExpiredToast'])
      real[name] = globalThis[name];
    real.prompt = window.UI.queueSessionExpiredRetry;
    localStorage.clear();
    outbox.clear();
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    sent = [];
    answers = {};
    globalThis.getSupabase = () => ({
      rpc: async (name, { p_id }) => {
        sent.push(p_id);
        return answers[p_id] ?? { data: 'ok', error: null, status: 200 };
      },
    });
    globalThis.refreshSupabaseSession = vi.fn(async () => ({ session: { access_token: 'new' } }));
    globalThis.showSessionExpiredToast = vi.fn();
    window.UI.queueSessionExpiredRetry = vi.fn();
  });

  afterEach(async () => {
    answers = {};
    clearLongFormAuthContext();
    await outbox.resume();
    outbox.clear();
    window.UI.queueSessionExpiredRetry = real.prompt;
    delete real.prompt;
    Object.assign(globalThis, real);
  });

  it.each(Object.keys(REFUSED))(
    'refused, with %s: sent once, nobody is asked to sign in, and the next save goes',
    async what => {
      setLongFormAuthContext({ kind: 'term-rating', getDraftText: () => 'Half a report' });
      answers.refused = REFUSED[what];
      const refused = push('refused');
      await outbox.flush();
      push('after');
      await outbox.flush();
      expect(sent).toEqual(['refused', 'after']);
      expect(outbox.stats()).toMatchObject({ queued: 0, deadLettered: 1, signedOut: false });
      expect((await refused).error.code).toBe(REFUSED[what].error.code);
      expect(globalThis.showSessionExpiredToast).not.toHaveBeenCalled();
      expect(window.UI.queueSessionExpiredRetry).not.toHaveBeenCalled();
    },
  );

  it('no internet, 401 being where the browser’s own report of it says the code was: nobody is asked to sign in', async () => {
    const details = 'TypeError: Failed to fetch\n    at https://fullvision.ca/bundle/shared-Dk1.js:1:14012';
    answers.unsent = { status: 0, error: { code: '', message: 'TypeError: Failed to fetch', details } };
    push('unsent');
    await vi.waitFor(() => expect(sent.length).toBe(1));
    await vi.waitFor(() => expect(outbox.stats()).toMatchObject({ queued: 1, signedOut: false }));
    expect(globalThis.refreshSupabaseSession).not.toHaveBeenCalled();
    expect(globalThis.showSessionExpiredToast).not.toHaveBeenCalled();
  });

  it.each(Object.keys(ENDED))(
    'ended, as said by %s: the save waits, and the teacher is asked to sign in',
    async what => {
      globalThis.refreshSupabaseSession = vi.fn(async () => {
        throw new Error('Auth session missing!');
      });
      answers.waits = ENDED[what];
      await _callRpcWithAuthGuard('update_student', { p_id: 'waits', p_patch: {} }, {});
      expect(globalThis.showSessionExpiredToast).toHaveBeenCalledTimes(1);

      setLongFormAuthContext({ kind: 'term-rating', getDraftText: () => 'Half a report' });
      push('waits');
      await outbox.flush();
      expect(window.UI.queueSessionExpiredRetry).toHaveBeenCalledTimes(1);
      expect(outbox.stats()).toMatchObject({ queued: 1, deadLettered: 0, signedOut: true });
    },
  );
});
