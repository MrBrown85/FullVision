/** Tests of the old computer app (teacher/), from tests/docs-sync.test.js. They go with it. */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DESKTOP_ENTRY, desktopFiles } from './helpers/entry-files.js';

const read = rel => readFileSync(new URL('../' + rel, import.meta.url), 'utf-8');
const arch = read('docs/ARCHITECTURE.md');

describe('docs/ARCHITECTURE.md', () => {
  it('lists the shared scripts in the order the desktop runs them', () => {
    /* The page's classic tags run as it is read; then, in page order, its `defer` tags and its one module tag,
       teacher/entry.js, whose imports run in the order written (docs/plans/es-modules-plan.md, slice 10). */
    const tags = [...read('teacher/app.html').matchAll(/<script (defer |type="module" )?src="\/([^"]+)"/g)];
    const later = tags.filter(m => m[1]).flatMap(m => (m[2] === DESKTOP_ENTRY ? desktopFiles() : [m[2]]));
    const loaded = [...tags.filter(m => !m[1]).map(m => m[2]), ...later].filter(
      src => src.startsWith('shared/') || src.startsWith('vendor/'),
    );
    const section = arch.slice(
      arch.indexOf('Shared runtime modules load'),
      arch.indexOf('The phone loads the same list'),
    );
    // A bullet each, not numbered: a script added in the middle adds one line
    // instead of renumbering every line after it.
    const listed = [...section.matchAll(/^- .*?`((?:shared|vendor)\/[^`]+)`/gm)].map(m => m[1]);
    expect(section).not.toMatch(/^\d+\. /m);
    // Every shared script up to rubric-comments.js; later ones belong to features.
    const core = loaded.slice(0, loaded.indexOf('shared/rubric-comments.ts') + 1);
    expect(listed).toEqual(core);
  });

  it('names every desktop page module', () => {
    // The app's files are .ts since the rename (#2796); the phone's entry lists stay .js and are not modules to name.
    const pages = readdirSync(new URL('../teacher/', import.meta.url)).filter(f => /^page-.*\.ts$/.test(f));
    expect(pages.length).toBeGreaterThan(0);
    const missing = pages.filter(f => !arch.includes('`' + f + '`') && !arch.includes(f));
    expect(missing).toEqual([]);
  });
});
