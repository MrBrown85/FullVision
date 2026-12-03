/**
 * scripts/split/same-program.mjs: the proof that a type-check pull request
 * changed no running code (docs/plans/typecheck-rest-plan.md, rule 1). A
 * proof that passes a changed program is worse than none, so most of these
 * cases are changes it must catch. Each is a pair: the file before, the file
 * after.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { compare, kindOf, noRunningCode, prove, proveChanges } from '../scripts/split/same-program.mjs';

const BASE = `'use strict';
window.Thing = (function () {
  var count = 0;
  function show(el, item) {
    var name = item.name || 'none';
    el.textContent = name + ': ' + (count + 1) * 2;
    return el.closest('.row').dataset.id;
  }
  async function load(id) {
    const r = await fetch('/x/' + id);
    return r && r.ok ? r.json() : null;
  }
  return { show: show, load: load, re: /a+b/g, big: 10n, t: \`a\${count}\\n\` };
})();
`;

/* Pairs that are the same program: only comments, casts and the
   // @ts-check line differ. */
const SAME = {
  'a // @ts-check line': ['// @ts-check\n' + BASE],
  'a @typedef and a @param': [
    BASE.replace(
      '  function show(el, item) {',
      '  /** @typedef {{ name?: string }} ThingItem */\n  /**\n   * @param {HTMLElement} el\n   * @param {ThingItem} item\n   */\n  function show(el, item) {',
    ),
  ],
  'an @type on a variable': [BASE.replace('  var count = 0;', '  /** @type {number} */\n  var count = 0;')],
  'a cast around an expression': [
    BASE.replace(
      "return el.closest('.row').dataset.id;",
      "return /** @type {HTMLElement} */ (el.closest('.row')).dataset.id;",
    ),
  ],
  'a cast around a whole operand, keeping the grouping': [
    BASE.replace('(count + 1) * 2', '/** @type {number} */ (count + 1) * 2'),
  ],
  'a cast around a method before its call (this is kept)': [
    BASE.replace("return el.closest('.row')", "return /** @type {any} */ (el.closest)('.row')"),
  ],
  'a cast on an await': [
    BASE.replace('const r = await fetch', 'const r = /** @type {Response} */ (await fetch').replace(
      "'/x/' + id);",
      "'/x/' + id));",
    ),
  ],
  'a block comment inside a line, with no line break': [
    BASE.replace('return r && r.ok', 'return /* the reply */ r && r.ok'),
  ],
  'a comment holding a line break where a line break already is': [
    BASE.replace('  var count = 0;\n', '  var count = 0;\n  /*\n   * the count\n   */\n'),
  ],
  'a cast taken away again': [
    BASE.replace("return el.closest('.row')", "return /** @type {any} */ (el).closest('.row')"),
    true,
  ],
  'a literal spelled another way with the same value': [BASE.replace("item.name || 'none'", 'item.name || "none"')],
};

