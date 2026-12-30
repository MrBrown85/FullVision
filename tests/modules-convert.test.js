/**
 * The module converter (scripts/modules/convert.mjs, docs/plans/es-modules-plan.md, slice 3), on the small
 * repository in tests/fixtures/convert/: a plain file of top-level functions, a one-closure file, a file a test
 * runs as text, and names set again from another file. A converter that writes a wrong module silently is worse than
 * none, so each refusal and each failing proof is held here too.
 */
import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { convert } from '../scripts/modules/convert.mjs';
import { proveFiles } from '../scripts/modules/prove.mjs';
import { declarationText } from '../scripts/modules/declarations.mjs';
import { diskRepo, overlay } from '../scripts/modules/repo.mjs';

const fixture = diskRepo(resolve(import.meta.dirname, 'fixtures/convert'));
const memRepo = files => ({ list: () => Object.keys(files), read: rel => files[rel] ?? null });
const page = srcs =>
  '<!doctype html>\n<html><body>\n' +
  srcs.map(s => `<script defer src="/${s}"></script>\n`).join('') +
  '</body></html>\n';

describe('a plain file of top-level names (shared/leaf.js)', () => {
  const r = convert(fixture, ['shared/leaf.js']);
  const text = r.edits.get('shared/leaf.js');

  it('exports each top-level name and bridges them in one line, the body untouched', () => {
    expect(r.ok).toBe(true);
    expect(text).toContain('export function twice(n) {\n  return n * 2;\n}');
    expect(text).toContain('export const LIMIT = 10;');
    expect(text).toContain('Object.assign(window, { twice, LIMIT });');
  });

  it('swaps its tag in place and loads it with loadModule() in tests/setup.js', () => {
    const html = r.edits.get('teacher-mobile/index.html');
    expect(html).toContain(
      '<script type="module" src="/shared/leaf.js"></script>\n    <script defer src="/shared/widget.js">',
    );
    expect(r.edits.get('tests/setup.js')).toContain(
      "await loadModule('shared/html.js');\nawait loadModule('shared/leaf.js');\nload('shared/widget.js');",
    );
  });

  it('writes its declaration file pointing at the module', () => {
    expect(r.edits.get('types/globals/shared/leaf.d.ts')).toContain(
      "declare var twice: typeof import('../../../shared/leaf.js').twice;\ndeclare var LIMIT: typeof import('../../../shared/leaf.js').LIMIT;",
    );
  });

  it('names the test that runs its text without appSource(), and the tag regex that would miss it', () => {
    expect(r.readers).toEqual([
      'tests/reads-leaf.js:5 reads shared/leaf.js as text, not through appSource()',
      'scripts/tags.mjs:2 /<script (?:defer )?src="([^"]+)"/ matches <script defer src="/shared/leaf.js"></script> but not its module tag',
    ]);
  });

  it('proves its own result', () => {
    const proof = proveFiles(fixture, overlay(fixture, r.edits), ['shared/leaf.js']);
    expect(proof.lines.join('\n')).toContain('PROVED shared/leaf.js: exports 2 (LIMIT, twice); bridge 2; imports 0');
    expect(proof.ok).toBe(true);
  });
});

describe('a one-closure file (shared/widget.js)', () => {
  it('becomes export const with the bridge line, imports esc from the module and reads twice as a global', () => {
    const r = convert(fixture, ['shared/widget.js']);
    const text = r.edits.get('shared/widget.js');
    expect(text).toContain("import { esc } from './html.js';\n\nexport const Widget = (function () {");
    expect(text).not.toContain('twice }');
    expect(text).toContain('window.Widget = Widget; // bridge until the classic files that read it import it');
    expect(r.edits.get('types/globals/shared/widget.d.ts')).toBe(
      "// What shared/widget.js sets for other files to use through its bridge, as the type check sees it: the module's own\n" +
        '// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.\n' +
        "declare var Widget: typeof import('../../../shared/widget.js').Widget;\n",
    );
    expect(proveFiles(fixture, overlay(fixture, r.edits), ['shared/widget.js']).ok).toBe(true);
  });

  it('imports from a file converted in the same run', () => {
    const r = convert(fixture, ['shared/leaf.js', 'shared/widget.js']);
    expect(r.edits.get('shared/widget.js')).toContain(
      "import { esc } from './html.js';\nimport { twice } from './leaf.js';",
    );
    expect(proveFiles(fixture, overlay(fixture, r.edits), ['shared/leaf.js', 'shared/widget.js']).ok).toBe(true);
  });
});

