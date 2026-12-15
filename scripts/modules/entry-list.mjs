// scripts/modules/entry-list.mjs: the files a page's entry module imports, read with a plain pattern and nothing
// else, for the tools that must stay light or cannot import the generator (scripts/lint-globals.mjs, which the
// generator's own helpers import; tests/setup-mobile.js). The entry is only `import '…';` lines and one last
// statement (scripts/modules/entry-page.mjs readEntry, which tests/entry-generator.test.js holds this to).
import path from 'node:path';

/** The attribute that marks a page's entry tag. */
export const ENTRY_ATTR = 'data-fv-entry';

/** The repo paths `text` (the entry at `entryRel`) imports, in order. */
export function entryImports(text, entryRel) {
  return [...text.matchAll(/^import '([^']+)';$/gm)].map(m =>
    path.posix.normalize(path.posix.join(path.posix.dirname(entryRel), m[1])),
  );
}

/** Whether a `<script …>` tag's text is a page's entry tag. */
export const isEntryTag = tag =>
  /\btype=["']?module\b/i.test(tag) && new RegExp('\\s' + ENTRY_ATTR + '(?=[\\s>=/])').test(tag);
