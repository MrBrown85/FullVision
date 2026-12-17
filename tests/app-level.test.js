/**
 * A copy of the app that is too old for the database (docs/plans/old-app-version-check-plan.md): the number it sends,
 * the refusal it hears (shared/app-level.ts), the outbox that holds (shared/offline-queue.ts), and when the page
 * reloads (shared/app-old.ts). The card itself is e2e/app-old.spec.js's.
 */
import './setup.js';
import { appScript, appSource } from './helpers/app-source.js';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInThisContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LEVEL = Number(/FV_APP_LEVEL = (\d+);/.exec(readFileSync(resolve(root, 'shared/app-level.ts'), 'utf-8'))[1]);
const N = LEVEL + 1;
const QUEUE = appScript(resolve(root, 'shared/offline-queue.ts'));
/* The three files as one page runs them, with what app-level.js and app-old.js keep to themselves handed out. */
const PAGE =
  '(function () {' +
  ['app-level', 'auto-update', 'app-old'].map(f => appSource(resolve(root, `shared/${f}.js`))).join('\n') +
  '\nreturn { AppLevel, appFetch, appSending, appOldDotState, countSend, reloadedForLevel, cardWords, pressReload };})()';

/* What PostgREST answers when fv_app_too_old raises (migrations/2026121720_app_too_old.sql). */
const refusal = (needs = N) =>
  new Response(
    JSON.stringify({ code: 'PT503', message: 'updated (network)', details: String(needs), hint: 'fv_app_old' }),
    { status: 503 },
  );
const RPC = name => 'https://x.supabase.co/rest/v1/rpc/' + name;

let real, listeners, page, answers, fields, dialog;

function openPage() {
  runInThisContext(QUEUE);
  page = runInThisContext(PAGE);
  window.v2Queue.configure({
    // As the data layer sends: through the client's fetch, its error as supabase-js makes it.
    send: async (name, params) => {
      const res = await page.appFetch(RPC(name), { method: 'POST', body: JSON.stringify(params) });
      const body = await res.json();
      return res.ok ? { data: body, error: null } : { data: null, error: body, status: res.status };
    },
  });
}
const queued = () => JSON.parse(localStorage.getItem('fv-sync-queue-v1') || '{"entries":[]}').entries;
const settle = () => vi.advanceTimersByTimeAsync(50);
const touch = () => (window._autoUpdate.inputAt = Date.now());

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-16T17:00:00Z'));
  localStorage.clear();
  sessionStorage.clear();
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  real = {
    document: globalThis.document,
    location: globalThis.location,
    fetch: globalThis.fetch,
    add: globalThis.addEventListener,
    dispatch: globalThis.dispatchEvent,
  };
  listeners = {};
  globalThis.addEventListener = (type, fn) => (listeners[type] = listeners[type] || []).push(fn);
  globalThis.dispatchEvent = e => ((listeners[e.type] || []).forEach(fn => fn(e)), !e.defaultPrevented);
  fields = [];
  dialog = false;
  const body = { appendChild: vi.fn(el => (document.card = el)) };
  globalThis.document = {
    visibilityState: 'visible',
    activeElement: null,
    body,
    card: null,
    getElementById: () => null,
    addEventListener: (type, fn) => (listeners[type] = listeners[type] || []).push(fn),
    querySelector: () => (dialog ? {} : null),
    querySelectorAll: () => fields,
    createElement: () => ({ setAttribute() {}, addEventListener() {}, querySelector: () => null }),
  };
  globalThis.location = { reload: vi.fn(), hostname: 'fullvision.ca' };
  answers = [];
  globalThis.fetch = vi.fn(async () => (answers.length ? answers.shift()() : new Response('null')));
  openPage();
});
afterEach(() => {
  window.v2Queue.release();
  vi.clearAllTimers();
  vi.useRealTimers();
  Object.assign(globalThis, { document: real.document, location: real.location, fetch: real.fetch });
  globalThis.addEventListener = real.add;
  globalThis.dispatchEvent = real.dispatch;
});

