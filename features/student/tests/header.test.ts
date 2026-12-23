import { expect, it } from 'vitest';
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
  const [ana, ben, cy] = [{ id: 'ana' }, { id: 'ben' }, { id: 'cy' }];
  expect(neighbours([ana, ben, cy], 'ben')).toEqual({ before: ana, after: cy });
  expect(neighbours([ana, ben, cy], 'ana')).toEqual({ before: null, after: ben });
  expect(neighbours([ana, ben, cy], 'cy')).toEqual({ before: ben, after: null });
});
