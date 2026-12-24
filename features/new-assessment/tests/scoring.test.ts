import { expect, it, vi } from 'vitest';
import { toClassId, toCompetencyId, toRubricId } from '../../../data-api/ids.ts';
import type { NewScoring } from '../../../data-api/assessmentFields.ts';
import { readChoosable } from '../../../data-api/choosable.ts';
import { offersDibels } from '../../../data-api/newAssessment.ts';
import { rubricName, scoringWays } from '../model/scoring.ts';

vi.mock('../../../data-api/choosable.ts', () => ({ readChoosable: vi.fn() }));
vi.mock('../../../data-api/newAssessment.ts', () => ({ offersDibels: vi.fn() }));

const CLASS = toClassId('sci8');
const names = (scoring: NewScoring = 'rubric') => scoringWays(CLASS, scoring).map(({ name }) => name);

it('offers Competencies only in a class that has some (K17)', () => {
  vi.mocked(readChoosable).mockReturnValue([]);
  expect(names()).toEqual(['Rubric', 'Points', 'Complete/Incomplete']);
  expect(names('competencies')).toContain('Competencies'); // the last of them left while it was chosen
  const plan = { id: toCompetencyId('plan'), storedAs: 'plan', code: '', name: '', wording: '', colour: '' };
  vi.mocked(readChoosable).mockReturnValue([plan]);
  expect(names()).toEqual(['Rubric', 'Points', 'Complete/Incomplete', 'Competencies']);
});

it('offers a reading benchmark to a class that can take one, and keeps it on work that is one (K17)', () => {
  vi.mocked(readChoosable).mockReturnValue([]);
  expect(names('dibels')).toContain('DIBELS 8 Benchmark');
  vi.mocked(offersDibels).mockReturnValue(true);
  expect(names()).toContain('DIBELS 8 Benchmark');
});

it('names a rubric with how many criteria it has', () => {
  const lab = { id: toRubricId('lab'), name: 'Lab', criteria: 1, competencyIds: null };
  expect(rubricName(lab)).toBe('Lab (1 criterion)');
  expect(rubricName({ ...lab, criteria: 4 })).toBe('Lab (4 criteria)');
});
