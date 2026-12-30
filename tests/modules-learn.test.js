/**
 * The converter learning as it goes (scripts/modules/survey.mjs and rules.mjs): every refusal has a code, --survey
 * counts them, and each rule taught to the converter comes with a case it converts, a case it must still refuse,
 * and the proof catching a rewrite that goes wrong. The fixture repository is in memory, so each case shows the
 * whole file.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { CODES, convert } from '../scripts/modules/convert.mjs';
import { proveFiles } from '../scripts/modules/prove.mjs';
import { countCodes, ledgerText, notProved, survey } from '../scripts/modules/survey.mjs';
import { declaredNames } from '../scripts/modules/declarations.mjs';
import { diskRepo, overlay } from '../scripts/modules/repo.mjs';

const memRepo = files => ({ root: '/nowhere', list: () => Object.keys(files), read: rel => files[rel] ?? null });
const page = srcs =>
  '<!doctype html>\n<html><body>\n' +
  srcs.map(s => `<script defer src="/${s}"></script>\n`).join('') +
  '</body></html>\n';
const codes = r => r.plans[0].refusals.map(x => x.code);

/* A closure run once that sets its one global last, read by a classic file; its declaration file says `any`. */
const FLAGS =
  '// @ts-check\n/* Flags. */\n(function () {\n  function on(name) {\n    return name === "a";\n  }\n\n' +
  '  /** @type {any} */ (window).Flags = { on: on };\n})();\n';
const flagsRepo = (flags = FLAGS, more = {}) =>
  memRepo({
    'teacher-mobile/index.html': page(['shared/flags.js', 'teacher-mobile/page.js']),
    'shared/flags.js': flags,
    'teacher-mobile/page.js': 'window.Page = { go: () => Flags.on("a") };\n',
    'types/globals/shared/flags.d.ts': '// What shared/flags.js sets.\ninterface Window {\n  Flags: any;\n}\n',
    'tests/setup.js': "// setup\nload('shared/flags.js');\nload('teacher-mobile/page.js');\n",
    ...more,
  });

describe('rule 1, CLOSURE_RETURNS: a closure that sets its one global last', () => {
  const repo = flagsRepo();
  const r = convert(repo, ['shared/flags.js']);

  it('becomes export const with the closure returning what it set, its other statements untouched', () => {
    expect(r.ok).toBe(true);
    expect(r.edits.get('shared/flags.js')).toBe(
      '// @ts-check\n/* Flags. */\nexport const Flags = (function () {\n  function on(name) {\n    return name === "a";\n  }\n\n' +
        '  return { on: on };\n})();\n\n' +
        'window.Flags = Flags; // bridge until the classic files that read it import it\n',
    );
    expect(r.plans[0].notes).toContain('window.Flags becomes export const Flags (rule 1, CLOSURE_RETURNS)');
  });

  it('points the declaration at the module, loads it as a module and proves', () => {
    expect(r.edits.get('types/globals/shared/flags.d.ts')).toContain(
      "declare var Flags: typeof import('../../../shared/flags.js').Flags;",
    );
    expect(r.edits.get('types/globals/shared/flags.d.ts')).not.toContain('interface Window');
    expect(r.edits.get('teacher-mobile/index.html')).toContain('<script type="module" src="/shared/flags.js">');
    const proof = proveFiles(repo, overlay(repo, r.edits), ['shared/flags.js']);
    expect(proof.lines[0]).toBe('PROVED shared/flags.js: exports 1 (Flags); bridge 1; imports 0');
    expect(proof.ok).toBe(true);
  });

  it('takes an arrow closure and one called inside its parentheses too', () => {
    for (const [open, close] of [
      ['(() => {', '})();'],
      ['(function () {', '}());'],
    ]) {
      const text = FLAGS.replace('(function () {', open).replace('})();', close);
      const rr = convert(flagsRepo(text), ['shared/flags.js']);
      expect(rr.ok).toBe(true);
      expect(proveFiles(flagsRepo(text), overlay(flagsRepo(text), rr.edits), ['shared/flags.js']).ok).toBe(true);
    }
  });
});

/* Until rule OFFERS_NOTHING these were refused, GLOBAL_SET_IN_FUNCTION. Rule 1 still declines each, saying why, so no
   `export const` is written; OFFERS_NOTHING makes the file a module that still sets window.Flags from inside, and proves. */
