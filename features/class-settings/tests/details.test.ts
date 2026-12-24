import { expect, it } from 'vitest';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import { toClassId } from '../../../data-api/ids.ts';
import { detailBoxes, detailRefusalSays } from '../model/details.ts';

const CLASS: ClassDetails = {
  id: toClassId('c1'),
  firstId: 'c1',
  name: 'Science 8',
  block: 'Lunch club',
  blockLabel: 'Lunch club',
  grade: '8',
  description: '',
  lateWork: 'A week.',
  archived: false,
  colour: '',
  problem: null,
  students: null,
};

it('has the tab’s boxes in order, with their examples (O1, O4, O6, O7, O9)', () => {
  expect(detailBoxes(CLASS).map(({ id, name, text, example }) => [id, name, text, example])).toEqual([
    ['name', 'Class Name', 'Science 8', ''],
    ['grade', 'Grade Level', '8', 'e.g. 10-12'],
    ['block', 'Other Block or Group', 'Lunch club', 'Other, e.g. Lunch club'],
    ['description', 'Description', '', 'Optional course description…'],
    ['lateWork', 'Late Work Policy', 'A week.', 'e.g. Late assignments lose 10% per day, up to 3 days.'],
  ]);
  expect(detailBoxes({ ...CLASS, block: 'A' }).find(({ id }) => id === 'block')).toMatchObject({
    text: '',
    longest: 24,
  });
});

it('needs only the name (O2)', () => {
  expect(
    detailBoxes(CLASS)
      .filter(({ isOptional }) => !isOptional)
      .map(({ id }) => id),
  ).toEqual(['name']);
  expect(detailRefusalSays('blank name')).toBe('A class needs a name.');
});