describe('what it refuses, writing nothing', () => {
  /* A name set from two places is shared through a getter and setter now (SHARED_VARIABLES,
     tests/modules-shared-variables.test.js); one that is not a top-level var or let is still refused, writing
     nothing. */
  it('a name another file sets again that SHARED_VARIABLES cannot share: it needs a setter', () => {
    const repo = overlay(
      fixture,
      new Map([['shared/bump.js', fixture.read('shared/bump.js').replace('COUNT = COUNT + 1;', 'reset = null;')]]),
    );
    const leafed = overlay(
      repo,
      new Map([['shared/counter.js', fixture.read('shared/counter.js') + 'function reset() {}\n']]),
    );
    const r = convert(leafed, ['shared/leaf.js', 'shared/counter.js']);
    expect(r.ok).toBe(false);
    expect(r.edits.size).toBe(0);
    expect(r.plans[1].blockers).toEqual([
      'reset is set again by shared/bump.js: it needs a setter, and SHARED_VARIABLES cannot give one (reset is not a top-level var or let, which a getter and setter read)',
    ]);
  });

  it('a name another file sets again, or the file sets again while another reads it: a getter and setter', () => {
    expect(convert(fixture, ['shared/counter.js']).plans[0].shared).toEqual(['COUNT']);
    expect(convert(fixture, ['shared/clock.js']).plans[0].shared).toEqual(['now']);
  });

  it('a tag without defer, and a module', () => {
    const r = convert(fixture, ['shared/sentry-init.js', 'shared/html.js']);
    expect(r.plans[0].blockers).toEqual(['teacher-mobile/index.html loads it with src, not plain defer']);
    expect(r.plans[1].blockers).toEqual(['is a module already']);
  });

  it('this at the top level, and this or arguments in code that was not strict', () => {
    const repo = memRepo({
      'teacher-mobile/index.html': page(['shared/a.js', 'shared/b.js']),
      'shared/a.js': 'var A = this;\n',
      'shared/b.js':
        'function B() {\n  return arguments.length;\n}\nfunction C() {\n  "use strict";\n  return this;\n}\n' +
        'class D {\n  e() {\n    return this;\n  }\n}\n',
    });
    const r = convert(repo, ['shared/a.js', 'shared/b.js']);
    expect(r.plans[0].blockers).toEqual(['uses this at the top level, which a module leaves undefined']);
    expect(r.plans[1].blockers).toEqual(['uses arguments in code that is not strict; a module is']);
  });

  it('puts the imports above the doc comment of the first statement, not after a later one', () => {
    const repo = memRepo({
      'teacher-mobile/index.html':
        '<script type="module" src="/shared/m.js"></script>\n<script defer src="/shared/a.js"></script>\n',
      'shared/m.js': 'export function m() {}\nObject.assign(window, { m });\n',
      'shared/a.js': '// @ts-check\n/* The file. */\n\nconst A = 1;\n\n/** Doc. */\nfunction B() {\n  return m();\n}\n',
    });
    expect(convert(repo, ['shared/a.js']).edits.get('shared/a.js')).toBe(
      "// @ts-check\n/* The file. */\n\nimport { m } from './m.js';\n\nexport const A = 1;\n\n/** Doc. */\nexport function B() {\n  return m();\n}\n\n" +
        '// The bridge: the classic files read these as globals until each imports them.\nObject.assign(window, { A, B });\n',
    );
  });

  it('a file another app file names, which may load it on demand', () => {
    const repo = memRepo({
      'teacher-mobile/index.html': page(['shared/a.js', 'teacher-mobile/loader.js']),
      'shared/a.js': 'function A() {}\n',
      'teacher-mobile/loader.js': "window.Loader = { src: '/shared/a.js' };\n",
    });
    expect(convert(repo, ['shared/a.js']).plans[0].blockers).toEqual([
      'teacher-mobile/loader.js names it (it may load it on demand, which needs type=module there)',
    ]);
  });

  it('an import from a module a page loads after the file: none, the name stays a global (rule 3)', () => {
    /* Refused as LOAD_ORDER until rule 3 (rules.mjs); tests/modules-learn.test.js holds the rule's proof. */
    const repo = memRepo({
      'teacher-mobile/index.html':
        '<script defer src="/shared/a.js"></script>\n<script type="module" src="/shared/m.js"></script>\n',
      'shared/a.js': 'function A() {\n  return m();\n}\n',
      'shared/m.js': 'export function m() {}\nObject.assign(window, { m });\n',
    });
    const r = convert(repo, ['shared/a.js']);
    expect(r.plans[0].blockers).toEqual([]);
    expect(r.plans[0].late).toEqual([{ name: 'm', mod: 'shared/m.js' }]);
    expect(r.edits.get('shared/a.js')).not.toMatch(/^import /m);
  });
});

