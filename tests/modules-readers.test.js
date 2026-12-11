/**
 * The converter's list of tests and tools that would miss a file once it is a module (scripts/modules/readers.mjs).
 * #2589 found one it missed and fixed it by hand: tests/grader-audio-group-model.test.js named each file without
 * `.js` and built the path in a template, so neither the name nor the read was seen. These hold that shape, and the
 * shapes that must stay quiet.
 */
import { describe, expect, it } from 'vitest';
import * as acorn from 'acorn';
import { builtName, namesFile, readerReport } from '../scripts/modules/readers.mjs';

const memRepo = files => ({ root: '/nowhere', list: () => Object.keys(files), read: rel => files[rel] ?? null });

/* The test as it was before #2589, word for word in the loop. */
const BEFORE_2589 =
  "import { readFileSync } from 'node:fs';\nimport { runInThisContext } from 'node:vm';\n\n" +
  "for (const f of ['shared/recording-model', 'teacher/grader-audio-group-model']) {\n" +
  "  runInThisContext(readFileSync(new URL(`../${f}.js`, import.meta.url), 'utf-8'), { filename: f + '.js' });\n}\n";

describe('a test that builds the file name in a template', () => {
  it('names the file by its stem and is listed as reading it', () => {
    const repo = memRepo({ 'shared/recording-model.js': 'var RecordingModel = {};\n', 'tests/g.test.js': BEFORE_2589 });
    expect(namesFile('tests/g.test.js', BEFORE_2589, 'shared/recording-model.js')).toBe(true);
    expect(readerReport(repo, ['shared/recording-model.js'], [])).toEqual([
      'tests/g.test.js:5 reads a file whose name it builds, perhaps shared/recording-model.js, not through appSource()',
    ]);
  });

  it('names the file by its last part beside a string that ends in its folder', () => {
    const text = "for (const f of ['quiz-card']) readFileSync('teacher/' + f + '.js', 'utf-8');\n";
    expect(namesFile('tests/q.test.js', text, 'teacher/quiz-card.js')).toBe(true);
    expect(namesFile('tests/q.test.js', text, 'shared/quiz-card.js')).toBe(false);
    expect(readerReport(memRepo({ 'tests/q.test.js': text }), ['teacher/quiz-card.js'], [])).toEqual([
      'tests/q.test.js:1 reads a file whose name it builds, perhaps teacher/quiz-card.js, not through appSource()',
    ]);
  });

  it('turns a built name into a pattern of the paths it could be', () => {
    const re = code =>
      builtName(acorn.parse('(' + code + ')', { ecmaVersion: 'latest', sourceType: 'module' }).body[0].expression);
    expect(re('new URL(`../${f}.js`, import.meta.url)').source).toBe('(?:^|\\/).*\\.js$');
    expect(re("'../teacher/' + f + '.js'").test('teacher/quiz-card.js')).toBe(true);
    expect(re("'../teacher/' + f + '.js'").test('shared/quiz-card.js')).toBe(false);
    expect(re("'teacher/quiz-card.js'")).toBe(null);
  });
});

describe('what stays quiet', () => {
  it('a test that reads the file through appSource()', () => {
    const text = BEFORE_2589.replace(
      "import { readFileSync } from 'node:fs';",
      "import { appSource } from './helpers/app-source.js';",
    ).replace(
      "readFileSync(new URL(`../${f}.js`, import.meta.url), 'utf-8')",
      'appSource(new URL(`../${f}.js`, import.meta.url))',
    );
    expect(readerReport(memRepo({ 'tests/g.test.js': text }), ['shared/recording-model.js'], [])).toEqual([]);
  });

  it('a template that could not build the file, and a stem with no `.js` put back', () => {
    const other = "for (const f of ['shared/recording-model']) readFileSync(`../teacher/${f}.js`, 'utf-8');\n";
    expect(readerReport(memRepo({ 'tests/o.test.js': other }), ['shared/recording-model.js'], [])).toEqual([]);
    const noJs = "const names = ['shared/recording-model'];\nexpect(names).toHaveLength(1);\n";
    expect(namesFile('tests/n.test.js', noJs, 'shared/recording-model.js')).toBe(false);
  });
});

describe('a test that checks the page or the setup by its text', () => {
  /* tests/mobile-markup.test.js before markup.js became a module, its two checks word for word. */
  const TEXT =
    "it('in its page', () => {\n" +
    "  expect(readFileSync('teacher-mobile/index.html', 'utf-8')).toContain(\n" +
    '    \'<script defer src="../teacher-mobile/markup.js"></script>\',\n' +
    '  );\n' +
    "  expect(readFileSync('tests/setup-mobile.js', 'utf-8')).toContain(\"load('teacher-mobile/markup.js')\");\n" +
    '});\n';
  const repo = text =>
    memRepo({
      'teacher-mobile/index.html': '<script defer src="../teacher-mobile/markup.js"></script>\n',
      'teacher-mobile/markup.js': 'var MMarkUp = {};\n',
      'tests/m.test.js': text,
    });

  it('is listed for the defer tag and the load() line it holds', () =>
    expect(readerReport(repo(TEXT), ['teacher-mobile/markup.js'], [])).toEqual([
      "tests/m.test.js:3 holds teacher-mobile/markup.js's defer tag as text, which becomes a module tag",
      "tests/m.test.js:5 holds load('teacher-mobile/markup.js') as text, which tests/setup*.js changes to loadModule()",
    ]));

  it('is quiet once it checks the module tag and loadModule()', () => {
    const after = TEXT.replace('<script defer src', '<script type="module" src').replace(
      "load('teacher-mobile/markup.js')",
      "await loadModule('teacher-mobile/markup.js')",
    );
    expect(readerReport(repo(after), ['teacher-mobile/markup.js'], [])).toEqual([]);
  });
});
