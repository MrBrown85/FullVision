/**
 * shared/entry-guard.js: what the phone shows when its one entry module cannot run all its files
 * (docs/plans/es-modules-plan.md, "Slice 10, As It Runs"). Run in a page of its own, with its own window, timers
 * and Sentry stand-in. The `error` a failed download fires at the entry's tag is caught in the capture phase, which
 * linkedom does not have: e2e/entry-phone.spec.js covers that in Chromium and WebKit, and the rest here.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';

const SRC = readFileSync(new URL('../shared/entry-guard.js', import.meta.url), 'utf-8');
const PAGE =
  '<!doctype html><html><body>' +
  '<div id="m-loading" class="app-loading" role="status" data-fv-loading="teacher">' +
  '<div class="app-loading-mark"><svg class="app-loading-logo"></svg></div>' +
  '<div class="app-loading-title">FullVision</div><div class="app-loading-text"></div></div>' +
  '</body></html>';

function page(html = PAGE) {
  const { window, document } = parseHTML(html);
  const timers = [];
  const sent = [];
  const reloads = [];
  const ctx = {
    window,
    document,
    location: { reload: () => reloads.push(1) },
    performance: {
      getEntriesByType: () => [{ name: 'https://fullvision.ca/teacher-mobile/tab-bar.js', responseStatus: 404 }],
    },
    URL,
    setTimeout: (fn, ms) => timers.push({ fn, ms }) && timers.length,
    clearTimeout: id => id && (timers[id - 1].fn = null),
  };
  window.Sentry = { captureMessage: (m, level) => sent.push(level + ': ' + m) };
  runInNewContext(SRC, ctx);
  const loaded = () => document.dispatchEvent(new window.Event('DOMContentLoaded'));
  const tick = () => timers.forEach(t => t.fn && t.fn());
  return { document, sent, reloads, timers, loaded, tick, screen: () => document.getElementById('m-loading') };
}

describe('shared/entry-guard.js', () => {
  it('stays out of the way when the entry ran: nothing drawn, nothing sent, its timer stopped', () => {
    const p = page();
    p.document.documentElement.setAttribute('data-fv-entry-ran', '');
    p.loaded();
    p.tick();
    expect(p.screen().classList.contains('is-failed')).toBe(false);
    expect(p.screen().getAttribute('role')).toBe('status');
    expect(p.sent).toEqual([]);
    expect(p.timers.map(t => t.ms)).toEqual([120000]);
  });

  it('a file that stopped as it ran: Could Not Open with Try Again, one report naming what failed', () => {
    const p = page();
    p.loaded();
    const s = p.screen();
    expect(s.classList.contains('is-failed')).toBe(true);
    expect(s.getAttribute('role')).toBe('alert');
    expect(s.querySelector('.app-loading-logo')).not.toBeNull();
    expect(s.querySelector('.app-loading-title').textContent).toBe('FullVision Could Not Open');
    expect(s.querySelector('.app-loading-message').textContent).toBe('Check your internet connection, then try again.');
    expect(s.querySelector('.app-loading-text')).toBeNull();
    s.querySelector('.app-loading-retry').click();
    expect(p.reloads).toEqual([1]);
    p.tick();
    expect(p.sent).toEqual(['error: FullVision could not open: a file stopped as it ran (/teacher-mobile/tab-bar.js)']);
  });

  it('two minutes with the files not all in: the same screen; and the logo again if they come after all', () => {
    const p = page();
    p.tick();
    expect(p.screen().classList.contains('is-failed')).toBe(true);
    expect(p.sent).toEqual([
      'error: FullVision could not open: the files had not all arrived after 120 s (/teacher-mobile/tab-bar.js)',
    ]);
    p.document.documentElement.setAttribute('data-fv-entry-ran', '');
    p.loaded();
    const s = p.screen();
    expect(s.classList.contains('is-failed')).toBe(false);
    expect(s.getAttribute('role')).toBe('status');
    expect(s.querySelector('.app-loading-title').textContent).toBe('FullVision');
    expect(s.querySelector('.app-loading-text')).not.toBeNull();
    expect(s.querySelector('.app-loading-retry')).toBeNull();
    expect(p.sent).toHaveLength(1);
  });

  it('a page with no loading screen gets one of its own', () => {
    const p = page('<!doctype html><html><body><main></main></body></html>');
    p.loaded();
    const own = p.document.querySelector('[data-fv-loading]');
    expect(own.className).toBe('app-loading is-failed');
    expect(own.querySelector('.app-loading-title').textContent).toBe('FullVision Could Not Open');
  });
});