describe('the proof fails on anything the bridge does not allow', () => {
  const rels = ['shared/leaf.js'];
  const made = convert(fixture, rels).edits;
  const prove = change => {
    const edits = new Map(made);
    for (const [rel, f] of Object.entries(change)) edits.set(rel, f(edits.get(rel) ?? fixture.read(rel)));
    const r = proveFiles(fixture, overlay(fixture, edits), rels);
    return r.ok ? 'PROVED' : r.lines.find(l => l.startsWith('NOT PROVED'));
  };

  it('passes as made', () => expect(prove({})).toBe('PROVED'));
  it('a changed body', () =>
    expect(prove({ 'shared/leaf.js': t => t.replace('n * 2', 'n * 3') })).toBe(
      'NOT PROVED shared/leaf.js: line 3 is neither the old statement at line 3 nor an import or bridge',
    ));
  it('a name left off the bridge that another file reads', () =>
    expect(prove({ 'shared/leaf.js': t => t.replace('{ twice, LIMIT }', '{ LIMIT }') })).toMatch(
      /twice is read by shared\/widget.js, teacher-mobile\/page.js but is not on the bridge/,
    ));
  it('an export it never offered', () =>
    expect(prove({ 'shared/leaf.js': t => t + '\nexport const EXTRA = 1;\n' })).toMatch(
      /is neither the old statement/,
    ));
  it('a page tag changed beyond defer to module', () =>
    expect(
      prove({
        'teacher-mobile/index.html': t =>
          t.replace('<script defer src="/shared/widget.js">', '<script async src="/shared/widget.js">'),
      }),
    ).toBe('NOT PROVED: teacher-mobile/index.html: the tag for shared/widget.js changed other than defer to module'));
  it('tests/setup.js still running it as text', () =>
    expect(
      prove({ 'tests/setup.js': t => t.replace("await loadModule('shared/leaf.js')", "load('shared/leaf.js')") }),
    ).toMatch(/tests\/setup.js does not load it with loadModule\(\)/));
  it('a declaration file not pointed at the module', () =>
    expect(prove({ 'types/globals/shared/leaf.d.ts': () => 'declare var twice: any;\n' })).toMatch(
      /does not point twice at the module's type/,
    ));
});

describe('declarationText', () => {
  it("takes out a name's old declaration, however many lines, and keeps the rest", () => {
    const old =
      '// What shared/glide.js sets for other files to use, as the type check sees it.\n' +
      'interface GlideOptions {\n  ms: number;\n}\n' +
      'interface Window {\n  // The grader grows out of what was pressed.\n  Glide: {\n    run(el: Element | null): void;\n    MS: number;\n  };\n  Other: number;\n}\n' +
      'declare var GLIDE_MS: number; // shared/glide.js\n';
    expect(declarationText('shared/glide.js', old, ['Glide', 'GLIDE_MS'])).toBe(
      "// What shared/glide.js sets for other files to use through its bridge, as the type check sees it: the module's own\n" +
        '// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.\n' +
        "declare var Glide: typeof import('../../../shared/glide.js').Glide;\n" +
        "declare var GLIDE_MS: typeof import('../../../shared/glide.js').GLIDE_MS;\n\n" +
        'interface GlideOptions {\n  ms: number;\n}\ninterface Window {\n  Other: number;\n}\n',
    );
  });
});
