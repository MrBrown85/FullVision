import { expect, it, vi } from 'vitest';
import { noteChoice } from '../../../data-api/changes.ts';
import { readCompetencyStandings } from '../../../data-api/competencyLevels.ts';
import { readGoals } from '../../../data-api/goals.ts';
import { toClassId, toCompetencyId, toStudentId } from '../../../data-api/ids.ts';
import { readSeesLearning } from '../model/seesLearning.ts';
import { standing } from './made.ts';

vi.mock(import('../../../data-api/competencyLevels.ts'), async load => ({
  ...(await load()),
  readCompetencyStandings: vi.fn(),
}));
vi.mock(import('../../../data-api/goals.ts'), async load => ({ ...(await load()), readGoals: vi.fn() }));

it('sets the student’s confidence beside the teacher’s level (X1 X2 X3)', () => {
  const steps = { agree: 3, higher: 4, lower: 1, noLevel: 2, unrated: 0 };
  const said = (id: string, confidence: number) => ({
    id: toCompetencyId(id),
    goal: null,
    words: '',
    confidence,
    reflectedAt: '',
  });
  vi.mocked(readGoals).mockReturnValue(Object.entries(steps).map(([id, step]) => said(id, step)));
  const competencies = Object.keys(steps).map(id => standing(id, id === 'noLevel' ? 0 : 3));
  vi.mocked(readCompetencyStandings).mockReturnValue({ method: '', competencies, folders: [], loose: [] });
  noteChoice();
  const { rated, unrated } = readSeesLearning(toClassId('eng'), toStudentId('ana'), 'Ana');
  expect(rated.map(({ note, isApart }) => [note, isApart])).toEqual([
    ['You agree.', false],
    ['Rates themselves higher. Ask what they’d point to.', true],
    ['Rates themselves lower. Show them the evidence.', true],
    ['No level from you yet.', false],
  ]);
  expect(unrated.map(({ note }) => note)).toEqual(['Ask Ana to rate it in a reflection.']);
});
