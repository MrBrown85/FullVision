import { expect, it } from 'vitest';
import type { ResultRow } from '../../../data-api/resultRows.ts';
import { toRowId } from '../../../data-api/ids.ts';
import { FIRST_LOOK, rowsBy } from '../model/look.ts';

const rows = (name: string): readonly ResultRow[] => [
  { id: toRowId(name), name, levels: [], average: { text: '', level: 0 } },
];

it('shows work by its rubric first, and by competency where it has no rubric (D2)', () => {
  const [rubric, competency] = [rows('Voice'), rows('Communicating')];
  expect(rowsBy(FIRST_LOOK, rubric, competency)).toEqual({ by: 'rubric', rows: rubric, hasBoth: true });
  expect(rowsBy({ ...FIRST_LOOK, by: 'competency' }, rubric, competency).rows).toBe(competency);
  expect(rowsBy(FIRST_LOOK, [], competency)).toEqual({ by: 'competency', rows: competency, hasBoth: false });
});