describe('rule 1 still declines what it cannot prove safe, saying why', () => {
  const refused = text => {
    const repo = flagsRepo(text);
    const r = convert(repo, ['shared/flags.js']);
    expect(r.ok).toBe(true);
    expect(r.plans[0].closures).toEqual([]);
    const made = r.edits.get('shared/flags.js');
    expect(made).not.toMatch(/export const/);
    expect(made).toMatch(/\nexport \{\};\n$/);
    expect(proveFiles(repo, overlay(repo, r.edits), ['shared/flags.js']).ok).toBe(true);
    return r.plans[0].notes.join('\n');
  };

  it('a closure that can return before it sets the global', () =>
    expect(refused(FLAGS.replace('  function on', '  if (!window.document) return;\n  function on'))).toContain(
      'window.Flags: its closure can return early, before it sets window.Flags',
    ));
  it('a file that reads the name bare, which in a module is the const, unset until the closure returns', () =>
    expect(refused(FLAGS.replace('return name === "a";', 'return name === "a" && !!Flags;'))).toContain(
      'it reads Flags as a bare name',
    ));
  it('a global set twice', () =>
    expect(refused(FLAGS.replace('  function on', '  window.Flags = null;\n  function on'))).toContain(
      'it sets window.Flags more than once',
    ));
  it('a closure that takes parameters', () =>
    expect(refused(FLAGS.replace('(function () {', '(function (w) {').replace('})();', '})(window);'))).toContain(
      'its closure takes parameters',
    ));
  it('a global set inside the closure but not last', () =>
    expect(
      refused(
        FLAGS.replace(
          '  /** @type {any} */ (window).Flags = { on: on };\n',
          '  window.Flags = { on: on };\n  on("b");\n',
        ),
      ),
    ).toContain('window.Flags: set inside a function, not as the last statement of a closure the file runs once'));
});

describe('the proof catches a rule 1 rewrite that goes wrong', () => {
  const repo = flagsRepo();
  const made = convert(repo, ['shared/flags.js']).edits;
  const prove = (f, base = repo) => {
    const edits = new Map(made);
    edits.set('shared/flags.js', f(made.get('shared/flags.js')));
    const r = proveFiles(base, overlay(base, edits), ['shared/flags.js']);
    return r.ok ? 'PROVED' : r.lines.find(l => l.startsWith('NOT PROVED'));
  };

  it('passes as made', () => expect(prove(t => t)).toBe('PROVED'));
  it('a closure returning something else', () =>
    expect(prove(t => t.replace('return { on: on };', 'return { on: on, off: on };'))).toMatch(
      /changes the closure at line 3 other than rule 1 \(rules.mjs, CLOSURE_RETURNS\) allows/,
    ));
  it('an early return slipped into the closure', () =>
    expect(prove(t => t.replace('  function on', '  if (!window.document) return {};\n  function on'))).toMatch(
      /changes the closure at line 3/,
    ));
  it('the global still set on window inside the closure as well as returned', () =>
    expect(
      prove(t => t.replace('  return { on: on };', '  window.Flags = { on: on };\n  return window.Flags;')),
    ).toMatch(/changes the closure at line 3/));
  it('a file the rule refuses, rewritten by hand the same way', () => {
    const early = FLAGS.replace('  function on', '  if (!window.document) return;\n  function on');
    const base = flagsRepo(early);
    const edits = new Map(made);
    edits.set(
      'shared/flags.js',
      made.get('shared/flags.js').replace('  function on', '  if (!window.document) return;\n  function on'),
    );
    const r = proveFiles(base, overlay(base, edits), ['shared/flags.js']);
    expect(r.ok).toBe(false);
    expect(r.lines[0]).toMatch(/NOT PROVED shared\/flags.js: line 3 changes the closure at line 3/);
  });
});

/* A file whose global another declaration file declares (shared/quiz-picture-shrink.ts's, in
   types/globals/shared/data-quiz-pictures.d.ts), with the bridge line it had already. */
const SHRINK_DTS =
  '// What shared/other.js sets.\ninterface Window {\n  Other: number;\n  // The shrinker.\n  Shrink?: any;\n}\n';
