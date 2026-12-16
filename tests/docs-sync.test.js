/**
 * The docs say what the code does. docs/ARCHITECTURE.md's shared script
 * order is the order the desktop runs them (teacher/app.html, then teacher/entry.js), every page and phone module is named
 * there, and no doc points sessions at the old work lists as current.
 */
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
    const core = loaded.slice(0, loaded.indexOf('shared/rubric-comments.js') + 1);
    expect(listed).toEqual(core);
  });

  it('names every desktop page module and every phone module', () => {
    const pages = readdirSync(new URL('../teacher/', import.meta.url)).filter(f => /^page-.*\.js$/.test(f));
    const phone = readdirSync(new URL('../teacher-mobile/', import.meta.url)).filter(f => f.endsWith('.js'));
    const missing = [...pages, ...phone].filter(f => !arch.includes('`' + f + '`') && !arch.includes(f));
    expect(missing).toEqual([]);
  });

  it('names the boot RPC the app calls', () => {
    expect(read('shared/data.js')).toContain("'get_class_bundle'");
    expect(arch).toContain('get_class_bundle');
  });
});

describe('docs/DECISIONS.md', () => {
  it('links only to files in the repo', () => {
    const decisions = read('docs/DECISIONS.md');
    expect(decisions).not.toMatch(/`~\//);
    const broken = [...decisions.matchAll(/\]\(([^)#:]+)\)/g)]
      .map(m => m[1])
      .filter(link => {
        try {
          readFileSync(new URL('../docs/' + link, import.meta.url));
          return false;
        } catch (e) {
          return true;
        }
      });
    expect(broken).toEqual([]);
  });
});

describe('docs/DECISIONS.md is closed', () => {
  it('gains no entry dated after 2026-11-30: a new decision is its own file in docs/decisions/', () => {
    const late = [...read('docs/DECISIONS.md').matchAll(/^## .*\((\d{4}-\d{2}-\d{2})\)\s*$/gm)]
      .filter(m => m[1] > '2026-11-30')
      .map(m => m[0]);
    expect(late).toEqual([]);
  });
});

describe('docs/decisions/', () => {
  const files = readdirSync(new URL('../docs/decisions/', import.meta.url)).filter(f => f.endsWith('.md'));
  const entries = files.filter(f => f !== 'README.md');

  it('is one file per decision, named by its date and titled with the same date', () => {
    const bad = entries.filter(f => {
      const m = /^(\d{4}-\d{2}-\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.exec(f);
      if (!m || m[1] <= '2026-11-30') return true;
      const first = read('docs/decisions/' + f).split('\n')[0];
      return !first.startsWith('# ') || !first.endsWith('(' + m[1] + ')');
    });
    expect(bad).toEqual([]);
  });

  it('links only to files in the repo', () => {
    const broken = files.flatMap(f =>
      [...read('docs/decisions/' + f).matchAll(/\]\(([^)#:]+)\)/g)]
        .map(m => m[1])
        .filter(link => {
          try {
            readFileSync(new URL('../docs/decisions/' + link, import.meta.url));
            return false;
          } catch (e) {
            return true;
          }
        })
        .map(link => f + ' → ' + link),
    );
    expect(broken).toEqual([]);
  });
});

describe('the work list', () => {
  it('no doc calls codex.md or HANDOFF.md the current work list', () => {
    ['README.md', 'CLAUDE.md', 'docs/ARCHITECTURE.md'].forEach(rel => {
      expect(read(rel)).not.toMatch(/only (?:active|live) work list/i);
    });
  });
});

/* Lists that every pull request used to add to, split so two of them never
   edit the same lines (docs/decisions/2026-12-01-conflict-proof-shared-files.md).
   Each folder is the list; these hold that nothing is added back to the old
   single file, and that each entry is named and titled the same way. */
const mdFiles = dir =>
  readdirSync(new URL('../' + dir + '/', import.meta.url)).filter(f => f.endsWith('.md') && f !== 'README.md');
const firstLine = rel => read(rel).split('\n')[0];

describe('docs/STATUS.md is closed to entries', () => {
  it('keeps only the two pointers: a feature goes in docs/status/, a release in docs/releases/', () => {
    const status = read('docs/STATUS.md');
    const bullets = status.split('\n').filter(l => /^\s*[-*] /.test(l));
    expect(bullets.map(l => l.split(':**')[0])).toEqual(['- **What is built', '- **What is released']);
    expect(status).not.toMatch(/The last release|merged into `production` was/);
  });
});

describe('docs/status/', () => {
  it('is one file per feature, named in lowercase with hyphens and titled on its first line', () => {
    const bad = mdFiles('docs/status').filter(
      f => !/^[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(f) || !/^# \S/.test(firstLine('docs/status/' + f)),
    );
    expect(bad).toEqual([]);
    expect(mdFiles('docs/status').length).toBeGreaterThan(0);
  });
});

describe('docs/releases/', () => {
  it('is one file per release, named by its day and pull request and titled with both', () => {
    const files = mdFiles('docs/releases');
    const bad = files.filter(f => {
      const m = /^(\d{4}-\d{2}-\d{2})-(\d+)\.md$/.exec(f);
      return !m || firstLine('docs/releases/' + f) !== `# Release #${m[2]} (${m[1]})`;
    });
    expect(bad).toEqual([]);
    expect(files.length).toBeGreaterThan(0);
  });
});

describe('migrations/local-test/README.md is closed to sections', () => {
  it('gains no section: a migration’s rehearsal is its own file in migrations/local-test/sections/', () => {
    let fence = false;
    const sections = read('migrations/local-test/README.md')
      .split('\n')
      .filter(l => {
        if (/^```/.test(l)) fence = !fence;
        return !fence && /^## /.test(l);
      });
    expect(sections).toEqual(["## One file per migration's tests"]);
  });

  it('names each file by its day, titled on its first line', () => {
    const bad = mdFiles('migrations/local-test/sections').filter(
      f =>
        !/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(f) ||
        !/^# \S/.test(firstLine('migrations/local-test/sections/' + f)),
    );
    expect(bad).toEqual([]);
  });
});
