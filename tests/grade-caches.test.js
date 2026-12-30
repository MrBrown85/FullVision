/**
 * What shared/calc.ts keeps of the grades it has worked out. To work a class's grades out under a setting that is not
 * saved (data-api/classMoves.ts asIf), every cache is taken out and put back, so nothing it works out stays behind.
 */
import { appSource } from './helpers/app-source.js';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import './setup.js';
import { describe, expect, it } from 'vitest';

describe('the caches a grade is worked out into', () => {
  const body = (src, fn) => {
    const from = src.indexOf('function ' + fn + '(');
    return src.slice(from, src.indexOf('\n}\n', from));
  };
  const calc = appSource('shared/calc.ts');
  const declared = [...calc.matchAll(/^\s*(?:export )?var (_\w+Cache)\s*=\s*\{\};/gm)].map(m => m[1]);
  const swap = body(calc, '_swapProfCaches');

  it('are every cache calc.js keeps, read and put back in one place, so a new cache cannot be forgotten', () => {
    expect(declared.length).toBeGreaterThan(10);
    const read = [...swap.matchAll(/^\s*(_\w+),$/gm)].map(m => m[1]);
    const put = [...swap.matchAll(/^\s*(_\w+) = next\[(\d+)\];$/gm)].map(m => [m[1], Number(m[2])]);
    expect([...read].sort()).toEqual([...declared].sort());
    // Each cache goes back from the place in the set it was read into.
    expect(put).toEqual(read.map((n, i) => [n, i]));
  });

  it('are emptied by clearProfCache through the same swap', () => {
    expect(body(calc, 'clearProfCache')).toMatch(/\{\n\s*_swapProfCaches\(\);$/);
    clearProfCache();
    const was = _swapProfCaches();
    expect(was).toHaveLength(declared.length);
    expect(_swapProfCaches(was).every(c => Object.keys(c).length === 0)).toBe(true);
    expect(_courseLetterCache).toBe(was[declared.indexOf('_courseLetterCache')]);
  });

  it('are set by calc.js alone: no other app file sets one', () => {
    const setsOne = new RegExp('(?:^|[^.\\w$])(' + declared.join('|') + ')\\s*=(?!=)', 'm');
    const files = execFileSync('git', ['ls-files', 'shared', 'data-api', 'teacher-mobile', 's'], { encoding: 'utf8' })
      .split('\n')
      .filter(f => /\.(js|ts)$/.test(f) && !f.endsWith('.d.ts') && f !== 'shared/calc.ts');
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter(f => setsOne.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
});
