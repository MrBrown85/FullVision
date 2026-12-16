/**
 * Which build the browser specs run against (docs/plans/vite-plan.md, slice 2): FV_BUILD=vite builds and serves
 * dist-vite/, and unset it is dist/, the build Netlify deploys and CI's required checks test. One switch, read by
 * scripts/e2e-build.mjs (playwright.config.js, scripts/e2e-server.mjs, the specs) and by scripts/build-e2e.sh.
 */
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { distFolder, needsServiceWorker, NO_WORKER_YET, whichBuild } from '../scripts/e2e-build.mjs';

const read = rel => readFileSync(new URL('../' + rel, import.meta.url), 'utf-8');

describe('FV_BUILD, the one switch', () => {
  it('unset or empty is dist/, the default; vite is dist-vite/', () => {
    expect(whichBuild({})).toBe('');
    expect(whichBuild({ FV_BUILD: '' })).toBe('');
    expect(whichBuild({ FV_BUILD: 'vite' })).toBe('vite');
    expect(distFolder({})).toBe('dist');
    expect(distFolder({ FV_BUILD: 'vite' })).toBe('dist-vite');
  });

  it('FV_DIST still names any folder, over the switch', () => {
    expect(distFolder({ FV_DIST: 'elsewhere' })).toBe('elsewhere');
    expect(distFolder({ FV_DIST: 'elsewhere', FV_BUILD: 'vite' })).toBe('elsewhere');
  });

  it('any other value stops the run, so a typo never quietly tests dist/', () => {
    expect(() => whichBuild({ FV_BUILD: 'Vite' })).toThrow("FV_BUILD must be vite or unset, not 'Vite'.");
    expect(() => distFolder({ FV_BUILD: '1' })).toThrow('FV_BUILD must be vite or unset');
  });

  it('scripts/build-e2e.sh refuses any other value before it builds anything', () => {
    const run = spawnSync('bash', ['scripts/build-e2e.sh'], {
      cwd: new URL('..', import.meta.url).pathname,
      env: { ...process.env, FV_BUILD: 'nope' },
      encoding: 'utf-8',
    });
    expect(run.status).toBe(2);
    expect(run.stderr).toContain("FV_BUILD must be vite or unset, not 'nope'.");
    expect(run.stdout).toBe('');
  });

  it('scripts/build-e2e.sh builds each build with its own script and fills the credentials into that folder', () => {
    const sh = read('scripts/build-e2e.sh');
    expect(sh).toMatch(/'\) OUT=dist; bash "\$ROOT\/scripts\/build\.sh" ;;/);
    expect(sh).toMatch(/vite\) OUT=dist-vite; bash "\$ROOT\/scripts\/build-vite\.sh" ;;/);
    // Every later line names the folder through $OUT, never dist/ itself.
    const after = sh.slice(sh.indexOf('esac'));
    expect(after.match(/\$ROOT\/\$OUT/g)).toHaveLength(2);
    expect(after).not.toMatch(/\$ROOT\/dist\b/);
  });

  it('the server and both Playwright configs take the switch from the environment and start a server of their own', () => {
    expect(read('scripts/e2e-server.mjs')).toContain('const DIST = join(ROOT, distFolder());');
    const config = read('playwright.config.js');
    expect(config).toContain('const BUILD = whichBuild();');
    expect(config).toContain("command: 'npm run build:e2e && node scripts/e2e-server.mjs'");
    expect(config).toContain('env: { ...process.env, PORT: String(PORT) }');
    // A server left running on the other build is never reused.
    expect(config).toContain('reuseExistingServer: !process.env.CI && !process.env.PORT && !BUILD');
    const perf = read('playwright.perf.config.js');
    expect(perf).toContain("command: 'npm run build:e2e && node scripts/e2e-server.mjs'");
    expect(perf).toContain('env: { ...process.env, PORT: String(PORT) }');
    expect(perf).toContain('reuseExistingServer: false');
  });
});

describe('needsServiceWorker, for the specs that cannot pass on the Vite build until slice 3', () => {
  const calls = build => {
    const seen = [];
    needsServiceWorker({ skip: (...args) => seen.push(args) }, build);
    return seen;
  };

  it('skips on the Vite build, with the reason', () => {
    expect(calls('vite')).toEqual([[true, NO_WORKER_YET]]);
    expect(NO_WORKER_YET).toContain('slice 3');
  });

  it('skips nothing on dist/', () => {
    expect(calls('')).toEqual([[false, NO_WORKER_YET]]);
  });

  it('is the only way a spec tells the builds apart: no spec reads FV_BUILD itself', () => {
    const specs = readdirSync(new URL('../e2e', import.meta.url)).filter(f => f.endsWith('.js'));
    expect(specs.filter(f => /FV_BUILD|whichBuild|distFolder/.test(read('e2e/' + f)))).toEqual([]);
  });
});
