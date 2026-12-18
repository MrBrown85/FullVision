/**
 * The Vite build (npm run build:vite; docs/plans/vite-plan.md, slice 1; docs/decisions/2026-12-11-vite.md).
 *
 * scripts/build-vite.sh is run once, into a folder of its own, and the result is read: the five pages and their
 * bundles from vite.config.mjs, and the files the script copies as written. Netlify deploys this build
 * (scripts/build.sh runs the same script); FV_BUILT=dist reads the folder it publishes instead, once built. These
 * tests are what say it is whole:
 *
 *   - the start condition: every app file is a module, or is on the list of files kept classic on purpose;
 *   - the pages: one entry each, where the page had it, the classic scripts and inline scripts as written;
 *   - the stylesheets: one per page, in the page's own order, so the cascade does not change;
 *   - every address a page or the app names by text is in the build.
 *
 * What a browser does with it (Demo Mode draws, the guard's Could Not Open when the entry does not arrive) is not
 * read here: the browser specs run against this build from slice 2.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix, resolve } from 'node:path';
import * as acorn from 'acorn';
import { budgetName, measurePage } from '../scripts/bundle-budget.mjs';
import { fileFor, precacheUrls } from '../scripts/sw-fingerprints.mjs';
import { PAGES as WORKER_PAGES } from '../scripts/sw-precache.mjs';
import { sourceTypeOf } from '../scripts/source-type.mjs';
import { codeOf } from '../scripts/source-code.mjs';

const root = resolve(new URL('..', import.meta.url).pathname);
const texts = new Map();
/** A file of the repository, read once. */
// A .ts file's text comes back with its types blanked, so a parser reads it and the text checks see the code.
const read = rel => texts.get(rel) ?? texts.set(rel, codeOf(rel, readFileSync(join(root, rel), 'utf-8'))).get(rel);

/** The five pages Vite builds, each from one entry module (scripts/modules/entry.mjs). */
const PAGES = ['login.html', 'teacher/app.html', 'teacher-mobile/index.html', 's/index.html', 'health.html'];
/** The pages with no entry module, copied as written. */
const COPIED_PAGES = ['index.html', 'launch.html', 'privacy.html'];

/* The files kept classic on purpose (docs/plans/es-modules-plan.md, "What stays classic"): the workers and what they
   load with importScripts, the scripts that run before the first paint, and the guard, which must run when the entry
   cannot. Vite bundles modules only, so each of these is copied. A file added here needs a line in
   scripts/build-vite.sh; a file that becomes a module comes off both. */
const CLASSIC = [
  'shared/audio-squeeze-opus.js',
  'shared/audio-squeeze-pcm.js',
  'shared/audio-squeeze-read.js',
  'shared/audio-squeeze-resample.js',
  'shared/audio-squeeze-stream.js',
  'shared/audio-squeeze-webm.js',
  'shared/audio-squeeze-worker.js',
  'shared/device.js',
  'shared/entry-guard.js',
  'shared/motion-safety.js',
  'shared/scan-label-look.js',
  'shared/scan-label-worker.js',
  'shared/sentry-init.js',
  'shared/transcribe-worker.js',
];

/* The stylesheets each built page still links as files, in page order (vite.config.mjs says why): shared/fonts.css
   names the font files by address, the guard's own comes after the page's inline styles, and the print-only one
   carries `media`. Every other sheet is in the page's one bundled file. */
const PLAIN_SHEETS = {
  'login.html': ['/shared/fonts.css', '/shared/loading-screen.css'],
  'teacher/app.html': ['/shared/fonts.css', '/teacher/qr-slips.css'],
  'teacher-mobile/index.html': ['/shared/fonts.css'],
  's/index.html': ['/shared/fonts.css'],
  'health.html': ['/shared/fonts.css', '/shared/loading-screen.css'],
};

const walk = dir =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(dir + '/' + e.name) : [dir + '/' + e.name],
  );
/** Every script in the four app folders. */
const APP_FILES = ['shared', 'teacher', 'teacher-mobile', 's']
  .flatMap(walk)
  .filter(f => /\.(js|ts)$/.test(f) && !f.endsWith('.d.ts'));

