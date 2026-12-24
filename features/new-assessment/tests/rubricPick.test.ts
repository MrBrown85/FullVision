import { expect, it, vi } from 'vitest';
import { readChoosable } from '../../../data-api/choosable.ts';
import { toAssessmentId, toClassId, toCompetencyId, toLinkedTagId, toRubricId } from '../../../data-api/ids.ts';
import { readRubrics } from '../../../data-api/newAssessment.ts';
import { readRubricUses } from '../../../data-api/wholeRubric.ts';
import { pickGroups } from '../model/rubricPick.ts';

vi.mock('../../../data-api/choosable.ts', () => ({ readChoosable: vi.fn() }));
vi.mock('../../../data-api/newAssessment.ts', () => ({ readRubrics: vi.fn() }));
vi.mock('../../../data-api/wholeRubric.ts', () => ({ readRubricUses: vi.fn() }));

const plan = toCompetencyId('plan');
const day = (assigned: string) => [{ id: toAssessmentId('a'), title: 'Density Lab', assigned, day: 'Oct 10' }];

it('puts those that score what is ticked first, then the last used, and finds one by its work (T11, T12)', () => {
  vi.mocked(readChoosable).mockReturnValue([
    { id: plan, storedAs: toLinkedTagId('plan'), code: 'C1', name: 'Plan', wording: '', colour: '' },
  ]);
  const rubrics = ['old', 'new', 'never', 'plans'].map(name => ({
    id: toRubricId(name),
    name,
    criteria: 1,
    competencyIds: name === 'plans' ? [plan] : null,
  }));
  vi.mocked(readRubrics).mockReturnValue(rubrics);
  const used: Readonly<Record<string, string>> = { old: '2026-09-01', new: '2026-10-10' };
  vi.mocked(readRubricUses).mockImplementation((_class, id) => (used[id] ? day(used[id]) : []));
  const shown = (search: string) =>
    pickGroups(toClassId('sci8'), search, [plan]).map(({ rows }) => rows.map(({ name }) => name));
  expect(shown('')).toEqual([['plans'], ['new', 'old'], ['never']]);
  expect(shown('density')).toEqual([['new', 'old']]);
  expect(shown('c1')).toEqual([['plans']]);
});