describe('the number', () => {
  it('no migration asks for more than this app has', () => {
    const asks = readdirSync(resolve(root, 'migrations'))
      .filter(f => f.endsWith('.sql'))
      .flatMap(f => [
        ...readFileSync(resolve(root, 'migrations', f), 'utf-8').matchAll(/fv_(?:require_app|app_too_old)\((\d+)\)/g),
      ])
      .map(m => Number(m[1]));
    expect(Math.max(0, ...asks)).toBeLessThanOrEqual(LEVEL);
  });

  it('goes with every call the client makes, which go through appFetch', () => {
    const text = readFileSync(resolve(root, 'shared/supabase.ts'), 'utf-8');
    expect(text).toContain("'x-fv-app-level': String(FV_APP_LEVEL)");
    expect(text).toContain('fetch: appFetch,');
  });

  it('is kept with each save the outbox takes', () => {
    window.v2Queue.enqueue('upsert_goal', { p_enrollment_id: 'e1' }, { noFlush: true });
    expect(queued()[0].app).toBe(LEVEL);
  });
});

describe('the outbox, once a call is refused', () => {
  it('keeps every save as it was, in order, and sends nothing more', async () => {
    answers = [() => refusal()];
    touch();
    window.v2Queue.push('upsert_goal', { p_enrollment_id: 'e1', p_body: 'first' });
    await settle();
    window.v2Queue.push('upsert_goal', { p_enrollment_id: 'e1', p_body: 'second' });
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(queued().map(e => [e.payload.p_body, e.attempts, e.sent_at, e.next_at])).toEqual([
      ['first', 0, undefined, undefined],
      ['second', 0, undefined, undefined],
    ]);
    expect(window.v2Queue.stats()).toMatchObject({ queued: 2, deadLettered: 0, owner: false });
  });

  it('keeps a save whose own error hides the refusal: a check made first was refused', async () => {
    window.v2Queue.configure({
      send: async () => {
        await page.appFetch(RPC('get_class_bundle'), { method: 'POST' });
        return { data: null, error: { message: 'the list could not be read', code: 'XX000' } };
      },
    });
    answers = [() => refusal()];
    window.v2Queue.push('save_categories', { p_course_id: 'c1' });
    await settle();
    expect(queued().map(e => e.attempts)).toEqual([0]);
    expect(window.v2Queue.stats().deadLettered).toBe(0);
  });

  it('lets the next tab send only when its own sends have settled', async () => {
    let answer;
    answers = [() => refusal(), () => new Promise(r => (answer = r))];
    window.v2Queue.push('upsert_goal', { p_enrollment_id: 'e1' });
    window.v2Queue.push('upsert_goal', { p_enrollment_id: 'e2' });
    await settle();
    expect(window.v2Queue.stats().owner).toBe(true);
    answer(new Response('null'));
    await settle();
    expect(window.v2Queue.stats()).toMatchObject({ owner: false, queued: 1 }); // the second one landed
  });

  it('is sent by the page after the reload', async () => {
    answers = [() => refusal()];
    window.v2Queue.push('upsert_goal', { p_enrollment_id: 'e1', p_body: 'kept' });
    await settle();
    openPage();
    await vi.advanceTimersByTimeAsync(3000);
    expect(JSON.parse(fetch.mock.calls.at(-1)[1].body).p_body).toBe('kept');
    expect(queued()).toEqual([]);
  });

  it('treats any other 503, and a number this app already has, as it always did', async () => {
    for (const answer of [() => new Response('busy', { status: 503 }), () => refusal(LEVEL)]) {
      answers = [answer];
      await page.appFetch(RPC('upsert_goal'), { method: 'POST' });
    }
    expect(page.AppLevel.needs).toBe(0);
    answers = [() => refusal(LEVEL)];
    window.v2Queue.push('upsert_goal', { p_enrollment_id: 'e1' });
    await settle();
    expect(queued()[0]).toMatchObject({ attempts: 1, last_code: 'PT503' }); // waits and is tried again
    await vi.advanceTimersByTimeAsync(2000);
    expect(queued()).toEqual([]);
  });
});

