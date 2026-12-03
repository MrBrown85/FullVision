/**
 * scripts/hooks/typecheck.mjs runs the type check after a Claude session's
 * edit and before a commit, so a type error is found when it is made. These
 * cases pin which files start it and what it says.
 */
import { describe, expect, it } from 'vitest';
import { afterEdit, beforeCommit, trimmed, watched } from '../scripts/hooks/typecheck.mjs';

const ROOT = '/repo';
const edit = file => ({ tool_name: 'Edit', tool_input: { file_path: file } });

describe('which files start the check', () => {
  it('app code, types and the type check settings', () => {
    for (const f of [
      'teacher/page-gradebook.js',
      'shared/calc.js',
      'teacher-mobile/shell.js',
      's/app.js',
      'types/globals.d.ts',
      'types/globals/teacher/grader-view.d.ts',
      'tsconfig.json',
      'scripts/typecheck-ratchet/small-files.json',
      'scripts/typecheck-ratchet/reports-comments.json',
    ])
      expect(watched(f), f).toBe(true);
  });
  it('not docs, styles, tests or scripts', () => {
    for (const f of [
      'docs/testing.md',
      'teacher/gradebook.css',
      'tests/calc.test.js',
      'e2e/x.spec.js',
      'scripts/build.mjs',
      'scripts/typecheck-ratchet/notes.md',
    ])
      expect(watched(f), f).toBe(false);
  });
});

describe('after an edit', () => {
  it('says nothing when the check is clean', () => {
    expect(afterEdit(edit('/repo/shared/calc.js'), { root: ROOT, run: () => '' })).toBe('');
  });
  it('hands the errors back, naming the file', () => {
    const msg = afterEdit(edit('/repo/shared/calc.js'), { root: ROOT, run: () => 'shared/calc.js(3,1): error TS2322' });
    expect(msg).toContain('after editing shared/calc.js');
    expect(msg).toContain('error TS2322');
  });
  it('does not run for a file the check does not read, or outside the repo', () => {
    let ran = false;
    const run = () => ((ran = true), 'error');
    expect(afterEdit(edit('/repo/docs/testing.md'), { root: ROOT, run })).toBe('');
    expect(afterEdit(edit('/elsewhere/shared/calc.js'), { root: ROOT, run })).toBe('');
    expect(ran).toBe(false);
  });
  it('lets the edit stand when the check cannot run', () => {
    expect(afterEdit(edit('/repo/shared/calc.js'), { root: ROOT, run: () => null })).toBe('');
  });
});

describe('before a commit', () => {
  it('stops a commit with a type error', () => {
    const msg = beforeCommit(['teacher/ui.js', 'docs/x.md'], { root: ROOT, run: () => 'error TS2552' });
    expect(msg).toContain('Commit stopped');
  });
  it('does not run for a commit of docs alone', () => {
    let ran = false;
    expect(beforeCommit(['docs/x.md'], { root: ROOT, run: () => ((ran = true), 'error') })).toBe('');
    expect(ran).toBe(false);
  });
});

it('keeps a long list of errors to 40 lines', () => {
  const text = Array.from({ length: 100 }, (_, i) => 'error ' + i).join('\n');
  const out = trimmed(text).split('\n');
  expect(out).toHaveLength(41);
  expect(out[40]).toBe('… and 60 more lines.');
});
