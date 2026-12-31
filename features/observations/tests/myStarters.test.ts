import { expect, it } from 'vitest';
import { deleteWords } from '../model/myStarters.ts';

it('asks before it deletes one (K11)', () => {
  expect(deleteWords('Kind')).toBe(
    'Delete “Kind” from all your classes? Observations already written with it stay as they are.',
  );
});
