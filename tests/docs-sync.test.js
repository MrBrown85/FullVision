/**
 * The docs say what the code does. docs/ARCHITECTURE.md names every phone
 * module, and no doc points sessions at the old work lists as current.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = rel => readFileSync(new URL('../' + rel, import.meta.url), 'utf-8');
const arch = read('docs/ARCHITECTURE.md');

describe('docs/ARCHITECTURE.md', () => {
  it('names every phone module', () => {
    const phone = readdirSync(new URL('../teacher-mobile/', import.meta.url)).filter(
      f => f.endsWith('.ts') && !f.endsWith('.d.ts'),
    );
    expect(phone.length).toBeGreaterThan(0);
    expect(phone.filter(f => !arch.includes(f))).toEqual([]);
  });

  it('names the boot RPC the app calls', () => {
    expect(read('shared/data-class-loading.ts')).toContain("'get_class_bundle'");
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

describe('docs/status/', () => {
  it('is one file per feature, named in lowercase with hyphens and titled on its first line', () => {
    const bad = mdFiles('docs/status').filter(
      f => !/^[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(f) || !/^# \S/.test(firstLine('docs/status/' + f)),
    );
    expect(bad).toEqual([]);
    expect(mdFiles('docs/status').length).toBeGreaterThan(0);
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
