import { describe, expect, it } from 'vitest';
import { findProblems, readLists, run, TSCONFIG_INCLUDE, TSCONFIG_EXCLUDE } from '../scripts/typecheck-ratchet.mjs';
import fs from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const TAG = '// @ts-check';
const base = () => ({
  lists: { 'small-files.json': ['shared/b.js'], 'phone.json': [] },
  files: [
    { path: 'shared/a.js', firstLine: TAG },
    { path: 'shared/b.js', firstLine: '(function () {' },
  ],
  tsconfig: { include: TSCONFIG_INCLUDE.slice(), exclude: TSCONFIG_EXCLUDE.slice() },
});

describe('type-check ratchet', () => {
  it('passes on the clean case', () => {
    expect(findProblems(base())).toEqual([]);
  });

  it('a new file with // @ts-check needs no list', () => {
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

  it('fails when a not-yet-checked file is checked but still listed', () => {
    const s = base();
    s.files[1].firstLine = TAG;
    const p = findProblems(s);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatch(
      /^shared\/b\.js is now type-checked\. Take it off "notYetChecked" in scripts\/typecheck-ratchet\/small-files\.json/,
    );
  });

  it('fails when a not-yet-checked file no longer exists', () => {
    const s = base();
    s.files = s.files.filter(f => f.path !== 'shared/b.js');
    const p = findProblems(s);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatch(/^shared\/b\.js is on the not-yet-checked list but no longer exists\. Remove it/);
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

  it('fails when a file is on two lists', () => {
    const s = base();
    s.lists['phone.json'] = ['shared/b.js'];
    const p = findProblems(s);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatch(/^shared\/b\.js is on two lists, .*small-files\.json and .*phone\.json/);
  });

  it('fails when a list is not a list of paths', () => {
    const s = base();
    s.lists['bad.json'] = undefined;
    expect(findProblems(s)).toEqual([expect.stringMatching(/bad\.json must hold "notYetChecked"/)]);
  });

  it('an empty list is a lane that is done', () => {
    const s = base();
    s.lists['small-files.json'] = [];
    s.files[1].firstLine = TAG;
    expect(findProblems(s)).toEqual([]);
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

  it('keeps one list per lane, each naming its lane, and every file on exactly one', () => {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    const lists = readLists(root);
    expect(Object.keys(lists).sort()).toEqual([
      'app-frame.json',
      'assignments-rubrics.json',
      'dashboard-class-settings.json',
      'data-layer-sign-in.json',
      'gradebook.json',
      'phone.json',
      'pilot.json',
      'reports-comments.json',
      'small-files.json',
      'student-page.json',
      'student-pages-observations.json',
    ]);
    const all = Object.values(lists).flat();
    expect(new Set(all).size).toBe(all.length);
    for (const name of Object.keys(lists)) {
      const list = JSON.parse(fs.readFileSync(resolve(root, 'scripts/typecheck-ratchet', name), 'utf8'));
      expect(typeof list.lane, name).toBe('string');
      expect(list.notYetChecked, name).toEqual([...list.notYetChecked].sort());
    }
  });

  it('the old single list is gone', () => {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    expect(fs.existsSync(resolve(root, 'scripts/typecheck-ratchet.json'))).toBe(false);
  });
});
