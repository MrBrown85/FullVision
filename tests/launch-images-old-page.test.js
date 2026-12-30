/** Tests of the old computer app (teacher/), from tests/launch-images.test.js. They go with it. */
import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { FRAME } from '../scripts/launch-images.mjs';

// Markup with Prettier's line breaks and indents taken out.
const flat = html => html.replace(/>\s+</g, '><').replace(/\s+/g, ' ').replace(/ \/>/g, '/>').trim();

it('the first frame is in the desktop, marked as drawn, so the loading screen still fills in its line', () => {
  const html = readFileSync(new URL('../teacher/app.html', import.meta.url), 'utf-8');
  expect(flat(html)).toContain(flat(FRAME));
  expect(html).toMatch(/data-fv-loading="teacher"\s+data-fv-drawn/);
});
