/**
 * scripts/modules/unbridge.mjs on a small made-up tree (docs/plans/es-modules-plan.md, slice 11).
 * --unread: a bridge comes off only for a name nothing reads as a global, by any of the ways a file can read one;
 * the proof refuses a hand change. --load-time: a read made as a file loads gets its import, or is refused.
 */
import { describe, expect, it } from 'vitest';
import { planLoadTime, planUnread, proveUnread } from '../scripts/modules/unbridge.mjs';
import { overlay, readAppFile, windowAliases } from '../scripts/modules/repo.mjs';
import { loadTimeUse } from '../scripts/modules/entry-checks.mjs';

const memRepo = files => ({ root: '/nowhere', list: () => Object.keys(files), read: rel => files[rel] ?? null });
const page = srcs =>
  '<!doctype html>\n<html><body>\n' +
  srcs.map(s => `<script type="module" src="/${s}"></script>\n`).join('') +
  '</body></html>\n';
const dts = (rel, names) =>
  `// What ${rel} sets for other files.\n` +
  names.map(n => `declare var ${n}: typeof import('../../../${rel}').${n};\n`).join('');
const fn = names => names.map(n => `export function ${n}() {}\n`).join('');
const BRIDGE = '// The bridge: the classic files read these as globals until each imports them.\n';

const A = ['aRead', 'aAlias', 'aTyped', 'aString', 'aDot', 'aTest', 'aPage', 'aImp', 'aUnread'];
const tree = () =>
  memRepo({
    'teacher-mobile/index.html': page([
      'shared/a.js',
      'shared/one.js',
      'shared/guard.js',
      'shared/kept.js',
      'teacher-mobile/x.js',
      'teacher-mobile/y.js',
    ]),
    'login.html': '<html><body><script>aPage();</script></body></html>\n',
    'shared/a.js':
      `// @ts-check\n${fn(A)}export function aOwn() {\n  return window.aOwn;\n}\n\n` +
      `${BRIDGE}Object.assign(window, { ${A.join(', ')}, aOwn });\n`,
    'shared/one.js':
      '// @ts-check\nexport const One = (function () {\n  return {};\n})();\n\n' +
      'window.One = One; // bridge until the classic files that read it import it\n',
    'shared/guard.js':
      '// @ts-check\nexport var G1 = 1;\nexport var G2 = 2;\n' +
      "if (typeof window !== 'undefined') {\n  window.G1 = G1;\n  window.G2 = G2;\n}\n",
    'shared/kept.js':
      '// @ts-check\nexport var Kept = 1;\n' +
      'Object.defineProperties(window, {\n  Kept: { get: () => Kept, set: value => (Kept = value) },\n});\n',
    'teacher-mobile/x.js':
      '// @ts-check\n(function (W) {\n  /** @param {ReturnType<typeof aTyped>} t @param {string} key */\n' +
      "  function go(t, key) {\n    aRead(t);\n    W.aAlias();\n    return [W[key], 'aString', 'aDot.go', typeof G1];\n" +
      '  }\n  go();\n})(window);\nexport {};\n',
    'teacher-mobile/y.js': "// @ts-check\nimport { aImp } from '../shared/a.js';\n\naImp();\n",
    'tests/a.test.js': "expect(ctx.aTest).toBe('x');\n",
    'types/globals/shared/a.d.ts': dts('shared/a.js', [...A, 'aOwn']),
    'types/globals/shared/one.d.ts': dts('shared/one.js', ['One']),
  });

