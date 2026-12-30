/**
 * The desktop app's addresses (/dashboard, /gradebook?course=…).
 *
 * The list of pages lives in teacher/router.ts and is repeated wherever the
 * page must be served as app.html: netlify.toml, the service worker, the e2e
 * and local dev servers (npm run dev and dev:local share scripts/dev-local.mjs). A page missing from one of them 404s
 * on refresh there, or fails offline.
 * It goes with teacher/; a link's own shape is in tests/no-hash-links.test.js.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(resolve(root, file), 'utf-8');

function routerRoutes() {
  const block = read('teacher/router.ts').match(/var _routes(?:: [^=]+)? = \{([\s\S]*?)\};/);
  expect(block).not.toBeNull();
  return [...block[1].matchAll(/'(\/[^']*)':/g)].map(m => m[1]).sort();
}

function listIn(file, name) {
  const match = read(file).match(new RegExp('const ' + name + ' = (\\[[\\s\\S]*?\\]);'));
  expect(match).not.toBeNull();
  return new Function('return ' + match[1])().sort();
}

describe('app routes are served everywhere the router knows them', () => {
  const routes = routerRoutes();

  it('the router has the pages', () => {
    expect(routes).toContain('/dashboard');
    expect(routes.length).toBeGreaterThan(5);
  });

  it('netlify.toml serves each page as app.html, with no-cache', () => {
    const toml = read('netlify.toml');
    const rewrites = [
      ...toml.matchAll(/\[\[redirects\]\]\s+from = "([^"]+)"\s+to = "\/teacher\/app\.html"\s+status = 200/g),
    ].map(m => m[1]);
    expect(rewrites.sort()).toEqual(routes);
    const noCache = [
      ...toml.matchAll(/\[\[headers\]\]\s+for = "([^"]+)"\s+\[headers\.values\]\s+Cache-Control = "no-cache"/g),
    ]
      .map(m => m[1])
      .filter(p => !p.includes('*'));
    expect(noCache.sort()).toEqual(routes);
  });

  it('the service worker, e2e server and local server know each page', () => {
    expect(listIn('sw.js', 'APP_ROUTES')).toEqual(routes);
    expect(listIn('scripts/e2e-server.mjs', 'APP_ROUTES')).toEqual(routes);
    expect(listIn('scripts/dev-local.mjs', 'APP_ROUTES')).toEqual(routes);
  });
});

describe('app links are plain paths', () => {
  it('no "#/" route links in teacher/ scripts', () => {
    const offenders = readdirSync(resolve(root, 'teacher'))
      .filter(file => file.endsWith('.js') && file !== 'router.js')
      .filter(file => /['"`]#\/|location\.hash\s*=(?!=)/.test(read('teacher/' + file)));
    expect(offenders).toEqual([]);
  });
});