/** A page's address for a reference written in it: '/shared/x.css' for '../shared/x.css?v=3' in s/index.html. */
const siteAddress = (page, ref) => {
  const path = ref.replace(/[?#].*$/, '');
  return path.startsWith('/') ? path : posix.join(posix.dirname('/' + page), path);
};
const attr = (tag, name) => (new RegExp('\\b' + name + '="([^"]*)"').exec(tag) || [])[1];
const scriptTags = html => [...html.matchAll(/<script\b[^>]*>/g)].map(m => m[0]);
const inlineScripts = html => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
/** A page's stylesheet links and inline style blocks, in page order. */
const styleTags = html => [...html.matchAll(/<link\s[^>]*rel="stylesheet"[^>]*>|<style\b[^>]*>/g)].map(m => m[0]);
const isBundle = tag => /href="\/bundle\//.test(tag);

let OUT = '';
const built = rel => readFileSync(join(OUT, rel), 'utf-8');
const inBuild = address => existsSync(join(OUT, address));

beforeAll(() => {
  if (process.env.FV_BUILT) return void (OUT = resolve(root, process.env.FV_BUILT));
  OUT = mkdtempSync(join(tmpdir(), 'fv-vite-build-'));
  // As `npm run build:vite` runs it, but for the folder; not as a test (vitest sets NODE_ENV=test for its workers).
  execFileSync('bash', ['scripts/build-vite.sh', OUT], {
    cwd: root,
    stdio: 'pipe',
    env: { ...process.env, NODE_ENV: 'production' },
  });
}, 120000);
afterAll(() => {
  if (OUT && !process.env.FV_BUILT) rmSync(OUT, { recursive: true, force: true });
});

describe('the start condition (docs/decisions/2026-12-11-vite.md, point 3)', () => {
  it('every app file is a module, or is on the list of files kept classic', () => {
    const classic = APP_FILES.filter(f => !f.endsWith('.min.js') && sourceTypeOf(read(f)) === 'script');
    expect(classic.sort()).toEqual(CLASSIC);
  });

  it('each classic file, and the curriculum index at the top, is copied byte for byte', () => {
    const changed = [...CLASSIC, 'curriculum_data.js'].filter(f => !inBuild(f) || built(f) !== read(f));
    expect(changed).toEqual([]);
  });

  it("the build's target is the newest syntax the source uses, so the minifier writes nothing newer", () => {
    const target = Number(/\btarget: 'es(\d{4})'/.exec(read('vite.config.mjs'))[1]);
    const parses = (f, ecmaVersion) => {
      try {
        acorn.parse(read(f), { ecmaVersion, sourceType: 'module' });
        return true;
      } catch {
        return false;
      }
    };
    // No file needs newer syntax than the target. A file that does: raise the target in vite.config.mjs, knowingly
    // (the oldest browsers that open the app move with it).
    expect(APP_FILES.filter(f => sourceTypeOf(read(f)) === 'module' && !parses(f, target))).toEqual([]);
    // And one file does need it (`30_000`, a numeric separator). When it no longer does, measure again and lower it.
    expect(parses('shared/data-profile-summaries.ts', target - 1)).toBe(false);
  });
});

describe("the build's size and maps (slice 4)", () => {
  const bundle = () => readdirSync(join(OUT, 'bundle')).filter(f => f.endsWith('.js'));
  // Rolldown writes no map for a file with no source of its own (the runtime helper, a one-line entry): under 1 KB.
  it('each file in bundle/ has its .map beside it, named in its last line, unless it is a stub under 1 KB', () => {
    const bad = bundle().filter(f => {
      const text = built('bundle/' + f).trimEnd();
      if (!text.includes('sourceMappingURL')) return text.length >= 1024;
      return !text.endsWith('//# sourceMappingURL=' + f + '.map') || !inBuild('bundle/' + f + '.map');
    });
    expect(bad).toEqual([]);
  });

  it.each(PAGES)('%s downloads no more than its budget (tests/bundle-budget; npm run budget:vite)', page => {
    const manifest = JSON.parse(built('.vite/manifest.json'));
    const budget = JSON.parse(read('tests/bundle-budget/' + budgetName(page) + '.json'));
    const now = measurePage(manifest, page, OUT);
    expect({ bytes: now.bytes <= budget.bytes, files: now.files <= budget.files }).toEqual({
      bytes: true,
      files: true,
    });
  });
});

describe("the worker's install list (slice 3: scripts/sw-precache.mjs reads Vite's manifest)", () => {
  let urls = [];
  beforeAll(() => {
    urls = precacheUrls(built('sw.js'));
  });

  it('names no file the build lacks (one missing file fails the whole install) and no .map', () => {
    expect(urls.filter(url => url !== '/' && !inBuild(fileFor(url)))).toEqual([]);
    expect(urls.filter(url => fileFor(url).endsWith('.map'))).toEqual([]);
  });

  it('names every file its pages reach in the manifest, import() chunks and stylesheets included', () => {
    const manifest = JSON.parse(built('.vite/manifest.json'));
    // The manifest walked here on its own: a Set takes in what is added while it is read.
    const reached = new Set(WORKER_PAGES);
    for (const key of reached)
      for (const next of [...(manifest[key].imports || []), ...(manifest[key].dynamicImports || [])]) reached.add(next);
    const files = [...reached].flatMap(key => [manifest[key].file, ...(manifest[key].css || [])]);
    expect(files.length).toBeGreaterThan(WORKER_PAGES.length);
    expect(files.filter(file => !urls.includes('/' + file))).toEqual([]);
    // Reports, opened for the first time offline, is one of them.
    expect(files).toContain(manifest['teacher/page-reports.ts'].file);
  });

  it("is the source's worker but for the cache's name, the list and the fingerprints", () => {
    const after = sw => sw.slice(sw.indexOf('\n];')).replace(/^const PRECACHE_FINGERPRINTS = .*;$/m, '');
    expect(after(built('sw.js'))).toBe(after(read('sw.js')));
    expect(built('sw.js')).toMatch(/^const CACHE_NAME = 'fullvision-\w{1,12}';$/m);
  });
});

describe.each(PAGES)('the built %s', page => {
  const source = read(page);
  let html = '';
  let manifest = {};
  beforeAll(() => {
    html = built(page);
    manifest = JSON.parse(built('.vite/manifest.json'));
  });

  it('has one module tag, its entry, which Vite built and its manifest names', () => {
    const modules = scriptTags(html).filter(t => /type="module"/.test(t));
    expect(modules).toHaveLength(1);
    expect(modules[0]).toMatch(/^<script data-fv-entry type="module" crossorigin src="\/bundle\/[^"]+\.js">$/);
    const file = attr(modules[0], 'src').slice(1);
    expect(inBuild(file)).toBe(true);
    expect(manifest[page]).toMatchObject({ isEntry: true, file });
    // The files the entry needs at once are preloaded, and each is there.
    const preloads = [...html.matchAll(/<link rel="modulepreload" crossorigin href="([^"]+)">/g)].map(m => m[1]);
    expect(preloads.filter(href => !inBuild(href))).toEqual([]);
  });

  it('keeps every script where the page had it: the classic ones as written, the entry right after the guard', () => {
    // data-fv-early is the one thing taken off a classic tag (the next test).
    const shape = tag =>
      /type="module"/.test(tag) ? 'the entry' : tag.includes('src=') ? tag.replace(/ data-fv-early="[^"]*"/, '') : tag;
    const tags = scriptTags(html);
    expect(tags.map(shape)).toEqual(scriptTags(source).map(shape));
    // shared/entry-guard.js looks for data-fv-entry on the tag after its own.
    const at = tags.findIndex(t => t.includes('data-fv-entry'));
    expect(attr(tags[at - 1], 'src')).toMatch(/shared\/entry-guard\.js$/);
    // A deferred classic script before the entry in the page still runs before it: module and deferred scripts run
    // in page order, and Vite on its own moves the entry's tag into <head>.
    expect(html.indexOf(tags[at])).toBeGreaterThan(html.indexOf('<body'));
  });

  it('has no early list: the guard would start source files the build does not have', () => {
    expect(html).not.toContain('data-fv-early');
    expect(html).not.toContain('entry-early');
  });

  it('is marked a build on <html>, which the source page is not: the app then hints no source address', () => {
    // teacher/router.ts and s/app.ts read it before adding a modulepreload link (tests/router.test.js,
    // tests/student-grade-files.test.js). The source page's own attributes are kept.
    const tag = /<html\b[^>]*>/.exec(source)[0];
    expect(tag).not.toContain('data-fv-built');
    const builtTag = /<html\b[^>]*>/.exec(html)[0];
    expect(builtTag.replace(/ data-fv-grade-files='[^']*'/, '')).toBe(tag.replace('<html', '<html data-fv-built'));
    // The student page alone names the built file of each grade file it fetches after sign-in (s/app.ts), and
    // each is there, a chunk of its own.
    const files = JSON.parse((/ data-fv-grade-files='([^']*)'/.exec(builtTag) || [])[1] || '{}');
    expect(Object.keys(files)).toEqual(page === 's/index.html' ? ['../shared/constants.ts', '../shared/calc.ts'] : []);
    for (const file of Object.values(files)) expect(file).toMatch(/^\/bundle\/(constants|calc)-[\w-]+\.js$/);
    expect(Object.values(files).filter(file => !inBuild(file))).toEqual([]);
  });

  it('keeps its inline scripts byte for byte (window.__ENV with its two placeholders, the worker registration)', () => {
    expect(inlineScripts(source).length).toBeGreaterThan(0);
    expect(inlineScripts(html)).toEqual(inlineScripts(source));
  });

  it('links one bundled stylesheet where its first sheet was, and the same plain ones in the same order', () => {
    const sheets = styleTags(source);
    const plain = PLAIN_SHEETS[page];
    const isPlain = tag => tag.startsWith('<link') && plain.includes(siteAddress(page, attr(tag, 'href')));
    // The page's order, with its bundled sheets as one, where the first of them was.
    let bundled = false;
    const expected = [];
    for (const tag of sheets) {
      if (!tag.startsWith('<link')) expected.push('inline styles');
      else if (isPlain(tag)) expected.push(siteAddress(page, attr(tag, 'href')) + (attr(tag, 'media') || ''));
      else if (!bundled) bundled = !!expected.push('the bundle');
    }
    const got = styleTags(html).map(tag =>
      !tag.startsWith('<link')
        ? 'inline styles'
        : isBundle(tag)
          ? 'the bundle'
          : siteAddress(page, attr(tag, 'href')) + (attr(tag, 'media') || ''),
    );
    expect(got).toEqual(expected);
    expect(got.filter(s => s.startsWith('/')).map(s => s.replace(/print$/, ''))).toEqual(plain);
    // Never a data: address, which the content policy refuses for a stylesheet (Vite's own default for a small file).
    expect(html).not.toMatch(/href="data:/);
  });

  /* The cascade's order. Vite on its own puts the sheets two pages share into files of their own, linked first
     (the desktop's s/quiz.css came before teacher/quiz.css). vite.config.mjs keeps one file per page, in page
     order. The built file is minified, so each source sheet is found in it by the names only it uses (classes, ids,
     custom properties, attributes), or, for a sheet with no name of its own, by a selector only it has. */
  it('its bundled stylesheet holds its sheets in the order the page links them', () => {
    const plain = PLAIN_SHEETS[page];
    const sheets = styleTags(source)
      .filter(tag => tag.startsWith('<link'))
      .map(tag => siteAddress(page, attr(tag, 'href')))
      .filter(address => !plain.includes(address));
    const css = built(attr(styleTags(html).find(isBundle), 'href'));
    const order = sheetOrder(
      sheets.map(address => read(address)),
      css,
    );
    expect(order.unplaced.map(i => sheets[i])).toEqual([]);
    expect(order.early.map(i => sheets[i])).toEqual([]);
  });

  it('a plain sheet now linked after sheets it used to come before shares no class or id with them', () => {
    // The desktop's print-only sheet sits among the others in the page and after the bundle in the build.
    const links = styleTags(source).filter(tag => tag.startsWith('<link'));
    const addresses = links.map(tag => siteAddress(page, attr(tag, 'href')));
    const plain = PLAIN_SHEETS[page];
    const firstBundled = addresses.findIndex(a => !plain.includes(a));
    const names = css => new Set(squash(css).match(/[.#](?![0-9a-fA-F]{3,8}\b)[a-zA-Z_][\w-]*/g) || []);
    const shared = [];
    addresses.forEach((address, i) => {
      if (!plain.includes(address) || i < firstBundled) return;
      const mine = names(read(address));
      for (const later of addresses.slice(i + 1).filter(a => !plain.includes(a)))
        for (const name of names(read(later))) if (mine.has(name)) shared.push(`${address} and ${later}: ${name}`);
    });
    expect(shared).toEqual([]);
  });
});

/** A stylesheet's text with comments and spaces out, so a source sheet and the minified build compare. */
function squash(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, '');
}
const NAME = /\.[a-zA-Z_][\w-]*|--[a-zA-Z_][\w-]*|#(?![0-9a-fA-F]{3,8}\b)[a-zA-Z_][\w-]*|\[[a-zA-Z][\w-]*/g;
const SELECTOR = /(?<=[{};]|^)[^{};@]+(?=\{)/g;
/** Where each mark first and last comes in a stylesheet. */
function marks(css, re) {
  const at = new Map();
  for (const m of squash(css).matchAll(re)) at.set(m[0], [at.has(m[0]) ? at.get(m[0])[0] : m.index, m.index]);
  return at;
}
/**
 * Whether `css` holds `sources` in their order. Each source is placed by the marks only it has (names first, then
 * selectors): all of one sheet's must come after all of the sheet's before it.
 * @returns {{ unplaced: number[], early: number[] }} the sources with no mark of their own in `css`, and those that
 *   start before the one before them ends
 */
function sheetOrder(sources, css) {
  const places = re => {
    const inCss = marks(css, re);
    const each = sources.map(text => marks(text, re));
    return i =>
      [...each[i].keys()]
        .filter(m => inCss.has(m) && each.every((s, j) => j === i || !s.has(m)))
        .map(m => inCss.get(m));
  };
  const byName = places(NAME);
  const bySelector = places(SELECTOR);
  const unplaced = [];
  const early = [];
  let end = -1;
  sources.forEach((_, i) => {
    const own = byName(i).length ? byName(i) : bySelector(i);
    if (!own.length) return unplaced.push(i);
    if (Math.min(...own.map(p => p[0])) <= end) early.push(i);
    end = Math.max(end, ...own.map(p => p[1]));
  });
  return { unplaced, early };
}

describe('the check on stylesheet order itself', () => {
  const a = '.card { color: red; }\n.card-title { font-weight: 600; }';
  const b = '/* b */ .row > .cell { margin: 0; }';
  const c = '.card { color: blue; } [data-keep] .row { padding: 0; }';
  it('passes sheets in order, minified', () => {
    expect(sheetOrder([a, b, c], squash(a + b + c))).toEqual({ unplaced: [], early: [] });
  });
  it('names a sheet that comes before the one it should follow', () => {
    expect(sheetOrder([a, b, c], squash(b + a + c)).early).toEqual([1]);
    expect(sheetOrder([a, b, c], squash(a + c + b)).early).toEqual([2]);
  });
  it('names a sheet it cannot find', () => {
    expect(sheetOrder([a, b, c], squash(a + c)).unplaced).toEqual([1]);
  });
});

describe('what the build holds', () => {
  it('bundle/ holds only scripts and stylesheets: no icon, launch image, font or manifest was renamed into it', () => {
    const others = readdirSync(join(OUT, 'bundle')).filter(f => !/\.(js|css|js\.map)$/.test(f));
    expect(others).toEqual([]);
  });

  it("has Vite's loader, which says when an import() failed (shared/stale-release.ts listens for it)", () => {
    const scripts = readdirSync(join(OUT, 'bundle')).filter(f => f.endsWith('.js'));
    const says = /new Event\([`'"]vite:preloadError[`'"],\s*\{\s*cancelable/;
    expect(scripts.some(f => says.test(built('bundle/' + f)))).toBe(true);
  });

  it('every file a page names is there: the five built pages and the three copied ones', () => {
    const missing = [];
    for (const page of [...PAGES, ...COPIED_PAGES]) {
      const html = built(page);
      // Copied as written, but for the release's name in the one the worker saves (launch.html).
      if (COPIED_PAGES.includes(page))
        expect(html.replace(/(<meta name="fv-release" content=")[^"]*/, '$1fullvision-dev')).toBe(read(page));
      for (const m of html.matchAll(/\b(?:src|href|poster)="([^"#]+\.[a-z0-9]{2,5})(?:[?#][^"]*)?"/g)) {
        if (/^(?:[a-z]+:)?\/\//.test(m[1]) || /^(?:mailto|data):/.test(m[1])) continue;
        if (!inBuild(siteAddress(page, m[1]))) missing.push(page + ': ' + m[1]);
      }
    }
    expect(missing).toEqual([]);
  });

  it('the copied stylesheets and the two manifests name only files that are there', () => {
    const missing = [];
    for (const sheet of new Set(Object.values(PLAIN_SHEETS).flat()))
      for (const m of built(sheet).matchAll(/url\(\s*['"]?(\/[^'")]+)['"]?\s*\)/g))
        if (!inBuild(m[1])) missing.push(sheet + ': ' + m[1]);
    for (const file of ['manifest.json', 's/manifest.json'])
      for (const icon of JSON.parse(built(file)).icons || [])
        if (!inBuild(siteAddress(file, icon.src))) missing.push(file + ': ' + icon.src);
    expect(missing).toEqual([]);
  });

  /* An address in the app's own text: a worker (new Worker), what a worker loads (importScripts), a vendor file added
     by a script tag, a data file fetched, a sample picture. A bundle follows imports, never text, so each must be
     copied. Read as any quoted site path that ends in a file type, in every app file, classic or module. */
  it('every address the app names by text is there', () => {
    const ADDRESS =
      /['"`]((?:\.\.\/assets)?\/(?:[\w.@-]+\/)*[\w.@-]+\.(?:js|json|csv|wasm|html|css|svg|png|jpg|woff2))(?:[?#][^'"`]*)?['"`]/g;
    /** @type {Map<string, string>} address → a file that names it */
    const named = new Map();
    for (const file of APP_FILES)
      for (const m of read(file).matchAll(ADDRESS)) named.set(m[1].replace(/^\.\.\/assets/, '/assets'), file);
    // Enough of them that the search is plainly working: the workers, their parts, the data files.
    for (const known of [
      '/shared/audio-squeeze-worker.js',
      '/shared/scan-label-look.js',
      '/vendor/jsqr/jsQR.js',
      '/curriculum_by_course.json',
      '/help/index.json',
    ])
      expect([...named.keys()]).toContain(known);

    /* An app module named by its source address is in the bundle when a file imports it by a literal path, which is
       how the router's on-demand files (teacher/router-imports.ts) and shared/word-writing.ts load theirs. The
       address itself is not served: teacher/router.ts's preload hints for these get a 404 in this build (39 opening
       Reports), which slice 2 of the plan takes up. */
    const importedByPath = new Set();
    for (const file of APP_FILES)
      for (const m of read(file).matchAll(/\bimport\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g))
        importedByPath.add(posix.join(posix.dirname('/' + file), m[1]));
    const imported = address =>
      importedByPath.has(address) &&
      existsSync(join(root, address)) &&
      sourceTypeOf(read(address.slice(1))) === 'module';
    /* The transcript library is downloaded on Netlify only (scripts/fetch-transcribe-model.mjs), so a build on a Mac
       or in CI has it in neither dist/ nor here. */
    const NETLIFY_ONLY = ['/vendor/transformers/transformers.min.js'];
    const missing = [...named]
      .filter(([address]) => !inBuild(address) && !NETLIFY_ONLY.includes(address) && !imported(address))
      .map(([address, file]) => `${address} (named in ${file})`);
    expect(missing).toEqual([]);
  });
});