describe('--unread: a bridge comes off only for a name nothing reads', () => {
  const repo = tree();
  const r = planUnread(repo);
  const why = name => r.held.find(h => h.name === name).why;

  it('takes off the unread names and holds every other, saying what reads it', () => {
    expect(Object.fromEntries(r.off)).toEqual({
      'shared/a.js': ['aUnread'],
      'shared/one.js': ['One'],
      'shared/guard.js': ['G2'],
    });
    expect(why('aRead')).toBe('read by teacher-mobile/x.js');
    expect(why('aAlias')).toBe('read by teacher-mobile/x.js'); // W.aAlias, W a closure's parameter handed window
    expect(why('aTyped')).toBe('read by teacher-mobile/x.js'); // typeof aTyped in a JSDoc type
    expect(why('G1')).toBe('read by teacher-mobile/x.js'); // typeof G1
    expect(why('aOwn')).toBe('read by shared/a.js'); // its own file reads window.aOwn
    expect(why('aString')).toBe('a string in teacher-mobile/x.js');
    expect(why('aDot')).toBe('a string in teacher-mobile/x.js'); // 'aDot.go', the sidebar's click path
    expect(why('aImp')).toBe('imported by teacher-mobile/y.js'); // a test that runs y.js's text has its imports cut
    expect(why('aTest')).toBe('named in tests/a.test.js');
    expect(why('aPage')).toBe('named in login.html'); // a page's inline script
    expect(why('Kept')).toBe('behind a getter and setter');
    expect(r.sites).toEqual(['teacher-mobile/x.js:7']);
  });

  it('cuts one name from a list, one line from a guard, and a whole statement with its comment', () => {
    const a = r.edits.get('shared/a.js');
    expect(a).toContain(`${BRIDGE}Object.assign(window, { ${A.slice(0, -1).join(', ')}, aOwn });\n`);
    expect(a).toContain('export function aUnread() {}');
    expect(r.edits.get('shared/one.js')).toBe(
      '// @ts-check\nexport const One = (function () {\n  return {};\n})();\n\n',
    );
    expect(r.edits.get('shared/guard.js')).toContain("if (typeof window !== 'undefined') {\n  window.G1 = G1;\n}\n");
  });

  it('takes the name’s line out of the declaration file, and the file once it declares nothing', () => {
    expect(r.edits.get('types/globals/shared/one.d.ts')).toBe(null);
    expect(r.edits.get('types/globals/shared/a.d.ts')).toBe(dts('shared/a.js', [...A.slice(0, -1), 'aOwn']));
  });

  it('a list or a guard whose every name is unread goes whole, comment and all', () => {
    const lone = memRepo({
      'teacher-mobile/index.html': page(['shared/b.js']),
      'shared/b.js': `// @ts-check\n${fn(['b1', 'b2'])}\n${BRIDGE}Object.assign(window, { b1, b2 });\n`,
    });
    expect(planUnread(lone).edits.get('shared/b.js')).toBe(`// @ts-check\n${fn(['b1', 'b2'])}\n`);
  });

  it('keeps to the files asked for and counts the unread names left in the rest', () => {
    const some = planUnread(repo, { only: ['shared/*'], not: ['shared/one.js'] });
    expect([...some.off.keys()]).toEqual(['shared/a.js', 'shared/guard.js']);
    expect(some.left).toEqual({ shared: 1, 'teacher-mobile': 0 });
  });

  it('proves its own result, and a second run changes nothing', () => {
    const p = proveUnread(repo, overlay(repo, r.edits));
    expect(p.lines[0]).toContain('PROVED: 3 names came off the bridges of 3 files');
    expect(p.touched).toEqual(['shared/a.js', 'shared/one.js', 'shared/guard.js']);
  });

  it('does not prove a change outside the bridge, a name that is read, or a reader that came later', () => {
    const not = more => proveUnread(repo, overlay(repo, new Map([...r.edits, ...more]))).lines.join('\n');
    const a = r.edits.get('shared/a.js');
    expect(not([['shared/a.js', a + 'aRead();\n']])).toContain('shared/a.js changed outside its bridge');
    expect(not([['shared/a.js', a.replace('{ aRead, ', '{ ')]])).toContain(
      'aRead (shared/a.js) came off its bridge and is read by teacher-mobile/x.js',
    );
    expect(not([['tests/new.test.js', 'aUnread();\n']])).toContain(
      'came off its bridge and is named in tests/new.test.js',
    );
    expect(not([['shared/guard.js', repo.read('shared/guard.js')]])).toContain('again would change 1 files');
  });
});

