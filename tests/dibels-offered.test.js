/**
 * Where the DIBELS 8 Benchmark is offered (docs/DECISIONS.md, 2026-11-02):
 * classes linked to Social Studies 8 or any English Language Arts course,
 * so Humanities 8 (ELA 8 + SS 8) has it. Decided by the linked courses, not
 * the class name. DIBELS work only copies to classes that offer it.
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const BANK = JSON.parse(readFileSync(new URL('../curriculum_by_course.json', import.meta.url), 'utf8'));

describe('the classes offered DIBELS', () => {
  it('lists Social Studies 8 and every English Language Arts course in the bank', () => {
    const ela = Object.keys(BANK).filter(k => BANK[k].subject === 'English Language Arts');
    expect(ela.length).toBeGreaterThan(20);
    expect(DIBELS_COURSE_TAGS.slice().sort()).toEqual(['SS8'].concat(ela).sort());
    DIBELS_COURSE_TAGS.forEach(t => expect(BANK[t]).toBeTruthy());
  });

  it('goes by the linked courses', () => {
    expect(courseOffersDibels({ curriculumTags: ['ELA8', 'SS8'] })).toBe(true);
    expect(courseOffersDibels({ curriculumTags: ['SS8'] })).toBe(true);
    expect(courseOffersDibels({ curriculumTags: ['ES12'] })).toBe(true);
    expect(courseOffersDibels({ curriculumTags: ['EFP12'] })).toBe(true);
    expect(courseOffersDibels({ curriculumTags: ['SCI8'] })).toBe(false);
    expect(courseOffersDibels({ curriculumTags: ['SS9'] })).toBe(false);
    expect(courseOffersDibels({ curriculumTags: ['HIST12'] })).toBe(false);
    // An unlinked class isn't offered it, whatever its name.
    expect(courseOffersDibels({ name: 'Humanities 8' })).toBe(false);
    expect(courseOffersDibels(null)).toBe(false);
  });
});
