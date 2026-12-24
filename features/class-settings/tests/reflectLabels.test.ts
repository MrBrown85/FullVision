import { expect, it } from 'vitest';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';

it('says nothing twice', () => {
  const said = Object.values(REFLECT_LABELS);
  expect(new Set(said).size).toBe(said.length);
});
