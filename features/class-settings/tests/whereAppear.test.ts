import { expect, it } from 'vitest';
import { PLACES } from '../model/whereAppear.ts';

it('says that reports print one I Can statement, not two (Z16)', () => {
  expect(PLACES.find(({ id }) => id === 'iCan')?.about).toContain('The first one');
});
