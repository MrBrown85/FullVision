/**
 * The entry generator (scripts/modules/entry.mjs; docs/plans/es-modules-plan.md, "Slice 10, As It Runs"): a page's
 * module tags become one entry module that imports the same files in the same order. Each case shows the whole page
 * and its files, in memory. For every refusal: a page it rewrites, a page it must still refuse, and the proof
 * catching a rewrite that goes wrong. Then the pages themselves (the phone, the student page, the desktop, the sign-in
 * and health pages): the same files in the same order as their tags had, and a second run changes nothing. Last, a
 * split's new file in the entries (scripts/split/cut.mjs).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { planEntry, reportLines } from '../scripts/modules/entry.mjs';
import { proveEntry } from '../scripts/modules/entry-prove.mjs';
import {
  BLOCK_NOTE,
  EARLY,
  ENTRY_PAGES,
  GENERATED_MARK,
  entriesWithPiece,
  entryRelOf,
  readEntry,
} from '../scripts/modules/entry-page.mjs';
import { isGeneratedList } from '../scripts/modules/entry-list.mjs';
import { cycles, loadTimeUse, offeredBy, runOrder } from '../scripts/modules/entry-checks.mjs';
import { diskRepo, overlay } from '../scripts/modules/repo.mjs';
import { codeOf } from '../scripts/source-code.mjs';
import {
  DESKTOP_LATER,
  DESKTOP_LEFT_OUT,
  desktopFiles,
  desktopTestFiles,
  entryFiles,
  pageFiles,
} from './helpers/entry-files.js';
import { studentPageScripts } from './helpers/student-page-context.js';

const memRepo = files => ({ root: '/nowhere', list: () => Object.keys(files), read: rel => files[rel] ?? null });
const codes = plan => plan.refusals.map(r => r.code);
/* A page in the phone's folder with no early list (entry-page.mjs EARLY names the real phone page; its early list
   has a describe block of its own below). */
const PAGE = 'teacher-mobile/fixture.html';
const ENTRY = 'teacher-mobile/entry.js';

/* A small phone page: two classic scripts before the first paint, a module in <head> with a comment, the body's
   modules after an inline script and a vendor library, and the worker's registration last. */
const HTML = [
  '<!doctype html>',
  '<html>',
  '  <head>',
  '    <link rel="stylesheet" href="../shared/loading-screen.css" />',
  '    <script src="../shared/sentry-init.js"></script>',
  '    <!-- The helpers first. -->',
  '    <script type="module" src="../shared/html.ts"></script>',
  '  </head>',
  '  <body>',
  '    <div id="m-loading" data-fv-loading="teacher"></div>',
  '    <script>',
  '      window.__ENV = {};',
  '    </script>',
  '    <script src="../vendor/lib.min.js"></script>',
  '    <script type="module" src="../shared/data.ts"></script>',
  '    <!-- The tabs,',
  '         then the shell. -->',
  '    <script type="module" src="../teacher-mobile/tab.js"></script>',
  '    <script type="module" src="../teacher-mobile/shell.ts"></script>',
  '    <script>',
  "      window.addEventListener('DOMContentLoaded', function () {});",
  '    </script>',
  '  </body>',
  '</html>',
  '',
].join('\n');

const FILES = {
  [PAGE]: HTML,
  'shared/sentry-init.js': '(function () {})();\n',
  'vendor/lib.min.js': 'var lib = 1;\n',
  'shared/html.ts': 'export function esc(s) {\n  return s;\n}\nObject.assign(window, { esc });\n',
  'shared/data.ts': "import { esc } from './html.ts';\nexport const Data = { esc };\nwindow.Data = Data;\n",
  'teacher-mobile/tab.js': 'export const Tab = {};\nwindow.Tab = Tab;\n',
  'teacher-mobile/shell.ts': "import { Tab } from './tab.js';\nexport {};\nTab.go = 1;\n",
};
const repoOf = (more = {}) => memRepo({ ...FILES, ...more });
const written = repo => {
  const plan = planEntry(repo, PAGE);
  return overlay(
    repo,
    new Map([
      [PAGE, plan.html],
      [ENTRY, plan.entry],
    ]),
  );
};
const proof = (old, now) => proveEntry(old, now, PAGE);

