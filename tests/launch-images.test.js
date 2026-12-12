// The Home Screen launch images and the loading screen's first frame drawn in the pages
// (scripts/launch-images.mjs; Colin, Dec 6 2026: the white screen before the logo).
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { FRAME, PAGES, pictures, withTags } from '../scripts/launch-images.mjs';
import { pageAssets } from '../scripts/sw-precache.mjs';
import { appSource } from './helpers/app-source.js';

const ROOT = join(__dirname, '..');
const read = p => readFileSync(join(ROOT, p), 'utf-8');
// Markup with Prettier's line breaks and indents taken out.
const flat = html => html.replace(/>\s+</g, '><').replace(/\s+/g, ' ').replace(/ \/>/g, '/>').trim();

describe('the launch images', () => {
  it('each page names every picture it should, exactly as the script writes them', () => {
    for (const entry of PAGES) {
      const html = read(entry.page);
      expect(flat(withTags(html, entry)), entry.page).toBe(flat(html));
      const named = [...html.matchAll(/rel="apple-touch-startup-image"[^>]*href="([^"]+)"/g)].map(m => m[1]);
      const want = pictures().filter(p => entry.kinds.includes(p.kind) && entry.schemes.includes(p.scheme));
      expect(named, entry.page).toHaveLength(want.length);
    }
  });

  it('every picture named is in assets/launch', () => {
    for (const entry of PAGES)
      for (const m of read(entry.page).matchAll(/rel="apple-touch-startup-image"[^>]*href="([^"]+)"/g))
        expect(existsSync(join(ROOT, m[1])), m[1]).toBe(true);
  });

  it('the student page has light pictures only (it stays light in dark mode)', () => {
    expect(read('s/index.html')).not.toContain('prefers-color-scheme: dark');
  });

  it('the service worker does not save them: iOS reads them when the icon is added', () => {
    const assets = pageAssets(read('teacher-mobile/index.html'), 'teacher-mobile/index.html');
    expect(assets.some(a => a.startsWith('/assets/launch/'))).toBe(false);
    expect(assets).toContain('/assets/icons/apple-touch-icon.png');
  });
});

describe('the first frame, drawn before any script runs', () => {
  const frame = flat(FRAME);

  it('is in the launch page, the phone app, the desktop and the student page', () => {
    for (const page of ['launch.html', 'teacher-mobile/index.html', 'teacher/app.html', 's/index.html'])
      expect(flat(read(page)), page).toContain(frame);
  });

  it('is what the loading screen draws, less its line', () => {
    globalThis.window = globalThis.window || globalThis;
    const src = appSource(join(ROOT, 'shared/loading-screen.js'));
    // The screen's markup with its one line emptied.
    const html = new Function('window', 'document', src + '; return window.FVLoading.html("teacher", "x");')(
      {},
      undefined,
    );
    const inner = html.replace(/^<div[^>]*>/, '').replace(/<\/div>$/, '');
    expect(flat(inner.replace(/(<div class="app-loading-text" aria-hidden="true">)[^<]*/, '$1'))).toBe(frame);
  });

  it('the phone app and the desktop mark theirs as drawn, so the loading screen still fills in its line', () => {
    for (const page of ['teacher-mobile/index.html', 'teacher/app.html'])
      expect(read(page), page).toMatch(/data-fv-loading="teacher"\s+data-fv-drawn/);
  });
});
