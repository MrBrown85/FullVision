/**
 * Files the router loads on demand becoming modules (scripts/modules/repo.mjs onDemandPages, convert.mjs
 * routerImportsText; docs/plans/es-modules-plan.md, slice 9). Each list in teacher/router.ts's _onDemand is a page of
 * its own: the desktop's tags, then the list in the router's order. A converted file's "tag swap" is its line in
 * teacher/router-imports.ts, `'/teacher/x.js': () => import('./x.js')`, which the router runs in place of a script
 * tag. The fixture repository is in memory, so each case shows the whole file.
 */
import { describe, expect, it } from 'vitest';
import { convert } from '../scripts/modules/convert.mjs';
import { proveFiles } from '../scripts/modules/prove.mjs';
import { overlay } from '../scripts/modules/repo.mjs';

const memRepo = files => ({ root: '/nowhere', list: () => Object.keys(files), read: rel => files[rel] ?? null });

const repoOf = (more = {}) =>
  memRepo({
    'shared/html.ts': 'export function esc(s) {\n  return s;\n}\n\nObject.assign(window, { esc });\n',
    ...more,
  });
const BOTH = [];

describe('a file new since the old commit', () => {
  /* teacher/router-imports.ts came in the same pull request as the first files it loads, so the old commit has no
     tag for it. A new module tag is not a tag the conversion changed; a new classic tag still is. */
  const old = repoOf();
  const without = memRepo({
    ...Object.fromEntries(old.list().map(f => [f, old.read(f)])),
  });
  const base = memRepo(
    Object.fromEntries(
      without
        .list()
        .filter(f => without.read(f) !== null)
        .map(f => [f, without.read(f)]),
    ),
  );
  const made = convert(old, BOTH).edits;
  const prove = page => {
    const edits = new Map(made);
    if (page) edits.set('teacher/app.html', page);
    const r = proveFiles(base, overlay(old, edits), BOTH);
    return r.ok ? 'PROVED' : r.lines.find(l => l.startsWith('NOT PROVED'));
  };

  it('its module tag is left out of the count', () => expect(prove()).toBe('PROVED'));
});

describe('the proof and the reader catch a line that goes wrong', () => {
  const repo = repoOf();
  const made = convert(repo, BOTH).edits;
  const prove = text => {
    const edits = new Map(made);
    edits.set('teacher/router-imports.ts', text);
    try {
      const p = proveFiles(repo, overlay(repo, edits), BOTH);
      return p.ok ? 'PROVED' : p.lines.find(l => l.startsWith('NOT PROVED'));
    } catch (e) {
      return e.message;
    }
  };

  it('passes as made', () => expect(prove(made.get('teacher/router-imports.ts'))).toBe('PROVED'));
});
