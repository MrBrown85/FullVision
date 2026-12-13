/**
 * cut.mjs on a plain top-level script (scripts/split/plain.mjs): the cut, and
 * the proof that one script split into two that load side by side behaves
 * the same. Each numbered rule in plain.mjs's header has a case it passes and
 * cases it must refuse. A proof that passes a changed page is worse than none.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import {
  commentEnd,
  cutPlain,
  explain,
  listsFile,
  proofReport,
  proveFromGit,
  provePlain,
  scriptTags,
  srcPath,
  onlyLinesNaming,
} from '../scripts/split/plain.mjs';
import { ciProof, splitLines } from '../scripts/split/ci-proof.mjs';
import { cut } from '../scripts/split/cut.mjs';

const MAIN = 'shared/main.js';
const PIECE = 'shared/main-piece.js';
const join = list => '// @ts-check\n' + list.join('\n\n') + '\n';

const PAGE = `<!doctype html>
<html>
  <head>
    <script src="/shared/early.js"></script>
    <script src="/shared/main.js"></script>
    <script src="/shared/late.js"></script>
  </head>
</html>
`;
const PHONE = PAGE.replace(/"\/shared\//g, '"../shared/');

/* The page with the new tag on one side of the main one. */
function withTag(html, side, attrs = '') {
  return html.replace(/( *)<script src="((?:\/|\.\.\/)shared\/)main\.js"><\/script>\n/, (line, pad, dir) => {
    const tag = `${pad}<script src="${dir}main-piece.js"${attrs}></script>\n`;
    return side === 'after' ? line + tag : tag + line;
  });
}

/**
 * Prove base → main + piece. `base`, `main`, `piece` are lists of statements.
 * Options: side, pages ({ file: html at HEAD }), early (shared/early.js).
 */
function prove(base, main, piece, o = {}) {
  const side = o.side || 'after';
  const pages = o.pages || {
    'teacher/app.html': withTag(PAGE, side),
    'teacher-mobile/index.html': withTag(PHONE, side),
  };
  const baseOf = { 'teacher/app.html': PAGE, 'teacher-mobile/index.html': PHONE };
  const files = { 'shared/early.js': o.early ?? 'var early = 1;\n', 'shared/late.js': 'var late = 2;\n' };
  const r = provePlain({
    before: typeof base === 'string' ? base : join(base),
    main: typeof main === 'string' ? main : join(main),
    piece: typeof piece === 'string' ? piece : join(piece),
    mainFile: MAIN,
    pieceFile: PIECE,
    pages: Object.entries(pages).map(([file, after]) => ({
      file,
      before: o.bases?.[file] ?? baseOf[file] ?? null,
      after,
    })),
    read: f => files[f] ?? null,
  });
  r.text = [...r.common, ...(r.sides && r.side ? r.sides[r.side] : [])]
    .map(x => `rule ${x.rule}: ${x.text}`)
    .join('\n');
  r.rules = new Set([...r.common, ...(r.sides && r.side ? r.sides[r.side] : [])].map(x => x.rule));
  return r;
}

/* A small data layer: kept and moved pieces of it. */
const TOTAL = 'var total = 0;';
const ADD = 'function add(n) {\n  total += n;\n  return total;\n}';
const FORMAT = "function format(n) {\n  return 'n=' + n;\n}";
const SHOW = 'function show() {\n  return format(total);\n}';
const EXPORT = 'window.show = show;';
const LIMIT = 'var LIMIT = 3;';

describe('plain.mjs: a move it proves', () => {
  it('passes a function moved after, and names the side', () => {
    const r = prove([TOTAL, ADD, FORMAT, SHOW, EXPORT], [TOTAL, ADD, SHOW, EXPORT], [FORMAT]);
    expect(r.text).toBe('');
    expect(r.ok).toBe(true);
    expect(r.side).toBe('after');
    expect(r.moved).toBe(1);
    expect(r.kept).toBe(4);
  });

  it('refuses moving a function the main file hands to window while it loads', () => {
    const r = prove([TOTAL, ADD, FORMAT, SHOW, EXPORT], [TOTAL, ADD, EXPORT], [FORMAT, SHOW]);
    expect(r.text).toMatch(/rule 2: shared\/main\.js:\d+ runs at load and reaches show/);
  });

  it('passes the same move loaded before the main file', () => {
    const r = prove([TOTAL, ADD, FORMAT, SHOW, EXPORT], [TOTAL, ADD, EXPORT], [FORMAT, SHOW], { side: 'before' });
    expect(r.text).toBe('');
    expect(r.side).toBe('before');
  });

  it('passes a plain value and window.X = function moved before code that runs, loaded before', () => {
    const r = prove(
      [TOTAL, LIMIT, 'window.limit = function () {\n  return LIMIT;\n};', 'var started = add(1);', ADD],
      [TOTAL, 'var started = add(1);', ADD],
      [LIMIT, 'window.limit = function () {\n  return LIMIT;\n};'],
      { side: 'before' },
    );
    expect(r.text).toBe('');
  });

  it('passes a statement with an HTML comment in it, read as a browser reads a script', () => {
    const odd = 'var flag = 1; <!-- the rest of this line is a comment in a classic script';
    const r = prove([TOTAL, odd, ADD], [TOTAL, ADD], [odd]);
    expect(r.text).toBe('');
  });
});

