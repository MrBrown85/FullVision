/**
 * Per-course-set wording (Colin, Nov 4: "each set of courses gets its own
 * wording"): data/bc-curriculum-sets.json (scripts/build-course-sets.mjs),
 * shipped as shared/bank-sets.js. Generate names a competency by its own
 * set's phrase and next step at the student's level, drafts the set's
 * strength, next-step and home sentences for the competencies the comment
 * is about, and verify() proves each by competency and level. A sensitive
 * set (abuse and exploitation) is never drafted from.
 */
import './setup.js';
import './helpers/page-names.js';
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

const data = JSON.parse(readFileSync('data/bc-curriculum-sets.json', 'utf-8'));
const ican = JSON.parse(readFileSync('data/bc-curriculum-ican.json', 'utf-8'));
const courses = JSON.parse(readFileSync('curriculum_by_course.json', 'utf-8'));

describe('the data (scripts/build-course-sets.mjs)', () => {
  const gradeOf = {};
  Object.values(courses).forEach(c =>
    c.categories.forEach(cat => cat.competencies.forEach(x => (gradeOf[x.id] = Number(c.grade)))),
  );

  it('puts every competency in exactly one set, at the band for its course grade', () => {
    const ids = Object.keys(ican).filter(k => !k.startsWith('_'));
    expect(Object.keys(data.competencies).sort()).toEqual(ids.sort());
    ids.forEach(id => {
      const key = data.competencies[id];
      expect(data.sets[key], id).toBeTruthy();
      const band = key.split('|')[1];
      if (band !== 'all') expect(band, id).toBe(gradeOf[id] >= 10 ? '10-12' : '8-9');
    });
  });

  it('every set sentence and phrase passes the vocabulary lint', () => {
    const bad = [];
    Object.keys(data.sets).forEach(k => {
      const x = data.sets[k];
      const all = x.strength.concat(Object.values(x.next), x.home ? [x.home] : []);
      all.forEach(t => CommentLint.findings(t).length && bad.push([k, t, CommentLint.findings(t)]));
      [x.phrase].concat(Object.values(x.next_steps)).forEach(t => {
        const f = CommentLint.findings('She can ' + t + '.');
        if (f.length) bad.push([k, t, f]);
      });
    });
    expect(bad).toEqual([]);
  });
});
