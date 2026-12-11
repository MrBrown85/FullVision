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
    const version = bundle.toString('utf-8').match(/^\/\*! @sentry\/browser (\d+\.\d+\.\d+) /)[1];
    expect(readme).toContain('**' + version + '**');
  });
});
