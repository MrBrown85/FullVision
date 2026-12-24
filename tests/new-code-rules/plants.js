// One planted mistake per rule for the rebuild's code (docs/new-code.md). Each is a small file of its own beside a
// clean page, SAMPLE. `at` is the file that must be reported, `says` part of what is said about it.
const lines = (n, line) => Array.from({ length: n }, (_, i) => line(i)).join('\n') + '\n';
const list = (tests, web, mac = '') =>
  `**Its tests:** ${tests}.\n\n| # | What it does | Today's proof | Web | Mac |\n| - | - | - | - | - |\n| A1 | Opens on Scores | None found | ${web} | ${mac} |\n`;
const component = body => `export function Planted() {\n${body}\n}\n`;

/** A page as the rules want it. None of these files may be reported. */
export const SAMPLE = {
  'shared/marks.ts': `export const loose = (window as any).legacy;\nexport function level(mark: number): string {\n  return mark.toFixed(1);\n}\n`,
  'data-api/ids.ts': `declare const kind: unique symbol;\nexport type StudentId = string & { readonly [kind]: 'student' };\n`,
  'data-api/layer.ts': `import '../shared/marks.ts';\n`,
  'data-api/marks.ts': `import './layer.ts';\nimport { level } from '../shared/marks.ts';\nimport type { StudentId } from './ids.ts';\n\nexport interface Mark {\n  studentId: StudentId;\n  mark: number;\n}\nexport const showMark = (m: Mark): string => level(m.mark);\nexport const saveMark = async (m: Mark): Promise<void> => {\n  await Promise.resolve(m);\n};\n`,
  'ui/Button.tsx': `import styles from './Button.module.css';\n\nexport function Button({ label, onPress }: { label: string; onPress: () => void }) {\n  return (\n    <button type="button" className={styles['button']} onClick={onPress}>\n      {label}\n    </button>\n  );\n}\n`,
  'ui/Button.stories.tsx': `import { Button } from './Button.tsx';\n\nexport default { component: Button };\n`,
  'ui/Button.module.css': `.button {\n  color: var(--text);\n  padding: 10px var(--space-3);\n}\n`,
  'ui/css.d.ts': `declare module '*.module.css' {\n  const classes: Record<string, string>;\n  export default classes;\n}\n`,
  'features/sample/model/rows.ts': `import type { Mark } from '../../../data-api/marks.ts';\n\nexport const passing = (marks: readonly Mark[]): Mark[] => marks.filter(m => m.mark >= 2);\n`,
  'features/sample/tests/rows.test.ts': `import { passing } from '../model/rows.ts';\n\nif (passing([]).length) throw new Error('none expected');\n`,
  'features/sample/web/Rows.tsx': `import { useState } from 'react';\nimport { saveMark, showMark, type Mark } from '../../../data-api/marks.ts';\nimport { Button } from '../../../ui/Button.tsx';\nimport { passing } from '../model/rows.ts';\n\nexport function Rows({ marks, onError }: { marks: Mark[]; onError: (e: unknown) => void }) {\n  const [open, setOpen] = useState(false);\n  const first = marks[0];\n  return (\n    <div>\n      <Button label="Show" onPress={() => setOpen(!open)} />\n      {open && passing(marks).map(m => <p key={m.studentId}>{showMark(m)}</p>)}\n      {first && <Button label="Save" onPress={() => { saveMark(first).catch(onError); }} />}\n    </div>\n  );\n}\n`,
  'docs/plans/sample-parity.md': list('`e2e/new-sample.spec.js`, `ios/Sample*.swift`', '✓', '✓'),
  'e2e/new-sample.spec.js': `test('opens (A1-A2)', () => {\n  expect(1).toBe(1);\n});\n`,
  'ios/SampleTests.swift': `  // A1: it opens on Scores.\n  @Test func opens() { #expect(true) }\n`,
  'app/main.tsx': `import { Rows } from '../features/sample/web/Rows.tsx';\n\nconst page = <Rows marks={[]} onError={e => console.error(e)} />;\nif (!page) throw new Error('no page');\n`,
};

const plant = (rule, at, text, says, also = {}) => ({ rule, at, says, files: { [at]: text, ...also } });

