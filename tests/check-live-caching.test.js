/**
 * The pure parts of scripts/check-live-caching.mjs: reading the nonce, the
 * script tags, the placeholders, the page list and the verdict.
 */
import { appSource } from './helpers/app-source.js';
import { describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import {
  cspNonce,
  hashedFiles,
  hashedProblems,
  missingProblems,
  releaseNamed,
  NO_RELEASE,
  pageAddresses,
  pageProblems,
  parseArgs,
  placeholdersGone,
  routerRoutes,
  scriptNonces,
} from '../scripts/check-live-caching.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// A router's list of pages, as the script reads one.
const router = "var _routes = {\n  '/dashboard': PageDashboard,\n  '/observations/starters': PageStarters,\n};";

const goodPage = {
  path: '/login.html',
  status: 200,
  csp: true,
  nonce: true,
  nonceChanges: true,
  scripts: 3,
  withNonce: 3,
  placeholdersGone: true,
  security: {
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Strict-Transport-Security': 'max-age=31536000',
  },
};

describe('check-live-caching', () => {
  it('reads the nonce from a policy', () => {
    expect(cspNonce("default-src 'self'; script-src 'self' 'nonce-abc-123' https://x")).toBe('abc-123');
    expect(cspNonce("default-src 'self'")).toBeNull();
    expect(cspNonce(null)).toBeNull();
  });

  it('counts script tags carrying the nonce, not <scripted> look-alikes', () => {
    const html = '<script nonce="n1" src="a.js"></script><script>x</script><scripted></scripted><SCRIPT nonce="n1">';
    expect(scriptNonces(html, 'n1')).toEqual({ scripts: 3, withNonce: 2 });
    expect(scriptNonces(html, null)).toEqual({ scripts: 3, withNonce: 0 });
  });

  it('sees a placeholder left in the HTML', () => {
    expect(placeholdersGone('<script>var u="https://x.supabase.co"</script>')).toBe(true);
    expect(placeholdersGone('<script>var u="__SUPABASE_URL__"</script>')).toBe(false);
    expect(placeholdersGone('__SUPABASE_KEY__')).toBe(false);
  });

  it('lists every clean route from the router, and the HTML pages', () => {
    const routes = routerRoutes(router);
    expect(routes).toEqual(['/dashboard', '/observations/starters']);
    const pages = pageAddresses(router, name => name === 'launch.html');
    for (const p of ['/', '/login.html', '/s/', '/teacher-mobile/', '/launch.html', '/help/', ...routes])
      expect(pages).toContain(p);
    expect(pageAddresses(router, () => false)).not.toContain('/launch.html');
  });

  it('a complete page has no problems; each missing piece is named', () => {
    expect(pageProblems(goodPage)).toEqual([]);
    expect(pageProblems({ ...goodPage, csp: false, nonce: false, nonceChanges: false })).toContain('no policy');
    expect(pageProblems({ ...goodPage, nonceChanges: false })).toContain('nonce repeats');
    expect(pageProblems({ ...goodPage, withNonce: 2 })).toContain('script tags without the nonce');
    expect(pageProblems({ ...goodPage, placeholdersGone: false })).toContain('Supabase address not injected');
    expect(pageProblems({ ...goodPage, status: 404 })).toContain('status 404');
  });

  it('a page the worker saves names the release /sw.js names', () => {
    const html = '<meta name="fv-release" content="fullvision-abc123def456" />';
    expect(releaseNamed(html)).toBe('fullvision-abc123def456');
    expect(releaseNamed('<title>Student</title>')).toBeNull();
    const page = { ...goodPage, release: 'fullvision-abc123def456', wantRelease: 'fullvision-abc123def456' };
    expect(pageProblems(page)).toEqual([]);
    expect(pageProblems({ ...page, release: 'fullvision-000' })).toEqual(['names release fullvision-000']);
    expect(pageProblems({ ...page, release: null })).toEqual(['names release (none)']);
    // A page the worker does not save (the student page) is asked for none.
    expect(pageProblems({ ...goodPage, release: null, wantRelease: undefined })).toEqual([]);
  });

  it('asks no release of "/", which the build leaves untagged (scripts/sw-release-pages.mjs)', () => {
    const build = appSource(resolve(root, 'scripts/sw-release-pages.mjs'));
    expect(build).toContain("url !== '/'");
    expect(NO_RELEASE).toContain('/');
  });

  it('finds the hashed files a page loads, and wants each kept for a year under exactly one value', () => {
    const html =
      '<link rel="stylesheet" crossorigin href="/bundle/app-NR.css"><script src="/shared/device.js"></script>' +
      '<script data-fv-entry type="module" crossorigin src="/bundle/app-C4.js"></script>' +
      '<link rel="modulepreload" crossorigin href="/bundle/app-C4.js">';
    expect(hashedFiles(html)).toEqual(['/bundle/app-NR.css', '/bundle/app-C4.js']);
    expect(hashedFiles('<script src="/shared/data.ts"></script>')).toEqual([]);
    const ok = { status: 200, cacheControl: 'public,max-age=31536000,immutable' };
    expect(hashedProblems(ok)).toEqual([]);
    expect(hashedProblems({ ...ok, cacheControl: 'public, max-age=31536000, immutable' })).toEqual([]);
    // Two rules' values joined, Netlify's own value, none at all, a missing file: each is named.
    const joined = 'public,max-age=0,must-revalidate,public,max-age=31536000,immutable';
    expect(hashedProblems({ ...ok, cacheControl: joined })).toEqual(['cache-control ' + joined]);
    expect(hashedProblems({ ...ok, cacheControl: 'public,max-age=0,must-revalidate' })).toHaveLength(1);
    expect(hashedProblems({ status: 404, cacheControl: null })).toEqual(['status 404', 'cache-control not set']);
  });

  it('a missing bundle file must be refused and not kept for a year', () => {
    expect(missingProblems({ status: 404, cacheControl: 'no-store' })).toEqual([]);
    expect(missingProblems({ status: 404, cacheControl: 'public,max-age=0,must-revalidate' })).toEqual([]);
    expect(missingProblems({ status: 404, cacheControl: 'public,max-age=31536000,immutable' })).toHaveLength(1);
    expect(missingProblems({ status: 200, cacheControl: null })).toEqual(['status 200']);
  });

  it('takes a base address and the two expect flags', () => {
    expect(parseArgs([])).toEqual({ base: 'https://fullvision.ca', expect304: false, expectPagesOk: false });
    expect(parseArgs(['http://localhost:8347/', '--expect-304', '--expect-pages-ok'])).toEqual({
      base: 'http://localhost:8347',
      expect304: true,
      expectPagesOk: true,
    });
    expect(parseArgs(['--base=http://127.0.0.1:1']).base).toBe('http://127.0.0.1:1');
    expect(() => parseArgs(['--nope'])).toThrow();
  });
});