/* Pairs that are different programs. */
const DIFFERENT = {
  'an added guard': [BASE.replace('    el.textContent =', '    if (el) el.textContent ='), /IfStatement/],
  'an added early return': [
    BASE.replace("    var name = item.name || 'none';", "    if (!item) return;\n    var name = item.name || 'none';"),
    /is new|became/,
  ],
  'a changed string': [BASE.replace("'none'", "'None'"), /"none" became "None"/],
  'a changed number': [BASE.replace('* 2', '* 3'), /2 became 3/],
  'a changed regular expression flag': [BASE.replace('/a+b/g', '/a+b/i'), /flags/],
  'a changed big integer': [BASE.replace('10n', '11n'), /bigint/],
  'a number where a big integer was': [BASE.replace('10n', '10'), /bigint|became/],
  'a changed template': [BASE.replace('\\n`', '\\t`'), /TemplateElement/],
  'two statements swapped': [
    BASE.replace(
      "    var name = item.name || 'none';\n    el.textContent = name + ': ' + (count + 1) * 2;",
      "    el.textContent = name + ': ' + (count + 1) * 2;\n    var name = item.name || 'none';",
    ),
    /became/,
  ],
  'two functions swapped': [
    BASE.replace(/( {2}function show[\s\S]*?\n {2}\}\n)( {2}async function load[\s\S]*?\n {2}\}\n)/, '$2$1'),
    /became/,
  ],
  'an added ?.': [
    BASE.replace("el.closest('.row').dataset", "el.closest('.row')?.dataset"),
    /ChainExpression|optional/,
  ],
  'a ?. taken away': [BASE.replace('r && r.ok', 'r?.ok'), /became/],
  'parentheses removed that grouped': [BASE.replace('(count + 1) * 2', 'count + 1 * 2'), /became/],
  'a cast whose parentheses regroup': [
    BASE.replace("name + ': ' + (count + 1) * 2", "/** @type {string} */ (name + ': ' + (count + 1)) * 2"),
    /became/,
  ],
  'a directive put in parentheses': [BASE.replace("'use strict';", "('use strict');"), /directive/],
  'a directive taken away': [BASE.replace("'use strict';\n", ''), /is gone|became/],
  'var became let': [BASE.replace('var count = 0;', 'let count = 0;'), /"var" became "let"/],
  '== where === was': [BASE.replace('r && r.ok', 'r == r.ok'), /became/],
  'a renamed variable': [BASE.replace(/\bname\b/g, 'label'), /"name" became "label"/],
  'async taken away': [
    BASE.replace('async function load', 'function load').replace('await fetch', 'fetch'),
    /async|await|became/,
  ],
  'a comment with a line break after return (a semicolon is inserted)': [
    BASE.replace('return r && r.ok', 'return /*\n */ r && r.ok'),
    /is new|became/,
  ],
  'a property written out where it was short': [
    BASE.replace('{ show: show, load: load', '{ show, load: load'),
    /shorthand/,
  ],
  'a dot where brackets were': [BASE.replace('.dataset.id', ".dataset['id']"), /computed|became/],
  'an added call': [BASE.replace('  var count = 0;', '  var count = 0;\n  console.log(count);'), /is new|became/],
  'a deleted line': [BASE.replace('  var count = 0;\n', ''), /is gone|became/],
  'a file that no longer parses': [BASE.replace('return {', 'return {{'), /does not parse/],
};

describe('same-program: what passes', () => {
  for (const [name, [after, reverse]] of Object.entries(SAME)) {
    it(name, () => {
      expect(compare(BASE, after)).toBeNull();
      if (reverse) expect(compare(after, BASE)).toBeNull();
    });
  }
  it('a file compared with itself', () => {
    expect(compare(BASE, BASE)).toBeNull();
  });
  it('the same module, read as a module', () => {
    const mod = "import x from './x.mjs';\nexport const y = x + 1;\n";
    expect(compare(mod, '// @ts-check\n' + mod, 'a.mjs')).toBeNull();
  });
});

describe('same-program: what fails', () => {
  for (const [name, [after, why]] of Object.entries(DIFFERENT)) {
    it(name, () => {
      expect(after, 'the fixture must change the file').not.toBe(BASE);
      const diff = compare(BASE, after);
      expect(diff).not.toBeNull();
      expect(diff).toMatch(why);
      // And the other way round: taking the change back out also fails.
      expect(compare(after, BASE)).not.toBeNull();
    });
  }
  /* Small pairs where parentheses or a cast's parentheses change what runs. */
  for (const [before, after] of [
    ['var v = a?.b.c;', 'var v = /** @type {any} */ (a?.b).c;'],
    ['var v = obj.f();', 'var v = (0, obj.f)();'],
    ['var v = new a();', 'var v = new (a())();'],
    ['var f = () => ({});', 'var f = () => {};'],
    ['var v = a || b && c;', 'var v = /** @type {any} */ (a || b) && c;'],
    ['var v = -a ** 2;'.replace('-a', '(-a)'), 'var v = -(a ** 2);'],
    ['var v = typeof a.b;', 'var v = /** @type {any} */ (typeof a).b;'],
    ['f(a, b);', 'f(/** @type {any} */ (a, b));'],
    ['if (a) b(); else c();', 'if (a) b(); c();'],
    ['label: for (;;) break label;', 'for (;;) break;'],
  ]) {
    it(`${before}  is not  ${after}`, () => {
      expect(compare(before, after)).not.toBeNull();
      expect(compare(after, before)).not.toBeNull();
    });
  }
  it('names the old and new line of the first difference', () => {
    expect(compare(BASE, BASE.replace("'none'", "'None'"))).toMatch(/^old line 5, new line 5: /);
  });
  it('a module where a script was', () => {
    expect(compare('var a = 1;\n', 'export var a = 1;\n')).not.toBeNull();
  });
});

