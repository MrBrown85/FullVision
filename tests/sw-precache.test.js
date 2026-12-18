/**
 * Service worker precache list — sw.js.
 *
 * The offline app can only start from files the service worker cached at
 * install. sw.js names only what the app asks for by address; the build adds
 * every file the pages load by a tag and every file Vite's manifest says they
 * reach (scripts/sw-precache.mjs), which tests/vite-build.test.js checks on a
 * real build. These tests fail when a page or the app's code names an address
 * the list doesn't cover, the list names a file that doesn't exist, or sw.js
 * repeats a page's file.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { resolve, dirname, posix } from 'path';
import { fileURLToPath } from 'url';
import { fullUrls, sourceUrls, pageAssets as pageFiles, PAGES } from '../scripts/sw-precache.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const swSource = readFileSync(resolve(root, 'sw.js'), 'utf-8');

// sw.js's own entries and every file the pages load by a tag. The bundle's files, which only a build has, are left out:
// a manifest that gives each page itself.
function precacheUrls() {
  const manifest = Object.fromEntries(PAGES.map(page => [page, { file: page }]));
  return fullUrls(swSource, page => readFileSync(resolve(root, page), 'utf-8'), manifest);
}

// Local files a page loads through src= or href=, as absolute URL paths.
function pageAssets(page) {
  const html = readFileSync(resolve(root, page), 'utf-8');
  const dir = posix.dirname('/' + page);
  const refs = [];
  const re = /<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    // The Home Screen launch images are iOS's, read when the icon is added: never saved.
    if (/\brel="apple-touch-startup-image"/.test(m[0])) continue;
    const ref = m[1];
    if (/^(https?:)?\/\//.test(ref) || ref.startsWith('#') || ref.startsWith('data:')) continue;
    refs.push(ref.startsWith('/') ? ref : posix.normalize(posix.join(dir, ref)));
  }
  return refs;
}

describe('service worker precache list', () => {
  const urls = precacheUrls();

  for (const page of ['login.html', 'teacher/app.html', 'teacher-mobile/index.html']) {
    it('covers every local file ' + page + ' loads', () => {
      const missing = pageAssets(page).filter(ref => !urls.includes(ref));
      expect(missing).toEqual([]);
    });
  }

  it('sw.js names no file a page loads by a tag: the build adds those', () => {
    const own = sourceUrls(swSource);
    const fromPages = new Set(PAGES.flatMap(page => pageFiles(readFileSync(resolve(root, page), 'utf-8'), page)));
    expect(own.filter(url => fromPages.has(url))).toEqual([]);
  });

  it('names only files that exist', () => {
    const absent = urls.filter(url => url !== '/' && !existsSync(resolve(root, url.slice(1).split('?')[0])));
    expect(absent).toEqual([]);
  });

  it('caches only successful same-origin responses', () => {
    expect(swSource).toMatch(/!response\.ok \|\| response\.type !== 'basic'/);
    expect(swSource).not.toMatch(/\.then\(response => \{\s*const clone = response\.clone\(\);/);
  });
  /* Scripts and styles the apps load on demand by address (a loader that sets a script's src) are not tags in a page,
     so the tests above cannot see them. Offline, one that is not precached answers 503: vendor/exceljs.min.js did, and
     the Excel export failed. Every address the desktop and phone code names is listed, or excused here with its
     reason. A file the code fetches with import() is a chunk, which the manifest gives the list. */
  it('covers every script and stylesheet the app code loads by address', () => {
    const excused = {
      // Read only when the precached /curriculum_by_course.json fails to load.
      '/curriculum_data.js': 'fallback',
      // The transcript engine (shared/transcribe.ts): fetched only when a transcript is made, then
      // kept like any file used once. The model it needs is never precached (90 MB), so precaching
      // these alone would not make a first transcript work offline.
      '/shared/transcribe-worker.js': 'on first transcript',
      '/vendor/transformers/transformers.min.js': 'on first transcript',
      '/vendor/transformers/ort-wasm-simd-threaded.js': 'on first transcript',
    };
    const named = new Set();
    for (const dir of ['teacher', 'teacher-mobile', 'shared'])
      for (const file of readdirSync(resolve(root, dir)).filter(f => /\.(js|ts)$/.test(f) && !f.endsWith('.d.ts')))
        for (const m of readFileSync(resolve(root, dir, file), 'utf-8').matchAll(
          /'(\/[\w./-]+\.(?:js|css)(?:\?[^']*)?)'/g,
        ))
          named.add(m[1]);
    expect(named.size).toBeGreaterThan(5);
    expect([...named].filter(url => !urls.includes(url) && !excused[url])).toEqual([]);
  });
});

