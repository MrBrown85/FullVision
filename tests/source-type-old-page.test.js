/** Tests of the old computer app (teacher/), from tests/source-type.test.js. They go with it. */
import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { sourceTypeOf } from '../scripts/source-type.mjs';
import { pageGlobals, definedBy } from '../scripts/lint-globals.mjs';

const STRIP = 'teacher/dash-bulletins-strip.ts';

it('reads the desktop’s router and its pilot file as modules, and setup.js puts its export on the global table', async () => {
  for (const f of [STRIP, 'teacher/router.ts']) expect(sourceTypeOf(readFileSync(f, 'utf-8')), f).toBe('module');
  pageGlobals(process.cwd());
  expect(definedBy(STRIP)).toEqual(['DashBulletinsStrip']);
  expect(globalThis.DashBulletinsStrip).toBe((await loadModule(STRIP)).DashBulletinsStrip);
});
