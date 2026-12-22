/**
 * The map for splitting shared/data.ts (docs/plans/data-split-map.md) is held to the code.
 *
 * docs/plans/data-split-map.json names the part each top-level name of the file goes to. Every name is in exactly
 * one part, no new file would be over a new file's limit, and no part sets a variable another part holds unless
 * that variable has a setter on the global table (the moved text could not set it otherwise). So a name added to
 * data.ts is placed in the same pull request, and a part that moves out comes off the list with it. When only
 * "data.ts" is left on the list the split is done, and this test and the list go.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkPlan, describeModule } from '../scripts/split/module-map.mjs';

const ROOT = new URL('../', import.meta.url).pathname;

describe('the map for splitting shared/data.ts', () => {
  it('places every name of the file once, in a part that fits', () => {
    const plan = JSON.parse(readFileSync(ROOT + 'docs/plans/data-split-map.json', 'utf8'));
    const report = checkPlan(describeModule(ROOT + 'shared/data.ts', { withUsers: false }), plan);
    expect(report.problems.join('\n')).toBe('');
  });
});
