/**
 * The build the browser specs run against: dist/, the Vite build Netlify deploys (docs/plans/vite-plan.md), and how a
 * spec finds a source file in it (scripts/e2e-build.mjs).
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { builtFile, distFolder, entryFile } from '../scripts/e2e-build.mjs';

const read = rel => readFileSync(new URL('../' + rel, import.meta.url), 'utf-8');

describe('the build under test', () => {
  it('is dist/, or the folder FV_DIST names', () => {
    expect(distFolder({})).toBe('dist');
    expect(distFolder({ FV_DIST: 'elsewhere' })).toBe('elsewhere');
  });

  it('is made by scripts/build.sh, as Netlify makes it, and served by a server of its own when PORT is set', () => {
    expect(read('scripts/build-e2e.sh')).toContain('bash "$ROOT/scripts/build.sh"');
    expect(read('scripts/e2e-server.mjs')).toContain('const DIST = join(ROOT, distFolder());');
    const config = read('playwright.config.js');
    expect(config).toContain("command: 'npm run build:e2e && node scripts/e2e-server.mjs'");
    // Today's app is on today's layer, whichever the run is on (FV_LAYER, docs/testing.md).
    expect(config).toContain("env: { ...process.env, PORT: String(PORT), FV_LAYER: '' }");
    expect(config).toContain('reuseExistingServer: !process.env.CI && !process.env.PORT');
    const perf = read('playwright.perf.config.js');
    expect(perf).toContain("command: 'npm run build:e2e && node scripts/e2e-server.mjs'");
    expect(perf).toContain('env: { ...process.env, PORT: String(PORT) }');
    expect(perf).toContain('reuseExistingServer: false');
  });
});

describe('builtFile and entryFile: where the build serves a source file', () => {
  // A Vite build in small: one file loaded on demand, one shared chunk named for its file, one file copied as written.
  const dir = mkdtempSync(join(tmpdir(), 'fv-built-'));
  mkdirSync(join(dir, '.vite'));
  mkdirSync(join(dir, 'vendor'));
  mkdirSync(join(dir, 'teacher'));
  writeFileSync(join(dir, 'vendor/qrcode.js'), '');
  writeFileSync(
    join(dir, 'teacher/app.html'),
    '<script src="/shared/entry-guard.js"></script>\n<script data-fv-entry type="module" crossorigin src="/bundle/app-C4.js"></script>',
  );
  writeFileSync(
    join(dir, '.vite/manifest.json'),
    JSON.stringify({
      'teacher/app.html': { file: 'bundle/app-C4.js', name: 'app', src: 'teacher/app.html', isEntry: true },
      '_app-CZ.js': { file: 'bundle/app-CZ.js', name: 'app' },
      '_app-NR.css': { file: 'bundle/app-NR.css', name: 'app' },
      'teacher/rubric-bank.ts': {
        file: 'bundle/rubric-bank-Cs.js',
        name: 'rubric-bank',
        src: 'teacher/rubric-bank.ts',
      },
      '_calc-Db.js': { file: 'bundle/calc-Db.js', name: 'calc' },
    }),
  );

  it('is its own chunk, the chunk named for it, or itself when copied as written', () => {
    expect(builtFile('teacher/rubric-bank.ts', dir)).toBe('bundle/rubric-bank-Cs.js');
    expect(builtFile('shared/calc.ts', dir)).toBe('bundle/calc-Db.js');
    expect(builtFile('/shared/calc.ts', dir)).toBe('/bundle/calc-Db.js');
    expect(builtFile('/vendor/qrcode.js', dir)).toBe('/vendor/qrcode.js');
  });

  it('a file inside a bigger chunk has no address', () => {
    expect(builtFile('teacher/dash-overview.ts', dir)).toBe(null);
    // The chunk named for a file is a script with no source of its own: never a page's entry or a stylesheet.
    expect(builtFile('shared/app.ts', dir)).toBe('bundle/app-CZ.js');
    expect(builtFile('teacher/page-gradebook.ts', dir)).toBe(null);
  });

  it("entryFile reads the page's one entry from its own tag", () => {
    expect(entryFile('teacher/app.html', dir)).toBe('/bundle/app-C4.js');
    expect(entryFile('vendor/qrcode.js', dir)).toBe('');
  });

  it('no spec asks for either as its file loads: the list of tests is read before any build exists', () => {
    const specs = readdirSync(new URL('../e2e', import.meta.url)).filter(f => f.endsWith('.js'));
    const atLoad = specs.flatMap(f =>
      read('e2e/' + f)
        .split('\n')
        .filter(line => /^(const|let|var) [^=]*=(?![^=]*=>).*\b(builtFile|entryFile)\(/.test(line))
        .map(line => f + ': ' + line),
    );
    expect(atLoad).toEqual([]);
  });
});