/* sw.js pageKey: the address a page is cached under, which must be the one
   PRECACHE_URLS names whatever address the page is opened by. */
describe('service worker page addresses', () => {
  const origin = 'https://fullvision.ca';
  const source = ['APP_SHELL', 'APP_ROUTES', 'isAppRoute', 'pageKey']
    .map(
      name =>
        swSource.match(
          new RegExp('^(const ' + name + ' = [\\s\\S]*?;|function ' + name + '\\([\\s\\S]*?\\n\\})$', 'm'),
        )[0],
    )
    .join('\n');
  const pageKey = new Function('self', source + '\nreturn pageKey;')({ location: { origin } });
  const key = address => pageKey(new URL(address, origin));
  const urls = precacheUrls();

  it('opens the phone app by its folder address', () => {
    expect(key('/teacher-mobile/')).toBe('/teacher-mobile/index.html');
    expect(key('/teacher-mobile/index.html')).toBe('/teacher-mobile/index.html');
  });

  it('drops the query string, which never changes the page', () => {
    expect(key('/login.html?demo=1')).toBe('/login.html');
    expect(key('/teacher-mobile/?tab=grade')).toBe('/teacher-mobile/index.html');
    expect(key('/?demo=1')).toBe('/');
  });

  it("keeps the desktop app's routes on app.html", () => {
    for (const route of ['/dashboard', '/gradebook?course=sci8', '/reports/', '/observations/starters']) {
      expect(key(route)).toBe('/teacher/app.html');
    }
  });

  it('gives every way into the apps an address the precache holds', () => {
    for (const address of ['/', '/login.html?demo=1', '/launch.html', '/teacher-mobile/', '/dashboard']) {
      expect(urls).toContain(key(address));
    }
  });

  it('leaves another site alone', () => {
    expect(key('https://example.com/a/?b=1')).toBe('https://example.com/a/?b=1');
  });
});

/* The Vite build (docs/plans/vite-plan.md, slice 3): the list comes from Vite's manifest. tests/vite-build.test.js
   reads the real build's list; this is the rule on a made-up one. */
describe("the list from Vite's manifest", () => {
  const sw = "const PRECACHE_URLS = [\n  '/login.html',\n  '/shared/worker.js',\n  '/vendor/gone.js',\n];";
  const files = {
    'login.html': '<script type="module" src="/bundle/login-1.js"></script><link rel="icon" href="/favicon.svg">',
    'teacher/app.html': '<script type="module" src="/bundle/app-1.js"></script>',
    'teacher-mobile/index.html': '<link rel="modulepreload" href="/bundle/shared-1.js">',
    'shared/worker.js': '',
  };
  const read = path => files[path] ?? /** @type {never} */ (null).text;
  const manifest = {
    'login.html': { file: 'bundle/login-1.js', imports: ['_shared.js'] },
    'teacher/app.html': { file: 'bundle/app-1.js', css: ['bundle/app-1.css'], dynamicImports: ['teacher/reports.js'] },
    'teacher-mobile/index.html': { file: 'bundle/phone-1.js', imports: ['_shared.js'] },
    's/index.html': { file: 'bundle/student-1.js' },
    '_shared.js': { file: 'bundle/shared-1.js' },
    'teacher/reports.js': {
      file: 'bundle/reports-1.js',
      imports: ['_shared.js'],
      dynamicImports: ['teacher/app.html'],
    },
  };

  it('takes in every file the three pages reach, after what sw.js names', () => {
    expect(fullUrls(sw, read, manifest)).toEqual([
      '/login.html',
      '/shared/worker.js',
      // A file the build does not have stays on the list, to fail the build (scripts/sw-fingerprints.mjs).
      '/vendor/gone.js',
      '/bundle/login-1.js',
      '/favicon.svg',
      '/bundle/app-1.js',
      '/bundle/shared-1.js',
      '/bundle/app-1.css',
      '/bundle/reports-1.js',
      '/bundle/phone-1.js',
    ]);
  });
});
