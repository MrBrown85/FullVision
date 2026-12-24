// Every rule for the rebuild's code catches its planted mistake, and a clean page passes (docs/new-code.md). The
// tools run once, over a copy of the new folders' shape in a temporary folder that holds the sample and every plant.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkNewCode } from '../scripts/new-code/check.mjs';
import { PLANTS, SAMPLE, UNUSED_PACKAGE } from './new-code-rules/plants.js';

const REPO = path.resolve(import.meta.dirname, '..');
const SETTINGS = ['.oxlintrc.json', '.stylelintrc.json', 'tsconfig.new-code.json', 'tsconfig.model.json', 'knip.json'];

async function outputFor(files, packages = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'fv-new-code-'));
  try {
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), text);
    }
    for (const f of SETTINGS) copyFileSync(path.join(REPO, f), path.join(root, f));
    for (const d of ['node_modules', 'scripts']) symlinkSync(path.join(REPO, d), path.join(root, d));
    writeFileSync(
      path.join(root, 'package.json'),
      JSON.stringify({
        name: 'planted',
        type: 'module',
        dependencies: { react: '*', ...packages },
        devDependencies: { '@types/react': '*' },
      }),
    );
    const results = await checkNewCode({ root });
    return results
      .map(r => r.problems)
      .filter(Boolean)
      .join('\n');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

let clean, planted;
beforeAll(async () => {
  const all = Object.assign({}, SAMPLE, ...PLANTS.map(p => p.files));
  [clean, planted] = await Promise.all([outputFor(SAMPLE), outputFor(all, UNUSED_PACKAGE)]);
}, 120000);

describe("the rebuild's code rules", () => {
  it('pass a clean page', () => {
    expect(clean).toBe('');
  });

  it.each(PLANTS.map(p => [p.rule, p]))('catch %s', (_, { at, says }) => {
    const about = planted.split('\n').filter(l => l.includes(at));
    expect(about.join('\n')).toContain(says);
  });
});
