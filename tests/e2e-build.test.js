/**
 * Which build the browser specs run against (docs/plans/vite-plan.md, slices 2 and 5): unset it is dist/, the Vite
 * build Netlify deploys and CI's required checks test, and FV_BUILD=old builds and serves dist-old/, the old build of
 * source files. One switch, read by scripts/e2e-build.mjs (playwright.config.js, scripts/e2e-server.mjs, the specs)
 * and by scripts/build-e2e.sh.
 */
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { builtFile, distFolder, entryFile, needsSourceFiles, whichBuild } from '../scripts/e2e-build.mjs';

const read = rel => readFileSync(new URL('../' + rel, import.meta.url), 'utf-8');

describe('FV_BUILD, the one switch', () => {
  it('unset or empty is the Vite build in dist/, the default and what ships; old is dist-old/', () => {
    expect(whichBuild({})).toBe('vite');
    expect(whichBuild({ FV_BUILD: '' })).toBe('vite');
    expect(whichBuild({ FV_BUILD: 'old' })).toBe('');
    expect(distFolder({})).toBe('dist');
    expect(distFolder({ FV_BUILD: 'old' })).toBe('dist-old');
  });

  it('FV_DIST still names any folder, over the switch', () => {
    expect(distFolder({ FV_DIST: 'elsewhere' })).toBe('elsewhere');
    expect(distFolder({ FV_DIST: 'elsewhere', FV_BUILD: 'old' })).toBe('elsewhere');
  });

  it('any other value stops the run, so a typo never quietly tests the wrong build', () => {
    expect(() => whichBuild({ FV_BUILD: 'Old' })).toThrow("FV_BUILD must be old or unset, not 'Old'.");
    expect(() => whichBuild({ FV_BUILD: 'vite' })).toThrow('FV_BUILD must be old or unset'); // the default now
    expect(() => distFolder({ FV_BUILD: '1' })).toThrow('FV_BUILD must be old or unset');
  });

  it('scripts/build-e2e.sh refuses any other value before it builds anything', () => {
    const run = spawnSync('bash', ['scripts/build-e2e.sh'], {
      cwd: new URL('..', import.meta.url).pathname,
      env: { ...process.env, FV_BUILD: 'nope' },
      encoding: 'utf-8',
    });
    expect(run.status).toBe(2);
    expect(run.stderr).toContain("FV_BUILD must be old or unset, not 'nope'.");
    expect(run.stdout).toBe('');
  });

  it('scripts/build-e2e.sh builds each build with its own script and fills the credentials into that folder', () => {
    const sh = read('scripts/build-e2e.sh');
    expect(sh).toMatch(/'\) OUT=dist; bash "\$ROOT\/scripts\/build\.sh" ;;/);
    expect(sh).toMatch(/old\) OUT=dist-old; bash "\$ROOT\/scripts\/build-old\.sh" ;;/);
    // Every later line names the folder through $OUT, never dist/ itself.
    const after = sh.slice(sh.indexOf('esac'));
    expect(after.match(/\$ROOT\/\$OUT/g)).toHaveLength(2);
    expect(after).not.toMatch(/\$ROOT\/dist\b/);
  });

  it('the server and both Playwright configs take the switch from the environment and start a server of their own', () => {
    expect(read('scripts/e2e-server.mjs')).toContain('const DIST = join(ROOT, distFolder());');
    const config = read('playwright.config.js');
    expect(config).toMatch(/^whichBuild\(\);$/m); // called for its throw on a bad value; the scripts read the switch
    expect(config).toContain("command: 'npm run build:e2e && node scripts/e2e-server.mjs'");
    expect(config).toContain('env: { ...process.env, PORT: String(PORT) }');
    // A server left running on the other build is never reused.
    expect(config).toContain('reuseExistingServer: !process.env.CI && !process.env.PORT && !process.env.FV_BUILD');
    const perf = read('playwright.perf.config.js');
    expect(perf).toContain("command: 'npm run build:e2e && node scripts/e2e-server.mjs'");
    expect(perf).toContain('env: { ...process.env, PORT: String(PORT) }');
    expect(perf).toContain('reuseExistingServer: false');
  });
});

