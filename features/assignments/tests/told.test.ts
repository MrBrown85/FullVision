import { expect, it } from 'vitest';
import { done, refused, refusedOf } from '../model/told.ts';

it('says nothing where nothing changed, or where only the sync dot says it', () => {
  expect(done('Row filled', null)).toBeNull();
  expect(refused('')).toBeNull();
  expect(refusedOf({ saved: false, why: 'no room' })).toBeNull();
  expect(refusedOf({ saved: false, why: 'locked' })?.words).toContain('Take off Missing or Excused');
});
