/** Tests of the old computer app (teacher/), from tests/edge-function-paths.test.js. They go with it. */
import { expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { edgeDeclarations, edgeFunctionRuns } from '../scripts/edge-function-paths.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf-8');

it('the edge function runs on every address of the desktop page', () => {
  const block = read('teacher/router.ts').match(/var _routes(?:: [^=]+)? = \{([\s\S]*?)\};/);
  const routes = [...block[1].matchAll(/'(\/[^']*)':/g)].map(m => m[1]);
  expect(routes).toEqual(expect.arrayContaining(['/dashboard', '/reports']));
  const decls = edgeDeclarations(read('netlify.toml'));
  const pages = ['/teacher/app.html', ...routes.flatMap(route => [route, route + '/'])];
  expect(pages.filter(path => !edgeFunctionRuns(decls, 'inject-env', path))).toEqual([]);
});
