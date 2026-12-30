/**
 * ON_DEMAND_MARKED (scripts/modules/rules.mjs): a file the student page fetches on demand (s/app.ts
 * GRADE_FILES) can become a module when the converter marks its entry there, so whenGradesAreIn fetches it as a
 * module (#2626). Any other mention of the file still refuses it, and the proof catches a loader left unmarked or
 * changed for anything else.
 */
import { describe, expect, it } from 'vitest';
import { convert } from '../scripts/modules/convert.mjs';
import { proveFiles } from '../scripts/modules/prove.mjs';
import { overlay } from '../scripts/modules/repo.mjs';

const memRepo = files => ({ root: '/nowhere', list: () => Object.keys(files), read: rel => files[rel] ?? null });
const page = srcs =>
  '<!doctype html>\n<html><body>\n' +
  srcs.map(s => `<script defer src="/${s}"></script>\n`).join('') +
  '</body></html>\n';

const LOADER =
  '// @ts-check\n(function () {\n  var GRADE_FILES = [\n' +
  "    [\n      'student-data.js',\n      function () {\n        return true;\n      },\n    ],\n" +
  "    [\n      '../shared/grades.js',\n      function () {\n        return typeof gradeOf === 'function';\n      },\n    ],\n" +
  '  ];\n  window.Loader = { files: GRADE_FILES };\n})();\n';

const repoWith = (more = {}) =>
  memRepo({
    'teacher-mobile/index.html': page(['shared/grades.js', 'teacher-mobile/page.js']),
    's/index.html': page(['s/app.ts']),
    'shared/grades.js': '// @ts-check\nfunction gradeOf(n) {\n  return n * 2;\n}\n',
    'teacher-mobile/page.js': 'window.Page = { go: () => gradeOf(1) };\n',
    's/app.ts': LOADER,
    ...more,
  });

const proof = (repo, edits) => {
  const r = proveFiles(repo, overlay(repo, edits), ['shared/grades.js']);
  return r.ok ? 'PROVED' : r.lines.find(l => l.startsWith('NOT PROVED'));
};

describe('ON_DEMAND_MARKED: a file the student page fetches on demand', () => {
  const repo = repoWith();
  const r = convert(repo, ['shared/grades.js']);

  it('converts, marking its entry in GRADE_FILES and nothing else in the loader', () => {
    expect(r.ok).toBe(true);
    expect(r.edits.get('s/app.ts')).toBe(
      LOADER.replace(
        "return typeof gradeOf === 'function';\n      }",
        "return typeof gradeOf === 'function';\n      }, true",
      ),
    );
    expect(r.plans[0].marks.map(m => m.file)).toEqual(['s/app.ts']);
    expect(proof(repo, r.edits)).toBe('PROVED');
  });

  it('is still refused when another file names it some other way', () => {
    const rr = convert(repoWith({ 'teacher-mobile/router.ts': "window.R = { f: '/shared/grades.js' };\n" }), [
      'shared/grades.js',
    ]);
    expect(rr.ok).toBe(false);
    expect(rr.plans[0].refusals.map(x => x.code)).toEqual(['ON_DEMAND']);
    expect(rr.plans[0].blockers[0]).toContain('teacher-mobile/router.ts names it');
  });

  it('is still refused when the student page names it outside its list', () => {
    const loose = LOADER.replace(
      'window.Loader = { files: GRADE_FILES };',
      "window.Loader = { files: GRADE_FILES, x: '../shared/grades.js' };",
    );
    expect(convert(repoWith({ 's/app.ts': loose }), ['shared/grades.js']).plans[0].blockers[0]).toContain(
      's/app.ts names it',
    );
  });
});

