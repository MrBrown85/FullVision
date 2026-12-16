// Every response header FullVision sets comes from netlify.toml's [[headers]]
// rules. _headers was folded in on Dec 3 2026 so no header is set in two places
// ("DENY, DENY" is not a valid X-Frame-Options). The pages' content policy is
// the edge function's, not here.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => readFileSync(resolve(ROOT, rel), 'utf8');

const ALL_PATHS = '/*';
const EXPECTED_HEADERS = [
  ['X-Frame-Options', 'DENY'],
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['Strict-Transport-Security', 'max-age=31536000; includeSubDomains'],
];

// netlify.toml's [[headers]] rules as [{ for, values: [[name, value]] }], in
// file order. Handles the shape this file uses: for = "..." then one
// [headers.values] table of Name = "value" lines.
function parseHeaderRules(text) {
  const rules = [];
  let current = null;
  let inValues = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('[')) {
      if (line === '[[headers]]') {
        current = { for: null, values: [] };
        rules.push(current);
        inValues = false;
      } else if (line === '[headers.values]' && current) {
        inValues = true;
      } else {
        current = null;
        inValues = false;
      }
      continue;
    }
    if (!current) continue;
    const m = line.match(/^([A-Za-z0-9-]+)\s*=\s*"(.*)"$/);
    if (!m) continue;
    if (inValues) current.values.push([m[1], m[2]]);
    else if (m[1] === 'for') current.for = m[2];
  }
  return rules;
}

const rules = parseHeaderRules(read('netlify.toml'));
const rulesFor = path => rules.filter(r => r.for === path);
const valuesFor = path => Object.fromEntries(rulesFor(path).flatMap(r => r.values));

describe('one place sets headers', () => {
  it('there is no _headers file, and the build does not copy one', () => {
    expect(existsSync(resolve(ROOT, '_headers'))).toBe(false);
    for (const script of ['build.sh', 'build-vite.sh']) expect(read('scripts/' + script)).not.toContain('_headers');
  });

  it('no path has two rules, so no header is ever sent twice', () => {
    const paths = rules.map(r => r.for);
    expect(paths.filter((p, i) => paths.indexOf(p) !== i)).toEqual([]);
  });

  it('every rule names a path and sets at least one header', () => {
    for (const r of rules) {
      expect(r.for, JSON.stringify(r)).toMatch(/^\//);
      expect(r.values.length, r.for).toBeGreaterThan(0);
    }
  });
});

describe('security headers', () => {
  it('the all-paths rule exists', () => {
    expect(rulesFor(ALL_PATHS)).toHaveLength(1);
  });

  it('the all-paths rule has exactly the four security headers', () => {
    expect(rulesFor(ALL_PATHS)[0].values).toEqual(EXPECTED_HEADERS);
  });

  it('no other rule sets a security header, so none is sent twice', () => {
    const names = EXPECTED_HEADERS.map(([n]) => n.toLowerCase());
    for (const r of rules) {
      if (r.for === ALL_PATHS) continue;
      for (const [name] of r.values) expect(names, r.for + ' ' + name).not.toContain(name.toLowerCase());
    }
  });
});

// Scripts, styles and JSON say Vary: Accept-Encoding, so no cache between the
// server and the browser hands a compressed-capable browser a copy it stored
// uncompressed (111 of the app's 123 files arrived whole on Nov 13, 2026).
describe('compressed and uncompressed copies are kept apart', () => {
  it('scripts, styles and JSON vary on Accept-Encoding', () => {
    for (const path of ['/**/*.js', '/**/*.css', '/**/*.json']) {
      expect(valuesFor(path)['Vary'], path).toBe('Accept-Encoding');
    }
  });
});

// The cache rules _headers used to carry, kept as they were sent live.
describe('cache rules', () => {
  it('top-level curriculum files keep a day', () => {
    expect(valuesFor('/curriculum_*.json')['Cache-Control']).toBe('public, max-age=86400');
    expect(valuesFor('/curriculum_data.js')['Cache-Control']).toBe('public, max-age=86400');
  });

  it('fonts, model weights and the Vite build’s files keep a year; pages are never kept', () => {
    expect(valuesFor('/assets/fonts/*.woff2')['Cache-Control']).toBe('public, max-age=31536000, immutable');
    expect(valuesFor('/models/transcribe/*/onnx/*')['Cache-Control']).toBe('public, max-age=31536000, immutable');
    // The Vite build's files are named after their contents (docs/plans/vite-plan.md).
    expect(valuesFor('/bundle/*')['Cache-Control']).toBe('public, max-age=31536000, immutable');
    expect(valuesFor('/**/*.html')['Cache-Control']).toBe('no-cache');
  });

  // Netlify's documentation does not say what two matching rules that set one header send, and the *.js and *.css
  // rules match bundle/ too. So those two set no Cache-Control: a file outside bundle/ gets Netlify's own, "public,
  // max-age=0, must-revalidate" (checked on every load, as before), and a file in bundle/ gets the one value.
  it('no script or stylesheet gets a Cache-Control from two rules: bundle/ a year, the rest Netlify’s own', () => {
    // A path pattern as this file writes them: "*" is any run of characters, "/**/" at least one folder.
    const matches = (pattern, path) =>
      new RegExp(
        '^' +
          pattern
            .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
            .replace('/**/', '/(?:[^/]+/)+')
            .replace(/\*/g, '.*') +
          '$',
      ).test(path);
    const cacheRules = path =>
      rules.filter(r => matches(r.for, path) && r.values.some(([n]) => n === 'Cache-Control')).map(r => r.for);
    for (const file of ['/bundle/app-C4OANh9S.js', '/bundle/app-BzIvW1ab.css', '/bundle/app-C4OANh9S.js.map'])
      expect(cacheRules(file), file).toEqual(['/bundle/*']);
    for (const file of ['/shared/device.js', '/teacher/styles.css', '/vendor/pdfjs/pdf.min.js', '/sw.js'])
      expect(cacheRules(file), file).toEqual([]);
    expect(cacheRules('/curriculum_data.js')).toEqual(['/curriculum_data.js']);
    expect(cacheRules('/assets/fonts/InterVariable-4.1.woff2')).toEqual(['/assets/fonts/*.woff2']);
  });
});

describe('the squeeze worker’s own policy (slice A12)', () => {
  it('lets the worker compile libopus and load only this site’s files', () => {
    expect(valuesFor('/shared/audio-squeeze-worker.js')['Content-Security-Policy']).toBe(
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'none'",
    );
  });

  it('is the only content policy netlify.toml sets: every page’s policy is the edge function’s', () => {
    const withPolicy = rules.filter(r => r.values.some(([n]) => n === 'Content-Security-Policy')).map(r => r.for);
    expect(withPolicy).toEqual(['/shared/audio-squeeze-worker.js']);
  });
});