describe('the rewrite', () => {
  const repo = repoOf();
  const plan = planEntry(repo, PAGE);

  it('writes an entry that imports the module files in page order, with the comments above their tags', () => {
    expect(plan.refusals).toEqual([]);
    expect(plan.entry.split('\n').filter(l => !l.startsWith('// ') || /@ts-check|helpers|tabs|then/.test(l))).toEqual([
      '// @ts-check',
      '',
      '// The helpers first.',
      "import '../shared/html.ts';",
      "import '../shared/data.ts';",
      '// The tabs,',
      '// then the shell.',
      "import './tab.js';",
      "import './shell.ts';",
      '',
      "document.documentElement.setAttribute('data-fv-entry-ran', '');",
      '',
    ]);
  });

  it('leaves every classic tag where it was and puts the guard and the entry where the last module was', () => {
    expect(plan.html).toBe(
      HTML.replace('    <!-- The helpers first. -->\n    <script type="module" src="../shared/html.ts"></script>\n', '')
        .replace('    <script type="module" src="../shared/data.ts"></script>\n', '')
        .replace(
          '    <!-- The tabs,\n         then the shell. -->\n    <script type="module" src="../teacher-mobile/tab.js"></script>\n' +
            '    <script type="module" src="../teacher-mobile/shell.ts"></script>\n',
          "    <!-- The page's files run from one module, in this order (scripts/modules/entry.mjs writes it; add a file there). entry-guard.js says so if it cannot open. -->\n" +
            '    <script src="../shared/entry-guard.js"></script>\n' +
            '    <script type="module" src="../teacher-mobile/entry.js" data-fv-entry></script>\n',
        ),
    );
  });

  it('is proved, and a second run changes nothing', () => {
    const now = written(repo);
    expect(proof(repo, now)).toEqual({
      ok: true,
      lines: [`PROVED ${PAGE}: ${ENTRY} runs the page's 4 module files in the same order, behind one module tag`],
    });
    const again = planEntry(now, PAGE);
    expect(again.html).toBe(now.read(PAGE));
    expect(again.entry).toBe(now.read(ENTRY));
  });

  it('folds a module tag added after the rewrite (a merge from main) into the entry, in its place', () => {
    const now = written(repo);
    const html = now
      .read(PAGE)
      .replace('</body>', '  <script type="module" src="../teacher-mobile/late.js"></script>\n  </body>');
    const merged = overlay(
      now,
      new Map([
        [PAGE, html],
        ['teacher-mobile/late.js', 'export {};\n'],
      ]),
    );
    const plan2 = planEntry(merged, PAGE);
    expect(plan2.refusals).toEqual([]);
    expect(plan2.run).toEqual([
      'shared/html.ts',
      'shared/data.ts',
      'teacher-mobile/tab.js',
      'teacher-mobile/shell.ts',
      'teacher-mobile/late.js',
    ]);
    expect(plan2.html.match(/type="module"/g)).toHaveLength(1);
  });

  it("after a merge that conflicted, main's page taken whole is written afresh, main's new file in its place", () => {
    const now = written(repo);
    expect(now.read(ENTRY).split('\n')[1]).toBe(GENERATED_MARK);
    const mains = HTML.replace(
      '    <script type="module" src="../teacher-mobile/tab.js"></script>',
      '    <script type="module" src="../teacher-mobile/mid.js"></script>\n    <script type="module" src="../teacher-mobile/tab.js"></script>',
    );
    const merged = overlay(
      now,
      new Map([
        [PAGE, mains],
        ['teacher-mobile/mid.js', 'export {};\n'],
      ]),
    );
    const plan2 = planEntry(merged, PAGE);
    expect(plan2.refusals).toEqual([]);
    expect(plan2.run).toEqual([
      'shared/html.ts',
      'shared/data.ts',
      'teacher-mobile/mid.js',
      'teacher-mobile/tab.js',
      'teacher-mobile/shell.ts',
    ]);
    expect(plan2.html).toBe(now.read(PAGE));
    expect(plan2.entry).toBe(now.read(ENTRY).replace("import './tab.js';", "import './mid.js';\nimport './tab.js';"));
    expect(reportLines(plan2)).toHaveLength(1);
  });

  it('names a file only the old entry imported, when it writes the entry afresh from a page with no tag for it', () => {
    const now = written(repo);
    const withLate = now.read(ENTRY).replace("import './shell.ts';", "import './shell.ts';\nimport './late.js';");
    const plan2 = planEntry(
      overlay(
        now,
        new Map([
          [PAGE, HTML],
          [ENTRY, withLate],
          ['teacher-mobile/late.js', 'export {};\n'],
        ]),
      ),
      PAGE,
    );
    expect(plan2.refusals).toEqual([]);
    expect(plan2.dropped).toEqual(['teacher-mobile/late.js']);
    expect(reportLines(plan2)[1]).toMatch(
      /^ {2}check: teacher-mobile\/entry.js imported teacher-mobile\/late.js, and teacher-mobile\/fixture.html has no tag for it\./,
    );
  });

  it('keeps a comment someone wrote above its tags, and takes out only its own note', () => {
    const now = written(repo);
    const html = now.read(PAGE).replace("    <!-- The page's files", "    <!-- Ours. -->\n    <!-- The page's files");
    const again = planEntry(overlay(now, new Map([[PAGE, html]])), PAGE);
    expect(again.html).toBe(html);
    expect(again.html.match(/The page's files run from one module/g)).toHaveLength(1);
  });

  it('names each page an entry in its own app folder, or in shared/ for a page at the root', () => {
    expect(ENTRY_PAGES.map(entryRelOf)).toEqual([
      'teacher-mobile/entry.js',
      's/entry.js',
      'teacher/entry.js',
      'shared/login-entry.ts',
      'shared/health-entry.ts',
    ]);
  });
});

describe('UNKNOWN_TAG: a tag it does not know', () => {
  const swap = (from, to) => repoOf({ [PAGE]: HTML.replace(from, to) });
  const tab = '<script type="module" src="../teacher-mobile/tab.js"></script>';

  it('refuses async, an inline module, a module with other attributes, another site and a shared line', () => {
    expect(codes(planEntry(swap(tab, '<script async src="../teacher-mobile/tab.js"></script>'), PAGE))).toContain(
      'UNKNOWN_TAG',
    );
    expect(codes(planEntry(swap(tab, '<script type="module">window.x = 1;</script>'), PAGE))).toContain('UNKNOWN_TAG');
    expect(
      codes(planEntry(swap(tab, '<script type="module" crossorigin src="../teacher-mobile/tab.js"></script>'), PAGE)),
    ).toContain('UNKNOWN_TAG');
    expect(codes(planEntry(swap(tab, '<script type="module" src="https://x.example/a.js"></script>'), PAGE))).toContain(
      'UNKNOWN_TAG',
    );
    expect(codes(planEntry(swap(tab, tab + ' <span></span>'), PAGE))).toContain('UNKNOWN_TAG');
  });

  it('says what to do next, and writes nothing', () => {
    const plan = planEntry(swap(tab, '<script async src="../teacher-mobile/tab.js"></script>'), PAGE);
    expect(plan.html).toBe(null);
    expect(reportLines(plan).join('\n')).toMatch(
      /^REFUSED teacher-mobile\/fixture.html:\n {2}UNKNOWN_TAG: .*\n {4}next: /,
    );
  });

  it('takes a plain shape it knows: a module tag, a classic tag, a classic defer tag', () => {
    expect(planEntry(repoOf(), PAGE).refusals).toEqual([]);
  });
});

describe('ENTRY_TAKEN and ENTRY_UNREADABLE', () => {
  it('refuses when an entry file it did not write is there but the page does not load it', () => {
    expect(codes(planEntry(repoOf({ [ENTRY]: 'export {};\n' }), PAGE))).toEqual(['ENTRY_TAKEN']);
    // Its own entry, less the "Generated by" line, is not its own to write again.
    const now = written(repoOf());
    const unmarked = now.read(ENTRY).replace(GENERATED_MARK + '\n', '');
    const plan = planEntry(
      overlay(
        now,
        new Map([
          [PAGE, HTML],
          [ENTRY, unmarked],
        ]),
      ),
      PAGE,
    );
    expect(codes(plan)).toEqual(['ENTRY_TAKEN']);
    expect(reportLines(plan).join('\n')).toMatch(/next: .*no "Generated by" line/);
  });

  it('refuses to read back an entry that holds code of its own', () => {
    const now = written(repoOf());
    const bad = overlay(
      now,
      new Map([[ENTRY, now.read(ENTRY).replace("import './tab.js';", "import './tab.js';\nwindow.x = 1;")]]),
    );
    expect(codes(planEntry(bad, PAGE))).toContain('ENTRY_UNREADABLE');
    expect(readEntry(bad.read(ENTRY), ENTRY).problems[0]).toMatch(/only `import '…';` lines/);
  });
});

describe('MODULE_ABOVE_ENTRY: a module tag a merge put above the entry', () => {
  const now = written(repoOf());
  const add = html =>
    overlay(
      now,
      new Map([
        [PAGE, html],
        ['teacher-mobile/late.js', 'export {};\n'],
      ]),
    );
  const late = '    <script type="module" src="../teacher-mobile/late.js"></script>\n';

  it('folds one below the entry into the entry, last', () => {
    const plan = planEntry(add(now.read(PAGE).replace('  </body>', late + '  </body>')), PAGE);
    expect(plan.refusals).toEqual([]);
    expect(plan.run.at(-1)).toBe('teacher-mobile/late.js');
  });

  it('refuses one above it, which would run before every file, and says what to do', () => {
    const plan = planEntry(add(now.read(PAGE).replace('    ' + BLOCK_NOTE, late + '    ' + BLOCK_NOTE)), PAGE);
    expect(codes(plan)).toEqual(['MODULE_ABOVE_ENTRY']);
    expect(plan.html).toBe(null);
    expect(reportLines(plan).join('\n')).toMatch(/next: move the tag below the entry's tag/);
  });

  it('the proof refuses a page left that way', () => {
    const left = add(now.read(PAGE).replace('    ' + BLOCK_NOTE, late + '    ' + BLOCK_NOTE));
    expect(proof(repoOf(), left).ok).toBe(false);
  });
});

/* A classic `defer` tag between two modules: it ran after the modules above it and now runs before every module. */
const withDeferred = (code, more = {}) =>
  repoOf({
    [PAGE]: HTML.replace(
      '    <script type="module" src="../teacher-mobile/tab.js"></script>',
      '    <script defer src="../shared/worker-part.js"></script>\n    <script type="module" src="../teacher-mobile/tab.js"></script>',
    ),
    'shared/worker-part.js': code,
    ...more,
  });

describe('CLASSIC_READS_AT_LOAD and CLASSIC_SETS_EARLY: a classic defer tag between modules', () => {
  it('rewrites one that reads no app name as it loads and sets nothing a module above it reads then', () => {
    const repo = withDeferred(
      '(function (root) {\n  root.Part = { go: function () { return Data.esc(1); } };\n})(self);\n',
    );
    const plan = planEntry(repo, PAGE);
    expect(plan.refusals).toEqual([]);
    expect(plan.html).toContain('<script defer src="../shared/worker-part.js"></script>');
    expect(proof(repo, written(repo)).ok).toBe(true);
  });

  it('refuses one that reads, as it loads, a name a module above it set', () => {
    const plan = planEntry(withDeferred('window.Part = { x: Data.esc(1) };\n'), PAGE);
    expect(codes(plan)).toEqual(['CLASSIC_READS_AT_LOAD']);
    expect(plan.refusals[0].text).toBe('shared/worker-part.js reads Data (from shared/data.ts) as it loads');
  });

  it('counts a function run at once, a callback and a named function as loading', () => {
    expect(codes(planEntry(withDeferred('(function () { var x = window.Data; })();\n'), PAGE))).toEqual([
      'CLASSIC_READS_AT_LOAD',
    ]);
    expect(codes(planEntry(withDeferred('[1].forEach(function () { esc(1); });\n'), PAGE))).toEqual([
      'CLASSIC_READS_AT_LOAD',
    ]);
    expect(codes(planEntry(withDeferred('function f() { return esc(1); }\nvar y = f();\n'), PAGE))).toEqual([
      'CLASSIC_READS_AT_LOAD',
    ]);
  });

  it('refuses one that sets a name a module above it reads as it loads', () => {
    const repo = withDeferred('(function (root) {\n  root.Part = {};\n})(self);\n', {
      'shared/data.ts':
        "import { esc } from './html.ts';\nexport const Data = { esc, part: typeof Part };\nwindow.Data = Data;\n",
    });
    expect(codes(planEntry(repo, PAGE))).toEqual(['CLASSIC_SETS_EARLY']);
  });

  it('the proof refuses such a rewrite made by hand', () => {
    const repo = withDeferred('window.Part = { x: Data.esc(1) };\n');
    const fine = withDeferred('window.Part = {};\n');
    const now = overlay(
      repo,
      new Map([
        [PAGE, written(fine).read(PAGE)],
        [ENTRY, written(fine).read(ENTRY)],
      ]),
    );
    const r = proof(repo, now);
    expect(r.ok).toBe(false);
    expect(r.lines).toContain(
      `NOT PROVED ${PAGE}: at the old commit, CLASSIC_READS_AT_LOAD: shared/worker-part.js reads Data (from shared/data.ts) as it loads`,
    );
  });
});

describe('IMPORT_CYCLE_AT_LOAD: modules that import each other', () => {
  const cyc = (a, b) => repoOf({ 'teacher-mobile/tab.js': a, 'teacher-mobile/shell.ts': b });

  it('rewrites a cycle whose files only call each other later', () => {
    const repo = cyc(
      "import { go } from './shell.ts';\nexport function tab() {\n  return go();\n}\n",
      "import { tab } from './tab.js';\nexport function go() {\n  return tab;\n}\n",
    );
    expect(cycles(['teacher-mobile/tab.js'], repo.read)).toEqual([
      ['teacher-mobile/tab.js', 'teacher-mobile/shell.ts'],
    ]);
    expect(planEntry(repo, PAGE).refusals).toEqual([]);
  });

  it('refuses one where a file uses, as it loads, what it imports from the other', () => {
    const plan = planEntry(
      cyc(
        "import { go } from './shell.ts';\nexport const T = go();\n",
        "import { T } from './tab.js';\nexport function go() {\n  return T;\n}\n",
      ),
      PAGE,
    );
    expect(codes(plan)).toEqual(['IMPORT_CYCLE_AT_LOAD']);
    expect(plan.refusals[0].text).toMatch(/teacher-mobile\/tab.js uses go from teacher-mobile\/shell.ts, as it loads/);
  });

  it('reads what a file uses as it loads, and not what a function uses later', () => {
    const use = loadTimeUse(
      "import { a, b } from './x.js';\nexport const c = a();\nexport function d() {\n  return b + e;\n}\n",
    );
    expect([...use.imported]).toEqual(['a']);
    expect([...use.reads]).toEqual([]);
  });
});

describe('the proof catches a rewrite that goes wrong', () => {
  const repo = repoOf();
  const good = written(repo);
  const bad = (page, entry) =>
    proof(
      repo,
      overlay(
        good,
        new Map([
          [PAGE, page ?? good.read(PAGE)],
          [ENTRY, entry ?? good.read(ENTRY)],
        ]),
      ),
    );
  const fails = (r, text) => {
    expect(r.ok).toBe(false);
    expect(r.lines.join('\n')).toContain(text);
  };

  it('two imports swapped, one dropped, one added', () => {
    const e = good.read(ENTRY);
    fails(
      bad(null, e.replace("import './tab.js';\nimport './shell.ts';", "import './shell.ts';\nimport './tab.js';")),
      'the files differ from number 3',
    );
    fails(bad(null, e.replace("import '../shared/data.ts';\n", '')), 'the files differ from number 2');
    fails(
      bad(null, e.replace("import './shell.ts';", "import './shell.ts';\nimport './tab.js';")),
      'the files differ from number 5',
    );
  });

  it('a comment lost on the way, or code in the entry', () => {
    fails(bad(null, good.read(ENTRY).replace('// The helpers first.\n', '')), 'a comment above an import');
    fails(
      bad(null, good.read(ENTRY).replace('\n\n// Every', '\nwindow.y = 2;\n\n// Every')),
      `${ENTRY_UNREADABLE_TEXT}`,
    );
  });

  it('a second module tag left on the page', () => {
    const p = good.read(PAGE).replace('</head>', '<script type="module" src="../shared/html.ts"></script>\n  </head>');
    fails(bad(p), 'module tags; one is wanted');
  });

  it('no guard, a guard after the entry, a deferred guard', () => {
    const p = good.read(PAGE);
    const guard = '    <script src="../shared/entry-guard.js"></script>\n';
    fails(bad(p.replace(guard, '')), 'shared/entry-guard.js is not the tag right before the entry');
    fails(bad(p.replace(guard, '').replace('</body>', guard + '  </body>')), 'is not the tag right before the entry');
    fails(
      bad(p.replace('<script src="../shared/entry-guard.js">', '<script defer src="../shared/entry-guard.js">')),
      'the guard is deferred',
    );
  });

  it('a classic tag dropped, changed or moved past the entry', () => {
    const p = good.read(PAGE);
    fails(bad(p.replace('    <script src="../vendor/lib.min.js"></script>\n', '')), 'the classic tags changed');
    fails(bad(p.replace('window.__ENV = {};', 'window.__ENV = { x: 1 };')), 'the classic tags changed');
    const lib = '    <script src="../vendor/lib.min.js"></script>\n';
    const moved = p
      .replace(lib, '')
      .replace('    <script>\n      window.addEventListener', lib + '    <script>\n      window.addEventListener');
    fails(bad(moved), 'the entry is not where the last module tag was');
  });

  it('the page changed outside its script tags', () => {
    fails(bad(good.read(PAGE).replace('id="m-loading"', 'id="m-loader"')), 'the page changed outside its script tags');
  });
});
const ENTRY_UNREADABLE_TEXT = "only `import '…';` lines";

/* Each page the generator has rewritten: its entry against its tags frozen from main the day it was rewritten, its
   one module tag behind the guard, a second run that changes nothing, and a merge that conflicted on it. */
const REWRITTEN = [
  {
    name: 'the phone',
    page: 'teacher-mobile/index.html',
    entry: 'teacher-mobile/entry.js',
    frozen: 'tests/fixtures/entry/teacher-mobile-tags.json',
    guard: '<script src="../shared/entry-guard.js" data-fv-early="../teacher-mobile/entry-early.js"></script>',
  },
  {
    name: 'the student page',
    page: 's/index.html',
    entry: 's/entry.js',
    frozen: 'tests/fixtures/entry/s-tags.json',
    guard: '<script src="../shared/entry-guard.js" data-fv-words="student"></script>',
  },
  {
    name: 'the desktop',
    page: 'teacher/app.html',
    entry: 'teacher/entry.js',
    frozen: 'tests/fixtures/entry/teacher-app-tags.json',
    guard: '<script src="/shared/entry-guard.js" data-fv-early="/teacher/entry-early.js"></script>',
    prefix: '/',
  },
  {
    name: 'the sign-in page',
    page: 'login.html',
    entry: 'shared/login-entry.ts',
    frozen: 'tests/fixtures/entry/login-tags.json',
    guard: '<script src="shared/entry-guard.js"></script>',
    prefix: '',
  },
  {
    name: 'the health page',
    page: 'health.html',
    entry: 'shared/health-entry.ts',
    frozen: 'tests/fixtures/entry/health-tags.json',
    guard: '<script src="/shared/entry-guard.js"></script>',
    prefix: '/',
  },
];

for (const { name, page: PAGE, entry: ENTRY, frozen: FROZEN, guard: GUARD_TAG, prefix = '../' } of REWRITTEN)
  describe(`${name}, ${PAGE}`, () => {
    const frozen = JSON.parse(fs.readFileSync(FROZEN, 'utf-8'));
    const disk = diskRepo(process.cwd());
    const folder = ENTRY.slice(0, ENTRY.lastIndexOf('/'));

    it('its entry imports the files its module tags loaded, in the same order (a file added since may be anywhere)', () => {
      expect(frozen.page).toBe(PAGE);
      const before = frozen.files.filter(f => fs.existsSync(f));
      const now = entryFiles(ENTRY);
      expect(now.filter(f => frozen.files.includes(f))).toEqual(before);
      expect(new Set(now).size).toBe(now.length);
    });

    it('has one module tag, its entry, with the guard right before it', () => {
      const html = fs.readFileSync(PAGE, 'utf-8');
      expect(html.match(/<script[^>]*type="module"[^>]*>/g)).toEqual([
        `<script type="module" src="${prefix}${ENTRY}" data-fv-entry>`,
      ]);
      expect(html).toContain(`${GUARD_TAG}\n    <script type="module" src="${prefix}${ENTRY}" data-fv-entry></script>`);
    });

    it('is as the generator writes it: running it again changes nothing', () => {
      const plan = planEntry(disk, PAGE);
      expect(plan.refusals).toEqual([]);
      expect(plan.html).toBe(disk.read(PAGE));
      expect(plan.entry).toBe(disk.read(ENTRY));
      expect(plan.early).toBe(plan.earlyRel ? disk.read(plan.earlyRel) : null);
    });

    it("after a merge that conflicts on the page, main's page and one new tag make the entry again, the new file in place", () => {
      /* Main's page as it was before the entry: the generator's block put back into one module tag per file, each
         with the comment the entry carries for it. */
      const items = readEntry(disk.read(ENTRY), ENTRY).items;
      const page = disk.read(PAGE);
      const block =
        /( *)<!-- The page's files run from one module[^\n]*\n *<script[^\n]*entry-guard[^\n]*\n *<script[^\n]*data-fv-entry><\/script>\n/;
      const indent = page.match(block)[1];
      const tag = rel => `${indent}<script type="module" src="${prefix}${rel}"></script>\n`;
      const tags = items.map(i => i.notes.map(n => `${indent}<!-- ${n} -->\n`).join('') + tag(i.rel));
      const fresh = `${folder}/new-part.js`;
      const at = Math.min(100, items.length >> 1);
      const mains = page.replace(block, () => [...tags.slice(0, at), tag(fresh), ...tags.slice(at)].join(''));
      expect(mains.match(/type="module"/g)).toHaveLength(items.length + 1);
      const plan = planEntry(
        overlay(
          disk,
          new Map([
            [PAGE, mains],
            [fresh, 'export {};\n'],
          ]),
        ),
        PAGE,
      );
      expect(plan.refusals).toEqual([]);
      expect(plan.dropped).toEqual([]);
      expect(plan.run).toEqual([...items.slice(0, at).map(i => i.rel), fresh, ...items.slice(at).map(i => i.rel)]);
      expect(plan.html).toBe(page);
      expect(plan.early).toBe(plan.earlyRel ? disk.read(plan.earlyRel) : null);
      expect(plan.entry.replace("import './new-part.js';\n", '')).toBe(disk.read(ENTRY));
      expect(
        plan.entry
          .split('\n')
          .filter(l => l.startsWith('import '))
          .indexOf("import './new-part.js';"),
      ).toBe(at);
    });
  });

describe('the tests read the entries', () => {
  const disk = diskRepo(process.cwd());

  it("tests/setup-mobile.js's list is the phone's entry's, read the generator's way", () => {
    const ENTRY = 'teacher-mobile/entry.js';
    expect(entryFiles(ENTRY)).toEqual(readEntry(disk.read(ENTRY), ENTRY).items.map(i => i.rel));
    expect(fs.readFileSync('tests/setup-mobile.js', 'utf-8')).toContain(
      'for (const file of phoneTestFiles()) await loadModule(file);',
    );
  });

  it("the student page's test context runs its classic tags, then its entry's files, and not the guard", () => {
    const ENTRY = 's/entry.js';
    const files = readEntry(disk.read(ENTRY), ENTRY).items.map(i => i.rel);
    expect(studentPageScripts()).toEqual([
      'shared/motion-safety.js',
      'shared/audio-squeeze-pcm.js',
      'shared/audio-squeeze-stream.js',
      ...files,
    ]);
  });

  it("tests/setup.js loads the desktop's entry, less the files it names as left out, then the later ones", () => {
    const ENTRY = 'teacher/entry.js';
    const files = readEntry(disk.read(ENTRY), ENTRY).items.map(i => i.rel);
    expect(desktopFiles()).toEqual(files);
    // Each name left out is one the entry imports, and no later one is: a stale name fails here.
    expect([...DESKTOP_LEFT_OUT].filter(f => !files.includes(f))).toEqual([]);
    expect(DESKTOP_LATER.filter(f => files.includes(f))).toEqual([]);
    expect(desktopTestFiles()).toEqual([...files.filter(f => !DESKTOP_LEFT_OUT.has(f)), ...DESKTOP_LATER]);
    expect(fs.readFileSync('tests/setup.js', 'utf-8')).toContain('for (const file of desktopTestFiles()) {');
    expect(fs.readFileSync('tests/setup.js', 'utf-8')).not.toMatch(/^await loadModule\('/m);
  });

  /* What a page loads is its tags and every file its entry reaches: a check reads both (tests/helpers/entry-files.js
     pageFiles). The teacher pages run Sentry's setup first and nothing from another site. */
  it('each page runs its classic tags, then its entry and all it reaches, and nothing from another site', () => {
    for (const page of ['teacher/app.html', 'teacher-mobile/index.html', 'login.html', 'health.html']) {
      const files = pageFiles(page);
      expect(files[0], page).toBe('shared/sentry-init.js');
      expect(files.outside, page).toEqual([]);
      expect(files, page).toEqual(expect.arrayContaining(entryFiles(entryRelOf(page))));
    }
    expect(pageFiles('teacher/app.html').length).toBeGreaterThan(488);
    const withCdn = rel =>
      rel === 'shared/health-entry.ts'
        ? fs
            .readFileSync(rel, 'utf-8')
            .replace("import './app-level.ts';", "import './app-level.ts';\nimport 'https://cdn.example.com/x.js';")
        : fs.readFileSync(rel, 'utf-8');
    expect(pageFiles('health.html', withCdn).outside).toEqual(['https://cdn.example.com/x.js']);
  });

  it('the other pages can be read for their dry run', () => {
    for (const page of ENTRY_PAGES.slice(2)) expect(reportLines(planEntry(disk, page))[0]).toMatch(/^(READY|REFUSED) /);
  });
});

/* A split's new module (scripts/split/cut.mjs) goes into each entry that imports the file it was cut from, right
   before it: where its tag went before the entries. */
describe("a split's new file in the entries", () => {
  const disk = diskRepo(process.cwd());
  const read = rel => disk.read(rel);

  it('goes right before the file it came from, in every entry that imports that file, and nowhere else', () => {
    const out = entriesWithPiece(read, 'shared/student-voice.ts', 'shared/student-voice-quote.js');
    expect(out.map(e => e.entryRel).sort()).toEqual(['teacher-mobile/entry.js', 'teacher/entry.js']);
    for (const { entryRel, text } of out) {
      const before = readEntry(read(entryRel), entryRel).items.map(i => i.rel);
      const after = readEntry(text, entryRel);
      expect(after.problems).toEqual([]);
      const at = before.indexOf('shared/student-voice.ts');
      expect(after.items.map(i => i.rel)).toEqual([
        ...before.slice(0, at),
        'shared/student-voice-quote.js',
        ...before.slice(at),
      ]);
    }
  });

  it("goes above the file's own comment lines, which stay with it", () => {
    // teacher/entry.js carries a comment above outbox-store.js's import.
    const [desk] = entriesWithPiece(read, 'shared/outbox-store.ts', 'shared/outbox-first.js').filter(
      e => e.entryRel === 'teacher/entry.js',
    );
    const items = readEntry(desk.text, 'teacher/entry.js').items;
    const at = items.findIndex(i => i.rel === 'shared/outbox-store.ts');
    expect(items[at - 1]).toEqual({ rel: 'shared/outbox-first.js', notes: [] });
    expect(items[at].notes).toEqual(readEntry(read('teacher/entry.js'), 'teacher/entry.js').items[at - 1].notes);
    expect(items[at].notes.length).toBeGreaterThan(0);
  });

  it('leaves an entry that does not import the file, or imports the new one already', () => {
    expect(entriesWithPiece(read, 'teacher/router-imports-none.js', 'teacher/x.js')).toEqual([]);
    expect(entriesWithPiece(read, 'shared/student-voice.ts', 'shared/questionnaires.ts')).toEqual([]);
  });

  it('is read back by the generator unchanged: a second run keeps the line where it is', () => {
    const [desk] = entriesWithPiece(read, 'shared/student-voice.ts', 'shared/student-voice-quote.js').filter(
      e => e.entryRel === 'teacher/entry.js',
    );
    const now = overlay(
      disk,
      new Map([
        ['teacher/entry.js', desk.text],
        ['shared/student-voice-quote.js', 'export {};\n'],
      ]),
    );
    const plan = planEntry(now, 'teacher/app.html');
    expect(plan.refusals).toEqual([]);
    expect(plan.entry).toBe(desk.text);
    expect(plan.html).toBe(disk.read('teacher/app.html'));
  });
});

/* The phone's early list (docs/plans/es-modules-plan.md, "Early files"): its first files, through the session's
   restore, started by the guard the moment it runs; the entry imports the same files first. */
describe("the phone's early list, teacher-mobile/entry-early.js", () => {
  const disk = diskRepo(process.cwd());
  const PHONE = 'teacher-mobile/index.html';
  const EARLY_REL = 'teacher-mobile/entry-early.js';
  const read = rel => disk.read(rel);
  const run = entryFiles('teacher-mobile/entry.js');
  const early = entryFiles(EARLY_REL);
  const phoneWith = files => overlay(disk, new Map(Object.entries(files)));

  it("is the entry's first files, through shared/supabase.ts, and a generated list", () => {
    expect(EARLY[PHONE]).toBe('shared/supabase.ts');
    expect(early).toEqual(run.slice(0, run.indexOf('shared/supabase.ts') + 1));
    expect(early).toEqual(expect.arrayContaining(['shared/outbox-store.ts', 'shared/loading-screen.ts']));
    expect(isGeneratedList(disk.read(EARLY_REL))).toBe(true);
  });

  it('runs as the first part of the run order: the list first, then the entry, is the entry alone', () => {
    const alone = runOrder(run, read);
    expect(runOrder([...early, ...run], read)).toEqual(alone);
    expect(runOrder(early, read)).toEqual(alone.slice(0, runOrder(early, read).length));
  });

  it("the guard's tag names it, and the student page's names none", () => {
    expect(disk.read(PHONE)).toContain(
      '<script src="../shared/entry-guard.js" data-fv-early="../teacher-mobile/entry-early.js">',
    );
    expect(EARLY['s/index.html']).toBeUndefined();
    expect(disk.read('s/index.html')).not.toContain('data-fv-early');
    expect(planEntry(disk, 's/index.html').early).toBe(null);
  });

  it('is proved with the page, and the proof refuses it edited by hand or not named by the guard', () => {
    expect(proveEntry(disk, disk, PHONE).ok).toBe(true);
    const lines = disk.read(EARLY_REL).split('\n');
    const i = lines.indexOf("import '../shared/outbox-store.ts';");
    [lines[i], lines[i + 1]] = [lines[i + 1], lines[i]];
    expect(proveEntry(disk, phoneWith({ [EARLY_REL]: lines.join('\n') }), PHONE).lines.join('\n')).toMatch(
      new RegExp(`entry-early\\.js is not the entry's first ${early.length} files`),
    );
    const unnamed = disk.read(PHONE).replace(' data-fv-early="../teacher-mobile/entry-early.js"', '');
    expect(proveEntry(disk, phoneWith({ [PHONE]: unnamed }), PHONE).lines.join('\n')).toMatch(
      /the guard does not name teacher-mobile\/entry-early\.js/,
    );
    const named = disk
      .read('s/index.html')
      .replace('data-fv-words="student"', 'data-fv-words="student" data-fv-early="../s/entry-early.js"');
    expect(proveEntry(disk, phoneWith({ 's/index.html': named }), 's/index.html').lines.join('\n')).toMatch(
      /the guard names an early list, and s\/index.html has none/,
    );
  });

  it('EARLY_REACHES_LATE: an early file that imports a file the page runs later', () => {
    const plan = planEntry(
      phoneWith({ 'shared/loading-screen.ts': "import './data.ts';\n" + disk.read('shared/loading-screen.ts') }),
      PHONE,
    );
    expect(codes(plan)).toEqual(['EARLY_REACHES_LATE']);
    expect(plan.refusals[0].text).toMatch(/shared\/data\.ts/);
    expect(plan.html).toBe(null);
  });

  it('EARLY_PAGE_NOT_READ: the page goes on after its module tags', () => {
    const page = disk.read(PHONE).replace('  </body>', '    <div id="late-part"></div>\n  </body>');
    expect(codes(planEntry(phoneWith({ [PHONE]: page }), PHONE))).toEqual(['EARLY_PAGE_NOT_READ']);
  });

  it('EARLY_TAKEN: an early list the generator did not write', () => {
    expect(codes(planEntry(phoneWith({ [EARLY_REL]: "import '../shared/html.ts';\n" }), PHONE))).toEqual([
      'EARLY_TAKEN',
    ]);
  });

  it('EARLY_IMPORTS_AT_LOAD: an early file (or one it imports) that calls import() as it loads', () => {
    const top = phoneWith({
      'shared/loading-screen.ts': "import('./data.ts');\n" + disk.read('shared/loading-screen.ts'),
    });
    expect(codes(planEntry(top, PHONE))).toEqual(['EARLY_IMPORTS_AT_LOAD']);
    const deep = phoneWith({ 'shared/outbox-idb.ts': "import('./data.ts');\n" + disk.read('shared/outbox-idb.ts') });
    expect(planEntry(deep, PHONE).refusals.map(r => r.text)).toEqual([
      'shared/outbox-idb.ts calls import() as it loads',
    ]);
    // One called later, from a function nothing calls as the file loads, is fine.
    const later = phoneWith({
      'shared/loading-screen.ts':
        "export function later() { return import('./data.ts'); }\n" + disk.read('shared/loading-screen.ts'),
    });
    expect(codes(planEntry(later, PHONE))).toEqual([]);
  });

  it("an inline script after the module tags that shares a name with an early file; the phone's own does not", () => {
    const offered = [...offeredBy(codeOf('shared/html.ts', disk.read('shared/html.ts')))][0];
    const inline = code =>
      phoneWith({
        [PHONE]: disk.read(PHONE).replace('  </body>', `    <script>\n      ${code}\n    </script>\n  </body>`),
      });
    expect(planEntry(inline(`var x = window.${offered};`), PHONE).refusals).toEqual([
      {
        code: 'EARLY_SETS_FOR_CLASSIC',
        text: `the inline script after the module tags reads ${offered} (from shared/html.ts) as it loads`,
      },
    ]);
    // The phone's: it registers the service worker at DOMContentLoaded, and reads window and navigator only.
    const html = disk.read(PHONE);
    const own = html.slice(html.indexOf('data-fv-entry></script>'));
    expect(own).toContain("navigator.serviceWorker.register('/sw.js')");
    expect(planEntry(disk, PHONE).refusals).toEqual([]);
  });

  it('EARLY_READS_CLASSIC and EARLY_SETS_FOR_CLASSIC: a classic defer tag that used to run before the early files', () => {
    const offered = [...offeredBy(codeOf('shared/html.ts', disk.read('shared/html.ts')))][0];
    expect(offered).toBeTruthy();
    const withClassic = text =>
      phoneWith({
        [PHONE]: disk
          .read(PHONE)
          .replace(
            '    <script src="../vendor/supabase.min.js"></script>',
            '    <script defer src="../shared/fake-classic.js"></script>\n    <script src="../vendor/supabase.min.js"></script>',
          ),
        'shared/fake-classic.js': text,
      });
    const reads = withClassic('window.FakeClassic = 1;\n');
    const readsIt = overlay(
      reads,
      new Map([['shared/html.ts', 'var fake = window.FakeClassic;\n' + disk.read('shared/html.ts')]]),
    );
    expect(codes(planEntry(readsIt, PHONE))).toEqual(['EARLY_READS_CLASSIC']);
    expect(codes(planEntry(withClassic(`var x = window.${offered};\n`), PHONE))).toEqual(['EARLY_SETS_FOR_CLASSIC']);
    expect(codes(planEntry(withClassic('var y = 1;\n'), PHONE))).toEqual([]);
  });
});

/* A page with no loading screen of its own (the sign-in and health pages): the generator links the stylesheet the
   guard's screen needs in its head, so the screen is styled even when the connection drops after the page arrives. */
describe("the guard's stylesheet in a page's head", () => {
  const disk = diskRepo(process.cwd());

  it("the sign-in and health pages link it, marked as the generator's, and a second run keeps one", () => {
    expect(disk.read('login.html')).toContain(
      '<link rel="stylesheet" href="shared/loading-screen.css" data-fv-guard-styles />',
    );
    expect(disk.read('health.html')).toContain(
      '<link rel="stylesheet" href="/shared/loading-screen.css" data-fv-guard-styles />',
    );
    for (const page of ['login.html', 'health.html']) {
      const html = planEntry(disk, page).html;
      expect(html).toBe(disk.read(page));
      expect(html.match(/loading-screen\.css/g)).toHaveLength(1);
      expect(html.indexOf('data-fv-guard-styles')).toBeLessThan(html.indexOf('</head>'));
    }
  });

  it('a page that links it already gets no second link', () => {
    for (const page of ['teacher/app.html', 'teacher-mobile/index.html', 's/index.html'])
      expect(disk.read(page)).not.toContain('data-fv-guard-styles');
  });

  it('the proof refuses a page without it', () => {
    const bare = disk
      .read('login.html')
      .replace(/ *<!-- The guard's screen[^\n]*\n *<link[^\n]*data-fv-guard-styles[^\n]*\n/, '');
    expect(bare).not.toContain('loading-screen.css');
    const lines = proveEntry(disk, overlay(disk, new Map([['login.html', bare]])), 'login.html').lines.join('\n');
    expect(lines).toMatch(/does not link shared\/loading-screen\.css/);
  });
});

/* The desktop's early list: as the phone's, its first files through the session's restore. */
describe("the desktop's early list, teacher/entry-early.js", () => {
  const disk = diskRepo(process.cwd());
  const read = rel => disk.read(rel);
  const run = entryFiles('teacher/entry.js');
  const early = entryFiles('teacher/entry-early.js');

  it("is the entry's first files, through shared/supabase.ts: the outbox's store and the loading line among them", () => {
    expect(EARLY['teacher/app.html']).toBe('shared/supabase.ts');
    expect(early).toEqual(run.slice(0, run.indexOf('shared/supabase.ts') + 1));
    expect(early).toEqual(expect.arrayContaining(['shared/outbox-store.ts', 'shared/loading-screen.ts']));
    expect(isGeneratedList(disk.read('teacher/entry-early.js'))).toBe(true);
  });

  it('runs as the first part of the run order, and the guard names it', () => {
    expect(runOrder([...early, ...run], read)).toEqual(runOrder(run, read));
    expect(disk.read('teacher/app.html')).toContain(
      '<script src="/shared/entry-guard.js" data-fv-early="/teacher/entry-early.js"></script>',
    );
    expect(proveEntry(disk, disk, 'teacher/app.html').ok).toBe(true);
  });

  it('the sign-in and health pages have none', () => {
    for (const page of ['login.html', 'health.html']) {
      expect(EARLY[page]).toBeUndefined();
      expect(disk.read(page)).not.toContain('data-fv-early');
    }
  });
});
