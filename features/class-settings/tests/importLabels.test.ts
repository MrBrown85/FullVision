import { expect, it } from 'vitest';
import { IMPORT_LABELS } from '../model/importLabels.ts';

it('says nothing twice', () => {
  const said = Object.values(IMPORT_LABELS);
  expect(new Set(said).size).toBe(said.length);
});
