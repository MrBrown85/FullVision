/**
 * Service worker precache list — sw.js.
 *
 * The offline app can only start from files the service worker cached at
 * install. The list was kept by hand and drifted: ten scripts the pages
 * load (offline-queue.js among them) were missing, and the stylesheet was
 * cached as /teacher/styles.css while the pages request
 * /teacher/styles.css?v=3. Since Nov 30 the build adds every file the pages
 * load by a tag (scripts/sw-precache.mjs), and sw.js names only the rest.
 * These tests fail when a page loads something the built list doesn't cover,
 * the list names a file that doesn't exist, or sw.js repeats a page's file.
 */
import { appSource } from './helpers/app-source.js';
import { describe, expect, it } from 'vitest';
import { codeOf } from '../scripts/source-code.mjs';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { resolve, dirname, posix } from 'path';
import { fileURLToPath } from 'url';
import { fullUrls, sourceUrls, pageAssets as pageFiles, PAGES } from '../scripts/sw-precache.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const swSource = readFileSync(resolve(root, 'sw.js'), 'utf-8');

// The list as the built site has it: sw.js's own entries and every file the pages load by a tag
// (scripts/sw-precache.mjs, run by scripts/build.sh).
function precacheUrls() {
  return fullUrls(swSource, page => readFileSync(resolve(root, page), 'utf-8'));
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

  /* Demo Mode's sample class is read from shared/seed-data.js on every
     start (shared/data-demo.ts _loadSeedScript), not from the saved classes.
     Without it cached, an offline reload in Demo Mode opened with no class
     and Reports threw. The cached address must be the one data-demo.js
     imports, which the browser reads from data-demo.js's own folder. */
  it('covers the Demo Mode class file at the address shared/data-demo.ts loads it from', () => {
    const data = appSource(resolve(root, 'shared/data-demo.ts'));
    const m = data.match(/function _loadSeedScript\(\)[\s\S]*?import\('([^']+)'\)/);
    expect(m).not.toBeNull();
    const url = new URL(m[1], 'https://fullvision.ca/shared/data-demo.ts').pathname;
    expect(url).toBe('/shared/seed-data.js');
    expect(urls).toContain(url);
  });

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
  /* Scripts and styles the apps load on demand (a loader that sets a
     script's src, the router's _onDemand list) are not tags in a page, so
     the tests above cannot see them. Offline, one that is not precached
     answers 503: shared/bank-sets.js, shared/bank-proficiency.js and
     vendor/exceljs.min.js did, and Generate, printed Tag Rubrics and the
     Excel export quietly fell back or failed. Every address the desktop and
     phone code names is listed, or excused here with its reason. A module
     fetched with import() is named by a path from its importer's folder
     (import('../shared/bank-sets.js') in teacher/comment-bank.ts), read here
     as the browser reads it. */
  it('covers every script and stylesheet the app code loads on demand', () => {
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
    const imported = new Set();
    for (const dir of ['teacher', 'teacher-mobile', 'shared']) {
      for (const file of readdirSync(resolve(root, dir)).filter(f => /\.(js|ts)$/.test(f) && !f.endsWith('.d.ts'))) {
        const source = readFileSync(resolve(root, dir, file), 'utf-8');
        for (const m of source.matchAll(/'(\/[\w./-]+\.(?:js|css)(?:\?[^']*)?)'/g)) named.add(m[1]);
        // import('…') in a type position is erased by the build, so only the code's own imports count.
        for (const m of codeOf(file, source).matchAll(/\bimport\(\s*'(\.\.?\/[\w./-]+\.(?:js|ts))'\s*\)/g))
          imported.add(new URL(m[1], `https://fullvision.ca/${dir}/${file}`).pathname);
      }
    }
    // The on-demand imports are found: Reports' files (teacher/router-imports.ts), the banks, the sample class,
    // the Word converter and its equations.
    expect([...imported]).toEqual(
      expect.arrayContaining([
        '/teacher/page-reports.ts',
        '/shared/bank-sets.js',
        '/shared/seed-data.js',
        '/shared/comment-bank.js',
        '/shared/word-writing.ts',
        '/shared/word-equations.ts',
      ]),
    );
    for (const url of imported) named.add(url);
    // The router names an on-demand file by its old .js address (teacher/router-imports.ts keys); the file is .ts.
    const onDisk = url =>
      /\.js$/.test(url) &&
      !existsSync(resolve(root, url.slice(1))) &&
      existsSync(resolve(root, url.slice(1, -3) + '.ts'))
        ? url.slice(0, -3) + '.ts'
        : url;
    const missing = [...named].map(onDisk).filter(url => !urls.includes(url) && !excused[url]);
    expect(missing).toEqual([]);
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

/* The early list the guard starts with import() (data-fv-early on its tag) is named by no src or href, so the
   service worker would not save it from the tags alone: scripts/sw-precache.mjs reads the attribute too. */
describe('the early list', () => {
  it("is saved for every page whose guard names one, and the guard's own file beside it", () => {
    const urls = precacheUrls();
    const pages = PAGES.filter(page => readFileSync(resolve(root, page), 'utf-8').includes('data-fv-early='));
    expect(pages).toContain('teacher-mobile/index.html');
    expect(urls).toContain('/teacher-mobile/entry-early.js');
    expect(urls).toContain('/shared/entry-guard.js');
    expect(
      pageFiles(
        '<script src="/shared/entry-guard.js" data-fv-early="/teacher/entry-early.js"></script>',
        'teacher/app.html',
      ),
    ).toEqual(['/shared/entry-guard.js', '/teacher/entry-early.js']);
  });
});

/* The Vite build (docs/plans/vite-plan.md, slice 3): the list comes from Vite's manifest. tests/vite-build.test.js
   reads the real build's list; this is the rule on a made-up one. */
describe("the list from Vite's manifest", () => {
  const sw =
    "const PRECACHE_URLS = [\n  '/login.html',\n  '/teacher/report-one.ts',\n  '/shared/worker.js',\n  '/vendor/gone.js',\n];";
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

  it('takes in every file the three pages reach, and drops an app file that became part of a chunk', () => {
    expect(fullUrls(sw, read, manifest)).toEqual([
      '/login.html',
      // An app file kept classic is in the build and stays; a file that is neither stays to fail the build.
      '/shared/worker.js',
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
