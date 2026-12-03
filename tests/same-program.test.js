/**
 * scripts/split/same-program.mjs: the proof that a type-check pull request
 * changed no running code and silenced nothing (docs/plans/typecheck-rest-plan.md,
 * rules 1 and 4). A
 * proof that passes a changed program is worse than none, so most of these
 * cases are changes it must catch. Each is a pair: the file before, the file
 * after.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import {
  compare,
  kindOf,
  listProblem,
  noRunningCode,
  prove,
  proveChanges,
  silencing,
  sizeProblem,
} from '../scripts/split/same-program.mjs';
import { lineCount, longFunctions } from '../scripts/size-limits.mjs';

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
    expect(compare(BASE, BASE.replace("'none'", "'None'"))).toMatch(/^read as a script, old line 5, new line 5: /);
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

describe('same-program: script or module (review finding 1)', () => {
  it('an HTML comment cannot make the new file a module to pass', () => {
    // As a script, `<!--b) f();` hides the rest of the line: the new file
    // is a SyntaxError in a <script> tag.
    expect(compare('if (a < !--b) f();\ng();', 'if (a <!--b) f();\ng();', 'teacher/x.js')).toMatch(
      /does not parse as a script, as the old one did/,
    );
    expect(
      compare(
        'function boot(){ start(); }\nboot();\nvar ok = n < !--m;',
        'function boot(){ start(); }\nboot();\nvar ok = n <!--m;',
        'teacher/x.js',
      ),
    ).toMatch(/read as a script/);
  });
  it('a file that parses both ways is compared both ways', () => {
    // Same as a script (`<!-- b` is a comment there), different as a module.
    expect(compare('x = a\n;', 'x = a <!-- b\n;')).toMatch(/read as a module/);
    // `-->` at the start of a line is a comment in a script and an error in a module.
    expect(compare('f();\n', 'f();\n--> g();\n')).toMatch(/does not parse as a module, as the old one did/);
    expect(compare('x = (a-- > b);', 'x = (a\n-->b);')).not.toBeNull();
  });
  it('a script-only file stays a script', () => {
    // `var await` parses only as a script.
    expect(compare('var await = 1;\n', '// @ts-check\nvar await = 1;\n')).toBeNull();
    expect(compare('var await = 1;\n', 'var await = 2;\n')).toMatch(/1 became 2/);
  });
  it('a module-only .js file is compared as a module', () => {
    const mod = 'import x from "y";\nx();\n';
    expect(compare(mod, '// @ts-check\n' + mod)).toBeNull();
    expect(compare(mod, mod.replace('x();', 'x(1);'))).not.toBeNull();
  });
  it('a new .js file must have nothing in it either way', () => {
    expect(noRunningCode('// @ts-check\n')).toBe(true);
    expect(noRunningCode('<!-- a comment in a script only\n')).toBe(false);
    expect(noRunningCode('export {};\n')).toBe(false);
  });
});

describe('same-program: rule 4, no silencing (review finding 3)', () => {
  it('passes a line moved, and casts to a real type', () => {
    expect(silencing('teacher/a.js', BASE, '// @ts-check\n' + BASE)).toBeNull();
    expect(silencing('teacher/a.js', 'a();\n// x\n', '// x\na();\n')).toBeNull();
    expect(silencing('teacher/a.js', BASE, BASE + '/** @type {HTMLElement} */\n')).toBeNull();
  });
  for (const marker of [
    '// @ts-nocheck',
    '// @ts-ignore',
    '// @ts-expect-error',
    '/** @ts-ignore */',
    // follow-up 1: TypeScript reads them in any case
    '// @TS-NOCHECK',
    '// @Ts-Ignore',
    '// @ts-Expect-Error',
  ]) {
    it(`fails on an added ${marker}, in a .js or a .d.ts file`, () => {
      expect(silencing('teacher/a.js', BASE, marker + '\n' + BASE)).toMatch(/no silencing/);
      expect(silencing('types/globals/a.d.ts', 'declare var A: any;\n', marker + '\ndeclare var A: any;\n')).toMatch(
        /no silencing/,
      );
    });
  }
  it('fails when a // @ts-check line is taken away', () => {
    expect(silencing('teacher/a.js', '// @ts-check\n' + BASE, BASE)).toMatch(/takes away its \/\/ @ts-check/);
    expect(silencing('teacher/a.js', '// @ts-check\n' + BASE, '/* x */\n// @ts-check\n' + BASE)).toMatch(/takes away/);
  });
  for (const cast of [
    '/** @type {any} */ (x)',
    '/** @type { any } */ (x)',
    '/** @type {*} */ (x)',
    '/** @type {?} */ (x)',
    // follow-up 2: the other spellings JSDoc reads as any
    '/** @type {Object} */ (x)',
    '/** @type {?any} */ (x)',
    '/** @type {(any)} */ (x)',
    '/** @type { ( any ) } */ (x)',
    '/** @type {any=} */ (x)',
    '/** @type{any} */ (x)',
  ]) {
    it(`fails on an added ${cast}`, () => {
      expect(silencing('teacher/a.js', 'f(x);\n', `f(${cast});\n`)).toMatch(/types of any go from 0 to 1/);
    });
  }
  it('passes real types that look close: object, Object<string, number>, any[]', () => {
    for (const real of ['{object}', '{Object<string, number>}', '{any[]}', '{Array<any>}', '{HTMLElement}']) {
      expect(silencing('teacher/a.js', 'f(x);\n', `f(/** @type ${real} */ (x));\n`), real).toBeNull();
    }
  });
  it('fails a bare @typedef of any, and passes one with @property lines', () => {
    expect(silencing('teacher/a.js', 'f();\n', '/** @typedef {any} Loose */\nf();\n')).toMatch(/@typedef of any/);
    expect(silencing('teacher/a.js', 'f();\n', '/** @typedef {Object} Loose */\nf();\n')).toMatch(/@typedef/);
    const real = '/**\n * @typedef {Object} Thing\n * @property {string} name\n * @prop {number} [n]\n */\nf();\n';
    expect(silencing('teacher/a.js', 'f();\n', real)).toBeNull();
    expect(silencing('teacher/a.js', 'f();\n', '/** @typedef {object} Thing */\nf();\n')).toBeNull();
  });
  it('counts rather than compares lines: reformatting or moving an existing one passes, a second one fails', () => {
    const one = 'f(/** @type {any} */ (x));\ng();\n';
    const moved = 'g();\nf(\n  /** @type {any} */ (x),\n);\n';
    expect(silencing('teacher/a.js', one, moved)).toBeNull();
    expect(silencing('teacher/a.js', one, one + 'h(/** @type {any} */ (y));\n')).toMatch(/from 1 to 2/);
    // one taken away cannot pay for one put in elsewhere of another kind
    const ignore = '// @ts-expect-error\nf();\n';
    expect(silencing('teacher/a.js', ignore, 'f();\n// @ts-expect-error\n')).toBeNull();
    expect(silencing('teacher/a.js', ignore, ignore + '// @ts-ignore\n')).toMatch(/from 1 to 2/);
  });
  it('fails on an added @type {any} on a declaration, and lets any stand in a .d.ts', () => {
    expect(silencing('teacher/a.js', 'var a;\n', '/** @type {any} */\nvar a;\n')).toMatch(/types of any/);
    expect(silencing('types/globals/a.d.ts', '', 'declare var A: any;\n')).toBeNull();
  });
  it('lets an @type {any} that was already there stay', () => {
    const src = 'f(/** @type {any} */ (x));\n';
    expect(silencing('teacher/a.js', src, '// @ts-check\n' + src)).toBeNull();
  });
  it('proveChanges fails a same program that adds silencing', () => {
    const r = proveChanges([{ file: 'teacher/a.js', status: 'M' }], (f, side) =>
      side === 'before' ? BASE : '// @ts-nocheck\n' + BASE,
    );
    expect(r.ok).toBe(false);
    expect(r.results[0].problem).toMatch(/@ts-nocheck/);
  });
});

