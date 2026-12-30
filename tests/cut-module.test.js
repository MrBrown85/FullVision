/**
 * scripts/split/cut-module.mjs: one part of a module moves to its own file as text, with its imports, its bridge
 * lines and its type declarations, and the proof tells a move from a change (docs/plans/data-split-map.md).
 */
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { cut, proveSplit } from '../scripts/split/cut-module.mjs';

const BIG = `// @ts-check
import { helper, other } from './helper.ts';

export interface Row {
  id: string;
}

/* How many. */
export let count = 0;
const limit: number = helper(3);

export function bump(row: Row) {
  count += 1;
  return other(row.id) + limit + later(row);
}

export function later(row: Row): number {
  return count > 9 ? bump(row) : count;
}

window.addEventListener('load', () => later({ id: 'a' }));

Object.assign(window, { bump, later });

Object.defineProperties(window, {
  count: { get: () => count, set: value => (count = value) },
});
`;
const FILES = {
  'shared/big.ts': BIG,
  'shared/user.ts':
    "import { bump, later } from './big.ts';\nexport const row: import('./big.ts').Row = { id: 'b' };\nbump(row) + later(row);\n",
  'teacher-mobile/entry.js': "import '../shared/helper.ts';\nimport '../shared/big.ts';\n",
  'types/globals/shared/big.d.ts':
    "declare var bump: typeof import('../../../shared/big.ts').bump;\ndeclare var later: typeof import('../../../shared/big.ts').later;\ndeclare var count: typeof import('../../../shared/big.ts').count;\n",
  'plan.json': JSON.stringify({ 'big-count.ts': ['count', 'limit', 'bump'], 'big.ts': ['later', '~addEventListener'] }),
};

let root;
function repo(files = FILES) {
  root = mkdtempSync(join(tmpdir(), 'cut-module-'));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  }
  return rel => readFileSync(join(root, rel), 'utf8');
}
const run = () =>
  cut({
    root,
    rel: 'shared/big.ts',
    planPath: 'plan.json',
    part: 'big-count.ts',
    about: 'The count.',
    files: Object.keys(FILES),
  });
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('cutting a part out of a module', () => {
  it('moves the statements with their comments, types, imports and bridge lines', () => {
    const read = repo();
    run();
    const part = read('shared/big-count.ts');
    expect(part).toContain("import { helper, other } from './helper.ts';");
    expect(part).toContain('export interface Row {');
    expect(part).toContain('/* How many. */\nexport let count = 0;\nconst limit: number = helper(3);');
    expect(part).toContain('return other(row.id) + limit + later(row);');
    expect(part).toMatch(/Object\.assign\(window, \{\s*bump,\s*\}\);/);
    expect(part).toContain('count: { get: () => count, set: value => (count = value) },');
    expect(part).not.toContain("from './big.ts'"); // what stays is read as a global, never imported back
  });

  it('leaves the module importing what it still reads, and nothing it no longer does', () => {
    const read = repo();
    run();
    const rest = read('shared/big.ts');
    expect(rest).toContain("import { bump } from './big-count.ts';");
    expect(rest).toContain("import type { Row } from './big-count.ts';");
    expect(rest).not.toContain('./helper.ts');
    expect(rest).not.toContain('export let count');
    expect(rest).toMatch(/Object\.assign\(window, \{\s*later\s*\}\);/);
    expect(rest).toContain("window.addEventListener('load'");
  });

  it('points every other file, list and declaration at the new file, and takes the part off the plan', () => {
    const read = repo();
    run();
    expect(read('shared/user.ts')).toContain(
      "import { later } from './big.ts';\nimport { bump } from './big-count.ts';",
    );
    expect(read('shared/user.ts')).toContain("import('./big-count.ts').Row");
    expect(read('teacher-mobile/entry.js')).toBe(
      "import '../shared/helper.ts';\nimport '../shared/big-count.ts';\nimport '../shared/big.ts';\n",
    );
    expect(read('types/globals/shared/big.d.ts')).toBe(
      "declare var later: typeof import('../../../shared/big.ts').later;\n",
    );
    expect(read('types/globals/shared/big-count.d.ts')).toContain(
      "declare var count: typeof import('../../../shared/big-count.ts').count;",
    );
    expect(Object.keys(JSON.parse(read('plan.json')))).toEqual(['big.ts']);
  });

  it('refuses a part that needs a name which stays and is not on the global table', () => {
    repo({
      ...FILES,
      'shared/big.ts': BIG.replace('Object.assign(window, { bump, later });', 'Object.assign(window, { bump });'),
    });
    expect(run).toThrow('big-count.ts needs later, which stays and is not on the global table');
  });

  it('refuses a part that reads, as it loads, a name which stays', () => {
    repo({ ...FILES, 'shared/big.ts': BIG.replace('helper(3);', 'helper(3) + later.length;') });
    expect(run).toThrow('big-count.ts reads later as it loads');
  });
});

describe('proving a split', () => {
  it('passes when every statement and bridge line is where it was or in the new file', () => {
    const read = repo();
    run();
    const after = { 'shared/big.ts': read('shared/big.ts'), 'shared/big-count.ts': read('shared/big-count.ts') };
    expect(proveSplit({ 'shared/big.ts': BIG }, after)).toEqual([]);
  });

  it('fails when a statement changed, went missing, or its bridge line did', () => {
    const read = repo();
    run();
    const part = read('shared/big-count.ts');
    const rest = read('shared/big.ts');
    const prove = (p, r) => proveSplit({ 'shared/big.ts': BIG }, { 'shared/big.ts': r, 'shared/big-count.ts': p });
    expect(prove(part.replace('count += 1;', 'count += 2;'), rest).join('\n')).toContain('export function bump');
    expect(prove(part, rest.replace(/window\.addEventListener[^\n]*\n/, '')).join('\n')).toContain('now 0×');
    expect(prove(part.replace('set: value => (count = value)', 'set: () => {}'), rest).join('\n')).toContain(
      'defineProperties: count',
    );
  });

  it('fails when statements of one file change their order', () => {
    const two = 'export function a() {}\nexport function b() {}\n';
    expect(
      proveSplit({ 'shared/x.ts': two }, { 'shared/x.ts': 'export function b() {}\nexport function a() {}\n' }),
    ).toEqual(["shared/x.ts: out of shared/x.ts's order: export function a() {}"]);
  });
});
