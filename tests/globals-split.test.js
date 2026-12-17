/**
 * The type check's globals, one file per source file.
 *
 * types/globals.d.ts was one list every pull request that added a module
 * appended to, so two of them collided at its end. Since 2026-12-01 what a file
 * sets is declared in types/globals/ at that file's own path
 * (types/globals/teacher/grader-view.d.ts for teacher/grader-view.ts), and
 * types/globals.d.ts keeps only what no one file owns
 * (docs/decisions/2026-12-01-conflict-proof-shared-files.md).
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');
const dir = path.join(root, 'types/globals');

function declFiles(rel = '') {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap(e => {
    const sub = rel ? rel + '/' + e.name : e.name;
    return e.isDirectory() ? declFiles(sub) : [sub];
  });
}

/* Top-level names a .d.ts declares, and the members its `interface Window`
   blocks add. */
function declared(text) {
  const names = [...text.matchAll(/^(?:declare (?:var|let|const|function)|type|interface) ([A-Za-z_$][\w$]*)/gm)]
    .map(m => m[1])
    .filter(n => n !== 'Window');
  const windowMembers = [...text.matchAll(/^interface Window \{\n([\s\S]*?)^\}/gm)].flatMap(m =>
    [...m[1].matchAll(/^ {2}([A-Za-z_$][\w$]*)\??\s*[:(]/gm)].map(x => 'window.' + x[1]),
  );
  return [...new Set([...names, ...windowMembers])].sort();
}

describe('types/globals/', () => {
  const files = declFiles();

  it('has one .d.ts per source file, at that file’s own path', () => {
    const bad = files.filter(
      f =>
        !f.endsWith('.d.ts') || !['.js', '.ts'].some(ext => fs.existsSync(path.join(root, f.replace(/\.d\.ts$/, ext)))),
    );
    expect(bad).toEqual([]);
  });

  it('declares globals only: no import or export at the top of a file', () => {
    const modules = files.filter(f => /^(?:import|export)\b/m.test(fs.readFileSync(path.join(dir, f), 'utf8')));
    expect(modules).toEqual([]);
  });

  it('is read by tsconfig.json through a glob, not a list', () => {
    const tsconfig = JSON.parse(fs.readFileSync(path.join(root, 'tsconfig.json'), 'utf8'));
    expect(tsconfig.include).toContain('types/**/*.d.ts');
  });
});

describe('types/globals.d.ts', () => {
  it('gains no global a source file owns: a new one goes in types/globals/<its file>.d.ts', () => {
    const core = declared(fs.readFileSync(path.join(root, 'types/globals.d.ts'), 'utf8'));
    expect(core).toEqual([
      'FvSupabase',
      'FvSupabaseQuery',
      'RpcArgs',
      'RpcError',
      'RpcFunctions',
      'RpcName',
      'RpcNullable',
      'RpcResult',
      'V2UpsertCompetencyGroupParams',
      'V2UpsertModuleParams',
      'V2UpsertSectionParams',
      'V2UpsertSubjectParams',
      'V2UpsertTagParams',
      'window._CURRICULUM_DATA',
      'window.__ENV',
    ]);
  });
});
