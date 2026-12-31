/**
 * A copy of the app that is too old for the database (docs/plans/old-app-version-check-plan.md): the number it sends,
 * the refusal it hears (shared/app-level.ts), and when the page reloads (shared/app-old.ts). A save it refuses stays on the
 * device as any other that didn't go (tests/saves-not-going.test.js).
 */
import './setup.js';
import { appSource } from './helpers/app-source.js';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInThisContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LEVEL = Number(/FV_APP_LEVEL = (\d+);/.exec(readFileSync(resolve(root, 'shared/app-level.ts'), 'utf-8'))[1]);
const N = LEVEL + 1;
/* The three files as one page runs them, with what app-level.js and app-old.js keep to themselves handed out. */
const PAGE =
  '(function () {' +
  ['app-level', 'auto-update', 'app-old'].map(f => appSource(resolve(root, `shared/${f}.ts`))).join('\n') +
  '\nreturn { AppLevel, appFetch, countSend, reloadedForLevel, pressReload };})()';

/* What PostgREST answers when fv_app_too_old raises (migrations/2026121720_app_too_old.sql). */
const refusal = (needs = N) =>
  new Response(
    JSON.stringify({ code: 'PT503', message: 'updated (network)', details: String(needs), hint: 'fv_app_old' }),
    { status: 503 },
  );
const RPC = name => 'https://x.supabase.co/rest/v1/rpc/' + name;

let real, listeners, page, answers, fields, dialog;

const openPage = () => (page = runInThisContext(PAGE));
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
});

describe('the reload', () => {
  const refuse = async () => {
    answers = [() => refusal()];
    await page.appFetch(RPC('exchange'), { method: 'POST' });
    await settle();
  };

  it('a background tab reloads by itself', async () => {
    touch();
    document.visibilityState = 'hidden';
    await refuse();
    await vi.advanceTimersByTimeAsync(6000);
    expect(location.reload).toHaveBeenCalledTimes(1);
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
  ])('a background tab waits for %s', async (_what, busy) => {
    document.visibilityState = 'hidden';
    busy();
    await refuse();
    await vi.advanceTimersByTimeAsync(60000);
    expect(location.reload).not.toHaveBeenCalled();
  });

  it('a page with no card (sign-in, health) reloads itself once', async () => {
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
