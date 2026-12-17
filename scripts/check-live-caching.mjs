// A read-only check of how a FullVision site caches files and protects pages
// (docs/plans/caching-plan.md, step 1).
//
//   node scripts/check-live-caching.mjs                    # https://fullvision.ca
//   node scripts/check-live-caching.mjs http://localhost:8347
//   node scripts/check-live-caching.mjs --expect-304 --expect-pages-ok
//
// Files: a plain GET, then a second GET with If-None-Match set to the first
// answer's ETag. A server that honours it answers 304 with no body.
// Pages: two GETs each, to see the Content-Security-Policy nonce, whether it
// changes per request, whether the HTML's script tags carry it, whether the
// Supabase placeholders were replaced, and the four security headers. A page
// the worker saves must also name the release /sw.js names.
// Hashed files: every file in bundle/ a page loads by a tag (the Vite build,
// docs/plans/vite-plan.md) must answer 200 and be kept for a year, immutable.
//
// A missing address in bundle/ must answer 404 and not carry the year.
//
// Safe to run any time: GET only, a generic User-Agent, no cookies, no
// sign-in. It never prints page content or the injected Supabase values.
// Exit code 0, unless --expect-304 (every file must answer 304) or
// --expect-pages-ok (every page must have its policy, nonce, address and
// release, and every hashed file its year; a site with no hashed file fails)
// is passed and that check fails.
import { readFileSync } from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const USER_AGENT = 'Mozilla/5.0 (compatible; cache-check/1.0)';

// Files served under their own names, which a browser must ask about each time.
export const FILES = [
  '/shared/device.js',
  '/shared/sentry-init.js',
  '/teacher/styles.css',
  '/sw.js',
  '/manifest.json',
  '/curriculum_by_course.json',
  '/favicon.svg',
  '/assets/icons/icon-192.png',
];

export const SECURITY_HEADERS = [
  'X-Frame-Options',
  'X-Content-Type-Options',
  'Referrer-Policy',
  'Strict-Transport-Security',
];

export const PLACEHOLDERS = ['__SUPABASE_URL__', '__SUPABASE_KEY__'];

/** The desktop app's clean routes, from teacher/router.ts (as tests/app-routes.test.js reads them). */
export function routerRoutes(routerSource) {
  const block = routerSource.match(/var _routes\b[^=]*=\s*\{([\s\S]*?)\};/);
  if (!block) return [];
  return [...block[1].matchAll(/'(\/[^']*)':/g)].map(m => m[1]);
}

/** Every page address the app serves: the clean routes plus the HTML pages. */
export function pageAddresses(routerSource, hasFile) {
  const pages = ['/', '/login.html', ...routerRoutes(routerSource), '/s/', '/teacher-mobile/'];
  if (hasFile('launch.html')) pages.push('/launch.html');
  if (hasFile('privacy.html')) pages.push('/privacy.html');
  pages.push('/help/');
  return pages;
}

/** Pages that name no release (scripts/sw-release-pages.mjs): the worker does not save them, or, for "/", the
 * build does not tag it because it is whatever the host serves there. Untagged, the worker takes its files from the
 * network, so the page is never paired with another release's files. */
export const NO_RELEASE = ['/', '/s/', '/privacy.html', '/help/'];
/** A hashed file's Cache-Control, as Netlify sends it (no spaces). */
export const IMMUTABLE = 'public,max-age=31536000,immutable';

/** The release a page names, or null. */
export const releaseNamed = html => (html.match(/<meta name="fv-release" content="([^"]*)"/) || [])[1] || null;

