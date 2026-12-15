// scripts/modules/entry-prove.mjs: entry.mjs --prove REF PAGE. The page at REF and the page and its entry now, read
// as the browser runs them. PROVED means:
//   - the page has exactly one module tag, its entry, marked data-fv-entry, with shared/entry-guard.js's classic tag
//     right before it (nothing between them), carrying the page's words (entry-page.mjs GUARD_WORDS);
//   - the entry imports the files the page ran at REF, the same files in the same order, each with the comment lines
//     its tag had, and holds nothing else (its text is exactly what the generator writes for that list);
//   - the classic tags are the same tags, attributes and inline text unchanged, in the same order, and the ones that
//     ran before the modules are still before the entry, the ones after still after it;
//   - nothing else in the page changed: the page at REF less its module tags and their comments is the page now less
//     the generator's three lines;
//   - at REF, nothing in entry-checks.mjs refused the page (a classic `defer` tag between modules that would now run
//     at another moment, an import cycle used as it loads);
//   - the modules run in the same order, every import followed (entry-checks.mjs runOrder), on both;
//   - on a page with early files (entry-page.mjs EARLY): the guard's tag names the early list (data-fv-early), the list
//     is exactly the entry's first files through the one EARLY names, and running it first and then the entry runs
//     the same modules in the same order as the entry alone. A page without them has no data-fv-early;
//   - the page links shared/loading-screen.css, which styles the guard's screen (the generator writes the link into a
//     page with no loading screen of its own), so the screen is styled even when the connection drops later.
import { srcPath } from '../split/plain.mjs';
import {
  EARLY,
  GUARD_STYLES,
  GUARD_WORDS,
  earlyRelOf,
  earlyText,
  entryRelOf,
  entryText,
  expanded,
  readPage,
} from './entry-page.mjs';
import { refusals, runOrder } from './entry-checks.mjs';

const classic = tags => tags.filter(t => t.kind === 'parse' || t.kind === 'deferred');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* The page's text less the ranges the generator owns. */
function rest(html, cut) {
  let out = '';
  let pos = 0;
  for (const r of cut) {
    out += html.slice(pos, r.from);
    pos = r.to;
  }
  return out + html.slice(pos);
}

/* Where the run of module tags ends among the classic tags: how many classic tags come before the last module. */
function classicBefore(tags, kinds) {
  const last = tags.map(t => kinds.includes(t.kind)).lastIndexOf(true);
  return classic(tags.slice(0, last + 1)).length;
}

/** { ok, lines } for one page. */
export function proveEntry(oldRepo, newRepo, page) {
  const problems = [];
  const oldHtml = oldRepo.read(page);
  const newHtml = newRepo.read(page);
  if (oldHtml === null || newHtml === null) return verdict(page, [`${page} is missing at one end`]);
  const entryRel = entryRelOf(page);
  const was = readPage(page, oldHtml, rel => oldRepo.read(rel));
  const now = readPage(page, newHtml, rel => newRepo.read(rel));
  for (const p of [...was.problems, ...now.problems]) problems.push(`${p.code}: ${p.text}`);

  const before = refusals(expanded(was), rel => oldRepo.read(rel));
  for (const r of before) problems.push(`at the old commit, ${r.code}: ${r.text}`);

  const modules = now.tags.filter(t => /^module$/i.test(t.attrs.type || ''));
  const entry = now.tags.find(t => t.kind === 'entry');
  if (modules.length !== 1 || !entry) problems.push(`${modules.length} module tags; one is wanted, ${entryRel}`);
  else if (!('data-fv-entry' in entry.attrs)) problems.push(`the entry tag has no data-fv-entry`);
  const guardAt = now.tags.findIndex(t => t.kind === 'guard');
  const entryAt = now.tags.indexOf(entry);
  if (guardAt < 0 || guardAt !== entryAt - 1 || newHtml.slice(now.tags[guardAt].end, entry.start).trim())
    problems.push('shared/entry-guard.js is not the tag right before the entry');
  else if ('defer' in now.tags[guardAt].attrs)
    problems.push('the guard is deferred: it must run while the page is read');
  else if ((now.tags[guardAt].attrs['data-fv-words'] || null) !== (GUARD_WORDS[page] || null))
    problems.push(`the guard's words are not ${page}'s (entry-page.mjs GUARD_WORDS)`);
  if (now.tags.filter(t => t.kind === 'guard').length > 1) problems.push('the guard has more than one tag');
  if (!newHtml.includes(GUARD_STYLES))
    problems.push(`the page does not link ${GUARD_STYLES}, which styles the guard's screen`);

  const oldRun = was.run.map(r => r.rel);
  const newRun = now.run.map(r => r.rel);
  if (!same(oldRun, newRun)) {
    const i = oldRun.findIndex((rel, k) => rel !== newRun[k]);
    const at = i < 0 ? Math.min(oldRun.length, newRun.length) : i;
    problems.push(
      `the files differ from number ${at + 1}: was ${oldRun[at] || 'nothing'}, now ${newRun[at] || 'nothing'}`,
    );
  } else if (!same(was.run, now.run)) problems.push('a comment above an import is not the one above its tag');
  const entryNow = newRepo.read(entryRel);
  if (entryNow !== entryText(page, entryRel, now.run)) problems.push(`${entryRel} holds more than its imports`);

  const shape = t => ({ attrs: t.attrs, content: t.content });
  if (!same(classic(was.tags).map(shape), classic(now.tags).map(shape))) problems.push('the classic tags changed');
  else if (classicBefore(was.tags, ['module', 'entry']) !== classicBefore(now.tags, ['entry']))
    problems.push('the entry is not where the last module tag was, among the classic tags');
  if (rest(oldHtml, was.cut) !== rest(newHtml, now.cut)) problems.push('the page changed outside its script tags');

  if (!problems.length) {
    const a = runOrder(oldRun, rel => oldRepo.read(rel));
    const b = runOrder(newRun, rel => newRepo.read(rel));
    if (!same(a, b)) problems.push('the modules run in another order');
  }
  if (!problems.length) problems.push(...earlyProblems(page, entryRel, now, newRepo, guardAt));
  return verdict(page, problems, oldRun.length, entryRel);
}

/* The early list, checked as the browser will run it: the list first, then the entry. */
function earlyProblems(page, entryRel, now, repo, guardAt) {
  const named = now.tags[guardAt].attrs['data-fv-early'];
  if (!EARLY[page]) return named === undefined ? [] : [`the guard names an early list, and ${page} has none`];
  const earlyRel = earlyRelOf(entryRel);
  if (named === undefined || srcPath(page, named) !== earlyRel) return [`the guard does not name ${earlyRel}`];
  const run = now.run.map(r => r.rel);
  const at = run.indexOf(EARLY[page]);
  if (at < 0) return [`${EARLY[page]} is not one of the files the page runs`];
  if (repo.read(earlyRel) !== earlyText(page, earlyRel, now.run.slice(0, at + 1)))
    return [`${earlyRel} is not the entry's first ${at + 1} files`];
  const read = rel => repo.read(rel);
  if (!same(runOrder([...run.slice(0, at + 1), ...run], read), runOrder(run, read)))
    return ['running the early list first changes the order the modules run in'];
  return [];
}

function verdict(page, problems, n, entryRel) {
  if (problems.length) return { ok: false, lines: problems.map(p => `NOT PROVED ${page}: ${p}`) };
  return {
    ok: true,
    lines: [`PROVED ${page}: ${entryRel} runs the page's ${n} module files in the same order, behind one module tag`],
  };
}