const shrinkRepo = (dts = SHRINK_DTS) =>
  memRepo({
    'teacher-mobile/index.html': page(['shared/a.js', 'teacher-mobile/page.js']),
    'shared/a.js': 'const Shrink = 1;\n/** @type {any} */ (window).Shrink = Shrink;\n',
    'teacher-mobile/page.js': 'window.Page = () => Shrink;\n',
    'types/globals/shared/other.d.ts': dts,
  });

describe('rule 2, DECLARATION_MOVES: a global another declaration file declares', () => {
  const repo = shrinkRepo();
  const r = convert(repo, ['shared/a.js']);

  it("takes the name out of the other file, comment and all, keeps the rest, and points the file's own at the module", () => {
    expect(r.ok).toBe(true);
    expect(r.plans[0].bridge).toEqual([]);
    expect(r.plans[0].declared).toEqual(['Shrink']);
    expect(r.edits.get('types/globals/shared/other.d.ts')).toBe(
      '// What shared/other.js sets.\ninterface Window {\n  Other: number;\n}\n',
    );
    expect(r.edits.get('types/globals/shared/a.d.ts')).toContain(
      "declare var Shrink: typeof import('../../../shared/a.js').Shrink;",
    );
    expect(proveFiles(repo, overlay(repo, r.edits), ['shared/a.js']).ok).toBe(true);
  });

  it('still refuses a name it cannot take out, inside declare global', () => {
    const rr = convert(shrinkRepo('export {};\ndeclare global {\n  interface Window {\n    Shrink?: any;\n  }\n}\n'), [
      'shared/a.js',
    ]);
    expect(rr.plans[0].refusals).toEqual([
      {
        code: 'DECLARED_ELSEWHERE',
        text: 'Shrink is declared in types/globals/shared/other.d.ts in a way rule 2 cannot take out (not in types/globals/shared/a.d.ts)',
      },
    ]);
  });

  it('the proof fails when the other file still declares the name', () => {
    const edits = new Map(r.edits);
    edits.set('types/globals/shared/other.d.ts', SHRINK_DTS);
    expect(proveFiles(repo, overlay(repo, edits), ['shared/a.js']).lines[0]).toBe(
      'NOT PROVED shared/a.js: types/globals/shared/other.d.ts still declares Shrink, which the module types now',
    );
  });

  it('takes several names out of one file when a batch converts the files that set them', () => {
    const many = memRepo({
      'teacher-mobile/index.html': page(['shared/a.js', 'shared/b.js', 'teacher-mobile/page.js']),
      'shared/a.js': '(function () {\n  window.A = 1;\n})();\n',
      'shared/b.js': '(function () {\n  window.B = 2;\n})();\n',
      'teacher-mobile/page.js': 'window.Page = () => A + B;\n',
      'types/engine.d.ts': 'interface Window {\n  A: number;\n  B: number;\n  C: number;\n}\n',
    });
    const rr = convert(many, ['shared/a.js', 'shared/b.js']);
    expect(rr.edits.get('types/engine.d.ts')).toBe('interface Window {\n  C: number;\n}\n');
    expect(proveFiles(many, overlay(many, rr.edits), ['shared/a.js', 'shared/b.js']).ok).toBe(true);
  });
});

/* The phone's shape: add-work.js reads MGrade, which tab-grade.js sets, further down the page. Both convert. */
const lateRepo = (more = {}) =>
  memRepo({
    'teacher-mobile/index.html': page(['teacher-mobile/add.js', 'teacher-mobile/tab.js', 'teacher-mobile/shell.ts']),
    'teacher-mobile/add.js':
      '(function () {\n  function open() {\n    return MGrade.go();\n  }\n  window.MAdd = { open: open };\n})();\n',
    'teacher-mobile/tab.js': '(function () {\n  window.MGrade = { go: () => 1 };\n})();\n',
    'teacher-mobile/shell.ts': 'MAdd.open();\nMGrade.go();\n',
    ...more,
  });
const LATE = ['teacher-mobile/add.js', 'teacher-mobile/tab.js'];

/* teacher-mobile/assign-grader-queue.ts's shape: it uses AssignAudio only when window.AssignAudio is there. An import made the
   whole file fail when teacher-mobile/assign-audio.ts could not load (#2648), so the Assignments page never drew. */
