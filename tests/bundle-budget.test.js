// scripts/bundle-budget.mjs on a small made-up build (no Vite run needed).
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lowered, overBudget, pageFiles, run } from '../scripts/bundle-budget.mjs';

const manifest = {
  'a.html': {
    file: 'bundle/a.js',
    isEntry: true,
    imports: ['_x.js', '_y.js'],
    dynamicImports: ['_z.js'],
    css: ['bundle/a.css'],
  },
  '_x.js': { file: 'bundle/x.js', imports: ['_y.js'] },
  '_y.js': { file: 'bundle/y.js', css: ['bundle/y.css'] },
  '_z.js': { file: 'bundle/z.js' },
};

function made(budget) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-budget-'));
  fs.mkdirSync(path.join(dir, '.vite'));
  fs.mkdirSync(path.join(dir, 'bundle'));
  fs.writeFileSync(path.join(dir, '.vite/manifest.json'), JSON.stringify(manifest));
  for (const f of ['a.js', 'a.css', 'x.js', 'y.js', 'y.css', 'z.js'])
    fs.writeFileSync(path.join(dir, 'bundle', f), f.repeat(50));
  const budgetDir = path.join(dir, 'budgets');
  fs.mkdirSync(budgetDir);
  if (budget) fs.writeFileSync(path.join(budgetDir, 'a.json'), JSON.stringify(budget));
  return { dist: dir, budgetDir };
}

describe('bundle budget', () => {
  it('counts a shared import once, includes css, ignores dynamic imports', () => {
    expect(pageFiles(manifest, 'a.html').sort()).toEqual(
      ['bundle/a.css', 'bundle/a.js', 'bundle/x.js', 'bundle/y.css', 'bundle/y.js'].sort(),
    );
  });

  it('names the page, the number, the limit and the biggest files when over', () => {
    const now = {
      bytes: 900,
      files: 3,
      biggest: [
        ['bundle/a.js', 500],
        ['bundle/b.js', 300],
        ['bundle/c.js', 100],
      ],
    };
    expect(overBudget('a.html', now, { bytes: 800, files: 3 })).toEqual([
      'a.html downloads 900 bytes to open; its budget is 800. Biggest files: bundle/a.js (500), bundle/b.js (300), bundle/c.js (100).',
    ]);
    expect(overBudget('a.html', now, { bytes: 900, files: 3 })).toEqual([]);
  });

  it('--update lowers a budget and never raises one', () => {
    expect(lowered({ bytes: 80, files: 9 }, { bytes: 100, files: 5 })).toEqual({ bytes: 80, files: 5 });
    const { dist, budgetDir } = made({ bytes: 1, files: 1 });
    expect(run({ dist, budgetDir, update: true }).code).toBe(1); // over: left alone
    expect(JSON.parse(fs.readFileSync(path.join(budgetDir, 'a.json'), 'utf8'))).toEqual({ bytes: 1, files: 1 });
    fs.writeFileSync(path.join(budgetDir, 'a.json'), JSON.stringify({ bytes: 99999, files: 5 }));
    expect(run({ dist, budgetDir, update: true }).code).toBe(0);
    const after = JSON.parse(fs.readFileSync(path.join(budgetDir, 'a.json'), 'utf8'));
    expect(after.bytes).toBeLessThan(99999);
    expect(after.files).toBe(5);
  });

  it('fails a page with no budget file, and says how to build when there is no build', () => {
    expect(run({ ...made(null) }).code).toBe(1);
    expect(run({ dist: '/nonexistent-fv' }).lines[0]).toMatch(/npm run build:vite/);
  });
});