describe('same-program: lane lists only shrink (review finding 3)', () => {
  const list = (...files) => JSON.stringify({ lane: 'Phone', notYetChecked: files });
  it('passes a list that loses entries, or is unchanged', () => {
    expect(listProblem(list('a.js', 'b.js'), list('b.js'))).toBeNull();
    expect(listProblem(list('a.js'), list())).toBeNull();
    expect(listProblem(list('a.js'), list('a.js'))).toBeNull();
  });
  it('fails a list that gains an entry, even while losing another', () => {
    expect(listProblem(list('a.js'), list('a.js', 'c.js'))).toMatch(/gains c\.js/);
    expect(listProblem(list('a.js'), list('c.js'))).toMatch(/gains c\.js/);
  });
  it('fails a new list, a deleted list that named files, and a list that is not one', () => {
    expect(listProblem(null, list())).toMatch(/new lane list/);
    expect(listProblem(list('a.js'), null)).toMatch(/still named 1 files/);
    expect(listProblem(list(), null)).toBeNull();
    expect(listProblem(list('a.js'), '{"notYetChecked": "a.js"}')).toMatch(/not a list/);
    expect(listProblem(list('a.js'), 'not json')).toMatch(/not a list/);
  });
});

describe('same-program: size limits follow a proved file (review finding 4)', () => {
  const src = '// @ts-check\n' + BASE;
  const lines = lineCount(src);
  const limit = n => JSON.stringify({ lines: n });
  const file = 'tests/size-baseline/teacher/a.js.json';
  it('passes a limit raised to what the file measures now', () => {
    expect(sizeProblem(file, limit(lines - 1), limit(lines), src)).toBeNull();
  });
  it('fails a limit raised past what the file measures', () => {
    expect(sizeProblem(file, limit(lines - 1), limit(lines + 1), src)).toMatch(/but teacher\/a\.js has/);
  });
  it('fails when its file is not a proved part of the change', () => {
    expect(sizeProblem(file, limit(lines - 1), limit(lines), null)).toMatch(/not in this change/);
  });
  it('passes a new limit file that holds exactly what its proved file measures (follow-up 5)', () => {
    // A function past 50 lines for the first time, because JSDoc was added to it.
    const body = Array.from({ length: 47 }, (_, i) => `  x${i}();`).join('\n');
    const before = `function draw() {\n${body}\n}\n`;
    const after = `function draw() {\n  /** @param {number} n */\n${body}\n  // the end\n}\n`;
    expect(compare(before, after)).toBeNull();
    // 47 lines of body, two braces and two comments: 51, one past the limit.
    const n = 51;
    expect(longFunctions(before)).toEqual({});
    expect(longFunctions(after).draw.lines).toBe(n);
    const want = JSON.stringify({ functions: { draw: n } });
    expect(sizeProblem(file, null, want, after)).toBeNull();
    expect(sizeProblem(file, null, JSON.stringify({ functions: { draw: n + 1 } }), after)).toMatch(/must hold what/);
    expect(sizeProblem(file, null, JSON.stringify({ functions: { draw: n }, lines: 9 }), after)).toMatch(/must hold/);
    expect(sizeProblem(file, null, '{}', after)).toMatch(/must hold/);
    expect(sizeProblem(file, null, want, null)).toMatch(/not in this change/);
  });
  it('passes a new limit file for a file over 400 lines, with its line count', () => {
    const long = Array.from({ length: 410 }, (_, i) => `x${i}();`).join('\n') + '\n';
    expect(sizeProblem(file, null, JSON.stringify({ lines: 410 }), long)).toBeNull();
    expect(sizeProblem(file, null, JSON.stringify({ lines: 411 }), long)).toMatch(/must hold/);
  });
  it('fails a limit taken away, and a change to anything but the numbers', () => {
    expect(sizeProblem(file, limit(lines), null, src)).toMatch(/taken away/);
    expect(sizeProblem(file, limit(lines), JSON.stringify({ lines, note: 'x' }), src)).toMatch(/more than/);
  });
  it('a function limit must be what the function measures', () => {
    const body = Array.from({ length: 60 }, (_, i) => `  x${i}();`).join('\n');
    const code = `function big() {\n${body}\n}\n`;
    const after = `function big() {\n  // a comment\n${body}\n}\n`;
    const fns = n => JSON.stringify({ functions: { big: n } });
    expect(sizeProblem(file, fns(62), fns(63), after)).toBeNull();
    expect(sizeProblem(file, fns(62), fns(70), after)).toMatch(/"big" is 70, but measures 63/);
    expect(compare(code, after)).toBeNull();
  });
  it('proveChanges checks the limit against the proved file, and fails it when the file is not proved', () => {
    const files = {
      'teacher/a.js': { before: BASE, after: src },
      [file]: { before: limit(lines - 1), after: limit(lines) },
    };
    const read = (f, side) => files[f][side];
    expect(
      proveChanges(
        Object.keys(files).map(f => ({ file: f, status: 'M' })),
        read,
      ).ok,
    ).toBe(true);
    files['teacher/a.js'].after = BASE.replace('* 2', '* 3');
    const r = proveChanges(
      Object.keys(files).map(f => ({ file: f, status: 'M' })),
      read,
    );
    expect(r.results.find(x => x.file === file).problem).toMatch(/not in this change, proved/);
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
    expect(kindOf('sw.js')).toBe('protected');
    expect(kindOf('shared/constants.js')).toBe('protected');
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
      // review finding 5: a .d.ts outside types/ is not read as declarations
      'teacher/ui.d.ts',
      'tests/fixtures/x.d.ts',
      'types/x.d.mts',
    ])
      expect(kindOf(other), other).toBe('other');
  });

  const list = (...f) => JSON.stringify({ lane: 'Phone', notYetChecked: f });
  const files = {
    'teacher/a.js': { before: BASE, after: '// @ts-check\n' + BASE },
    'teacher/b.js': { before: BASE, after: BASE.replace('* 2', '* 3') },
    'teacher/new-types.js': { before: null, after: '// @ts-check\n/** @typedef {{ a: number }} T */\n' },
    'teacher/new-code.js': { before: null, after: 'window.X = 1;\n' },
    'teacher/gone-code.js': { before: 'window.X = 1;\n', after: null },
    'types/globals/teacher/a.d.ts': { before: null, after: 'declare var A: any;\n' },
    'scripts/typecheck-ratchet/phone.json': { before: list('teacher/a.js'), after: list() },
    'docs/status/x.md': { before: 'a', after: 'b' },
    'teacher/app.html': { before: '<p>', after: '<p>!' },
    'sw.js': { before: 'self.x = 1;\n', after: '// @ts-check\nself.x = 1;\n' },
    'shared/constants.js': { before: 'var A = 1;\n', after: '/** @type {number} */\nvar A = 1;\n' },
    'teacher/link.js': { before: null, after: 'x', special: 'a symbolic link' },
  };
  const read = (file, side) => files[file][side];
  const change = file => ({
    file,
    status: files[file].before === null ? 'A' : files[file].after === null ? 'D' : 'M',
    special: files[file].special || null,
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

  it('fails on a changed program, a new or deleted file with code, sw.js, constants.js, a link and any other file', () => {
    const r = proveChanges(Object.keys(files).map(change), read);
    expect(r.ok).toBe(false);
    const failed = Object.fromEntries(r.results.filter(x => x.problem).map(x => [x.file, x.problem]));
    expect(Object.keys(failed).sort()).toEqual([
      'shared/constants.js',
      'sw.js',
      'teacher/app.html',
      'teacher/b.js',
      'teacher/gone-code.js',
      'teacher/link.js',
      'teacher/new-code.js',
    ]);
    expect(failed['teacher/b.js']).toMatch(/^not the same program: .*2 became 3/);
    expect(failed['teacher/new-code.js']).toMatch(/^a new file with running code/);
    expect(failed['teacher/gone-code.js']).toMatch(/^a deleted file that held running code/);
    expect(failed['teacher/app.html']).toMatch(/cannot cover it/);
    // review finding 7: the build reads these as text
    expect(failed['sw.js']).toMatch(/build rewrites sw\.js/);
    expect(failed['shared/constants.js']).toMatch(/KEYBOARD_SHORTCUTS/);
    expect(failed['teacher/link.js']).toMatch(/symbolic link/);
  });
});