describe('repo.mjs: window by another name', () => {
  it('follows a variable, a typeof choice and a closure’s parameter', () => {
    const src = "var w = typeof window !== 'undefined' ? window : globalThis;\nvar v = w;\n(function (G) {})(v);\n";
    expect([...windowAliases(readAppFile('shared/z.js', src).ast)]).toEqual(['w', 'v', 'G']);
  });
});

describe('--load-time: a read made as a file loads gets its import', () => {
  const tool =
    '// @ts-check\nexport const Tool = { go() {} };\nexport const Other = 1;\n\nObject.assign(window, { Tool, Other });\n';
  const b =
    "// @ts-check\nimport { Other } from '../shared/tool.js';\n\nTool.go(Other);\nvar k = Kept;\n" +
    "function draw() {\n  return Late;\n}\nwindow.addEventListener('x', function () {\n  Late.go();\n});\n" +
    'export const B = { draw: draw, k: k };\n';
  const one = (name, body) => `// @ts-check\n${body}\nexport const ${name} = {};\n\nwindow.${name} = ${name};\n`;
  const repo = memRepo({
    'teacher-mobile/index.html': page([
      'shared/tool.js',
      'shared/kept.js',
      'teacher-mobile/b.js',
      'teacher-mobile/c.js',
      'teacher-mobile/late.js',
      'teacher-mobile/e.js',
      'teacher-mobile/f.js',
      'teacher-mobile/g.js',
    ]),
    'login.html': page(['teacher-mobile/g.js']),
    'shared/tool.js': tool,
    'shared/kept.js': tree().read('shared/kept.js'),
    'teacher-mobile/b.js': b,
    'teacher-mobile/c.js': one('C', 'Late.go();'),
    'teacher-mobile/late.js': '// @ts-check\nexport const Late = { go() {} };\n\nwindow.Late = Late;\n',
    'teacher-mobile/e.js': one('E', 'F.x = 1;'),
    'teacher-mobile/f.js': one('F', 'E.x = 1;'),
    'teacher-mobile/g.js': one('G', "if (typeof Tool !== 'undefined') Tool.go();\nC.x = 1;"),
  });
  const r = planLoadTime(repo);

  it('imports what load-time code reads, into the import the file already has or a new line', () => {
    expect(r.pairs.map(p => `${p.file} ${p.name}`)).toEqual(['teacher-mobile/b.js Tool', 'teacher-mobile/c.js Late']);
    expect(r.edits.get('teacher-mobile/b.js')).toContain("import { Other, Tool } from '../shared/tool.js';\n");
    expect(r.edits.get('teacher-mobile/c.js')).toContain(
      "// @ts-check\nimport { Late } from './late.js';\n\nLate.go();",
    );
  });

  it('refuses a getter and setter, a name asked for first, a page that lacks the file, and a cycle', () => {
    const why = (file, name) => r.refused.find(p => p.file === file && p.name === name).why;
    expect(why('teacher-mobile/b.js', 'Kept')).toBe('it is behind a getter and setter');
    expect(why('teacher-mobile/g.js', 'Tool')).toBe('the file asks for it first (typeof, window.X)');
    expect(why('teacher-mobile/g.js', 'C')).toBe("a page that runs the file does not load the name's (login.html)");
    expect(why('teacher-mobile/e.js', 'F')).toBe('the import would close a cycle');
    expect(why('teacher-mobile/f.js', 'E')).toBe('the import would close a cycle');
  });

  it('lists each file that would run earlier, and no page gains a file', () => {
    const app = r.pages.find(p => p.rel === 'teacher-mobile/index.html');
    expect(app.moved).toEqual(['teacher-mobile/late.js']);
    expect(r.pages.flatMap(p => p.gained)).toEqual([]);
  });

  it('reads “as it loads” narrowly: a function only named, or kept by a listener, does not count', () => {
    expect([...loadTimeUse(b).reads]).toContain('Late');
    const narrow = loadTimeUse(b, { called: true }).reads;
    expect(['Tool', 'Kept', 'Late'].map(n => narrow.has(n))).toEqual([true, true, false]);
  });
});