describe('needsSourceFiles, for a test of something only source files have', () => {
  const calls = build => {
    const seen = [];
    needsSourceFiles({ skip: (...args) => seen.push(args) }, 'it marks each module file as it runs', build);
    return seen;
  };

  it('skips on the Vite build and says why; skips nothing on the old build', () => {
    expect(calls('vite')).toEqual([[true, 'Not on the Vite build: it marks each module file as it runs.']]);
    expect(calls('')).toEqual([[false, 'Not on the Vite build: it marks each module file as it runs.']]);
  });

  it('with builtFile and entryFile below, is the only way a spec tells the builds apart: no spec reads FV_BUILD itself', () => {
    const specs = readdirSync(new URL('../e2e', import.meta.url)).filter(f => f.endsWith('.js'));
    expect(specs.filter(f => /FV_BUILD|whichBuild|distFolder/.test(read('e2e/' + f)))).toEqual([]);
  });

  it('every spec that calls it gives a reason', () => {
    const specs = readdirSync(new URL('../e2e', import.meta.url)).filter(f => f.endsWith('.js'));
    const calls = specs.flatMap(f => read('e2e/' + f).match(/needsSourceFiles\(test[^\n]*/g) || []);
    expect(calls.length).toBeGreaterThan(20);
    expect(calls.filter(c => !/^needsSourceFiles\(test, (['"])[^'"]{12,}\1\);$/.test(c))).toEqual([]);
  });
});

describe('builtFile and entryFile: where a build serves a source file', () => {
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

  it('on the old build every file is at its own address, an app .ts as the .js it was', () => {
    expect(builtFile('teacher/rubric-bank.ts', '', dir)).toBe('teacher/rubric-bank.js');
    expect(builtFile('/teacher/dash-overview.ts', '', dir)).toBe('/teacher/dash-overview.js');
    expect(builtFile('/shared/sentry-init.js', '', dir)).toBe('/shared/sentry-init.js');
  });

  it('on the Vite build: its own chunk, the chunk named for it, or itself when copied as written', () => {
    expect(builtFile('teacher/rubric-bank.ts', 'vite', dir)).toBe('bundle/rubric-bank-Cs.js');
    expect(builtFile('shared/calc.ts', 'vite', dir)).toBe('bundle/calc-Db.js');
    expect(builtFile('/shared/calc.ts', 'vite', dir)).toBe('/bundle/calc-Db.js');
    expect(builtFile('/vendor/qrcode.js', 'vite', dir)).toBe('/vendor/qrcode.js');
  });

  it('on the Vite build a file inside a bigger chunk has no address', () => {
    expect(builtFile('teacher/dash-overview.ts', 'vite', dir)).toBe(null);
    // Nor when scripts/build.sh carries the source file for tabs still on the old release: no built page loads it.
    writeFileSync(join(dir, 'teacher/dash-overview.ts'), '');
    expect(builtFile('teacher/dash-overview.ts', 'vite', dir)).toBe('teacher/dash-overview.ts');
    writeFileSync(join(dir, '.vite/carried.txt'), 'shared/x.js\nteacher/dash-overview.ts\n');
    expect(builtFile('teacher/dash-overview.ts', 'vite', dir)).toBe(null);
    expect(builtFile('/vendor/qrcode.js', 'vite', dir)).toBe('/vendor/qrcode.js');
    // The chunk named for a file is a script with no source of its own: never a page's entry or a stylesheet.
    expect(builtFile('shared/app.ts', 'vite', dir)).toBe('bundle/app-CZ.js');
    expect(builtFile('teacher/page-gradebook.ts', 'vite', dir)).toBe(null);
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