describe('a name the file checks for (window.X, typeof X) stays a global, never an import', () => {
  const optionalRepo = (body = 'window.AssignAudio ? AssignAudio.gradeHtml(b) : b') =>
    memRepo({
      'teacher-mobile/index.html': page(['teacher-mobile/audio.js', 'teacher-mobile/queue.js']),
      'teacher-mobile/audio.js':
        'export const AssignAudio = { gradeHtml: b => b };\nwindow.AssignAudio = AssignAudio;\n',
      'teacher-mobile/queue.js': `(function () {\n  function grade(b) {\n    return ${body};\n  }\n  window.Queue = { grade: grade };\n})();\n`,
    });

  it('reads it as a global, with no import that a failed load would stop the file with', () => {
    for (const body of [
      'window.AssignAudio ? AssignAudio.gradeHtml(b) : b',
      "typeof AssignAudio !== 'undefined' ? AssignAudio.gradeHtml(b) : b",
    ]) {
      const repo = optionalRepo(body);
      const r = convert(repo, ['teacher-mobile/queue.js']);
      expect(r.ok, body).toBe(true);
      expect(r.edits.get('teacher-mobile/queue.js')).not.toMatch(/^import /m);
      expect(r.plans[0].late).toEqual([{ name: 'AssignAudio', mod: 'teacher-mobile/audio.js', optional: true }]);
      expect(proveFiles(repo, overlay(repo, r.edits), ['teacher-mobile/queue.js']).ok).toBe(true);
    }
  });

  it('imports it as before when the file uses it without checking', () => {
    const repo = optionalRepo('AssignAudio.gradeHtml(b)');
    expect(convert(repo, ['teacher-mobile/queue.js']).edits.get('teacher-mobile/queue.js')).toMatch(
      /^import \{ AssignAudio \} from '\.\/audio\.js';/,
    );
  });
});

describe('rule 3, LATE_READS_STAY_GLOBAL: a global from a module the page loads after the file', () => {
  const repo = lateRepo();
  const r = convert(repo, LATE);

  it('converts both and leaves the read a global, with no import to run the later module first', () => {
    expect(r.ok).toBe(true);
    expect(r.plans[0].late).toEqual([{ name: 'MGrade', mod: 'teacher-mobile/tab.js' }]);
    expect(r.edits.get('teacher-mobile/add.js')).toBe(
      'export const MAdd = (function () {\n  function open() {\n    return MGrade.go();\n  }\n  return { open: open };\n})();\n' +
        '\nwindow.MAdd = MAdd; // bridge until the classic files that read it import it\n',
    );
    expect(r.edits.get('teacher-mobile/tab.js')).toContain('window.MGrade = MGrade;');
    expect(proveFiles(repo, overlay(repo, r.edits), LATE).ok).toBe(true);
  });

  it('imports as before from a module the page loads first', () => {
    const early = lateRepo({
      'teacher-mobile/index.html': page(['teacher-mobile/tab.js', 'teacher-mobile/add.js', 'teacher-mobile/shell.ts']),
    });
    const rr = convert(early, LATE);
    expect(rr.plans[0].late).toEqual([]);
    expect(rr.edits.get('teacher-mobile/add.js')).toMatch(/^import \{ MGrade \} from '\.\/tab\.js';/);
    expect(proveFiles(early, overlay(early, rr.edits), LATE).ok).toBe(true);
  });

  it('still refuses a file that sets a name a later module owns', () => {
    const sets = lateRepo({
      'teacher-mobile/index.html':
        '<script defer src="/teacher-mobile/add.js"></script>\n<script type="module" src="/teacher-mobile/tab.js"></script>\n',
      'teacher-mobile/add.js':
        '(function () {\n  function open() {\n    MGrade = MGrade || null;\n  }\n  window.MAdd = { open: open };\n})();\n',
      'teacher-mobile/tab.js': 'export const MGrade = { go: () => 1 };\nwindow.MGrade = MGrade;\n',
    });
    expect(convert(sets, ['teacher-mobile/add.js']).plans[0].refusals.map(x => x.code)).toEqual(['SETS_IMPORT']);
  });
});

