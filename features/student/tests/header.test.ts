import { expect, it } from 'vitest';
import { commentsAddress, factsOf, neighbours, pageAddress, tagsOf } from '../model/header.ts';
import { toClassId } from '../../../data-api/ids.ts';
import { studentCalled } from './made.ts';

const autism = {
  words: '',
  code: 'G',
  name: 'Autism Spectrum Disorder',
  isLowIncidence: true,
  needsIep: true,
  isModified: false,
};

it('has a tag for each designation, saying in full what it asks for, then IEP and Modified once (C2 C3)', () => {
  const full = 'G — Autism Spectrum Disorder';
  const ell = { ...autism, code: 'ELL', name: 'English Learner', isLowIncidence: false, needsIep: false };
  const iep = { kind: 'iep', code: '', words: 'IEP', tip: '' };
  expect(tagsOf([autism, ell])).toEqual([
    { kind: 'low', code: 'G', words: autism.name, tip: `${full} · IEP Required` },
    { kind: 'plain', code: 'ELL', words: ell.name, tip: 'ELL — English Learner' },
    iep,
  ]);
  const both = tagsOf([
    { ...autism, isModified: true },
    { ...autism, code: 'Q' },
  ]);
  expect(both[0]?.tip).toBe(`${full} · IEP Required · Modified Program`);
  expect(both.slice(2)).toEqual([iep, { kind: 'modified', code: '', words: 'Modified', tip: '' }]);
});

it('gives the facts that are set, in order (C4)', () => {
  const student = { ...studentCalled('ana'), pronouns: 'she/her', number: '1234567' };
  expect(factsOf(student, 'Mar 4, 2012').map(({ kind }) => kind)).toEqual(['pronouns', 'number', 'birthday']);
  expect(factsOf({ ...student, number: '' }, '')).toEqual([{ kind: 'pronouns', text: 'she/her' }]);
});

it('knows where today’s FullVision has the same page and their comments (B3 B4 C10)', () => {
  const [eng, { id: ana }] = [toClassId('eng'), studentCalled('ana')];
  expect(commentsAddress(eng, ana)).toBe('/reports?course=eng&tab=questionnaire&student=ana');
  expect(pageAddress(eng, ana)).toBe('/student?course=eng&id=ana');
  expect(pageAddress(eng, ana, 'evidence', 'n&1')).toBe('/student?course=eng&id=ana&tab=evidence&ob=n%261');
});

it('has nobody past either end of the class (B2)', () => {
  const [ana, ben, cy] = [studentCalled('ana'), studentCalled('ben'), studentCalled('cy')];
  expect(neighbours([ana, ben, cy], ben.id)).toEqual({ before: ana, after: cy });
  expect(neighbours([ana, ben, cy], ana.id)).toEqual({ before: null, after: ben });
  expect(neighbours([ana, ben, cy], cy.id)).toEqual({ before: ben, after: null });
});
