import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { designationTip, neighbours } from '../model/header.ts';

it('says in full what a designation is, and what it asks for (C2)', () => {
  const autism = {
    words: '',
    code: 'G',
    name: 'Autism Spectrum Disorder',
    isLowIncidence: true,
    needsIep: true,
    isModified: false,
  };
  expect(designationTip(autism)).toBe('G — Autism Spectrum Disorder · IEP Required');
  expect(designationTip({ ...autism, isModified: true })).toMatch(/ · IEP Required · Modified Program$/);
  expect(designationTip({ ...autism, needsIep: false })).toBe('G — Autism Spectrum Disorder');
});

it('has nobody past either end of the class (B2)', () => {
  const none = { colour: '', initials: '', name: '', shortName: '', firstName: '', lastName: '' };
  const of = (id: string): Student => ({
    ...none,
    id: toStudentId(id),
    pronouns: '',
    number: '',
    designations: [],
    flagged: false,
  });
  const [ana, ben, cy] = [of('ana'), of('ben'), of('cy')];
  expect(neighbours([ana, ben, cy], ben.id)).toEqual({ before: ana, after: cy });
  expect(neighbours([ana, ben, cy], ana.id)).toEqual({ before: null, after: ben });
  expect(neighbours([ana, ben, cy], cy.id)).toEqual({ before: ben, after: null });
});