describe('the proof catches a rule 3 rewrite that goes wrong', () => {
  const repo = lateRepo();
  const made = convert(repo, LATE).edits;
  const prove = change => {
    const edits = new Map(made);
    for (const [rel, f] of Object.entries(change)) edits.set(rel, f(edits.get(rel)));
    const r = proveFiles(repo, overlay(repo, edits), LATE);
    return r.ok ? 'PROVED' : r.lines.find(l => l.startsWith('NOT PROVED'));
  };

  it('passes as made', () => expect(prove({})).toBe('PROVED'));
  it('an import from the module the page loads later', () =>
    expect(prove({ 'teacher-mobile/add.js': t => "import { MGrade } from './tab.js';\n\n" + t })).toBe(
      'NOT PROVED teacher-mobile/add.js: imports from teacher-mobile/tab.js, which teacher-mobile/index.html loads ' +
        'after it: an import runs it first; read its names as globals (rule 3, LATE_READS_STAY_GLOBAL)',
    ));
  it('the later module with no bridge for the name read as a global', () =>
    expect(
      prove({
        'teacher-mobile/tab.js': t => t.replace(/\nwindow\.MGrade = MGrade;.*\n/, '\n'),
      }),
    ).toBe(
      'NOT PROVED teacher-mobile/add.js: reads MGrade as a global, which teacher-mobile/tab.js exports but does not put on its bridge',
    ));
});

/* The desktop's shape: teacher-mobile/qr-slips.ts declares its global and puts it on window behind a guard. */
const SLIPS =
  '// @ts-check\nvar Slips = (function () {\n  return { print: () => 1 };\n})();\n\n' +
  "if (typeof window !== 'undefined') window.Slips = Slips;\n";
const slipsRepo = (slips = SLIPS) =>
  memRepo({
    'teacher-mobile/index.html': page(['teacher-mobile/slips.js', 'teacher-mobile/page.js']),
    'teacher-mobile/slips.js': slips,
    'teacher-mobile/page.js': 'window.Page = () => Slips.print();\n',
    'types/globals/teacher-mobile/slips.d.ts': 'declare var Slips: any;\n',
  });

