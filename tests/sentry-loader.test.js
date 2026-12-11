/**
 * Sentry's SDK comes from this site (vendor/sentry/README.md), not Sentry's
 * CDN, so the page's script-src names no other host. As Sentry's loader did
 * for FullVision's key, it is fetched only when there is something to send,
 * and what came before it is sent once it has started.
 */
import { appSource } from './helpers/app-source.js';
import { runSentryInit, sdkArrives } from './helpers/sentry-init-page.js';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SRC = appSource(new URL('../shared/sentry-init.js', import.meta.url));
const DSN = SRC.match(/SENTRY_DSN = '([^']+)'/)[1];
// Pinned here as well as in the README, so changing the bundle and the README together does not pass.
const BUNDLE_SHA256 = '48a38ab5d6cc0239316c863c70897e701b9db4930f8ce5fbe9cda8db5b9573b8';
const read = rel => readFileSync(new URL('../' + rel, import.meta.url));

describe('the Sentry SDK', () => {
  it('is fetched from this site, once, on the first thing to send and not before', () => {
    const run = runSentryInit(SRC);
    expect(run.added).toEqual([]);
    run.listeners.error({ error: new Error('x') });
    run.page.Sentry.captureMessage('y');
    expect(run.added.map(el => el.src)).toEqual(['/vendor/sentry/bundle.min.js']);
  });

  it("starts with the DSN, then sends what waited, in order, through the SDK's own handlers", () => {
    const run = runSentryInit(SRC);
    const err = { error: new Error('first') };
    const rejection = { reason: new Error('second') };
    run.page.Sentry.captureMessage('Outbox dropped x', 'warning');
    run.listeners.error(err);
    run.listeners.unhandledrejection(rejection);
    run.page.Sentry.captureException('third');
    const sent = [];
    run.page.onerror = e => sent.push(['onerror', e]);
    run.page.onunhandledrejection = e => sent.push(['onunhandledrejection', e]);
    sdkArrives(run, {
      init: o => sent.push(['init', o.dsn]),
      captureMessage: (...a) => sent.push(['captureMessage', ...a]),
      captureException: (...a) => sent.push(['captureException', ...a]),
    });
    expect(sent).toEqual([
      ['init', DSN],
      ['captureMessage', 'Outbox dropped x', 'warning'],
      ['onerror', err],
      ['onunhandledrejection', rejection],
      ['captureException', 'third'],
    ]);
    // The SDK's handlers take over; nothing is caught twice.
    expect(run.listeners).toEqual({});
  });

  it('is not set up on localhost', () => {
    const run = runSentryInit(SRC, { hostname: 'localhost' });
    expect(run.page.Sentry).toBeUndefined();
    expect(run.listeners).toEqual({});
  });

  it('is the copy vendor/sentry/README.md records', () => {
    const readme = read('vendor/sentry/README.md').toString('utf-8');
    const m = /SHA-256 of `bundle\.min\.js` as copied: `([0-9a-f]{64})`/.exec(readme);
    expect(m).not.toBeNull();
    const bundle = read('vendor/sentry/bundle.min.js');
    expect(createHash('sha256').update(bundle).digest('hex')).toBe(m[1]);
    expect(m[1]).toBe(BUNDLE_SHA256);
    const version = bundle.toString('utf-8').match(/^\/\*! @sentry\/browser (\d+\.\d+\.\d+) /)[1];
    expect(readme).toContain('**' + version + '**');
  });

  it('gives up quietly when the file is blocked: nothing waits, later calls do nothing', () => {
    const warns = [];
    const run = runSentryInit(SRC, { console: { warn: m => warns.push(m) } });
    run.page.Sentry.captureMessage('before');
    run.listeners.error({ error: new Error('x') });
    run.added[0].onerror();
    expect(run.listeners).toEqual({});
    expect(() => {
      run.page.Sentry.captureMessage('after');
      run.page.Sentry.captureException(new Error('after'));
    }).not.toThrow();
    expect(run.added.length).toBe(1);
    expect(warns.length).toBe(1);
    // Had it started late, nothing would be sent.
    const sent = [];
    Object.assign(run.page.Sentry, { init() {}, captureMessage: m => sent.push(m) });
    run.added[0].onload();
    expect(sent).toEqual([]);
  });

  it('keeps the first 20 while the file loads and drops the rest', () => {
    const run = runSentryInit(SRC);
    for (let i = 0; i < 50; i++) run.page.Sentry.captureMessage('m' + i);
    const sent = [];
    sdkArrives(run, { init() {}, captureMessage: m => sent.push(m) });
    expect(sent).toEqual(Array.from({ length: 20 }, (_, i) => 'm' + i));
  });

  it('skips a replay that throws and sends the rest', () => {
    const run = runSentryInit(SRC);
    for (const m of ['a', 'bad', 'c']) run.page.Sentry.captureMessage(m);
    const sent = [];
    sdkArrives(run, {
      init() {},
      captureMessage: m => {
        if (m === 'bad') throw new Error('boom');
        sent.push(m);
      },
    });
    expect(sent).toEqual(['a', 'c']);
  });
});