describe('same-program: new and deleted files', () => {
  it('a file of comments only has no running code', () => {
    expect(noRunningCode('// @ts-check\n/** @typedef {{ a: number }} Thing */\n')).toBe(true);
    expect(noRunningCode('')).toBe(true);
  });
  it('a directive, a declaration or an empty statement is running code', () => {
    expect(noRunningCode("'use strict';\n")).toBe(false);
    expect(noRunningCode('var a;\n')).toBe(false);
    expect(noRunningCode(';\n')).toBe(false);
    expect(noRunningCode('function f() {}\n')).toBe(false);
  });
});

describe('same-program: which changed files it can prove', () => {
  it('sorts each path', () => {
    expect(kindOf('teacher/ui.js')).toBe('js');
    expect(kindOf('scripts/x.mjs')).toBe('js');
    expect(kindOf('scripts/x.cjs')).toBe('js');
    expect(kindOf('types/globals/teacher/ui.d.ts')).toBe('declarations');
    expect(kindOf('scripts/typecheck-ratchet/phone.json')).toBe('list');
    expect(kindOf('docs/status/type-check-the-rest.md')).toBe('document');
    expect(kindOf('tests/size-baseline/teacher/ui.js.json')).toBe('size limit');
    for (const other of [
      'teacher/app.html',
      'teacher/styles.css',
      'tsconfig.json',
      'package.json',
      'scripts/typecheck-ratchet.json',
      'scripts/typecheck-ratchet/sub/x.json',
      'help/articles/grading.md',
      'README.md',
      'types/globals/teacher/ui.ts',
      'migrations/20261202_x.sql',
      'tests/size-baseline/teacher/ui.json',
      'tests/same-program.test.js'.replace('.js', '.json'),
    ])
      expect(kindOf(other), other).toBe('other');
  });

  const files = {
    'teacher/a.js': { before: BASE, after: '// @ts-check\n' + BASE },
    'teacher/b.js': { before: BASE, after: BASE.replace('* 2', '* 3') },
    'teacher/new-types.js': { before: null, after: '// @ts-check\n/** @typedef {{ a: number }} T */\n' },
    'teacher/new-code.js': { before: null, after: 'window.X = 1;\n' },
    'teacher/gone-code.js': { before: 'window.X = 1;\n', after: null },
    'types/globals/teacher/a.d.ts': { before: null, after: 'declare var A: any;\n' },
    'scripts/typecheck-ratchet/phone.json': { before: '{}', after: '{}' },
    'docs/status/x.md': { before: 'a', after: 'b' },
    'teacher/app.html': { before: '<p>', after: '<p>!' },
  };
  const read = (file, side) => files[file][side];
  const change = file => ({
    file,
    status: files[file].before === null ? 'A' : files[file].after === null ? 'D' : 'M',
  });

  it('passes declarations, lane lists, documents, comments and a comment-only new file', () => {
    const r = proveChanges(
      [
        'teacher/a.js',
        'teacher/new-types.js',
        'types/globals/teacher/a.d.ts',
        'scripts/typecheck-ratchet/phone.json',
        'docs/status/x.md',
      ].map(change),
      read,
    );
    expect(r.results.filter(x => x.problem)).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('fails on a changed program, a new or deleted file with code, and any other file', () => {
    const r = proveChanges(Object.keys(files).map(change), read);
    expect(r.ok).toBe(false);
    const failed = Object.fromEntries(r.results.filter(x => x.problem).map(x => [x.file, x.problem]));
    expect(Object.keys(failed).sort()).toEqual([
      'teacher/app.html',
      'teacher/b.js',
      'teacher/gone-code.js',
      'teacher/new-code.js',
    ]);
    expect(failed['teacher/b.js']).toMatch(/^not the same program: .*2 became 3/);
    expect(failed['teacher/new-code.js']).toMatch(/^a new file with running code/);
    expect(failed['teacher/gone-code.js']).toMatch(/^a deleted file that held running code/);
    expect(failed['teacher/app.html']).toMatch(/cannot cover it/);
  });
});

describe('same-program --prove against a real git history', () => {
  const g = (cwd, ...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });

  function repo() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'same-program-'));
    g(dir, 'init', '-q', '-b', 'main');
    fs.mkdirSync(path.join(dir, 'teacher'));
    fs.writeFileSync(path.join(dir, 'teacher/a.js'), BASE);
    fs.writeFileSync(path.join(dir, 'teacher/b.js'), BASE);
    fs.writeFileSync(path.join(dir, '.gitignore'), 'ignored.js\n');
    g(dir, 'add', '-A');
    g(dir, 'commit', '-q', '-m', 'base');
    g(dir, 'checkout', '-q', '-b', 'work');
    return dir;
  }

  it('reads committed, uncommitted and untracked changes, and passes comments', () => {
    const dir = repo();
    try {
      fs.writeFileSync(path.join(dir, 'teacher/a.js'), '// @ts-check\n' + BASE);
      g(dir, 'commit', '-q', '-am', 'check a');
      fs.writeFileSync(path.join(dir, 'teacher/b.js'), '// @ts-check\n' + BASE);
      fs.mkdirSync(path.join(dir, 'types'));
      fs.writeFileSync(path.join(dir, 'types/b.d.ts'), 'declare var B: any;\n');
      fs.writeFileSync(path.join(dir, 'ignored.js'), 'window.Y = 1;\n');
      const r = prove(dir, 'main');
      expect(r.results.map(x => [x.file, x.kind, x.problem])).toEqual([
        ['teacher/a.js', 'js', null],
        ['teacher/b.js', 'js', null],
        ['types/b.d.ts', 'declarations', null],
      ]);
      expect(r.ok).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('catches a change made in an earlier commit, an untracked file with code and a deleted file', () => {
    const dir = repo();
    try {
      fs.writeFileSync(path.join(dir, 'teacher/a.js'), BASE.replace('* 2', '* 3'));
      g(dir, 'commit', '-q', '-am', 'change a');
      fs.writeFileSync(path.join(dir, 'teacher/c.js'), 'window.C = 1;\n');
      fs.rmSync(path.join(dir, 'teacher/b.js'));
      const r = prove(dir, 'main');
      expect(r.ok).toBe(false);
      expect(r.results.filter(x => x.problem).map(x => x.file)).toEqual([
        'teacher/a.js',
        'teacher/b.js',
        'teacher/c.js',
      ]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('compares with where the branch left the ref, not with what the ref holds now', () => {
    const dir = repo();
    try {
      // main moves on after the branch was cut; the branch only adds a comment.
      g(dir, 'checkout', '-q', 'main');
      fs.writeFileSync(path.join(dir, 'teacher/b.js'), BASE.replace('* 2', '* 5'));
      g(dir, 'commit', '-q', '-am', 'main moves');
      g(dir, 'checkout', '-q', 'work');
      fs.writeFileSync(path.join(dir, 'teacher/a.js'), '// @ts-check\n' + BASE);
      const r = prove(dir, 'main');
      expect(r.results.map(x => x.file)).toEqual(['teacher/a.js']);
      expect(r.ok).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
