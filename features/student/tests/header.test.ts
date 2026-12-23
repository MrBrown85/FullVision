import { expect, it } from 'vitest';
import { designationTip, neighbours } from '../model/header.ts';
import { studentCalled } from './made.ts';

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
  const [ana, ben, cy] = [studentCalled('ana'), studentCalled('ben'), studentCalled('cy')];
  expect(neighbours([ana, ben, cy], ben.id)).toEqual({ before: ana, after: cy });
  expect(neighbours([ana, ben, cy], ana.id)).toEqual({ before: null, after: ben });
  expect(neighbours([ana, ben, cy], cy.id)).toEqual({ before: ben, after: null });
});
