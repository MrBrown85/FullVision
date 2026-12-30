/** Tests of the old computer app (teacher/), from tests/primary-fill-contrast.test.js. They go with it. */
import { it, expect } from 'vitest';
import fs from 'node:fs';

const read = f => fs.readFileSync(f, 'utf8');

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