describe('ON_DEMAND_MARKED: two files of one loader converted together', () => {
  it("marks both entries and proves each, the other file's mark taken off too", () => {
    const repo = repoWith({
      's/student-data.js': '// @ts-check\nwindow.StudentData = (function () {\n  return { n: 1 };\n})();\n',
      's/index.html': page(['s/student-data.js', 's/app.ts']),
    });
    const rels = ['shared/grades.js', 's/student-data.js'];
    const r = convert(repo, rels);
    expect(r.ok).toBe(true);
    expect((r.edits.get('s/app.ts').match(/\}, true/g) || []).length).toBe(2);
    const p = proveFiles(repo, overlay(repo, r.edits), rels);
    expect(p.lines.filter(l => l.startsWith('NOT PROVED'))).toEqual([]);
  });
});

describe('ON_DEMAND_MARKED: an import the student page could not load', () => {
  /* grades.js reads esc from shared/html.ts, a module the desktop loads first. */
  const html = 'export function esc(s) {\n  return s;\n}\n\nObject.assign(window, { esc });\n';
  const grades = '// @ts-check\nfunction gradeOf(n) {\n  return esc(String(n * 2));\n}\n';
  const desktop =
    '<!doctype html>\n<script type="module" src="/shared/html.ts"></script>\n' +
    '<script defer src="/shared/grades.js"></script>\n<script defer src="/teacher-mobile/page.js"></script>\n';

  it('is not imported when the student page does not load that module: it stays a global read', () => {
    const repo = repoWith({ 'shared/html.ts': html, 'shared/grades.js': grades, 'teacher-mobile/index.html': desktop });
    const r = convert(repo, ['shared/grades.js']);
    expect(r.ok).toBe(true);
    expect(r.edits.get('shared/grades.js')).not.toMatch(/^import /m);
    expect(r.plans[0].late.map(l => l.name)).toEqual(['esc']);
    expect(proof(repo, r.edits)).toBe('PROVED');
  });

  it('is imported when the student page loads that module too', () => {
    const repo = repoWith({
      'shared/html.ts': html,
      'shared/grades.js': grades,
      'teacher-mobile/index.html': desktop,
      's/index.html':
        '<!doctype html>\n<script type="module" src="/shared/html.ts"></script>\n<script defer src="/s/app.ts"></script>\n',
    });
    const r = convert(repo, ['shared/grades.js']);
    expect(r.edits.get('shared/grades.js')).toMatch(/^import \{ esc \} from '\.\/html\.ts';$/m);
    expect(proof(repo, r.edits)).toBe('PROVED');
  });

  it('the proof refuses that import added by hand', () => {
    const repo = repoWith({ 'shared/html.ts': html, 'shared/grades.js': grades, 'teacher-mobile/index.html': desktop });
    const edits = new Map(convert(repo, ['shared/grades.js']).edits);
    edits.set('shared/grades.js', "import { esc } from './html.ts';\n" + edits.get('shared/grades.js'));
    expect(proof(repo, edits)).toMatch(
      /imports from shared\/html.ts, which s\/index.html \(s\/app.ts on demand\) loads after it/,
    );
  });
});

describe('the proof catches an ON_DEMAND_MARKED loader that goes wrong', () => {
  const repo = repoWith();
  const made = convert(repo, ['shared/grades.js']).edits;
  const prove = f => {
    const edits = new Map(made);
    edits.set('s/app.ts', f(made.get('s/app.ts')));
    return proof(repo, edits);
  };

  it('passes as made', () => expect(prove(t => t)).toBe('PROVED'));
  it('the entry left unmarked', () =>
    expect(prove(t => t.replace('}, true', '}'))).toMatch(/s\/app.ts fetches it on demand as a classic script/));
  it('the loader changed for something else too', () =>
    expect(prove(t => t.replace('return true;', 'return false;'))).toMatch(
      /s\/app.ts changed other than marking its entry for it as a module/,
    ));
  it('another entry marked as well', () =>
    expect(prove(t => t.replace('        return true;\n      },\n', '        return true;\n      }, true,\n'))).toMatch(
      /s\/app.ts changed other than marking its entry/,
    ));
});