describe('same-program --prove against a real git history (review finding 2)', () => {
  const g = (cwd, ...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  const write = (dir, file, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };

  function repo() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'same-program-'));
    g(dir, 'init', '-q', '-b', 'main');
    write(dir, 'teacher/a.js', BASE);
    write(dir, 'teacher/b.js', BASE);
    write(dir, '.gitignore', 'ignored.js\n');
    g(dir, 'add', '-A');
    g(dir, 'commit', '-q', '-m', 'base');
    g(dir, 'checkout', '-q', '-b', 'work');
    return dir;
  }
  const inRepo = fn => {
    const dir = repo();
    try {
      fn(dir);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };

  it('proves the commit, ignoring gitignored files', () =>
    inRepo(dir => {
      write(dir, 'teacher/a.js', '// @ts-check\n' + BASE);
      write(dir, 'teacher/b.js', '// @ts-check\n' + BASE);
      write(dir, 'types/b.d.ts', 'declare var B: any;\n');
      g(dir, 'add', '-A');
      g(dir, 'commit', '-q', '-m', 'check');
      write(dir, 'ignored.js', 'window.Y = 1;\n');
      const r = prove(dir, 'main');
      expect(r.results.map(x => [x.file, x.kind, x.problem])).toEqual([
        ['teacher/a.js', 'js', null],
        ['teacher/b.js', 'js', null],
        ['types/b.d.ts', 'declarations', null],
      ]);
      expect(r.ok).toBe(true);
    }));

  it('proves the commit whatever the working tree holds, and says when it holds more (follow-up 4)', () =>
    inRepo(dir => {
      // The commit changes a number; an uncommitted edit puts it back. The
      // proof reads the commit, so it still fails.
      write(dir, 'teacher/a.js', BASE.replace('* 2', '* 3'));
      g(dir, 'commit', '-q', '-am', 'change a');
      write(dir, 'teacher/a.js', BASE);
      write(dir, 'teacher/c.js', 'window.C = 1;\n');
      const r = prove(dir, 'main');
      expect(r.dirty).toBe(true);
      expect(r.results.map(x => x.file)).toEqual(['teacher/a.js']);
      expect(r.ok).toBe(false);
      // And the other way: a clean commit with a bad uncommitted edit passes.
      g(dir, 'reset', '-q', '--hard', 'main');
      write(dir, 'teacher/a.js', '// @ts-check\n' + BASE);
      g(dir, 'commit', '-q', '-am', 'check a');
      write(dir, 'teacher/a.js', BASE.replace('* 2', '* 9'));
      const clean = prove(dir, 'main');
      expect(clean.ok).toBe(true);
      expect(clean.dirty).toBe(true);
      g(dir, 'checkout', '-q', '--', 'teacher/a.js');
      fs.rmSync(path.join(dir, 'teacher/c.js'));
      expect(prove(dir, 'main').dirty).toBe(false);
    }));

  it('catches a change in an earlier commit, a new file with code and a deleted file', () =>
    inRepo(dir => {
      write(dir, 'teacher/a.js', BASE.replace('* 2', '* 3'));
      g(dir, 'commit', '-q', '-am', 'change a');
      write(dir, 'teacher/c.js', 'window.C = 1;\n');
      fs.rmSync(path.join(dir, 'teacher/b.js'));
      g(dir, 'add', '-A');
      g(dir, 'commit', '-q', '-m', 'more');
      const r = prove(dir, 'main');
      expect(r.ok).toBe(false);
      expect(r.results.filter(x => x.problem).map(x => x.file)).toEqual([
        'teacher/a.js',
        'teacher/b.js',
        'teacher/c.js',
      ]);
    }));

  it('fails a symbolic link, whatever it points at', () =>
    inRepo(dir => {
      write(dir, 'secret.txt', 'window.Z = 1;\n');
      fs.symlinkSync('../secret.txt', path.join(dir, 'teacher/link.js'));
      g(dir, 'add', '-A');
      g(dir, 'commit', '-q', '-m', 'link');
      const r = prove(dir, 'main');
      const link = r.results.find(x => x.file === 'teacher/link.js');
      expect(link.problem).toMatch(/symbolic link/);
      expect(r.ok).toBe(false);
    }));

  it('proves another commit with --head', () =>
    inRepo(dir => {
      write(dir, 'teacher/a.js', '// @ts-check\n' + BASE);
      g(dir, 'commit', '-q', '-am', 'check a');
      const good = g(dir, 'rev-parse', 'HEAD').trim();
      write(dir, 'teacher/a.js', BASE.replace('* 2', '* 3'));
      g(dir, 'commit', '-q', '-am', 'change a');
      expect(prove(dir, 'main').ok).toBe(false);
      expect(prove(dir, 'main', good).ok).toBe(true);
    }));

  it('compares with where the branch left the ref, not with what the ref holds now', () =>
    inRepo(dir => {
      g(dir, 'checkout', '-q', 'main');
      write(dir, 'teacher/b.js', BASE.replace('* 2', '* 5'));
      g(dir, 'commit', '-q', '-am', 'main moves');
      g(dir, 'checkout', '-q', 'work');
      write(dir, 'teacher/a.js', '// @ts-check\n' + BASE);
      g(dir, 'commit', '-q', '-am', 'check a');
      const r = prove(dir, 'main');
      expect(r.results.map(x => x.file)).toEqual(['teacher/a.js']);
      expect(r.ok).toBe(true);
    }));
});
