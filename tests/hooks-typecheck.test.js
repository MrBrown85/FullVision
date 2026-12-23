/**
 * scripts/hooks/typecheck.mjs runs the type check after a Claude session's
 * edit and before a commit, so a type error is found when it is made. These
 * cases pin which files start it and what it says.
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  afterEdit,
  afterShell,
  beforeCommit,
  folderOf,
  leftChanged,
  trimmed,
  watched,
  watchedNew,
  watchedSwift,
} from '../scripts/hooks/typecheck.mjs';

const ROOT = '/repo';
const edit = file => ({ tool_name: 'Edit', tool_input: { file_path: file } });

describe('which files start the check', () => {
  it('app code, types and the type check settings', () => {
    for (const f of [
      'teacher/page-gradebook.ts',
      'shared/calc.ts',
      'teacher-mobile/shell.ts',
      's/app.ts',
      'types/globals.d.ts',
      'types/globals/teacher/grader-view.d.ts',
      'tsconfig.json',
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
      'scripts/typecheck-ratchet.mjs',
    ])
      expect(watched(f), f).toBe(false);
  });
});

describe('after an edit', () => {
  it('says nothing when the check is clean', () => {
    expect(afterEdit(edit('/repo/shared/calc.ts'), { root: ROOT, run: () => '' })).toBe('');
  });
  it('hands the errors back, naming the file', () => {
    const msg = afterEdit(edit('/repo/shared/calc.ts'), { root: ROOT, run: () => 'shared/calc.ts(3,1): error TS2322' });
    expect(msg).toContain('after editing shared/calc.ts');
    expect(msg).toContain('error TS2322');
  });
  it('does not run for a file the check does not read, or outside the repo', () => {
    let ran = false;
    const run = () => ((ran = true), 'error');
    expect(afterEdit(edit('/repo/docs/testing.md'), { root: ROOT, run })).toBe('');
    expect(afterEdit(edit('/elsewhere/shared/calc.ts'), { root: ROOT, run })).toBe('');
    expect(ran).toBe(false);
  });
  it('lets the edit stand when the check cannot run', () => {
    expect(afterEdit(edit('/repo/shared/calc.ts'), { root: ROOT, run: () => null })).toBe('');
  });
});

describe('before a commit', () => {
  it('stops a commit with a type error', () => {
    const msg = beforeCommit(['teacher/ui.ts', 'docs/x.md'], { root: ROOT, run: () => 'error TS2552' });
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

describe("the rebuild's code", () => {
  const runNew = () => 'ui/a.ts:1:1: broken';
  const run = () => '';
  it('is watched by its own rules', () => {
    for (const f of [
      'app/main.tsx',
      'data-api/ids.ts',
      'features/gradebook/web/Grid.tsx',
      'ui/a.css',
      '.oxlintrc.json',
      'docs/plans/gradebook-parity.md',
    ])
      expect([watchedNew(f), watched(f)], f).toEqual([true, false]);
    expect(watchedNew('teacher/ui.ts')).toBe(false);
  });
  it('hands a broken rule back after an edit, and stops the commit', () => {
    expect(afterEdit(edit('/repo/ui/a.ts'), { root: ROOT, run, runNew })).toContain('ui/a.ts:1:1: broken');
    expect(beforeCommit(['ui/a.ts'], { root: ROOT, run, runNew })).toMatch(/^Commit stopped/);
    expect(beforeCommit(['ui/a.ts'], { root: ROOT, run, runNew: () => '' })).toBe('');
  });
});

describe("the apps' Swift", () => {
  const quiet = { root: ROOT, run: () => '', runNew: () => '' };
  it('is watched with its settings, and nothing else under ios/', () => {
    for (const f of ['ios/TeacherDesk/Sources/TeacherDesk/Desk.swift', 'ios/.swiftlint.yml', 'ios/lint.sh'])
      expect(watchedSwift(f), f).toBe(true);
    for (const f of ['ios/README.md', 'ios/TeacherApp.xcodeproj/project.pbxproj', 'shared/calc.ts'])
      expect(watchedSwift(f), f).toBe(false);
  });
  it('is linted after an edit and before a commit', () => {
    const runSwift = () => 'Desk.swift:9:1: error: Line Length Violation';
    expect(afterEdit(edit('/repo/ios/TeacherKit/A.swift'), { ...quiet, runSwift })).toContain('Line Length Violation');
    expect(beforeCommit(['ios/TeacherKit/A.swift'], { ...quiet, runSwift })).toMatch(
      /^Commit stopped\. The Swift checks/,
    );
    expect(beforeCommit(['ios/TeacherKit/A.swift'], { ...quiet, runSwift: () => null })).toBe('');
  });
});

describe('after a shell command', () => {
  it('checks what the command left changed, as an edit would', () => {
    const runNew = () => 'ui/a.ts:1:1: broken';
    expect(afterShell(['docs/x.md', 'ui/a.ts'], { root: ROOT, run: () => '', runNew })).toContain(
      'ui/a.ts:1:1: broken',
    );
    expect(afterShell(['docs/x.md'], { root: ROOT, run: () => 'error', runNew })).toBe('');
  });
  it('checks the worktree the command moved to, not the one the session is in', () => {
    const [session, builder] = ['a', 'b'].map(name => path.join(mkdtempSync(path.join(tmpdir(), 'fv-hook-')), name));
    mkdirSync(path.join(builder, 's'), { recursive: true });
    expect(folderOf('sed -i s/a/b/ s/app.ts', session)).toBe(session);
    expect(folderOf(`cd "${builder}" && npm test`, session)).toBe(builder);
    expect(folderOf(`cd ${builder}\n(cd s; ls)`, session)).toBe(path.join(builder, 's'));
    expect(folderOf('cd /not/there && ls', session)).toBe(session);
  });
  it('finds the changed files it checks, and knows when they have changed again', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'fv-hook-'));
    execFileSync('git', ['init', '-q'], { cwd: root });
    writeFileSync(path.join(root, 'notes.md'), 'x');
    expect(leftChanged(root).files).toEqual([]);
    writeFileSync(path.join(root, 'tsconfig.json'), '{}');
    const first = leftChanged(root);
    expect(first.files).toEqual(['tsconfig.json']);
    expect(leftChanged(root).stamp).toBe(first.stamp);
    utimesSync(path.join(root, 'tsconfig.json'), new Date(), new Date(Date.now() + 5000));
    expect(leftChanged(root).stamp).not.toBe(first.stamp);
  });
});
