import { expect, it, vi } from 'vitest';
import { toClassId, toCompetencyId, toRubricId } from '../../../data-api/ids.ts';
import type { NewScoring } from '../../../data-api/newAssessment.ts';
import { readChoosable } from '../../../data-api/newAssessment.ts';
import { rubricName, scoringWays } from '../model/scoring.ts';

vi.mock('../../../data-api/newAssessment.ts', () => ({ readChoosable: vi.fn() }));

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

it('names a rubric with how many criteria it has', () => {
  const lab = { id: toRubricId('lab'), name: 'Lab', criteria: 1, competencyIds: null };
  expect(rubricName(lab)).toBe('Lab (1 criterion)');
  expect(rubricName({ ...lab, criteria: 4 })).toBe('Lab (4 criteria)');
});
