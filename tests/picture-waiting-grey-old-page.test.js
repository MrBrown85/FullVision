/** Tests of the old computer app (teacher/), from tests/picture-waiting-grey.test.js. They go with it. */
import { appSource } from './helpers/app-source.js';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const wall = appSource(resolve(import.meta.dirname, '..', 'shared/work-wall.ts'));

it('the Work Wall draws a picture with no source until the file arrives', () => {
  expect(wall).toMatch(/<img class="ww-img" data-work-pic data-aid="/);
  expect(wall).not.toMatch(/data-work-pic[^>]*\bsrc=/);
});
