// Every rule for the rebuild's code catches its planted mistake, and a clean page passes (docs/new-code.md). The
// tools run once, over a copy of the new folders' shape in a temporary folder that holds the sample and every plant.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkNewCode } from '../scripts/new-code/check.mjs';
import { tickProblems } from '../scripts/new-code/ticks.mjs';
import { copyProblems } from '../scripts/new-code/copies.mjs';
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

/* What a page may not draw itself when ui/ has it. */
const OWN_PARTS = [
  ['a dialog', 'OwnDialog', '<dialog open />', 'Use Box from ui/'],
  ['a box with a dialog role', 'OwnBox', '<div role="alertdialog" />', 'Use Box from ui/'],
  ['a menu', 'OwnMenu', '<div role="menu" />', 'Use ActionMenu, ChoiceMenu or PointMenu from ui/'],
  ['a list box', 'OwnSelect', '<select />', 'Use Picker from ui/'],
  ['a password box', 'OwnPassword', '<input type="password" />', 'Use Field from ui/'],
  ['a search box', 'OwnSearch', '<input type="search" />', 'Use SearchBox from ui/'],
  ['a menu from React Aria', 'OwnAriaMenu', '<Menu />', 'Use ActionMenu, ChoiceMenu or PointMenu from ui/', 'Menu'],
].map(([rule, name, drawn, says, taken]) => {
  const at = `features/sample/web/${name}.tsx`;
  const text = `${taken ? `import { ${taken} } from 'react-aria-components';\n` : ''}export const Planted = () => ${drawn};\n`;
  return { rule: `${rule} of the page's own`, at, says, files: { [at]: text } };
});
const MISTAKES = [...PLANTS, ...OWN_PARTS];

let clean, planted;
beforeAll(async () => {
  const all = Object.assign({}, SAMPLE, ...MISTAKES.map(p => p.files));
  [clean, planted] = await Promise.all([outputFor(SAMPLE), outputFor(all, UNUSED_PACKAGE)]);
}, 120000);

describe("the rebuild's code rules", () => {
  it('pass a clean page', () => {
    expect(clean).toBe('');
  });

  it.each(MISTAKES.map(p => [p.rule, p]))('catch %s', (_, { at, says }) => {
    const about = planted.split('\n').filter(l => l.includes(at));
    expect(about.join('\n')).toContain(says);
  });

  it('let the ticks owed a test only shrink', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'fv-ticks-'));
    try {
      mkdirSync(path.join(root, 'docs/plans'), { recursive: true });
      const { at, files } = PLANTS.find(p => p.at.includes('web-tick'));
      for (const [file, text] of Object.entries({
        [at]: files[at],
        'docs/plans/ticks-owed.json': '["Web web-tick A1"]',
      }))
        writeFileSync(path.join(root, file), text);
      const added = 'docs/plans/ticks-owed.json: "Web web-tick A1" was added. This file may only shrink.';
      expect(tickProblems(root, [])).toContain(added);
      expect(tickProblems(root, ['Web web-tick A1'])).not.toContain(added);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('the rule on copies', () => {
  const lines = (n, line) => Array.from({ length: n }, (_, i) => line(i)).join('\n');
  const code = n => lines(n, i => `  step(${i});`);
  function problems(text, second = 'app/b.ts') {
    const root = mkdtempSync(path.join(tmpdir(), 'fv-copies-'));
    try {
      const files = ['app/a.ts', second];
      for (const file of files) {
        mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        writeFileSync(path.join(root, file), `// ${file}\n${text}\n`);
      }
      return copyProblems(root, files);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  it('tells a long copy once, from its first line', () => {
    expect(problems(code(20))).toEqual([expect.stringMatching(/^app\/b\.ts:2: 20 lines .* app\/a\.ts:2\. Share it/)]);
  });

  it.each([
    ['a shorter run', code(7)],
    ['the same names from the door', `import {\n${lines(9, i => `  name${i},`)}\n} from './door.ts';`],
    ['a list of props', `interface Props {\n${lines(9, i => `  readonly on${i}: () => void;`)}\n}`],
    ['a comment', `/* The first line.\n${lines(9, i => `   Line ${i}.`)} */`],
    ['a test', code(9), 'features/x/tests/b.test.ts'],
    ['a story', code(9), 'ui/B.stories.tsx'],
  ])('leaves %s alone', (_, text, second) => {
    expect(problems(text, second)).toEqual([]);
  });
});
