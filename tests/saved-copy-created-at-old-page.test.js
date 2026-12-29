/** Tests of the old computer app (teacher/), from tests/saved-copy-created-at.test.js. They go with it. */
import { expect, it } from 'vitest';
import { desktopFiles } from './helpers/entry-files.js';

it('the old computer app loads the same shared/data.ts', () => {
  expect(desktopFiles()).toContain('shared/data.ts');
});
