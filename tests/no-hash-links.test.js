/**
 * Links are plain paths. A "#/…" link left in the app would go nowhere: the
 * pages are addresses (/dashboard, /gradebook?course=…), not hashes.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(resolve(root, file), 'utf-8');

/* Setting the hash (`location.hash = …`), not comparing it (`location.hash === '#signup'`, shared/login-auth.ts). */
const SETS_HASH = /location\.hash\s*=(?!=)/;

describe('app links are plain paths', () => {
  it('catches a hash being set, not one being compared', () => {
    expect(SETS_HASH.test("location.hash = '#/dashboard';")).toBe(true);
    expect(SETS_HASH.test('window.location.hash=x')).toBe(true);
    expect(SETS_HASH.test("if (window.location.hash === '#signup') switchTab('signup');")).toBe(false);
    expect(SETS_HASH.test("if (location.hash == '#signup') go();")).toBe(false);
  });

  it('no "#/" route links in the scripts', () => {
    const offenders = [];
    for (const dir of ['shared', 'teacher-mobile']) {
      for (const file of readdirSync(join(root, dir))) {
        if (!/\.(js|ts)$/.test(file) || file.endsWith('.d.ts')) continue;
        read(join(dir, file))
          .split('\n')
          .forEach((line, i) => {
            if (/['"`]#\//.test(line) || SETS_HASH.test(line)) offenders.push(dir + '/' + file + ':' + (i + 1));
          });
      }
    }
    expect(offenders).toEqual([]);
  });
});
