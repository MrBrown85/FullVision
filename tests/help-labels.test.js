/**
 * Help pages quote the new app's labels word for word, and their steps, pictures and video agree
 * (docs/help-authoring.md). The rules are in scripts/help-checks.mjs, which scripts/help-walk.mjs runs too.
 * Rename a button and this names each page to put right.
 *
 * tests/help-old-pages.json lists the pages still written for the old computer app. Take a slug out when its page is
 * converted: from then on the page can't slip back.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { readArticles } from '../scripts/build-help.mjs';
import { pageFaults } from '../scripts/help-checks.mjs';

const OLD = JSON.parse(readFileSync(new URL('./help-old-pages.json', import.meta.url), 'utf-8'));
const isConverted = a => a.walk.length > 0 || a.kind === 'reference';

describe('help pages match the app', () => {
  for (const a of readArticles()) {
    if (OLD.includes(a.slug) && !isConverted(a)) it.todo(`${a.slug}: still on the old app`);
    else
      it(a.slug, () => {
        expect(pageFaults(a), `help/articles/${a.slug}.md`).toEqual([]);
      });
  }
});
