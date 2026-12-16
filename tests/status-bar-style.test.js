/**
 * The Home Screen apps start below the clock (Colin, Dec 7 2026; docs/decisions/2026-12-07-status-bar-default.md).
 * With black-translucent the page runs under the clock and iOS 26 lays a blur over its top edge that no page
 * can turn off, so no page may ask for it.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const SKIP = new Set([
  'node_modules',
  'dist',
  'dist-old',
  '.git',
  'test-results',
  'playwright-report',
  'e2e',
  'tests',
  'docs',
]);

function pages(dir = ROOT, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name) || name.startsWith('.')) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) pages(path, out);
    else if (name.endsWith('.html')) out.push(path);
  }
  return out;
}

const tag = file =>
  (readFileSync(join(ROOT, file), 'utf8').match(
    /<meta\s+name="apple-mobile-web-app-status-bar-style"\s+content="([^"]*)"/,
  ) || [])[1];

describe('the status bar of the Home Screen apps', () => {
  it('the teacher phone app and the student page ask for the default bar', () => {
    expect(tag('teacher-mobile/index.html')).toBe('default');
    expect(tag('s/index.html')).toBe('default');
  });

  it('no page asks for black-translucent', () => {
    const bad = pages().filter(p => /status-bar-style"\s+content="black-translucent"/.test(readFileSync(p, 'utf8')));
    expect(bad).toEqual([]);
  });

  it('the phone app has no cover under the clock (it never stopped the blur)', () => {
    expect(readFileSync(join(ROOT, 'teacher-mobile/index.html'), 'utf8')).not.toContain('m-top-cover');
    expect(readFileSync(join(ROOT, 'teacher-mobile/styles.css'), 'utf8')).not.toContain('m-top-cover');
  });
});