describe('rule 4, GUARDED_BRIDGE: a top-level name put on window behind typeof window', () => {
  const repo = slipsRepo();
  const r = convert(repo, ['teacher-mobile/slips.js']);

  it('exports the declaration and keeps the guarded line as the bridge, with no bridge line of its own', () => {
    expect(r.ok).toBe(true);
    expect(r.plans[0].bridge).toEqual([]);
    expect(r.plans[0].declared).toEqual(['Slips']);
    expect(r.edits.get('teacher-mobile/slips.js')).toBe(SLIPS.replace('var Slips', 'export var Slips'));
    expect(r.edits.get('types/globals/teacher-mobile/slips.d.ts')).toContain(
      "declare var Slips: typeof import('../../../teacher-mobile/slips.js').Slips;",
    );
    expect(proveFiles(repo, overlay(repo, r.edits), ['teacher-mobile/slips.js']).lines[0]).toBe(
      'PROVED teacher-mobile/slips.js: exports 1 (Slips); bridge 1; imports 0',
    );
  });

  it('takes a cast on window, the guard either way round, and a block of guarded lines', () => {
    for (const text of [
      SLIPS.replace('window.Slips = Slips', '/** @type {any} */ (window).Slips = Slips'),
      SLIPS.replace("typeof window !== 'undefined'", "'undefined' != typeof window"),
      SLIPS.replace('var Slips', 'function more() {}\nvar Slips').replace(
        'window.Slips = Slips;',
        '{\n  window.Slips = Slips;\n  window.more = more;\n}',
      ),
    ]) {
      const rr = convert(slipsRepo(text), ['teacher-mobile/slips.js']);
      expect(rr.ok, text).toBe(true);
      expect(proveFiles(slipsRepo(text), overlay(slipsRepo(text), rr.edits), ['teacher-mobile/slips.js']).ok).toBe(
        true,
      );
    }
  });

  it('a module importing the name reads it from the guarded bridge', () => {
    const both = memRepo({
      ...Object.fromEntries(['teacher-mobile/slips.js', 'teacher-mobile/page.js'].map(f => [f, slipsRepo().read(f)])),
      'teacher-mobile/index.html': page(['teacher-mobile/slips.js', 'teacher-mobile/page.js']),
      'teacher-mobile/page.js': 'const Page = () => Slips.print();\n',
    });
    const rr = convert(both, ['teacher-mobile/slips.js', 'teacher-mobile/page.js']);
    expect(rr.edits.get('teacher-mobile/page.js')).toMatch(/^import \{ Slips \} from '\.\/slips\.js';/);
    expect(proveFiles(both, overlay(both, rr.edits), ['teacher-mobile/slips.js', 'teacher-mobile/page.js']).ok).toBe(
      true,
    );
  });

  it('still refuses a guard of another shape, an else, or a name set on window twice', () => {
    for (const text of [
      SLIPS.replace("typeof window !== 'undefined'", 'window'),
      SLIPS.replace("typeof window !== 'undefined'", "typeof window === 'object'"),
      SLIPS.replace('window.Slips = Slips;', 'window.Slips = Slips;\nelse globalThis.Slips = Slips;'),
      SLIPS.replace('window.Slips = Slips;', '{\n  window.Slips = Slips;\n  Slips.print();\n}'),
      SLIPS + 'window.Slips = Slips;\n',
    ]) {
      const rr = convert(slipsRepo(text), ['teacher-mobile/slips.js']);
      expect(rr.ok, text).toBe(false);
      expect(codes(rr), text).toContain('WINDOW_SET_SHAPE');
    }
  });

  it('the proof fails when the guarded line is changed or dropped', () => {
    const prove = f => {
      const edits = new Map(r.edits);
      edits.set('teacher-mobile/slips.js', f(r.edits.get('teacher-mobile/slips.js')));
      const p = proveFiles(repo, overlay(repo, edits), ['teacher-mobile/slips.js']);
      return p.ok ? 'PROVED' : p.lines.find(l => l.startsWith('NOT PROVED'));
    };
    expect(prove(t => t)).toBe('PROVED');
    expect(prove(t => t.replace("typeof window !== 'undefined'", 'window.document'))).toMatch(
      /NOT PROVED teacher-mobile\/slips.js: line 6 is neither the old statement at line 6 nor an import or bridge/,
    );
    expect(prove(t => t.replace("if (typeof window !== 'undefined') window.Slips = Slips;\n", ''))).toMatch(
      /NOT PROVED teacher-mobile\/slips.js: the old statement at line 6 is gone/,
    );
  });
});

/* The student page's shape: a file that hands its screens to another (s/app.ts and StudentPage.addScreens), and the
   phone's: a closure that sets its global through a name for window (teacher-mobile/revision-sheet.ts). */
const SCREENS = "(function () {\n  'use strict';\n  StudentPage.addScreens({ home: function () {} });\n})();\n";
const ALIAS =
  "(function () {\n  'use strict';\n  /** @type {any} */\n  var w = window;\n  w.MSheet = { html: function () {} };\n})();\n";
const nothingRepo = (more = {}) =>
  memRepo({
    's/index.html': page(['s/student.ts', 's/app.ts', 's/sheet.js', 's/later.js']),
    's/student.ts': 'window.StudentPage = { addScreens: function () {} };\n',
    's/app.ts': SCREENS,
    's/sheet.js': ALIAS,
    's/later.js': 'window.Later = function () { return MSheet; };\n',
    'types/globals/s/sheet.d.ts': '// What s/sheet.js sets.\ninterface Window {\n  MSheet: any;\n}\n',
    ...more,
  });
const NOTHING = ['s/app.ts', 's/sheet.js'];

describe('rule OFFERS_NOTHING: a file that only runs, and exports nothing', () => {
  const repo = nothingRepo();
  const r = convert(repo, NOTHING);

  it('becomes a module by one line at its end, every statement as it was, its declaration file untouched', () => {
    expect(r.ok).toBe(true);
    expect(r.edits.get('s/app.ts')).toBe(
      SCREENS +
        '\n// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).\nexport {};\n',
    );
    expect(r.edits.get('s/sheet.js')).toMatch(
      /^\(function \(\) \{[\s\S]*w\.MSheet = [\s\S]*\}\)\(\);\n\n\/\/ .*\nexport \{\};\n$/,
    );
    expect(r.edits.has('types/globals/s/sheet.d.ts')).toBe(false);
    expect(r.edits.get('s/index.html')).toContain('<script type="module" src="/s/app.ts">');
    expect(proveFiles(repo, overlay(repo, r.edits), NOTHING).ok).toBe(true);
  });

  it('still refuses what a module would change: `this` at the top level', () => {
    const rr = convert(nothingRepo({ 's/app.ts': SCREENS.replace('})();', '}).call(this);') }), ['s/app.ts']);
    expect(rr.plans[0].refusals.map(x => x.code)).toEqual(['NOT_STRICT']);
  });
});

