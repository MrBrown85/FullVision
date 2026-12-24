import { expect, it } from 'vitest';
import { starts } from '../model/starts.ts';

it('offers the six-point rubric only where the class has the guides (O16 O17)', () => {
  expect(starts([])).toHaveLength(3);
  const guide = { key: 'g', name: 'English 12: Composition', about: '' };
  expect(
    starts([guide])
      .map(({ name }) => name)
      .slice(3),
  ).toEqual(['Six-Point Rubric', guide.name]);
});
