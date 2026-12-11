/**
 * A work picture still on its way (shared/work-thumbs.js sets its source
 * once the file arrives) is a plain page in a page's shape, not the
 * browser's broken-picture mark with its alt text (Colin, Nov 16), and not
 * the grey of "No work sent" (Colin, Dec 10). One rule in
 * teacher/styles.css, which the desktop and phone apps both load.
 * e2e/work-waiting-page.spec.js checks it on screen.
 */
import { appSource } from './helpers/app-source.js';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '..');
const css = readFileSync(resolve(root, 'teacher/styles.css'), 'utf-8');
const thumbs = appSource(resolve(root, 'shared/work-thumbs.js'));
const wall = appSource(resolve(root, 'shared/work-wall.js'));

describe('a work picture still on its way', () => {
  const at = css.indexOf('img[data-work-pic]:not([src]) {');
  const rule = css.slice(at, css.indexOf('}', at));

  it('draws as a plain page with no broken mark or alt text', () => {
    expect(at).toBeGreaterThan(0);
    expect(rule).toContain("content: url('data:image/gif;base64,");
    expect(rule).toContain('aspect-ratio: 3 / 4;');
    expect(rule).toContain('background: var(--surface);');
    expect(rule).toContain('box-shadow: inset 0 0 0 1px var(--divider-medium);');
    expect(rule).toContain('color: transparent;');
    expect(rule).toContain('font-size: 0;');
  });

  it('matches how the pictures are drawn: no source until the file arrives', () => {
    expect(wall).toMatch(/<img class="ww-img" data-work-pic data-aid="/);
    expect(wall).not.toMatch(/data-work-pic[^>]*\bsrc=/);
    expect(thumbs).toContain("img.setAttribute('src', slot.pic.page.url);");
  });
});