describe('the proof catches an OFFERS_NOTHING rewrite that goes wrong', () => {
  const repo = nothingRepo();
  const made = convert(repo, NOTHING).edits;
  const prove = (change, rels = NOTHING, base = repo, edits = new Map(made)) => {
    for (const [rel, f] of Object.entries(change)) edits.set(rel, f(edits.get(rel) ?? base.read(rel)));
    const r = proveFiles(base, overlay(base, edits), rels);
    return r.ok ? 'PROVED' : r.lines.find(l => l.startsWith('NOT PROVED'));
  };

  it('passes as made', () => expect(prove({})).toBe('PROVED'));
  it('the global it set from inside no longer set', () =>
    expect(prove({ 's/sheet.js': t => t.replace('  w.MSheet = { html: function () {} };\n', '') })).toBe(
      'NOT PROVED s/sheet.js: line 1 changes the closure at line 1 other than rule 1 (rules.mjs, CLOSURE_RETURNS) allows: only its last statement, window.X = e, may become return e, and only when it never returns early, sets window.X nowhere else and never reads X bare',
    ));
  it('an export list that names something', () =>
    expect(prove({ 's/app.ts': t => t.replace('export {};', "export { StudentPage } from './student.js';") })).toMatch(
      /^NOT PROVED s\/app.ts: line \d+: an export list; only declarations are exported/,
    ));
  it('`export {};` in a file that exports something else', () => {
    const flags = flagsRepo();
    const done = convert(flags, ['shared/flags.js']).edits;
    expect(prove({ 'shared/flags.js': t => t + '\nexport {};\n' }, ['shared/flags.js'], flags, new Map(done))).toBe(
      'NOT PROVED shared/flags.js: has `export {};` beside other exports; rule OFFERS_NOTHING allows it only in a file that exports nothing',
    );
  });
});

