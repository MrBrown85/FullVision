#!/usr/bin/env node
// scripts/modules/entry.mjs: gives a page one module tag, its entry (docs/plans/es-modules-plan.md, "Slice 10, As
// It Runs"). The page's module tags become one file that imports the same files in the same order
// (teacher-mobile/entry.js for the phone; entry-page.mjs entryRelOf names each page's), and the page loads that file
// with one `<script type="module">`. The classic tags (the vendor libraries, the scripts that run before the first
// paint, the workers' files) keep their places, all ahead of the entry, and shared/entry-guard.js goes right before
// it: with one entry, a file that fails to download stops every file, so the guard puts "FullVision Could Not Open"
// and Try Again where the hopping logo was.
//
//   node scripts/modules/entry.mjs teacher-mobile/index.html     write the entry, rewrite the page
//   node scripts/modules/entry.mjs --dry [PAGE…]                  what it would do (default: the five pages)
//   node scripts/modules/entry.mjs --prove REF PAGE…              the rewrite at REF..working tree is faithful
//
// It is re-runnable: on a page that has its entry already, the entry is read back into the list (with any module
// tag added since, in its place), so after a merge that conflicts on a page, take main's page and run it again. A
// second run changes nothing. It writes nothing when it refuses, and says why with a code and the next step:
// UNKNOWN_TAG, ENTRY_UNREADABLE, ENTRY_TAKEN, and the three in entry-checks.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { diskRepo, gitRepo } from './repo.mjs';
import { ENTRY_PAGES, GUARD, ENTRY_ATTR, entryRelOf, entryText, expanded, pageText, readPage } from './entry-page.mjs';
import { refusals } from './entry-checks.mjs';
import { proveEntry } from './entry-prove.mjs';

/** What to do for each refusal. */
export const NEXT = {
  UNKNOWN_TAG:
    'give the tag a plain shape (type="module" src, or a classic src with or without defer), or teach entry-page.mjs pageTags the new one',
  ENTRY_UNREADABLE: "make the entry only `import '…';` lines and its last statement again (entry-page.mjs readEntry)",
  ENTRY_TAKEN: 'the entry file exists but the page does not load it: move it, or put its tag back on the page',
  CLASSIC_READS_AT_LOAD:
    'make the classic file a module (convert.mjs), or move its tag above the first module tag if it can run first',
  CLASSIC_SETS_EARLY:
    'make the classic file a module (convert.mjs), or stop the module above it reading the name as it loads',
  IMPORT_CYCLE_AT_LOAD: 'break the cycle, or move the use into a function called after loading (entry-checks.mjs)',
  NO_MODULES: 'nothing to do: the page runs no module',
};

/** The page's rewrite: { page, entryRel, run, html, entry, refusals }. html and entry are null when refused. */
export function planEntry(repo, page) {
  const html = repo.read(page);
  if (html === null) throw new Error(`${page} is not there`);
  const entryRel = entryRelOf(page);
  const read = readPage(page, html, rel => repo.read(rel));
  const out = { page, entryRel, run: read.run.map(r => r.rel), html: null, entry: null, refusals: [...read.problems] };
  const hasEntryTag = read.tags.some(t => t.kind === 'entry');
  if (!hasEntryTag && repo.read(entryRel) !== null)
    out.refusals.push({ code: 'ENTRY_TAKEN', text: `${entryRel} is there, and ${page} has no tag for it` });
  if (!read.run.length) {
    out.refusals.push({ code: 'NO_MODULES', text: `${page} has no module tag` });
    return out;
  }
  if (!out.refusals.length) out.refusals.push(...refusals(expanded(read), rel => repo.read(rel)));
  if (out.refusals.length) return out;
  out.html = pageText(page, html, read);
  out.entry = entryText(page, entryRel, read.run);
  return out;
}

/** One page's report, as --dry prints it. */
export function reportLines(plan) {
  if (plan.refusals.length)
    return [
      `REFUSED ${plan.page}:`,
      ...plan.refusals.map(
        r => `  ${r.code}: ${r.text}\n    next: ${NEXT[r.code] || 'see scripts/modules/entry-checks.mjs'}`,
      ),
    ];
  return [`READY ${plan.page}: ${plan.run.length} module files → ${plan.entryRel}, one module tag, ${GUARD} before it`];
}

function main(argv) {
  const root = process.cwd();
  const repo = diskRepo(root);
  if (argv[0] === '--prove') {
    const [, ref, ...pages] = argv;
    if (!ref || !pages.length) return usage();
    const old = gitRepo(root, ref);
    let ok = true;
    for (const page of pages) {
      const r = proveEntry(old, repo, page);
      console.log(r.lines.join('\n'));
      ok &&= r.ok;
    }
    return ok ? 0 : 1;
  }
  const dry = argv[0] === '--dry';
  const pages = (dry ? argv.slice(1) : argv).filter(Boolean);
  if (!dry && !pages.length) return usage();
  let refused = false;
  for (const page of pages.length ? pages : ENTRY_PAGES) {
    const plan = planEntry(repo, page);
    console.log(reportLines(plan).join('\n'));
    if (!plan.html) {
      refused ||= plan.refusals.some(r => r.code !== 'NO_MODULES');
      continue;
    }
    if (dry) continue;
    const same = plan.html === repo.read(page) && plan.entry === repo.read(plan.entryRel);
    if (same) {
      console.log(`  unchanged: ${page} and ${plan.entryRel} are already as written`);
      continue;
    }
    fs.writeFileSync(path.join(root, page), plan.html);
    fs.writeFileSync(path.join(root, plan.entryRel), plan.entry);
    console.log(`  wrote ${page} and ${plan.entryRel}; the tag carries ${ENTRY_ATTR}`);
  }
  return refused && !dry ? 1 : 0;
}

function usage() {
  console.error('usage: entry.mjs PAGE… | --dry [PAGE…] | --prove REF PAGE…');
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname))
  process.exitCode = main(process.argv.slice(2));
