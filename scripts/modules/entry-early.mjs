// @ts-check
// scripts/modules/entry-early.mjs: what the entry generator (entry.mjs) checks before it gives a page an early list
// (docs/plans/es-modules-plan.md, "Early files"). The early list is the page's first files, which shared/entry-guard.js
// starts with import() the moment it runs; the entry imports the same files first, and a module runs once. That moves
// nothing in the order the files run, but it moves the early files themselves: they now run as soon as they arrive,
// which may be before the page has been read to its end and before the classic `defer` tags. So it refuses:
//
//   EARLY_NOT_IN_PAGE       the page's last early file (entry-page.mjs EARLY) is not one of the files it runs;
//   EARLY_REACHES_LATE      an early file imports, at any depth, a file the page lists after the early list: that file
//                           would run early too, unnamed by the list (the order itself cannot change);
//   EARLY_PAGE_NOT_READ     the page has more than script tags after its last module tag: an early file may run
//                           before the parser has reached it;
//   EARLY_READS_CLASSIC     an early file (or one it imports) reads, as it loads, a name a classic file sets that used to run before it
//                           (a `defer` tag, or one after the module tags) and may now run after it;
//   EARLY_SETS_FOR_CLASSIC  the other way round: such a classic file reads, as it loads, a name an early file sets,
//                           which it used to find unset. An inline script after the module tags counts as such a
//                           file too: it runs as the parser reaches it, which an early file may now come before (an
//                           inline script waits for a stylesheet still on its way);
//   EARLY_IMPORTS_AT_LOAD   an early file (or one it imports) calls import() as it loads: what it imports would start
//                           running early, with nothing to say where it falls in the page's order.
import { loadTimeUse, offeredBy, runOrder, setsWide } from './entry-checks.mjs';

/**
 * Why `page` cannot have the early list `early` (its first files, through `last`): [{ code, text }].
 * @param {string} html the page as it is
 * @param {{ kind: string, rel: string | null, end: number, content?: string }[]} tags the page's tags as they stand (entry-page.mjs
 *   readPage's), its entry's tag included
 * @param {string[]} run the files the page runs, in order
 * @param {string} last the page's last early file
 * @param {(rel: string) => string | null} read
 */
export function earlyRefusals(html, tags, run, last, read) {
  const at = run.indexOf(last);
  if (at < 0) return [{ code: 'EARLY_NOT_IN_PAGE', text: `${last} is not one of the files the page runs` }];
  const early = run.slice(0, at + 1);
  const out = [];
  /* The order cannot change: the list is the start of the entry's own list, and the browser runs a list's files
     (each one's imports first) in the same order whichever list it walks. What can change is what runs early: a
     file the early files import is early too, so one the page lists later would move ahead of the page being read
     and the classic files below. The list must hold what it pulls in. */
  const first = runOrder(early, read);
  const later = new Set(run.slice(at + 1));
  const pulled = first.filter(rel => later.has(rel));
  if (pulled.length)
    out.push({
      code: 'EARLY_REACHES_LATE',
      text: `the early files import ${pulled.join(', ')}, which the page lists later`,
    });

  const lastModule = tags.map(t => t.kind === 'module' || t.kind === 'entry').lastIndexOf(true);
  const afterModules = html.slice(tags[lastModule].end);
  const leftover = afterModules
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/(body|html)>/gi, '')
    .trim();
  if (leftover)
    out.push({
      code: 'EARLY_PAGE_NOT_READ',
      text: `the page goes on after its module tags (${leftover.slice(0, 60).replace(/\s+/g, ' ')}…)`,
    });

  for (const rel of first) {
    const src = read(rel);
    if (src !== null && loadTimeUse(src).dynamic)
      out.push({ code: 'EARLY_IMPORTS_AT_LOAD', text: `${rel} calls import() as it loads` });
  }

  const classics = tags.filter((t, i) => t.kind === 'deferred' || (t.kind === 'parse' && i > lastModule));
  for (const t of classics) {
    const text = t.rel ? read(t.rel) : /** @type {any} */ (t).content;
    const name = t.rel || 'the inline script after the module tags';
    if (!text) continue;
    const sets = setsWide(text);
    const reads = loadTimeUse(text).reads;
    for (const rel of first) {
      const src = read(rel);
      if (src === null) continue;
      const wanted = [...loadTimeUse(src).reads].filter(n => sets.has(n));
      if (wanted.length)
        out.push({
          code: 'EARLY_READS_CLASSIC',
          text: `${rel} reads ${wanted.join(', ')} (from ${name}) as it loads`,
        });
      const given = [...offeredBy(src)].filter(n => reads.has(n));
      if (given.length)
        out.push({
          code: 'EARLY_SETS_FOR_CLASSIC',
          text: `${name} reads ${given.join(', ')} (from ${rel}) as it loads`,
        });
    }
  }
  return out;
}
