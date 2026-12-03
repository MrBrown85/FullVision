import { describe, expect, it } from 'vitest';
import { findProblems, run, TSCONFIG_INCLUDE, TSCONFIG_EXCLUDE } from '../scripts/typecheck-ratchet.mjs';
import fs from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const TAG = '// @ts-check';
const base = () => ({
  files: [
    { path: 'shared/a.js', firstLine: TAG },
    { path: 'shared/b.js', firstLine: TAG },
  ],
  tsconfig: { include: TSCONFIG_INCLUDE.slice(), exclude: TSCONFIG_EXCLUDE.slice() },
});

describe('type-check ratchet: every file is checked', () => {
  it('passes on the clean case', () => {
    expect(findProblems(base())).toEqual([]);
  });

  it('a new file with // @ts-check passes', () => {
    const s = base();
    s.files.push({ path: 'teacher/new.js', firstLine: TAG });
    expect(findProblems(s)).toEqual([]);
  });

  it('fails when a new file has no // @ts-check', () => {
    const s = base();
    s.files.push({ path: 'teacher/new.js', firstLine: '' });
    const p = findProblems(s);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatch(/^teacher\/new\.js does not start with \/\/ @ts-check/);
  });

  it('fails when a checked file loses // @ts-check', () => {
    const s = base();
    s.files[0].firstLine = "'use strict';";
    const p = findProblems(s);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatch(/^shared\/a\.js does not start with \/\/ @ts-check/);
  });

  it('lets a checked file be deleted', () => {
    const s = base();
    s.files = s.files.filter(f => f.path !== 'shared/a.js');
    expect(findProblems(s)).toEqual([]);
  });

  it('fails when tsconfig.json goes back to a list of files or leaves a folder out', () => {
    for (const change of [
      t => (t.files = ['shared/a.js']),
      t => (t.include = t.include.filter(g => g !== 's/**/*.js')),
      t => t.exclude.push('teacher/page-assignments.js'),
    ]) {
      const s = base();
      change(s.tsconfig);
      const p = findProblems(s);
      expect(p).toHaveLength(1);
      expect(p[0]).toMatch(/^tsconfig\.json must read the folders/);
    }
  });

  it('ignores exempt data files', () => {
    const s = base();
    s.files.push(
      { path: 'shared/bank-sets.js', firstLine: '' },
      { path: 'shared/seed-data.js', firstLine: '' },
      { path: 's/x.min.js', firstLine: '' },
    );
    expect(findProblems(s)).toEqual([]);
  });

  it('passes on the real repository', () => {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    expect(run(root)).toEqual([]);
  });

  it('the lane lists and the old single list are gone', () => {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    expect(fs.existsSync(resolve(root, 'scripts/typecheck-ratchet'))).toBe(false);
    expect(fs.existsSync(resolve(root, 'scripts/typecheck-ratchet.json'))).toBe(false);
  });
});
