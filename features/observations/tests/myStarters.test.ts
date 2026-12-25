import { expect, it } from 'vitest';
import { toTagId } from '../../../data-api/ids.ts';
import { addStarter } from '../../../data-api/observations.ts';
import { readMyStarters } from '../../../data-api/starters.ts';
import { deleteWords, formOf } from '../model/myStarters.ts';

it('opens a form with what the starter has, or with nothing (K9)', () => {
  const kind = {
    text: 'Kind to a new student',
    type: 'strength',
    context: null,
    tagIds: [toTagId('respect')],
  } as const;
  addStarter(kind);
  expect(formOf(readMyStarters()[0] ?? null)).toEqual(kind);
  expect(formOf(null)).toEqual({ text: '', type: null, context: null, tagIds: [] });
});

it('asks before it deletes one, in today’s words (K11)', () => {
  expect(deleteWords('Kind')).toBe(
    'Delete “Kind” from all your classes? Observations already written with it stay as they are.',
  );
});
