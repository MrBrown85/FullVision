import { beforeEach, expect, it, vi } from 'vitest';
import { readCategories } from '../../../data-api/assessments.ts';
import { readChoosable } from '../../../data-api/choosable.ts';
import { readClass, readTerms } from '../../../data-api/classes.ts';
import { toCategoryId, toClassId, toCompetencyId, toLinkedTagId } from '../../../data-api/ids.ts';
import { firstDraft, NO_LINK } from '../model/draft.ts';
import { countsToward } from '../model/foot.ts';

vi.mock('../../../data-api/assessments.ts', () => ({ readCategories: vi.fn() }));
vi.mock('../../../data-api/choosable.ts', () => ({ readChoosable: vi.fn() }));
vi.mock('../../../data-api/classes.ts', () => ({
  readClass: vi.fn(),
  readClassState: () => 'here',
  readTerms: vi.fn(),
}));
vi.mock('../../../data-api/newAssessment.ts', () => ({
  newAssessmentId: () => 'new',
  readFormStart: () => ({ scoring: null, lastRubricId: null, studentsSee: true, ownKinds: [] }),
  readToday: () => '2026-10-28',
}));

const CLASS = toClassId('sci8');
const [essays, plan] = [toCategoryId('essays'), toCompetencyId('plan')];
const said = (changes: object) => {
  const { strong, rest } = countsToward(CLASS, { ...firstDraft(CLASS, NO_LINK), ...changes });
  return `${strong} ${rest}`.trim();
};

beforeEach(() => {
  const pill = { fill: '', words: '' };
  vi.mocked(readCategories).mockReturnValue([{ id: essays, name: 'Essays', colour: '', pill, weight: 30 }]);
  vi.mocked(readChoosable).mockReturnValue([
    { id: plan, storedAs: toLinkedTagId('plan'), code: 'C1', name: '', wording: '', colour: '' },
  ]);
  vi.mocked(readTerms).mockReturnValue([{ number: 1, name: 'Term 1', starts: '2026-09-01', ends: '2026-11-30' }]);
  vi.mocked(readClass).mockReturnValue({ id: CLASS, name: '', gradingStyle: 'both', archived: false });
});

it('says what it counts toward, or why it doesn’t (K49, K50)', () => {
  const placed = { categoryId: essays, competencyIds: [plan] };
  expect(said(placed)).toBe('Counts toward Essays (30%) · C1 · Term 1');
  expect(said({ ...placed, assigned: '2026-12-01' })).toBe('Counts toward Essays (30%) · C1 · In no reporting term');
  expect(said({ competencyIds: [plan] })).toBe('Needs a category to count toward the grade.');
  expect(said({ categoryId: essays })).toMatch(/^No competency is chosen, so it counts toward no proficiency\. Essays/);
  expect(said({ scoring: 'dibels' })).toBe('Counts toward no grade.');
});