/* Tests that name A1 and prove nothing: empty, turned off, or commented out. */
const CHECK = '{ expect(1).toBe(1); }';
const NO_PROOF = [
  ['an empty test', 'js', `test('opens (A1)', () => {});`],
  ['a test whose check is a comment and a string', 'js', `test('opens (A1)', () => { /* ${CHECK} */ '${CHECK}'; });`],
  ['an expect with no matcher', 'js', `test('opens (A1)', () => { expect(1); });`],
  ...['it.skip', 'test.skip', 'test.fixme', 'test.fail', 'it.todo', 'xit', 'it.skipIf(true)', 'it.skip.each([1])'].map(
    call => [`a test under ${call}`, 'js', `${call}('opens (A1)', () => ${CHECK});`],
  ),
  ['a test todo with no body', 'js', `test.todo('opens (A1)');`],
  ['a test in a skipped describe', 'js', `describe.skip('page', () => { it('opens (A1)', () => ${CHECK}); });`],
  ['a test skipped by its options', 'js', `it('opens (A1)', { skip: true }, () => ${CHECK});`],
  ['a test that skips itself', 'js', `test('opens (A1)', () => { test.skip(); expect(1).toBe(1); });`],
  ['a test commented out', 'js', `// test('opens (A1)', () => ${CHECK});`],
  ['a test commented out as a block', 'js', `/*\ntest('opens (A1)', () => ${CHECK});\n*/`],
  ['a test inside a string', 'js', `const text = \`\ntest('opens (A1)', () => ${CHECK});\n\`;`],
  ['an empty Swift test', 'swift', `@Test("A1: opens") func opens() { /* #expect(true) */ }`],
  ['a disabled Swift test', 'swift', `@Test("A1: opens", .disabled()) func opens() { #expect(true) }`],
  [
    'a test in a disabled Swift suite',
    'swift',
    `@Suite(.disabled()) struct S {\n@Test("A1: a") func a() { #expect(true) }\n}`,
  ],
  [
    'a Swift test commented out',
    'swift',
    `// @Test("A1: opens") func opens() { #expect(true) }\n@Test func other() { #expect(true) }`,
  ],
  ['a Swift test commented out as a block', 'swift', `/*\n@Test("A1: opens") func opens() { #expect(true) }\n*/`],
].map(([rule, kind, text], i) => {
  const test = `e2e/no-proof-${i}.${kind === 'js' ? 'spec.js' : 'swift'}`;
  const ticks = kind === 'js' ? ['✓', ''] : ['', '✓'];
  return plant(
    `a tick on ${rule}`,
    `docs/plans/no-proof-${i}-parity.md`,
    list(`\`${test}\``, ...ticks),
    'test names this line',
    {
      [test]: text + '\n',
    },
  );
});

/** A package the planted copy lists and nothing uses. */
export const UNUSED_PACKAGE = { 'left-over-package': '*' };

