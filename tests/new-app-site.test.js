// How app.fullvision.ca is served (scripts/new-app-site.mjs). The browser tests run under the same headers
// (e2e/new-app-trial.spec.js); this holds what only Netlify reads.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  headersAt,
  headersFile,
  headersFor,
  ONE_SITE_REDIRECTS,
  pagesKept,
  REDIRECTS,
  settingsFile,
  siteFrom,
} from '../scripts/new-app-site.mjs';

const ENV = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'public' };
const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

describe("the new app's site", () => {
  it('stops the build without a server it can name exactly', () => {
    for (const url of ['', 'http://x.supabase.co', 'https://*.supabase.co', 'https://x.supabase.co; script-src *'])
      expect(() => siteFrom({ ...ENV, SUPABASE_URL: url }), url).toThrow('needs SUPABASE_URL');
    expect(() => siteFrom({ ...ENV, SUPABASE_KEY: '' })).toThrow('SUPABASE_KEY');
  });

  it("has today's four security headers, word for word", () => {
    const today = read('netlify.toml');
    const ours = headersFor(siteFrom(ENV));
    for (const name of ['X-Frame-Options', 'X-Content-Type-Options', 'Referrer-Policy', 'Strict-Transport-Security'])
      expect(today).toContain(`${name} = "${ours[name]}"`);
  });

  it('is a trial, hidden from search engines, only where it says so', () => {
    expect(read('app/netlify.toml')).toContain('FV_TRIAL = "1"');
    expect(settingsFile(siteFrom({ ...ENV, FV_TRIAL: '1' }))).toContain('"TRIAL":true');
    expect(settingsFile(siteFrom(ENV))).toContain('"TRIAL":false');
    expect(headersFile(siteFrom({ ...ENV, FV_TRIAL: '1' }))).toContain('X-Robots-Tag: noindex');
    expect(headersFile(siteFrom(ENV))).not.toContain('X-Robots-Tag');
  });

  it('never answers a missing script with the page', () => {
    expect(REDIRECTS.split('\n')[0]).toMatch(/^\/assets\/\*\s+\/404\.html\s+404$/);
  });

  it('may send error reports to the one host they go to', () => {
    const [, address] = /SENTRY_DSN = '([^']+)'/.exec(read('shared/sentry-init.js'));
    const { origin } = new URL(address);
    expect(headersFor(siteFrom(ENV))['Content-Security-Policy']).toContain(` ${origin};`);
  });

  it("lets only the recording decoder and the transcript's worker run WebAssembly, under today's policy for the first", () => {
    const [, today] =
      /for = "(?:\/shared\/audio-squeeze-worker\.js)"[^[]*\[headers\.values\]\s+Content-Security-Policy = "([^"]+)"/.exec(
        read('netlify.toml'),
      );
    const policyAt = path => headersAt(siteFrom(ENV), path)['Content-Security-Policy'];
    const workers = ['/shared/audio-squeeze-worker.js', '/shared/transcribe-worker.js'];
    expect(workers.map(policyAt)).toEqual([today, today]);
    for (const path of ['/', '/gradebook', '/app/index.html', '/shared/scan-label-worker.js', '/assets/index.js'])
      expect(policyAt(path), path).not.toContain('wasm');
    const allowed = headersFile(siteFrom(ENV))
      .split(/\n(?=\/)/)
      .filter(rule => rule.includes('wasm-unsafe-eval'))
      .map(rule => rule.trimEnd());
    expect(allowed).toEqual(workers.map(path => `${path}\n  Content-Security-Policy: ${today}`));
  });

  it('writes no script into the page, which the policy would block', () => {
    expect(read('app/index.html')).not.toMatch(/<script(?![^>]*\ssrc=)/);
  });

  it("at fullvision.ca, answers its own pages and never the student page's", () => {
    const routes = [...read('app/routes.tsx').matchAll(/\bpath: ('[^']+'|\w+)/g)].map(([, path]) => {
      if (path.startsWith("'")) return path.slice(1, -1);
      const [, named] = new RegExp(`const ${path} = '([^']+)'`).exec(read('app/pages.ts') + read('app/routes.tsx'));
      return named;
    });
    const served = [...ONE_SITE_REDIRECTS.matchAll(/^(\S+) {2}\/app\/index\.html {2}200$/gm)].map(([, path]) => path);
    // Its "/" is the front page there.
    expect(served.sort()).toEqual(routes.filter(path => path !== '/').sort());
    const kept = new RegExp(pagesKept(true));
    for (const page of [...served, '/dashboard?course=1', '/gradebook/']) expect(page).toMatch(kept);
    for (const page of [
      '/',
      '/teacher-mobile/',
      '/s/',
      '/s/?dashboard',
      '/help',
      '/help/reports',
      '/health',
      '/privacy.html',
      '/students',
    ])
      expect(page).not.toMatch(kept);
  });
});
