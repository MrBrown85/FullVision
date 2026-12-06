import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/* White words on the app's blue fills are at least 4.5:1 (WCAG AA). Reads the
   token values out of the stylesheets so a lighter blue cannot slip back in. */

const root = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

const lin = c => {
  c /= 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const lum = hex => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};
const whiteOn = hex => 1.05 / (lum(hex) + 0.05);

/* The value of `--name: #hex` in the nth place it is declared. */
function tokens(css, name) {
  const re = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\b`, 'g');
  return [...css.matchAll(re)].map(m => m[1]);
}

describe('white on the primary blue fill', () => {
  // The house tokens, which the desktop, the teacher's phone and the student page all load.
  const tokenCss = read('shared/tokens.css');
  const styles = read('teacher/styles.css');

  /* The dark mode `:root` block, and the light one at the top of the file. */
  const darkAt = tokenCss.indexOf('@media (prefers-color-scheme: dark) {\n  :root:not(.fv-light) {');
  const darkEnd = tokenCss.indexOf('\n  }\n', darkAt);
  const dark = tokenCss.slice(darkAt, darkEnd);
  const light = tokenCss.slice(0, tokenCss.indexOf('\n}\n'));
  const one = (css, name) => {
    const found = tokens(css, name);
    expect(found.length, `${name} declared once here`).toBe(1);
    return found[0];
  };

  it('teacher app: --active-fill and the hover blue pass 4.5:1 under white, in light and in the dark block', () => {
    expect(darkAt).toBeGreaterThan(0);
    for (const name of ['--active-fill', '--btn-hover-blue']) {
      for (const [mode, css] of [
        ['light', light],
        ['dark', dark],
      ]) {
        const hex = one(css, name);
        expect(whiteOn(hex), `${mode} ${name} ${hex}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('the hover blue reads as a different state from the fill (at least 1.25:1 apart)', () => {
    for (const css of [light, dark]) {
      const [a, b] = [lum(one(css, '--active-fill')), lum(one(css, '--btn-hover-blue'))].sort((x, y) => y - x);
      expect((a + 0.05) / (b + 0.05)).toBeGreaterThanOrEqual(1.25);
    }
  });

  it('the dark fill is at least 3:1 against the dark surface, so a chosen pill stands out', () => {
    const fill = one(dark, '--active-fill');
    const surface = one(dark, '--surface');
    const [a, b] = [lum(fill), lum(surface)].sort((x, y) => y - x);
    expect((a + 0.05) / (b + 0.05)).toBeGreaterThanOrEqual(3.0);
  });

  it('the Dashboard Inbox puts no white on the bare --active blue', () => {
    // The Inbox's primary button is the app's .btn-primary (the fill token); any
    // rule of the tile's own that puts white text on a blue fill must use the
    // fill token too.
    const files = fs.readdirSync('teacher').filter(f => /^dash-inbox.*\.css$/.test(f));
    expect(files).toContain('dash-inbox.css');
    for (const f of files) {
      const css = read('teacher/' + f);
      const rules = css.match(/[^{}]+\{[^}]*\}/g) || [];
      for (const r of rules) {
        expect(r, f).not.toMatch(
          /background(-color)?:\s*var\(--active\)\s*;[^}]*color:\s*#fff|color:\s*#fff[^}]*background(-color)?:\s*var\(--active\)\s*;/,
        );
        if (/color:\s*#fff/.test(r) && /background(-color)?:\s*var\(--active/.test(r))
          expect(r, f).toMatch(/background(-color)?:\s*var\(--active-fill\)/);
      }
    }
  });

  it('the student page loads the same tokens and sets no blue of its own', () => {
    expect(read('s/index.html')).toMatch(/<link rel="stylesheet" href="\.\.\/shared\/tokens\.css" \/>/);
    for (const f of ['s/student.css', 's/page-view.css']) expect(tokens(read(f), '--active-fill'), f).toEqual([]);
  });

  it('the plain primary buttons use the fill token, not --active', () => {
    expect(styles).toMatch(/\.btn-primary\s*\{[^}]*background:\s*var\(--active-fill\)/);
    expect(read('login.css')).toMatch(/\.auth-submit\s*\{[^}]*background:\s*var\(--active-fill\)/);
    expect(read('s/student.css')).toMatch(/\.sp-btn-primary\s*\{[^}]*background:\s*var\(--active-fill\)/);
  });
});
