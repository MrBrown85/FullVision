/**
 * scripts/split/load-order.mjs: as shared/data.ts and the files cut from it load, nothing reaches a name before it
 * is ready. A file reads a later file's names from the global table, which that file fills with its bridge, so a
 * statement that runs at load may only reach names whose file has loaded (docs/plans/data-split-map.md).
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkLoadOrder, loadOrderOf } from '../scripts/split/load-order.mjs';

const PART = `// @ts-check
export function save() {
  return tell();
}
export function tell() {
  return count + 1;
}
Object.assign(window, { save, tell });
`;
const big = (early, late) => `// @ts-check
import { save } from './part.ts';
export let count = 0;
${early}
Object.defineProperties(window, {
  count: { get: () => count, set: value => (count = value) },
});
${late}
`;

let dir;
afterEach(() => dir && rmSync(dir, { recursive: true, force: true }));
function found(text) {
  dir = mkdtempSync(join(tmpdir(), 'fv-load-order-'));
  mkdirSync(join(dir, 'shared'));
  writeFileSync(join(dir, 'shared/part.ts'), PART);
  writeFileSync(join(dir, 'shared/big.ts'), text);
  return checkLoadOrder(['shared/part.ts', 'shared/big.ts'], dir);
}

describe('the load order check', () => {
  it('finds a name reached through another file before the bridge has run', () => {
    expect(found(big('save();', ''))).toEqual([
      'shared/big.ts line 4, through save → tell: reads count before shared/big.ts has put it on the global table',
    ]);
  });

  it('passes the same call once the bridge has run', () => {
    expect(found(big('', 'save();'))).toEqual([]);
  });
});

describe('shared/data.ts and the files cut from it', () => {
  it('load in one order everywhere, and reach no name before it is ready', () => {
    const { files, problems } = loadOrderOf('shared/data.ts');
    expect(problems).toEqual([]);
    expect(checkLoadOrder(files)).toEqual([]);
  });
});