describe('rule 1: the same statements', () => {
  const base = [TOTAL, ADD, FORMAT, SHOW, EXPORT];
  it.each([
    ['a moved statement edited', [TOTAL, ADD, EXPORT], [FORMAT.replace("'n='", "'n: '"), SHOW]],
    ['a kept statement edited', [TOTAL.replace('0', '1'), ADD, EXPORT], [FORMAT, SHOW]],
    ['a statement dropped', [TOTAL, ADD, EXPORT], [FORMAT]],
    ['a statement added to the new file', [TOTAL, ADD, EXPORT], [FORMAT, SHOW, 'function extra() {}']],
    ['a statement added to the main file', [TOTAL, ADD, 'add(2);', EXPORT], [FORMAT, SHOW]],
    ['a statement in both files', [TOTAL, ADD, FORMAT, EXPORT], [FORMAT, SHOW]],
    ['kept statements swapped', [ADD, TOTAL, EXPORT], [FORMAT, SHOW]],
    ['moved statements swapped', [TOTAL, ADD, EXPORT], [SHOW, FORMAT]],
    ['a template whose raw text changed', [TOTAL, ADD, EXPORT], [FORMAT.replace("'n='", 'String.raw`\\x41`'), SHOW]],
  ])('refuses %s', (_, main, piece) => {
    const before =
      _ === 'a template whose raw text changed'
        ? [TOTAL, ADD, FORMAT.replace("'n='", 'String.raw`\\u0041`'), SHOW, EXPORT]
        : base;
    const r = prove(before, main, piece);
    expect(r.ok).toBe(false);
    expect(r.rules.has(1)).toBe(true);
  });
});

describe('rules 2 and 4: hoisting is per script', () => {
  it('refuses load-time code reaching a moved function directly', () => {
    const r = prove([TOTAL, ADD, FORMAT, 'var shown = format(1);'], [TOTAL, ADD, 'var shown = format(1);'], [FORMAT]);
    expect(r.ok).toBe(false);
    expect(r.text).toMatch(/rule 2: shared\/main\.js:\d+ runs at load and reaches format/);
  });

  it('refuses it through two hops, and names the chain', () => {
    const start = 'function start() {\n  return helper();\n}';
    const helper = 'function helper() {\n  return format(1);\n}';
    const r = prove([start, helper, FORMAT, 'start();'], [start, helper, 'start();'], [FORMAT]);
    expect(r.ok).toBe(false);
    expect(r.text).toMatch(/start \(shared\/main\.js:\d+\) → helper \(shared\/main\.js:\d+\) → format/);
  });

  it('refuses it through a callback set at load', () => {
    const later = "document.addEventListener('click', function () {\n  format(2);\n});";
    const r = prove([FORMAT, later], [later], [FORMAT]);
    expect(r.rules.has(2)).toBe(true);
  });

  it('refuses load-time code reading a moved var (rule 4)', () => {
    const check = 'function check() {\n  return LIMIT > 2;\n}';
    const r = prove([LIMIT, check, 'var big = check();'], [check, 'var big = check();'], [LIMIT], { side: 'after' });
    expect(r.text).toMatch(/rule 4: .*reaches LIMIT.*the var LIMIT is in shared\/main-piece\.js/);
  });

  it('refuses a sloppy assignment to a moved var while the main file loads (rule 4)', () => {
    const r = prove([LIMIT, 'LIMIT = 5;'], ['LIMIT = 5;'], [LIMIT]);
    expect(r.rules.has(4)).toBe(true);
  });

  it('refuses load-time code reaching a moved window.X', () => {
    const set = 'window.helperValue = 7;';
    const r = prove([set, 'var seen = window.helperValue;'], ['var seen = window.helperValue;'], [set]);
    expect(r.rules.has(2)).toBe(true);
  });

  it('refuses load-time code it cannot follow (window[key])', () => {
    const dyn = "function pick(k) {\n  return window['get' + k];\n}";
    const r = prove([FORMAT, dyn, "pick('x');"], [dyn, "pick('x');"], [FORMAT]);
    expect(r.text).toMatch(/computed key/);
  });

  it('refuses a string that names a moved function, read at load', () => {
    const def = "Object.defineProperty(window, 'format', { value: 1 });";
    const r = prove([FORMAT, def], [def], [FORMAT]);
    expect(r.ok).toBe(false);
  });

  it.each([
    ['an alias of window', 'var w = window;\nvar f = w.format;'],
    ['a list of the window’s properties', 'var names = Object.keys(window);'],
    ['the top-level this as a value', 'var g = this;'],
  ])('refuses load-time code using %s', (_, code) => {
    const r = prove([FORMAT, code], [code], [FORMAT]);
    expect(r.text).toMatch(/as a value/);
  });

  it('refuses a let or const that clashes with another script the page loads', () => {
    const r = prove([TOTAL, 'let early = 2;'], [TOTAL], ['let early = 2;']);
    expect(r.text).toMatch(/rule 4: early .* also declared at the top of shared\/early\.js/);
  });
});

describe('rule 3: load-time order', () => {
  const setup = 'var a = setup();';
  const other = 'var b = other();';
  const fns = ['function setup() {\n  return 1;\n}', 'function other() {\n  return 2;\n}'];
  it('refuses a moved var initialiser that ran before a kept one, loaded after', () => {
    const r = prove([setup, other, ...fns], [other, ...fns], [setup], { side: 'after' });
    expect(r.rules.has(3)).toBe(true);
  });

  it('refuses a kept initialiser that ran before a moved one, loaded before', () => {
    const r = prove([setup, other, ...fns], [setup, ...fns], [other], { side: 'before' });
    expect(r.rules.has(3)).toBe(true);
  });

  it('refuses a plain value set early that load-time code read unset before', () => {
    const read = 'function read() {\n  return typeof LIMIT;\n}';
    const r = prove(['var seen = read();', LIMIT, read], ['var seen = read();', read], [LIMIT], { side: 'before' });
    expect(r.rules.has(3)).toBe(true);
  });
});

describe('rule 5: directives', () => {
  it('refuses a new file without the old file’s use strict', () => {
    const r = prove(["'use strict';", TOTAL, FORMAT], ["'use strict';", TOTAL], [FORMAT]);
    expect(r.text).toMatch(/rule 5/);
  });
  it('refuses a new file that adds use strict', () => {
    const r = prove([TOTAL, FORMAT], [TOTAL], ["'use strict';", FORMAT]);
    expect(r.text).toMatch(/rule 5/);
  });
  it('passes when all three have it', () => {
    const r = prove(["'use strict';", TOTAL, FORMAT], ["'use strict';", TOTAL], ["'use strict';", FORMAT]);
    expect(r.text).toBe('');
  });
  it('refuses a string statement that became a directive by moving to the top', () => {
    const r = prove([TOTAL, "'not a directive';", FORMAT], [TOTAL], ["'not a directive';", FORMAT]);
    expect(r.ok).toBe(false);
  });
});

