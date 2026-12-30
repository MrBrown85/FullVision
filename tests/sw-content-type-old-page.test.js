/** Tests of the old computer app (teacher/), from tests/sw-content-type.test.js. They go with it. */
import { expect, it } from 'vitest';
import { readFileSync } from 'fs';

const swSource = readFileSync(new URL('../sw.js', import.meta.url), 'utf-8');

it('the worker keeps only a page under the desktop’s addresses', () => {
  const self = { location: { origin: 'https://example.test' }, addEventListener() {} };
  const fits = new Function('self', swSource + '\nreturn typeFitsAddress;')(self);
  expect(fits('/gradebook?course=x', 'text/html')).toBe(true);
  expect(fits('/gradebook', 'text/plain')).toBe(false);
  expect(fits('/dashboard', null)).toBe(false);
  expect(fits('/dashboard', '')).toBe(false);
});
