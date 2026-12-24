import { expect, it } from 'vitest';
import { droppedSaid, scoresSaidOn } from '../model/relinkWords.ts';

it('says what replaced a course the Ministry dropped (K31, AA11)', () => {
  expect(droppedSaid('Humanities 8', ['ELA 8', 'SS 8'], true)).toBe(
    'Humanities 8 is no longer a BC curriculum course. Its courses are ticked below: ELA 8 and SS 8.',
  );
  expect(scoresSaidOn(1)).toBe('Has scores in 1 assessment.');
});