/** The files in bundle/ a page loads by a tag. */
export const hashedFiles = html => [...new Set([...html.matchAll(/(?:src|href)="(\/bundle\/[^"]+)"/g)].map(m => m[1]))];

/** What is wrong with a hashed file's answer (empty when fine). */
export function hashedProblems(f) {
  const problems = [];
  if (f.status !== 200) problems.push('status ' + f.status);
  if ((f.cacheControl || '').replace(/\s/g, '') !== IMMUTABLE)
    problems.push('cache-control ' + (f.cacheControl || 'not set'));
  return problems;
}

/** An address in bundle/ no release has: it must be refused, and a browser must not keep the refusal for a year. */
export const MISSING_BUNDLE = '/bundle/none-00000000.js';

/** What is wrong with a missing bundle/ file's answer (empty when fine). */
export function missingProblems(f) {
  const problems = [];
  if (f.status !== 404) problems.push('status ' + f.status);
  if (/max-age=31536000|immutable/.test((f.cacheControl || '').replace(/\s/g, '')))
    problems.push('kept for a year: ' + f.cacheControl);
  return problems;
}

/** The nonce in a Content-Security-Policy's script-src, or null. */
export function cspNonce(csp) {
  if (!csp) return null;
  const m = csp.match(/'nonce-([^']+)'/);
  return m ? m[1] : null;
}

/** How many <script> tags the HTML has, and how many carry exactly this nonce. */
export function scriptNonces(html, nonce) {
  const tags = html.match(/<script(?=[\s>])[^>]*>/gi) || [];
  const withNonce = nonce ? tags.filter(t => t.includes('nonce="' + nonce + '"')).length : 0;
  return { scripts: tags.length, withNonce };
}

/** True when none of the Supabase placeholders is left in the HTML. */
export function placeholdersGone(html) {
  return PLACEHOLDERS.every(p => !html.includes(p));
}

/** Is a page's answer complete? Returns a list of what is missing (empty when fine). */
export function pageProblems(p) {
  const problems = [];
  if (p.status !== 200) problems.push('status ' + p.status);
  if (!p.csp) problems.push('no policy');
  else if (!p.nonce) problems.push('policy has no nonce');
  if (p.nonce && !p.nonceChanges) problems.push('nonce repeats');
  if (p.scripts > 0 && p.withNonce < p.scripts) problems.push('script tags without the nonce');
  if (!p.placeholdersGone) problems.push('Supabase address not injected');
  const missing = SECURITY_HEADERS.filter(h => !p.security[h]);
  if (missing.length) problems.push('missing ' + missing.join(', '));
  // wantRelease: what /sw.js names, on a page the worker saves.
  if (p.wantRelease && p.release !== p.wantRelease) problems.push('names release ' + (p.release || '(none)'));
  return problems;
}

export function parseArgs(argv) {
  const opts = { base: 'https://fullvision.ca', expect304: false, expectPagesOk: false };
  for (const arg of argv) {
    if (arg === '--expect-304') opts.expect304 = true;
    else if (arg === '--expect-pages-ok') opts.expectPagesOk = true;
    else if (arg.startsWith('--base=')) opts.base = arg.slice(7);
    else if (!arg.startsWith('--')) opts.base = arg;
    else throw new Error('Unknown option ' + arg);
  }
  opts.base = opts.base.replace(/\/+$/, '');
  return opts;
}

async function get(url, extraHeaders = {}) {
  const res = await fetch(url, {
    method: 'GET',
    redirect: 'manual',
    credentials: 'omit',
    headers: { 'User-Agent': USER_AGENT, Accept: '*/*', ...extraHeaders },
  });
  const body = Buffer.from(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, body };
}

async function checkFile(base, path) {
  const first = await get(base + path);
  const etag = first.headers.get('etag');
  const second = etag ? await get(base + path, { 'If-None-Match': etag }) : null;
  return {
    path,
    status: first.status,
    cacheControl: first.headers.get('cache-control'),
    etag,
    bytes: first.body.length,
    conditionalStatus: second ? second.status : null,
    conditionalBytes: second ? second.body.length : null,
  };
}

async function checkPage(base, path, wantRelease) {
  const a = await get(base + path);
  const b = await get(base + path);
  const csp = a.headers.get('content-security-policy');
  const nonce = cspNonce(csp);
  const nonceB = cspNonce(b.headers.get('content-security-policy'));
  const html = a.body.toString('utf8');
  const { scripts, withNonce } = scriptNonces(html, nonce);
  const security = {};
  for (const h of SECURITY_HEADERS) security[h] = a.headers.get(h);
  return {
    path,
    status: a.status,
    csp: !!csp,
    nonce: !!nonce,
    nonceChanges: !!nonce && !!nonceB && nonce !== nonceB,
    scripts,
    withNonce,
    placeholdersGone: placeholdersGone(html),
    security,
    release: releaseNamed(html),
    wantRelease,
    hashed: hashedFiles(html),
  };
}

const yn = v => (v ? 'yes' : 'no');

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const router = readFileSync(REPO + 'teacher/router.ts', 'utf8');
  const hasFile = name => {
    try {
      readFileSync(REPO + name);
      return true;
    } catch {
      return false;
    }
  };
  const pages = pageAddresses(router, hasFile);

  console.log('Caching and page protection on ' + opts.base + ' (' + new Date().toISOString() + ')');
  console.log('');
  console.log('Files: plain GET, then GET with If-None-Match: <its ETag> (bytes after decompression)');
  const files = [];
  for (const path of FILES) {
    const f = await checkFile(opts.base, path);
    files.push(f);
    console.log(
      '  ' +
        path.padEnd(28) +
        ' ' +
        f.status +
        ' ' +
        String(f.bytes).padStart(9) +
        ' B  cache-control: ' +
        (f.cacheControl || '(none)') +
        '  etag: ' +
        (f.etag || '(none)') +
        '  ->  ' +
        (f.conditionalStatus === null ? 'no ETag, not asked' : f.conditionalStatus + ' ' + f.conditionalBytes + ' B'),
    );
  }
  const answered304 = files.filter(f => f.conditionalStatus === 304).length;
  const filesOk = answered304 === files.length;
  console.log(
    'Files verdict: ' +
      answered304 +
      ' of ' +
      files.length +
      ' answered 304 Not Modified' +
      (filesOk ? '.' : '; the rest sent the whole file again.'),
  );

  console.log('');
  const sw = (await get(opts.base + '/sw.js')).body.toString('utf8');
  const release = (sw.match(/const CACHE_NAME = '([^']*)'/) || [])[1] || null;
  console.log('Pages: two GETs each (the worker names release ' + release + ')');
  const results = [];
  for (const path of pages) {
    const p = await checkPage(opts.base, path, NO_RELEASE.includes(path) ? undefined : release || 'none in /sw.js');
    results.push(p);
    const sec = SECURITY_HEADERS.map(h => h + '=' + yn(p.security[h])).join(' ');
    console.log(
      '  ' +
        path.padEnd(24) +
        ' ' +
        p.status +
        '  policy ' +
        yn(p.csp) +
        '  nonce ' +
        yn(p.nonce) +
        '  new nonce each time ' +
        yn(p.nonceChanges) +
        '  scripts with nonce ' +
        p.withNonce +
        '/' +
        p.scripts +
        '  placeholders gone ' +
        yn(p.placeholdersGone) +
        '  release ' +
        (p.release || '(none)') +
        '  ' +
        sec,
    );
  }
  const bad = results.map(p => ({ path: p.path, problems: pageProblems(p) })).filter(p => p.problems.length);
  const pagesOk = bad.length === 0;
  console.log(
    'Pages verdict: ' +
      (pagesOk
        ? 'all ' +
          results.length +
          ' pages have their policy, a fresh nonce on every script, the Supabase address and the release.'
        : bad.length +
          ' of ' +
          results.length +
          ' pages fall short: ' +
          bad.map(p => p.path + ' (' + p.problems.join('; ') + ')').join(', ')),
  );

  console.log('');
  console.log('Hashed files: each file in bundle/ a page loads by a tag');
  const hashed = [];
  for (const path of [...new Set(results.flatMap(p => p.hashed))]) {
    const f = await get(opts.base + path);
    const one = { path, status: f.status, cacheControl: f.headers.get('cache-control') };
    hashed.push({ ...one, problems: hashedProblems(one) });
    console.log('  ' + path.padEnd(40) + ' ' + one.status + '  cache-control: ' + (one.cacheControl || '(none)'));
  }
  const badHashed = hashed.filter(f => f.problems.length);
  const hashedOk = hashed.length > 0 && !badHashed.length;
  console.log(
    'Hashed files verdict: ' +
      (hashedOk
        ? 'all ' + hashed.length + ' are kept for a year, immutable.'
        : !hashed.length
          ? 'no page loads a file from bundle/: this is not the Vite build.'
          : badHashed.map(f => f.path + ' (' + f.problems.join('; ') + ')').join(', ')),
  );

  const miss = await get(opts.base + MISSING_BUNDLE);
  const missing = { status: miss.status, cacheControl: miss.headers.get('cache-control') };
  const missingBad = missingProblems(missing);
  console.log(
    '  ' + MISSING_BUNDLE.padEnd(40) + ' ' + missing.status + '  cache-control: ' + (missing.cacheControl || '(none)'),
  );
  console.log(
    'Missing file verdict: ' +
      (missingBad.length ? missingBad.join('; ') : 'a file that is not there is refused and not kept for a year.'),
  );

  let code = 0;
  if (opts.expect304 && !filesOk) code = 1;
  if (opts.expectPagesOk && !(pagesOk && hashedOk && !missingBad.length)) code = 1;
  process.exitCode = code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => {
    console.error('check-live-caching: ' + err.message);
    const strict = process.argv.includes('--expect-304') || process.argv.includes('--expect-pages-ok');
    process.exitCode = strict ? 1 : 0;
  });
}