describe('rule 6: a throw no longer stops the rest', () => {
  it('refuses a moved value that a throwing load-time statement stopped before', () => {
    const r = prove(
      ['var x = compute();', 'function compute() {\n  return 1;\n}', LIMIT],
      ['var x = compute();', 'function compute() {\n  return 1;\n}'],
      [LIMIT],
      { side: 'before' },
    );
    expect(r.text).toMatch(/rule 6: shared\/main\.js:2 runs at load and could throw/);
  });
  it('passes after a listener registration, which cannot throw', () => {
    const listen =
      "if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {\n" +
      "  document.addEventListener('wheel', function () {}, { passive: true });\n" +
      "  ['pointerup', 'pointercancel'].forEach(function (type) {\n    document.addEventListener(type, function () {}, true);\n  });\n}";
    const r = prove([listen, LIMIT], [listen], [LIMIT], { side: 'before' });
    expect(r.text).toBe('');
  });
  it('passes a listener registered before a moved value its callback reads, loaded before', () => {
    const listen =
      "if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {\n" +
      "  document.addEventListener('wheel', function () {\n    return LIMIT;\n  });\n}";
    expect(prove([listen, LIMIT], [listen], [LIMIT], { side: 'before' }).text).toBe('');
  });
  it('refuses code that fires the event before the moved value is set', () => {
    const listen =
      "if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {\n" +
      "  document.addEventListener('wheel', function () {\n    return LIMIT;\n  });\n}";
    const fire = "document.dispatchEvent(new Event('wheel'));";
    const r = prove([listen, fire, LIMIT], [listen, fire], [LIMIT], { side: 'before' });
    expect(r.rules.has(3)).toBe(true);
  });
  it('refuses when the listener body does anything else', () => {
    const listen =
      "if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {\n" +
      "  document.addEventListener('wheel', function () {});\n  total = 1;\n}";
    const r = prove([TOTAL, listen, LIMIT], [TOTAL, listen], [LIMIT], { side: 'before' });
    expect(r.rules.has(6)).toBe(true);
  });
});

