/** Tests of the old computer app (teacher/), from tests/entry-generator.test.js. They go with it. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { planEntry } from '../scripts/modules/entry.mjs';
import { proveEntry } from '../scripts/modules/entry-prove.mjs';
import { EARLY, entryRelOf, readEntry } from '../scripts/modules/entry-page.mjs';
import { isGeneratedList } from '../scripts/modules/entry-list.mjs';
import { runOrder } from '../scripts/modules/entry-checks.mjs';
import { diskRepo, overlay } from '../scripts/modules/repo.mjs';
import {
  DESKTOP_LATER,
  DESKTOP_LEFT_OUT,
  desktopFiles,
  desktopTestFiles,
  entryFiles,
  pageFiles,
} from './helpers/entry-files.js';

const REWRITTEN = [
  {
    name: 'the desktop',
    page: 'teacher/app.html',
    entry: 'teacher/entry.js',
    frozen: 'tests/fixtures/entry/teacher-app-tags.json',
    guard: '<script src="/shared/entry-guard.js" data-fv-early="/teacher/entry-early.js"></script>',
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

  it('the page runs its classic tags, then its entry and all it reaches, and nothing from another site', () => {
    const page = 'teacher/app.html';
    const files = pageFiles(page);
    expect(files[0]).toBe('shared/sentry-init.js');
    expect(files.outside).toEqual([]);
    expect(files).toEqual(expect.arrayContaining(entryFiles(entryRelOf(page))));
    expect(files.length).toBeGreaterThan(488);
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
});