export const PLANTS = [
  // Structure
  plant(
    'a file over 400 lines',
    'ui/Long.ts',
    lines(401, i => `export const n${i} = ${i};`),
    'max-lines)',
  ),
  plant(
    'a function over 50 lines',
    'ui/longFunction.ts',
    `export function long(): number {\n  let n = 0;\n${lines(50, () => '  n += 1;')}  return n;\n}\n`,
    'max-lines-per-function',
  ),
  plant(
    'a screen that reaches past the door',
    'features/sample/web/PastDoor.tsx',
    `import { level } from '../../../shared/marks.ts';\nexport const shown = level(3);\n`,
    'Only data-api/ may import shared/',
  ),
  plant(
    'a shared file used with nothing to start it',
    'data-api/unstarted.ts',
    `import { level } from '../shared/marks.ts';\nexport const shown = level(3);\n`,
    "Put import './layer.ts'; above this",
  ),
  plant(
    'a shared file ahead of what starts it',
    'data-api/tooEarly.ts',
    `export { level } from '../shared/marks.ts';\nimport './layer.ts';\n`,
    "Put import './layer.ts'; above this",
  ),
  plant(
    'a type taken past the door',
    'features/sample/web/pastDoorType.ts',
    `export type M = typeof import('../../../shared/marks.ts');\n`,
    'Only data-api/ may import shared/',
  ),
  plant(
    'a feature that imports another',
    'features/other/web/Other.tsx',
    `export { Rows } from '../../sample/web/Rows.tsx';\n`,
    'never imports another feature',
  ),
  plant(
    'a shared part that imports a feature',
    'ui/Upward.tsx',
    `export { Rows } from '../features/sample/web/Rows.tsx';\n`,
    'ui/ may not import features/',
  ),
  plant(
    'two files that import each other',
    'ui/ring.ts',
    `import { b } from './ringBack.ts';\nexport const a = (): number => b();\n`,
    'no-cycle',
    { 'ui/ringBack.ts': `import { a } from './ring.ts';\nexport const b = (): number => a();\n` },
  ),
  plant(
    'a name put on window',
    'ui/onWindow.ts',
    `(window as unknown as { x: number }).x = 1;\n`,
    'Nothing new goes on window',
  ),
  plant(
    'names assigned onto window',
    'ui/assignWindow.ts',
    `Object.assign(window, { planted: 1 });\n`,
    'Nothing new goes on window',
  ),
  plant(
    'a global declared',
    'ui/declareGlobal.ts',
    `declare global {\n  interface Window {\n    planted: number;\n  }\n}\nexport {};\n`,
    'Nothing new goes on window',
  ),
  plant(
    'a page rule that uses the browser',
    'features/sample/model/usesPage.ts',
    `export const title = (): string => document.title;\n`,
    "Cannot find name 'document'",
  ),
  plant(
    'a page rule that imports a screen',
    'features/sample/model/usesScreen.ts',
    `export { Rows } from '../web/Rows.tsx';\n`,
    'may not import a screen',
  ),
  plant(
    'a page rule that imports React',
    'features/sample/model/usesReact.ts',
    `export { useState } from 'react';\n`,
    'may not import React',
  ),
  plant('a file named for nothing', 'ui/helpers.ts', `export const x = 1;\n`, 'Name a file for what it does'),
  plant('a new file in JavaScript', 'ui/plain.js', `export const y = 1;\n`, 'New code is TypeScript'),

  // Types
  plant('any', 'ui/any.ts', `export const f = (x: any): number => Number(x);\n`, 'no-explicit-any'),
  plant(
    'server data used unchecked',
    'data-api/unchecked.ts',
    `export const n: { a: number } = JSON.parse('{}');\n`,
    'no-unsafe-assignment',
  ),
  plant(
    'server data waved through',
    'data-api/waved.ts',
    `export const read = (t: unknown): { a: number } => t as { a: number };\n`,
    'no-unsafe-type-assertion',
  ),
  plant(
    'a type error silenced with no reason',
    'ui/silenced.ts',
    `// @ts-expect-error\nexport const n: number = 'x';\n`,
    'ban-ts-comment',
  ),
  plant(
    '"not there" waved away',
    'ui/bang.ts',
    `export const first = (a: string[]): string => a[0]!;\n`,
    'no-non-null-assertion',
  ),
  plant(
    'a list looked up without "not there"',
    'ui/lookup.ts',
    `export const first = (a: string[]): string => a[0];\n`,
    "'string | undefined' is not assignable",
  ),
  plant(
    'a lint rule switched off with no reason',
    'ui/quiet.ts',
    `// oxlint-disable-next-line no-console\nconsole.log(1);\nexport {};\n`,
    'Say why the rule is switched off',
  ),
  plant(
    'a lint rule switched off for a whole file',
    'ui/quietFile.ts',
    `/* oxlint-disable eqeqeq -- it was in the way today */\nexport const same = (a: string, b: string): boolean => a == b;\n`,
    'never a whole file',
  ),
  plant(
    'an id typed as plain text',
    'data-api/plainId.ts',
    `export const open = (studentId: string): string => studentId;\n`,
    'its own id type',
  ),
  plant(
    "a class's id used as a student's",
    'data-api/mixedIds.ts',
    `import type { StudentId } from './ids.ts';\ndeclare const kind: unique symbol;\ntype ClassId = string & { readonly [kind]: 'class' };\nexport const swap = (id: ClassId): StudentId => id;\n`,
    "'ClassId' is not assignable to type 'StudentId'",
  ),
  plant(
    'a case left out',
    'ui/cases.ts',
    `export function say(l: 'a' | 'b'): void {\n  switch (l) {\n    case 'a':\n      break;\n  }\n}\n`,
    'switch-exhaustiveness-check',
  ),

  // React
  plant(
    'a hook inside a condition',
    'ui/HookIf.tsx',
    `import { useState } from 'react';\nexport function Planted({ on }: { on: boolean }) {\n  if (on) useState(1);\n  return null;\n}\n`,
    'rules-of-hooks',
  ),
  plant(
    'an effect that misses what it uses',
    'ui/Effect.tsx',
    `import { useEffect } from 'react';\nexport function Planted({ n }: { n: number }) {\n  useEffect(() => {\n    document.title = String(n);\n  }, []);\n  return null;\n}\n`,
    'exhaustive-deps',
  ),
  plant(
    'fetching in a screen',
    'features/sample/web/Fetches.tsx',
    component(`  return <button type="button" onClick={() => fetch('/x').catch(() => null)} />;`),
    'Read and save through data-api/',
  ),
  plant(
    'keeping data in a screen',
    'features/sample/web/keeps.ts',
    `export const keep = (): void => localStorage.setItem('a', 'b');\n`,
    'Keep data through data-api/',
  ),
  plant(
    'raw HTML in React',
    'ui/Danger.tsx',
    component(`  return <p dangerouslySetInnerHTML={{ __html: '<b>x</b>' }} />;`),
    'no-danger',
  ),
  plant(
    'raw HTML set by hand',
    'ui/inner.ts',
    `export const put = (el: HTMLElement, t: string): void => {\n  el.innerHTML = t;\n};\n`,
    'No raw HTML',
  ),
  plant(
    'a colour written in code',
    'ui/Colour.tsx',
    component(`  return <p style={{ color: '#ff0000' }}>x</p>;`),
    'Use a colour token',
  ),
  plant('a colour written in CSS', 'ui/hex.css', `.a {\n  color: #ff0000;\n}\n`, 'Use a colour token'),
  plant('a colour named in CSS', 'ui/named.css', `.a {\n  background: white;\n}\n`, 'Use a colour token'),
  plant('a colour mixed in CSS', 'ui/mixed.css', `.a {\n  color: rgba(0, 0, 0, 0.5);\n}\n`, 'Use a colour token'),
  plant('!important', 'ui/important.css', `.a {\n  display: none !important;\n}\n`, 'No !important'),
  plant(
    'a size that is a spacing token',
    'ui/spacing.css',
    `.a {\n  padding: 6px 8px;\n}\n`,
    'This size is a spacing token',
  ),

  // Saving and grades
  plant(
    'a save nobody waits for',
    'features/sample/web/forgets.ts',
    `import { saveMark, type Mark } from '../../../data-api/marks.ts';\nexport const go = (m: Mark): void => {\n  saveMark(m);\n};\n`,
    'no-floating-promises',
  ),
  plant(
    'a save waved away with void',
    'features/sample/web/voids.ts',
    `import { saveMark, type Mark } from '../../../data-api/marks.ts';\nexport const go = (m: Mark): void => {\n  void saveMark(m);\n};\n`,
    'no-floating-promises',
  ),
  plant(
    'a grade formatted by hand',
    'features/sample/web/formats.ts',
    `export const show = (n: number): string => n.toFixed(1);\n`,
    'shared formatter',
  ),

  // Tests
  plant('a shared part with no story', 'ui/NoStory.tsx', component('  return null;'), 'A shared part needs its story'),
  plant(
    'a page rule with no test',
    'features/sample/model/untested.ts',
    `export const z = 1;\n`,
    'A page rule needs its test',
  ),
  plant(
    'a test that reads the source',
    'features/sample/tests/reads.test.ts',
    `import { readFileSync } from 'node:fs';\nreadFileSync('x');\n`,
    'never reads the source as text',
  ),

  // Dead code
  plant('a file nothing uses', 'ui/Orphan.tsx', component('  return null;'), 'ui/Orphan.tsx: ui/Orphan.tsx'),
  plant(
    'an export nothing uses',
    'data-api/spare.ts',
    `export const used = 1;\nexport const spareExport = 2;\n`,
    'spareExport',
    {
      'features/sample/tests/spare.test.ts': `import { used } from '../../../data-api/spare.ts';\nif (!used) throw new Error('x');\n`,
    },
  ),
  {
    rule: 'a block of code copied from another file',
    at: 'ui/copied.ts',
    says: '8 lines of code are also at ui/block.ts:2. Share it',
    files: {
      'ui/block.ts': `export const first = [\n${lines(8, i => `  'line ${i}',`)}];\n`,
      'ui/copied.ts': `export const second = [\n${lines(8, i => `  'line ${i}',`)}];\n`,
    },
  },
  { rule: 'a package nothing uses', at: 'package.json', says: 'left-over-package', files: {} },
  plant(
    'a package nothing lists',
    'features/sample/tests/unlisted.test.ts',
    `import 'postcss';
`,
    'postcss',
  ),
  plant(
    'a temporary switch with no end',
    'ui/endless.ts',
    `// TEMPORARY: the old list\nexport const old = true;\n`,
    'Write a temporary switch as',
  ),
  plant(
    'a temporary switch past its end',
    'ui/ended.ts',
    `// TEMPORARY until 2026-01-31: the old list\nexport const old = true;\n`,
    'ended on 2026-01-31',
  ),
  plant(
    'two values compared loosely',
    'data-api/loose.ts',
    `export const same = (a: string | null): boolean => a == 'x';\n`,
    'eqeqeq',
  ),
  plant(
    'an unchecked value read into',
    'data-api/reads.ts',
    `export const size = (): number => {\n  return Number(JSON.parse('{}').size);\n};\n`,
    'no-unsafe-member-access',
  ),
  plant(
    'an unchecked value handed on',
    'data-api/hands.ts',
    `export const shown = (): string => encodeURIComponent(JSON.parse('1'));\n`,
    'no-unsafe-argument',
  ),
  plant(
    'an unchecked value returned',
    'data-api/returns.ts',
    `export const kept = (): string => JSON.parse('1');\n`,
    'no-unsafe-return',
  ),
  plant(
    'something thrown that is not an error',
    'data-api/throws.ts',
    `export function stop(): never {\n  throw 'stopped';\n}\n`,
    'only-throw-error',
  ),
  plant(
    'a comment CSS does not have',
    'ui/Slashes.module.css',
    `// The box.\n.slashes {\n  padding: var(--space-3);\n}\n`,
    'no-invalid-double-slash-comments',
  ),
  plant(
    'a style that does not exist',
    'ui/Unknown.module.css',
    `.unknown {\n  colour: var(--text);\n}\n`,
    'property-no-unknown',
  ),
  // A page's list
  ...NO_PROOF,
  plant(
    'a tick no web test names, though one names A12 and AB1, and another is of its Mac app',
    'docs/plans/web-tick-parity.md',
    list('`e2e/new-web-tick.spec.js`, `ios/WebTick*.swift`', '✓'),
    'A1, Web ("Opens on Scores"): No web test names this line. Name it in the title of the test that proves it, or take the tick off.',
    {
      'e2e/new-web-tick.spec.js': `test('opens (A12, AB1, Sample A1)', () => {\n  expect(1).toBe(1);\n});\n`,
      'ios/WebTickTests.swift': `  @Test("A1: it opens on Scores") func opens() { #expect(true) }\n`,
    },
  ),
  plant(
    'a tick no Swift test names, though a comment inside one does',
    'docs/plans/mac-tick-parity.md',
    list('`ios/MacTick*.swift`', '', '✓'),
    'A1, Mac ("Opens on Scores"): No Swift test names this line.',
    { 'ios/MacTickTests.swift': `  @Test func opens() {\n    // A1: it opens on Scores.\n    #expect(true)\n  }\n` },
  ),
  plant(
    'a list with a tick that names no tests of its own',
    'docs/plans/no-tests-parity.md',
    list('none yet', '✓'),
    'Say which tests are its own',
  ),
  plant(
    'a tick still down as owed once a test names it',
    'docs/plans/ticks-owed.json',
    '["Web sample A1"]\n',
    '"Web sample A1" is owed no more. Take it out.',
  ),
];
