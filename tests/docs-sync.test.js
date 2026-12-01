/**
 * The docs say what the code does. docs/ARCHITECTURE.md's shared script
 * order matches teacher/app.html, every page and phone module is named
 * there, and no doc points sessions at the old work lists as current.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = rel => readFileSync(new URL('../' + rel, import.meta.url), 'utf-8');
const arch = read('docs/ARCHITECTURE.md');

describe('docs/ARCHITECTURE.md', () => {
  it("lists the shared scripts in teacher/app.html's order", () => {
    const loaded = [...read('teacher/app.html').matchAll(/<script src="\/([^"]+)"/g)]
      .map(m => m[1])
      .filter(src => src.startsWith('shared/') || src.startsWith('vendor/'));
    const section = arch.slice(
      arch.indexOf('Shared runtime modules load'),
      arch.indexOf('The phone loads the same list'),
    );
    const listed = [...section.matchAll(/^\d+\. .*?`((?:shared|vendor)\/[^`]+)`/gm)].map(m => m[1]);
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
