import { expect, it, vi } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import { kindAdded, kindChoices } from '../model/kinds.ts';

vi.mock('../../../data-api/newAssessment.ts', async actual => ({
  ...(await actual<object>()),
  readFormStart: () => ({ scoring: null, lastRubricId: null, studentsSee: true, ownKinds: ['Debate'] }),
}));

const CLASS = toClassId('sci8');

it('adds a teacher’s own word once, and never a second Oral (K10 to K12)', () => {
  expect(kindAdded(CLASS, ' Socratic  Seminar ', 'written')).toBe('Socratic Seminar');
  expect(['debate', 'ORAL', 'audio', ' '].map(typed => kindAdded(CLASS, typed, 'written'))).toEqual([
    'Debate',
    'oral',
    'oral',
    null,
  ]);
  expect(kindChoices(CLASS, 'written').usual.map(({ id }) => id)).not.toContain('video');
  expect(kindChoices(CLASS, 'video').usual.map(({ name }) => name)).toContain('Video');
});
