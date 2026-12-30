/**
 * The teacher's Work Together styles (teacher-mobile/team.css) and the student page's (s/team.css) share no class name.
 * They never load on one page today, but the teacher's phone loads student files for Bulletins, and a shared
 * name would restyle one with the other's rules.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const classes = file => {
  const css = readFileSync(resolve(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  return new Set([...css.matchAll(/\.([A-Za-z_][\w-]*)/g)].map(m => m[1]).filter(n => !/^\d/.test(n)));
};

describe('team.css class names', () => {
  it('the teacher’s and the student’s share none', () => {
    const student = classes('s/team.css');
    const shared = [...classes('teacher-mobile/team.css')].filter(n => student.has(n));
    expect(shared).toEqual([]);
  });
});