describe('refusal codes', () => {
  it('every code the converter refuses with is listed in CODES', () => {
    const src = ['convert.mjs', 'survey.mjs']
      .map(f => fs.readFileSync(resolve(import.meta.dirname, '../scripts/modules', f), 'utf8'))
      .join('\n');
    const used = new Set([...src.matchAll(/\b(?:refuse\(|code: )'([A-Z_]+)'/g)].map(m => m[1]));
    expect(used.size).toBeGreaterThan(10);
    for (const c of used) expect(CODES, c).toHaveProperty(c);
  });

  it('a function declared in a block of sloppy code: a module scopes it to the block', () => {
    const repo = memRepo({
      'teacher-mobile/index.html': page(['shared/a.js']),
      'shared/a.js': 'function A(x) {\n  if (x) {\n    function b() {}\n  }\n  return b;\n}\n',
    });
    expect(convert(repo, ['shared/a.js']).plans[0].refusals).toEqual([
      {
        code: 'NOT_STRICT',
        text: 'declares function b in a block in code that is not strict; a module scopes it to the block',
      },
    ]);
  });

  it('declaredNames reads declare lines and Window members, inside declare global too', () => {
    expect([
      ...declaredNames(
        'declare var A: any; // a\ndeclare function B(): void;\ninterface Window {\n  C?: number;\n  readonly D: string;\n  e(x: number): void;\n}\n' +
          'interface Other {\n  F: number;\n}\nexport {};\ndeclare global {\n  interface Window {\n    G: any;\n  }\n  var H: number;\n}\n',
      ),
    ]).toEqual(['A', 'B', 'C', 'D', 'e', 'G']);
  });
});

describe('--survey, the ledger', () => {
  const fixture = diskRepo(resolve(import.meta.dirname, 'fixtures/convert'));
  const files = survey(fixture, ['shared', 'teacher-mobile']);

  it('gives each classic file its codes and the first refusal in words', () => {
    expect(files).toEqual({
      'shared/bump.js': { codes: ['READY'] },
      'shared/clock.js': { codes: ['READY'] },
      'shared/counter.js': { codes: ['READY'] },
      'shared/leaf.js': { codes: ['READY'] },
      'shared/sentry-init.js': {
        codes: ['TAG_NOT_DEFER'],
        detail: 'teacher-mobile/index.html loads it with src, not plain defer',
      },
      'shared/widget.js': { codes: ['READY'] },
      'teacher-mobile/page.js': { codes: ['READY'] },
    });
  });

  it('leaves a later slice of the plan classic, as LATER_SLICE, and READY files proved', () => {
    const repo = memRepo({
      'teacher-mobile/index.html': page(['shared/data-x.js', 'shared/a.js']),
      'shared/data-x.js': 'function dataX() {}\n',
      'shared/a.js': 'const A = 1;\n/** @type {any} */ (window).A = A;\n',
    });
    expect(survey(repo, ['shared'])).toEqual({
      'shared/a.js': { codes: ['READY'] },
      'shared/data-x.js': { codes: ['LATER_SLICE'], detail: 'slice 6 of the plan, the data layer' },
    });
  });

  it("reads the files a proof did not prove from the proof's lines, as NOT_PROVED", () =>
    expect([
      ...notProved([
        'PROVED shared/a.js: exports 1 (A); bridge 1; imports 0',
        'NOT PROVED shared/b.js: no longer offers B',
        'NOT PROVED: teacher-mobile/index.html has another number of script tags',
      ]),
    ]).toEqual([['shared/b.js', 'no longer offers B']]));

  it('counts the files each code blocks, and those it alone blocks', () => {
    expect(
      countCodes({
        a: { codes: ['ON_DEMAND', 'NO_TAG'] },
        b: { codes: ['ON_DEMAND'] },
        c: { codes: ['READY'] },
      }),
    ).toEqual({ ON_DEMAND: { files: 2, alone: 1 }, NO_TAG: { files: 1, alone: 0 }, READY: { files: 1, alone: 1 } });
  });

  it("replaces only the surveyed folders' entries and recounts the whole ledger", () => {
    const old = { dirs: ['s'], files: { 's/a.js': { codes: ['NO_TAG'] }, 'shared/b.js': { codes: ['ON_DEMAND'] } } };
    const next = JSON.parse(ledgerText(old, ['shared'], { 'shared/c.js': { codes: ['READY'] } }));
    expect(next.dirs).toEqual(['s', 'shared']);
    expect(next.files).toEqual({ 's/a.js': { codes: ['NO_TAG'] }, 'shared/c.js': { codes: ['READY'] } });
    expect(next.counts).toEqual({ NO_TAG: { files: 1, alone: 1 }, READY: { files: 1, alone: 1 } });
    expect(next.byDir).toEqual({ s: { NO_TAG: { files: 1, alone: 1 } }, shared: { READY: { files: 1, alone: 1 } } });
  });

  it("keeps shared/'s entries when teacher-mobile/ is surveyed, and leaves the phone's entry to slice 10", () => {
    const old = { dirs: ['shared'], files: { 'shared/b.js': { codes: ['ON_DEMAND'] } } };
    const next = JSON.parse(ledgerText(old, ['teacher-mobile'], { 'teacher-mobile/a.js': { codes: ['READY'] } }));
    expect(next.dirs).toEqual(['shared', 'teacher-mobile']);
    expect(Object.keys(next.files)).toEqual(['shared/b.js', 'teacher-mobile/a.js']);
    expect(next.byDir['teacher-mobile']).toEqual({ READY: { files: 1, alone: 1 } });
    const repo = memRepo({
      'teacher-mobile/index.html': page(['teacher-mobile/shell.ts']),
      'teacher-mobile/shell.ts': '(function () {\n  boot();\n})();\n',
    });
    expect(survey(repo, ['teacher-mobile'])['teacher-mobile/shell.ts']).toEqual({
      codes: ['LATER_SLICE'],
      detail: "slice 10 of the plan, the entry points: it boots the phone's page",
    });
  });
});
