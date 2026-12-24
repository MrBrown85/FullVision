import { expect, it } from 'vitest';
import { PAGE_LABELS } from '../model/pageLabels.ts';

it('says nothing twice', () => {
  const said = Object.values(PAGE_LABELS);
  expect(new Set(said).size).toBe(said.length);
});