describe('the reload', () => {
  const refuse = async () => {
    answers = [() => refusal()];
    window.v2Queue.push('upsert_goal', { p_enrollment_id: 'e1' });
    await settle();
  };

  it('a background tab reloads by itself with the save held, though its push never settled', async () => {
    touch();
    document.visibilityState = 'hidden';
    await refuse();
    await vi.advanceTimersByTimeAsync(6000);
    expect(location.reload).toHaveBeenCalledTimes(1);
    expect(queued()).toHaveLength(1);
  });

  it('does so once for each number: refused again after it, it stays', async () => {
    document.visibilityState = 'hidden';
    await refuse();
    await vi.advanceTimersByTimeAsync(6000);
    openPage();
    document.visibilityState = 'hidden';
    answers = [() => refusal()];
    await vi.advanceTimersByTimeAsync(60000);
    expect(page.AppLevel.needs).toBe(N);
    expect(location.reload).toHaveBeenCalledTimes(1);
    expect(page.reloadedForLevel()).toBe(true);
  });

  it('a tab in use gets the card and is never reloaded under the teacher', async () => {
    touch();
    await refuse();
    await vi.advanceTimersByTimeAsync(60000);
    expect(location.reload).not.toHaveBeenCalled();
    expect(document.card.id).toBe('app-old-card');
  });

  it.each([
    ['a direct save on its way', () => page.countSend(new Promise(() => {}))],
    ['typed text', () => fields.push({ tagName: 'INPUT', type: 'text', value: 'a', defaultValue: '' })],
    ['an open dialog', () => (dialog = true)],
    ['a full device', () => stat({ storageFull: true })],
    ['a failed save', () => stat({ deadLettered: 1 })],
    ['saves waiting on the sign-in check', () => stat({ signInHeld: true })],
  ])('a background tab waits for %s', async (_what, busy) => {
    document.visibilityState = 'hidden';
    busy();
    await refuse();
    await vi.advanceTimersByTimeAsync(60000);
    expect(location.reload).not.toHaveBeenCalled();
  });
  const stat = over => {
    const stats = window.v2Queue.stats;
    window.v2Queue.stats = () => ({ ...stats(), ...over });
  };

  it('a page with no outbox (sign-in, health) reloads itself once', async () => {
    listeners['fv:app-old'] = [];
    answers = [() => refusal(), () => refusal(N + 1)];
    await page.appFetch(RPC('bootstrap_teacher'), { method: 'POST' });
    expect(location.reload).toHaveBeenCalledTimes(1);
    page.AppLevel.needs = 0; // the fresh page, refused for the same number
    answers = [() => refusal()];
    await page.appFetch(RPC('bootstrap_teacher'), { method: 'POST' });
    expect(location.reload).toHaveBeenCalledTimes(1);
  });

  it('Reload waits for typed text once, then goes', async () => {
    touch();
    await refuse();
    fields.push({ tagName: 'TEXTAREA', value: 'half a', defaultValue: '' });
    page.pressReload();
    await settle();
    expect(location.reload).not.toHaveBeenCalled();
    page.pressReload();
    await settle();
    expect(location.reload).toHaveBeenCalledTimes(1);
  });
});

it('a read is not counted as a write; a save and a file are', async () => {
  const never = () => new Promise(() => {});
  answers = [never, never, never];
  page.appFetch(RPC('list_bulletins'), { method: 'POST' });
  page.appFetch('https://x.supabase.co/rest/v1/course', { method: 'GET' });
  expect(page.AppLevel.sending).toBe(0);
  page.appFetch('https://x.supabase.co/storage/v1/object/work/a.jpg', { method: 'POST' });
  expect(page.AppLevel.sending).toBe(1);
});

it('the card and the dot say changes are kept only when changes wait', () => {
  const s = { queued: 0, storageFull: false };
  expect(page.cardWords(s, false)).toBe('Reload to keep saving.');
  expect(page.cardWords({ ...s, queued: 2 }, false)).toContain('Changes waiting to save are kept on this device.');
  expect(page.cardWords({ queued: 2, storageFull: true }, false)).not.toContain('kept');
  expect(page.appOldDotState()).toBe(null);
  page.AppLevel.needs = N;
  expect(page.appOldDotState()).toMatchObject({ status: 'error', title: 'FullVision was updated — reload it' });
});
