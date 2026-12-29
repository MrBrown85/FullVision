/** Tests of the old computer app (teacher/), from tests/html-template-guard.test.js. They go with it. */
import { expect, it } from 'vitest';
import { readBaseline } from '../scripts/html-template-guard.mjs';

it('the pilot, the Groups Asking dialog, has moved over', () => {
  expect(readBaseline()).not.toContain('teacher/team-asking.ts');
});