describe('rule 7: the pages', () => {
  const base = [TOTAL, ADD, FORMAT, SHOW, EXPORT];
  const main = [TOTAL, ADD, SHOW, EXPORT];
  const piece = [FORMAT];
  it('refuses a page missing the new tag', () => {
    const r = prove(base, main, piece, {
      pages: { 'teacher/app.html': withTag(PAGE, 'after'), 'teacher-mobile/index.html': PHONE },
    });
    expect(r.text).toMatch(/teacher-mobile\/index\.html: loads shared\/main-piece\.js 0 times/);
  });
  it('refuses pages that disagree on the side', () => {
    const r = prove(base, main, piece, {
      pages: { 'teacher/app.html': withTag(PAGE, 'after'), 'teacher-mobile/index.html': withTag(PHONE, 'before') },
    });
    expect(r.text).toMatch(/pages disagree/);
  });
  it('refuses the tag on the side the code cannot load from', () => {
    const b = [FORMAT, 'var shown = format(1);'];
    expect(prove(b, ['var shown = format(1);'], [FORMAT], { side: 'before' }).text).toBe('');
    expect(prove(b, ['var shown = format(1);'], [FORMAT], { side: 'after' }).rules.has(2)).toBe(true);
  });
  it.each([['defer'], ['async'], ['type="module"'], ['nomodule']])('refuses %s on the new tag', attr => {
    const r = prove(base, main, piece, {
      pages: {
        'teacher/app.html': withTag(PAGE, 'after', ' ' + attr),
        'teacher-mobile/index.html': withTag(PHONE, 'after'),
      },
    });
    expect(r.rules.has(7)).toBe(true);
  });
  it('refuses a script between the two tags', () => {
    const html = withTag(PAGE, 'after')
      .replace('main-piece.js"></script>', 'main-piece.js"></script>')
      .replace(
        '<script src="/shared/main-piece.js">',
        '<script>var gap = 1;</script>\n    <script src="/shared/main-piece.js">',
      );
    const r = prove(base, main, piece, {
      pages: { 'teacher/app.html': html, 'teacher-mobile/index.html': withTag(PHONE, 'after') },
    });
    expect(r.text).toMatch(/something between/);
  });
  it('refuses a page changed in more ways than the tag', () => {
    const html = withTag(PAGE, 'after').replace('<head>', '<head>\n    <meta name="x" />');
    const r = prove(base, main, piece, {
      pages: { 'teacher/app.html': html, 'teacher-mobile/index.html': withTag(PHONE, 'after') },
    });
    expect(r.text).toMatch(/more than the shared\/main-piece\.js tag/);
  });
  it('refuses a page that loads the new file without the main one', () => {
    const html = PAGE.replace('main.js', 'main-piece.js');
    const r = prove(base, main, piece, {
      pages: { 'teacher/app.html': withTag(PAGE, 'after'), 's/index.html': html },
      bases: { 's/index.html': PAGE },
    });
    expect(r.text).toMatch(/s\/index\.html: loads shared\/main\.js 0 times/);
  });
  it('refuses a page with a <base> tag, or a src that may be the main file from another address', () => {
    const based = withTag(PAGE, 'after').replace('<head>', '<head>\n    <base href="/" />');
    expect(
      prove(base, main, piece, {
        pages: { 'teacher/app.html': based },
        bases: { 'teacher/app.html': PAGE.replace('<head>', '<head>\n    <base href="/" />') },
      }).text,
    ).toMatch(/<base>/);
    const other = withTag(PAGE, 'after').replace('</head>', '  <script src="main.js"></script>\n  </head>');
    expect(prove(base, main, piece, { pages: { 'teacher/app.html': other } }).text).toMatch(
      /may be shared\/main\.js served from another address/,
    );
  });
  it('ignores a tag inside an HTML comment', () => {
    const html = withTag(PAGE, 'after').replace(
      '<head>',
      '<head>\n    <!-- <script src="/shared/main.js"></script> -->',
    );
    const tags = scriptTags(html).map(t => srcPath('teacher/app.html', t.attrs.src));
    expect(tags.filter(t => t === MAIN)).toHaveLength(1);
  });
  it('refuses earlier code that mentions a moved name (the gap)', () => {
    const r = prove(base, main, piece, { early: 'setTimeout(function () { window.show(); }, 0);\n' });
    expect(r.text).toMatch(/rule 7: code that loads before the pair mentions show/);
    expect(r.text).toMatch(/it reaches format in shared\/main-piece\.js \(show → format/);
  });
  it('refuses earlier code calling a function stored on an object at load that reaches a moved name', () => {
    const ns = 'window.ns = {};';
    const store = 'window.ns.run = function () {\n  return format(1);\n};';
    const r = prove([FORMAT, ns, store], [ns, store], [FORMAT], {
      early: 'setTimeout(function () { window.ns.run(); }, 0);\n',
    });
    expect(r.rules.has(2) || r.rules.has(7)).toBe(true);
    expect(r.ok).toBe(false);
  });

  it('passes earlier code that mentions only kept names that reach nothing moved', () => {
    const r = prove(base, main, piece, { early: 'setTimeout(function () { add(1); }, 0);\n' });
    expect(r.text).toBe('');
  });
  it('refuses when both files run code at load', () => {
    const r = prove(
      [TOTAL, 'add(1);', ADD, 'show();', FORMAT, SHOW],
      [TOTAL, 'add(1);', ADD],
      ['show();', FORMAT, SHOW],
    );
    expect(r.text).toMatch(/a timer or listener it sets could now run/);
  });
});

describe('rule 10: duplicates and what the proof cannot model', () => {
  it('refuses a name declared in both files', () => {
    const r = prove([TOTAL, 'var total;', FORMAT], [TOTAL, FORMAT], ['var total;']);
    expect(r.text).toMatch(/rule 10: total is declared or set in both/);
  });
  it('refuses a function declared in a block at the top level', () => {
    const r = prove(
      [TOTAL, 'if (total) {\n  function inner() {}\n}'],
      [TOTAL],
      ['if (total) {\n  function inner() {}\n}'],
    );
    expect(r.text).toMatch(/Annex B/);
  });
  it('refuses document.currentScript', () => {
    const r = prove(
      [TOTAL, 'function me() {\n  return document.currentScript;\n}'],
      [TOTAL],
      ['function me() {\n  return document.currentScript;\n}'],
    );
    expect(r.text).toMatch(/currentScript/);
  });
  it('refuses a file that does not parse as a script (rule 9)', () => {
    const r = prove([TOTAL, FORMAT], [TOTAL], 'export var x = 1;\n');
    expect(r.text).toMatch(/rule 9/);
  });
});

describe('the cut', () => {
  const SRC = join([TOTAL, ADD, '/* ── Formatting ── */\n' + FORMAT, SHOW, EXPORT]);
  const lineOf = t => SRC.split('\n').findIndex(l => l.includes(t)) + 1;

  it('moves the statements with their comments, and leaves one line', () => {
    const made = cutPlain(SRC, {
      file: MAIN,
      to: PIECE,
      title: 'Formatting',
      ranges: [[lineOf('function format'), lineOf('return format(total)') + 1]],
      today: '2026-12-03',
    });
    expect(made.blockers).toEqual([]);
    expect(made.piece.startsWith('// @ts-check\n/* main-piece.js — Formatting. Moved from shared/main.js')).toBe(true);
    expect(made.piece).toContain('/* ── Formatting ── */\nfunction format(n)');
    expect(made.main).not.toContain('function format');
    expect(made.main).toContain('// Formatting is in shared/main-piece.js.');
    expect(made.moved).toBe(2);
  });

  it('keeps a use strict prologue in both files', () => {
    const src = "'use strict';\n" + join([TOTAL, FORMAT]);
    const made = cutPlain(src, { file: MAIN, to: PIECE, ranges: [[5, 7]] });
    expect(made.piece).toContain("'use strict';");
    expect(prove(src, made.main, made.piece).text).toBe('');
  });

  it('refuses a range that cuts a statement, or the prologue', () => {
    expect(
      cutPlain(SRC, {
        file: MAIN,
        to: PIECE,
        ranges: [[lineOf('function add') + 1, lineOf('function add') + 2]],
      }).blockers.join(),
    ).toMatch(/cuts through/);
    expect(cutPlain("'use strict';\nvar a;\n", { file: MAIN, to: PIECE, ranges: [[1, 2]] }).blockers.join()).toMatch(
      /prologue/,
    );
  });

  it('refuses a line shared by a statement that stays and one that moves', () => {
    const src = '// @ts-check\nfunction f() {\n  return 1;\n} var b = 2;\nvar c = 3;\n';
    expect(cutPlain(src, { file: MAIN, to: PIECE, ranges: [[4, 5]] }).blockers.join()).toMatch(
      /cuts through|one that moves/,
    );
  });

  it('leaves closure mode as it was: its cut() still refuses a plain file', () => {
    expect(() => cut(SRC, { file: MAIN, to: PIECE, global: 'X', ranges: [[1, 2]] })).toThrow(/not one closure/);
  });
});

describe('the proof from git: the commit, not the working tree (rule 8), and a round trip', () => {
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
  const SRC = join([TOTAL, ADD, FORMAT, SHOW, EXPORT]);
  const lineOf = t => SRC.split('\n').findIndex(l => l.includes(t)) + 1;
  const RANGE = [[lineOf('function format'), lineOf("return 'n='") + 1]];

  /* A repo at the base, then the cut committed on a branch. */
  function cutRepo({ sw = null, extra = {} } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'split-plain-'));
    g(dir, 'init', '-q', '-b', 'main');
    for (const [f, t] of Object.entries(extra)) write(dir, f, t);
    write(dir, MAIN, SRC);
    write(dir, 'shared/early.js', 'var early = 1;\n');
    write(dir, 'shared/late.js', 'var late = 2;\n');
    write(dir, 'teacher/app.html', PAGE);
    write(dir, 'teacher-mobile/index.html', PHONE);
    if (sw) write(dir, 'sw.js', sw);
    g(dir, 'add', '-A');
    g(dir, 'commit', '-q', '-m', 'base');
    g(dir, 'checkout', '-q', '-b', 'work');
    const made = cutPlain(SRC, { file: MAIN, to: PIECE, title: 'Formatting', ranges: RANGE });
    write(dir, MAIN, made.main);
    write(dir, PIECE, made.piece);
    write(dir, 'teacher/app.html', withTag(PAGE, 'after'));
    write(dir, 'teacher-mobile/index.html', withTag(PHONE, 'after'));
    g(dir, 'add', '-A');
    g(dir, 'commit', '-q', '-m', 'cut');
    return dir;
  }
  const inRepo = (fn, o) => {
    const dir = cutRepo(o);
    try {
      fn(dir);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
  const textOf = r =>
    [...r.common, ...(r.sides && r.side ? r.sides[r.side] : [])].map(x => `rule ${x.rule}: ${x.text}`).join('\n');

  it('cuts, commits and proves', () =>
    inRepo(dir => {
      const r = proveFromGit(dir, 'main', MAIN, PIECE);
      expect(textOf(r)).toBe('');
      expect(r.ok).toBe(true);
      expect(r.side).toBe('after');
    }));

  it('refuses a working tree that differs from HEAD in a file it reads', () =>
    inRepo(dir => {
      write(dir, PIECE, fs.readFileSync(path.join(dir, PIECE), 'utf8') + '\nfunction extra() {}\n');
      const r = proveFromGit(dir, 'main', MAIN, PIECE);
      expect(r.ok).toBe(false);
      expect(textOf(r)).toMatch(/rule 8: the working tree differs from HEAD in shared\/main-piece\.js/);
    }));

  it('proves HEAD, not the working tree: a bad commit stays refused when the working tree is fixed', () =>
    inRepo(dir => {
      const good = fs.readFileSync(path.join(dir, PIECE), 'utf8');
      write(dir, PIECE, good.replace("'n='", "'n: '"));
      g(dir, 'commit', '-qam', 'edit');
      write(dir, PIECE, good);
      const r = proveFromGit(dir, 'main', MAIN, PIECE);
      expect(textOf(r)).toMatch(/rule 1/);
      expect(textOf(r)).toMatch(/rule 8/);
    }));

  it('refuses a new file that is not committed', () =>
    inRepo(dir => {
      g(dir, 'rm', '-q', '--cached', PIECE);
      g(dir, 'commit', '-qm', 'uncommit');
      expect(textOf(proveFromGit(dir, 'main', MAIN, PIECE))).toMatch(/rule 8: shared\/main-piece\.js is not committed/);
    }));

  it('refuses sw.js naming the main file and not the new one', () =>
    inRepo(
      dir => {
        expect(textOf(proveFromGit(dir, 'main', MAIN, PIECE))).toMatch(/rule 7: sw\.js names shared\/main\.js but not/);
      },
      { sw: "var FILES = ['/shared/main.js'];\n" },
    ));

  /* Another commit on the branch, on top of the cut. */
  const more = (dir, files, msg = 'more') => {
    for (const [f, t] of Object.entries(files)) write(dir, f, t);
    g(dir, 'add', '-A');
    g(dir, 'commit', '-q', '-m', msg);
  };

  it('refuses a base that is not an ancestor of HEAD', () =>
    inRepo(dir => {
      g(dir, 'checkout', '-q', 'main');
      more(dir, { 'shared/early.js': 'var early = 3;\n' });
      g(dir, 'checkout', '-q', 'work');
      const r = proveFromGit(dir, 'main', MAIN, PIECE);
      expect(r.ok).toBe(false);
      expect(textOf(r)).toMatch(/rule 8: main is not an ancestor of HEAD/);
    }));

  it('fails on another file a page loads that changed, and on any file off the named list', () =>
    inRepo(dir => {
      more(dir, { 'shared/early.js': 'var early = 3;\n', 'docs/notes.md': 'x\n', 'tests/x.test.js': '// t\n' });
      const t = textOf(proveFromGit(dir, 'main', MAIN, PIECE));
      expect(t).toMatch(/rule 7: shared\/early\.js changed between the base and HEAD, and a page loads it/);
      expect(t).toMatch(/rule 7: docs\/notes\.md changed: a split changes only/);
      expect(t).toMatch(/rule 7: tests\/x\.test\.js changed: a split changes only/);
    }));

  it('fails on a page-loaded file under tests/ before the tests allowance (g3)', () =>
    inRepo(
      dir => {
        more(dir, { 'tests/rate.js': 'var RATE = 2;\n' });
        expect(textOf(proveFromGit(dir, 'main', MAIN, PIECE))).toMatch(
          /rule 7: tests\/rate\.js changed between the base and HEAD, and a page loads it/,
        );
      },
      {
        extra: { 'tests/rate.js': 'var RATE = 1;\n', 'teacher/other.html': '<script src="/tests/rate.js"></script>\n' },
      },
    ));

  it('fails when the split tools or the workflows change in the same range (g1)', () =>
    inRepo(dir => {
      more(dir, { 'scripts/split/plain.mjs': '// loosened\n', '.github/workflows/ci.yml': 'x: 1\n' });
      const t = textOf(proveFromGit(dir, 'main', MAIN, PIECE));
      expect(t).toMatch(/rule 7: scripts\/split\/plain\.mjs changed: the split tools and the workflows never change/);
      expect(t).toMatch(/rule 7: \.github\/workflows\/ci\.yml changed: the split tools/);
    }));

  it('allows the size baselines, and the guard lists gaining only the new file', () =>
    inRepo(
      dir => {
        more(dir, {
          'tests/size-baseline/shared/main.js.json': '{"lines":10}\n',
          'tests/grader-guard.test.js': "const FILES = [\n  'shared/main.js',\n  'shared/main-piece.js',\n];\n",
        });
        const r = proveFromGit(dir, 'main', MAIN, PIECE);
        expect(textOf(r)).toBe('');
        expect(proofReport(r, MAIN, PIECE).text).toMatch(/as a whole \(2 commits\)/);
        more(dir, {
          'tests/grader-guard.test.js':
            "const FILES = [\n  'shared/main.js',\n  'shared/main-piece.js',\n  'shared/other.js',\n];\n",
        });
        expect(textOf(proveFromGit(dir, 'main', MAIN, PIECE))).toMatch(
          /rule 7: tests\/grader-guard\.test\.js changed in more than naming shared\/main-piece\.js/,
        );
      },
      {
        extra: {
          'tests/size-baseline/shared/main.js.json': '{"lines":20}\n',
          'tests/grader-guard.test.js': "const FILES = [\n  'shared/main.js',\n];\n",
        },
      },
    ));

  it('allows the lint and eval lists to gain only the new file, and ARCHITECTURE.md only whole lines naming it', () =>
    inRepo(
      dir => {
        more(dir, {
          'scripts/lint-ratchet.mjs': "const DATA = [\n  'shared/main.js',\n  'shared/main-piece.js',\n];\n",
          'scripts/eval/app.mjs': "const LOAD = ['shared/main-piece.js', 'shared/main.js'];\n",
          'docs/ARCHITECTURE.md':
            '# Files\n\n- `shared/main-piece.js`: the piece.\n- `shared/main.js`: the data layer.\n',
        });
        expect(textOf(proveFromGit(dir, 'main', MAIN, PIECE))).toBe('');
        more(dir, {
          'scripts/lint-ratchet.mjs':
            "const DATA = [\n  'shared/main.js',\n  'shared/main-piece.js',\n  'shared/other.js',\n];\n",
          'docs/ARCHITECTURE.md': '# Files\n\n- `shared/main-piece.js`: the piece.\n- `shared/main.js`: changed too.\n',
        });
        const t = textOf(proveFromGit(dir, 'main', MAIN, PIECE));
        expect(t).toMatch(/rule 7: scripts\/lint-ratchet\.mjs changed in more than naming shared\/main-piece\.js/);
        expect(t).toMatch(/rule 7: docs\/ARCHITECTURE\.md changed in more than lines naming shared\/main-piece\.js/);
      },
      {
        extra: {
          'scripts/lint-ratchet.mjs': "const DATA = [\n  'shared/main.js',\n];\n",
          'scripts/eval/app.mjs': "const LOAD = ['shared/main.js'];\n",
          'docs/ARCHITECTURE.md': '# Files\n\n- `shared/main.js`: the data layer.\n',
        },
      },
    ));

  it('onlyLinesNaming: only whole added lines that name the piece', () => {
    const was = 'a\nb\n';
    expect(onlyLinesNaming(was, 'a\n- x-piece.js\nb\n', 'shared/x-piece.js')).toBe(true);
    expect(onlyLinesNaming(was, 'a\nb\n', 'shared/x-piece.js')).toBe(false);
    expect(onlyLinesNaming(was, 'a\nB\n- x-piece.js\n', 'shared/x-piece.js')).toBe(false);
    expect(onlyLinesNaming(was, 'a x-piece.js\nb\n', 'shared/x-piece.js')).toBe(false);
    expect(onlyLinesNaming(null, 'a\n', 'shared/x-piece.js')).toBe(false);
  });

  it('a test that reads the main file by path may be pointed at the new file; more needs a commit naming it', () =>
    inRepo(
      dir => {
        more(dir, {
          'tests/reads-main.test.js': "const KEYS = {\n  'shared/main-piece.js: format': {\n    how: 'x',\n  },\n};\n",
        });
        const r = proveFromGit(dir, 'main', MAIN, PIECE);
        expect(textOf(r)).toBe('');
        expect(r.repointedChecked).toEqual(['tests/reads-main.test.js']);
        more(dir, {
          'tests/reads-main.test.js': "const KEYS = {\n  'shared/main-piece.js: format': {\n    how: 'y',\n  },\n};\n",
        });
        expect(textOf(proveFromGit(dir, 'main', MAIN, PIECE))).toMatch(
          /rule 7: tests\/reads-main\.test\.js reads shared\/main\.js by path and changed in more than its paths/,
        );
        g(dir, 'commit', '-q', '--allow-empty', '-m', 'note\n\nSplit-tests-repointed: tests/reads-main.test.js');
        const r2 = proveFromGit(dir, 'main', MAIN, PIECE);
        expect(textOf(r2)).toBe('');
        expect(proofReport(r2, MAIN, PIECE).text).toMatch(
          /Repointed tests, for a person to review .*tests\/reads-main\.test\.js/,
        );
      },
      { extra: { 'tests/reads-main.test.js': "const KEYS = { 'shared/main.js: format': { how: 'x' } };\n" } },
    ));

  it('fails on a file outside the tests that builds a script element and names the main file', () =>
    inRepo(dir => {
      more(dir, { 'shared/boot.js': "var s = document.createElement('script');\ns.src = '/shared/main.js';\n" });
      expect(textOf(proveFromGit(dir, 'main', MAIN, PIECE))).toMatch(
        /rule 7: shared\/boot\.js builds a script element or calls importScripts and names shared\/main\.js/,
      );
    }));

  it('checks that tests/setup.js loads the new file on the proven side, and lists other test loaders', () =>
    inRepo(
      dir => {
        more(dir, { 'tests/setup.js': "const FILES = ['shared/main-piece.js', 'shared/main.js'];\n" });
        const r = proveFromGit(dir, 'main', MAIN, PIECE);
        expect(textOf(r)).toMatch(
          /rule 7: tests\/setup\.js loads shared\/main-piece\.js on the wrong side of shared\/main\.js/,
        );
        expect(r.testLoaders).toEqual(['tests/other.test.js']);
        more(dir, { 'tests/setup.js': "const FILES = ['shared/main.js', 'shared/main-piece.js'];\n" });
        expect(textOf(proveFromGit(dir, 'main', MAIN, PIECE))).toBe('');
        more(dir, { 'tests/setup.js': "const FILES = ['shared/main.js'];\n" });
        expect(textOf(proveFromGit(dir, 'main', MAIN, PIECE))).toMatch(
          /rule 7: tests\/setup\.js loads shared\/main\.js and not shared\/main-piece\.js/,
        );
      },
      {
        extra: {
          'tests/setup.js': "const FILES = ['shared/main.js'];\n",
          'tests/other.test.js': "load('shared/main.js');\n",
        },
      },
    ));

  /* CI: what GitHub checks out is a merge whose first parent is main. */
  const mergeInto = (dir, msg = 'Merge pull request #1') => {
    g(dir, 'checkout', '-q', 'main');
    g(dir, 'merge', '-q', '--no-ff', '-m', msg, 'work');
  };

  it('CI: finds the split from the diff and fails without a Split-proof line', () =>
    inRepo(dir => {
      mergeInto(dir);
      const out = ciProof(dir);
      expect(out.ok).toBe(false);
      expect(out.text).toMatch(/shared\/main-piece\.js is split out of shared\/main\.js, and no commit says/);
    }));

  it('CI: proves a split named on any commit in the range, not only the head', () =>
    inRepo(dir => {
      g(dir, 'commit', '-q', '--amend', '-m', 'cut\n\nSplit-proof: shared/main.js -> shared/main-piece.js');
      more(dir, { 'tests/size-baseline/x.json': '{}\n' }, 'format');
      mergeInto(dir);
      const out = ciProof(dir);
      expect(out.text).toMatch(/^PROVED/);
      expect(out.ok).toBe(true);
    }));

  it('CI: a line for a split the diff does not show fails', () =>
    inRepo(dir => {
      g(
        dir,
        'commit',
        '-q',
        '--amend',
        '-m',
        'cut\n\nSplit-proof: shared/main.js -> shared/main-piece.js\nSplit-proof: shared/main.js -> shared/other.js',
      );
      mergeInto(dir);
      const out = ciProof(dir);
      expect(out.ok).toBe(false);
      expect(out.text).toMatch(
        /names the split shared\/main\.js -> shared\/other\.js, and the diff shows no such split/,
      );
    }));

  for (const line of [
    'Split-proof: shared/main.js → shared/main-piece.js',
    'split-proof: shared/main.js -> shared/main-piece.js',
    'Split-proof : shared/main.js -> shared/main-piece.js',
    '- Split-proof: shared/main.js -> shared/main-piece.js',
  ])
    it(`CI: a line that looks like Split-proof and does not parse fails: ${line}`, () =>
      inRepo(dir => {
        g(dir, 'commit', '-q', '--amend', '-m', `cut\n\nSplit-proof: shared/main.js -> shared/main-piece.js\n${line}`);
        mergeInto(dir);
        const out = ciProof(dir);
        expect(out.ok).toBe(false);
        expect(out.text).toMatch(/looks like a Split-proof line and does not parse/);
      }));

  it('CI: a broken cut fails even with its line', () =>
    inRepo(dir => {
      more(
        dir,
        { [PIECE]: fs.readFileSync(path.join(dir, PIECE), 'utf8').replace("'n='", "'n: '") },
        'cut\n\nSplit-proof: shared/main.js -> shared/main-piece.js',
      );
      mergeInto(dir);
      const out = ciProof(dir);
      expect(out.ok).toBe(false);
      expect(out.text).toMatch(/NOT PROVED/);
    }));

  it('CI: a pull request that is not a split passes', () =>
    inRepo(dir => {
      g(dir, 'checkout', '-q', '-b', 'plain', 'main');
      more(dir, { 'shared/new-feature.js': 'function brandNew() {}\n', 'docs/notes.md': 'x\n' });
      write(
        dir,
        'teacher/app.html',
        PAGE.replace(
          '<script src="/shared/late.js">',
          '<script src="/shared/new-feature.js"></script>\n    <script src="/shared/late.js">',
        ),
      );
      g(dir, 'commit', '-qam', 'feature');
      g(dir, 'checkout', '-q', 'main');
      g(dir, 'merge', '-q', '--no-ff', '-m', 'Merge', 'plain');
      expect(ciProof(dir)).toMatchObject({ ok: true, text: expect.stringMatching(/^Not a split/) });
    }));
});

/* The review's fixtures (tests/fixtures/split-plain/): each a base commit and a
   cut a browser showed to behave differently, or (f25) a control. Each must be
   refused, for the reason given. */
describe('the review fixtures: each cut changes what a browser does, and the proof refuses it', () => {
  const g = (cwd, ...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  const put = (dir, files) => {
    for (const [f, t] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.writeFileSync(path.join(dir, f), t);
    }
  };
  async function run(name) {
    const fx = (await import(`./fixtures/split-plain/${name}.mjs`)).default;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'split-fx-'));
    try {
      g(dir, 'init', '-q', '-b', 'main');
      put(dir, fx.base);
      g(dir, 'add', '-A');
      g(dir, 'commit', '-qm', 'base');
      g(dir, 'branch', 'base');
      put(dir, fx.head);
      g(dir, 'add', '-A');
      g(dir, 'commit', '-qm', 'cut');
      const main = fx.main || 'main.js';
      const piece = fx.piece || 'piece.js';
      return proofReport(proveFromGit(dir, 'base', main, piece), main, piece);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  const cases = [
    ['f1_other_script_changed', /rule 7: lib\.js changed between the base and HEAD, and a page loads it/],
    ['f2_sloppy_this', /this/],
    ['f3_window_window', /self|defaultView/],
    ['f4_indirect_eval', /eval|constructor/],
    ['f5_bigint_p', /rule 6/],
    ['f6_var_name_setter', /rule 10: .*declares name, a property of the window/],
    ['f8_two_src', /src/],
    ['f11_js_loader', /loader\.js/],
    ['f18_empty_comment', /rule 4: .*early\.js/],
    ['f25_earlier_calls_back', /rule 2: .*runHook/],
    ['f26_listener_this', /this/],
    ['g1_lazy_and_tool', /rule 7: lazy\.js changed[\s\S]*scripts\/split\/plain\.mjs changed: the split tools/],
    ['g2_handler', /rule 7: code that loads before the pair mentions helper/],
    ['g2_control', /rule 7: code that loads before the pair mentions report/],
    ['g3_tests_dir_script', /rule 7: tests\/rate\.js changed between the base and HEAD, and a page loads it/],
  ];
  for (const [name, why] of cases) {
    it(`${name}: NOT PROVED`, async () => {
      const out = await run(name);
      expect(out.ok).toBe(false);
      expect(out.text).toMatch(/^NOT PROVED/m);
      expect(out.text).toMatch(why);
    });
  }
});

describe('the tag reader and the CI line', () => {
  it('ends <!--> and <!---> at once, as a browser does', () => {
    expect(commentEnd('<!-->x', 0)).toBe(5);
    expect(commentEnd('<!--->x', 0)).toBe(6);
    expect(
      scriptTags('<!--><script src="a.js"></script><!-- <script src="b.js"></script> -->').map(t => t.attrs.src),
    ).toEqual(['a.js']);
  });
  it('reads Split-proof lines', () => {
    expect(splitLines('Cut\n\nSplit-proof: shared/data.js -> shared/data-x.js\nCo-Authored-By: x')).toEqual({
      pairs: [['shared/data.js', 'shared/data-x.js']],
      bad: [],
    });
    expect(splitLines('Split-proof shared/data.js').bad).toEqual(['Split-proof shared/data.js']);
    expect(splitLines('A split proof of x').bad).toEqual([]);
  });
});

describe('a second cut: an earlier declaration-only piece does not block the gap check', () => {
  const A = 'function a() {\n  return b() + c();\n}';
  const C = 'function c() {\n  return b();\n}';
  const B = 'function b() {\n  return a() + 1;\n}';
  const RUN = 'window.v = b();';
  it('proves the second piece loaded before the main file, after the first piece', () => {
    const first = 'shared/main-first.js';
    const base = PAGE.replace(
      '    <script src="/shared/main.js">',
      '    <script src="/shared/main-first.js"></script>\n    <script src="/shared/main.js">',
    );
    const r = provePlain({
      before: join([C, B, RUN]),
      main: join([C, RUN]),
      piece: join([B]),
      mainFile: MAIN,
      pieceFile: PIECE,
      pages: [{ file: 'teacher/app.html', before: base, after: withTag(base, 'before') }],
      read: f =>
        f === first
          ? join([A])
          : f === 'shared/early.js'
            ? 'var early = 1;\n'
            : f === 'shared/late.js'
              ? 'var late = 2;\n'
              : null,
    });
    expect(explain(r.common.concat(r.side ? r.sides[r.side] : r.sides.before))).toEqual([]);
    expect(r.ok).toBe(true);
  });
});

describe('listsFile: a file named where it may be loaded', () => {
  const PICK = 's/pick-list.js';
  it('reads an import specifier against the file that holds it, so a same-named file elsewhere is not this one', () => {
    expect(listsFile('teacher/q.js', "import { a } from '../shared/pick-list.js';\n", PICK)).toBe(false);
    expect(listsFile('shared/q.js', "import { a } from './pick-list.js';\n", PICK)).toBe(false);
    expect(listsFile('shared/q.js', "export * from './pick-list.js';\n", PICK)).toBe(false);
    expect(listsFile('teacher/q.js', "import '../shared/pick-list.js';\n", PICK)).toBe(false);
    expect(listsFile('teacher/q.js', "const m = import('../shared/pick-list.js');\n", PICK)).toBe(false);
  });
  it('still names it when the specifier resolves to it', () => {
    expect(listsFile('shared/q.js', "import { a } from './pick-list.js';\n", 'shared/pick-list.js')).toBe(true);
    expect(listsFile('teacher/q.js', "import { a } from '../s/pick-list.js';\n", PICK)).toBe(true);
    expect(listsFile('tests/q.test.js', "import '../s/pick-list.js';\n", PICK)).toBe(true);
  });
  it('still catches a real on-demand fetch: import() of the file, or a script element naming it', () => {
    expect(listsFile('teacher/q.js', "const m = () => import('../s/pick-list.js');\n", PICK)).toBe(true);
    const tag = src => `const el = document.createElement('script');\nel.src = '${src}';\ndocument.head.append(el);\n`;
    expect(listsFile('teacher/q.js', tag('/s/pick-list.js'), PICK)).toBe(true);
    expect(listsFile('s/q.js', tag('pick-list.js'), PICK)).toBe(true);
    /* A string that is not an import's is read against a page it cannot see, so it still matches by name. */
    expect(listsFile('shared/q.js', tag('../shared/pick-list.js'), PICK)).toBe(true);
    expect(listsFile('teacher/q.js', "const m = import('../s/' + 'pick-list.js');\n", PICK)).toBe(true);
  });
  it('matches a browser spec by name, since its import() may run in the page', () => {
    const spec = "await page.evaluate(() => import('./pick-list.js'));\n";
    expect(listsFile('e2e/a.spec.js', spec, PICK)).toBe(true);
    expect(listsFile('e2e-real/a.spec.js', spec, PICK)).toBe(true);
  });
});
