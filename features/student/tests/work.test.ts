import { expect, it, vi } from 'vitest';
import { readCategories } from '../../../data-api/assessments.ts';
import { noteChoice } from '../../../data-api/changes.ts';
import { readCompetencyStandings } from '../../../data-api/competencyLevels.ts';
import { toAssessmentId, toClassId, toCompetencyId, toStudentId } from '../../../data-api/ids.ts';
import type { StudentHandIn } from '../../../data-api/studentHandIns.ts';
import { readHandIns } from '../../../data-api/studentHandIns.ts';
import { readWorkTab } from '../model/work.ts';
import { standing } from './made.ts';

vi.mock(import('../../../data-api/assessments.ts'), async load => ({ ...(await load()), readCategories: vi.fn() }));
vi.mock(import('../../../data-api/competencyLevels.ts'), async load => ({
  ...(await load()),
  readCompetencyStandings: vi.fn(),
}));
vi.mock(import('../../../data-api/studentHandIns.ts'), async load => ({ ...(await load()), readHandIns: vi.fn() }));

const handIn = (id: string, state: StudentHandIn['state'], on: string): StudentHandIn => ({
  pages: [],
  writing: [],
  links: [],
  isOnPaper: true,
  assessmentId: toAssessmentId(id),
  title: id,
  at: '',
  day: '2026-10-04',
  state,
  mark: '3',
  level: 3,
  isDraft: state === 'toReturn',
  competencyIds: [toCompetencyId(on)],
  categoryId: null,
});

it('narrows the work, counts what is left, and drops a filter that has gone (S4 S5 S8)', () => {
  vi.mocked(readCategories).mockReturnValue([]);
  const competencies = [standing('ask', 3), standing('plan', 3), standing('unused', 3)];
  vi.mocked(readCompetencyStandings).mockReturnValue({ method: '', competencies, folders: [], loose: [] });
  const work = [handIn('a', 'toGrade', 'ask'), handIn('b', 'toReturn', 'plan'), handIn('c', 'returned', 'plan')];
  vi.mocked(readHandIns).mockReturnValue(work);
  noteChoice();
  const tab = (competency: string, show: 'all' | 'returned') =>
    readWorkTab(toClassId('eng'), toStudentId('ana'), competency, 'gone', show, 'new');
  expect(tab('', 'all')).toMatchObject({ count: '3 Pieces', picks: { category: '' } });
  expect(tab('', 'all').competencies.map(({ name }) => name)).toEqual(['ask', 'plan']);
  const { count, shows, cards } = tab('plan', 'returned');
  expect([count, shows.map(each => each.count), cards.map(({ title }) => title)]).toEqual([
    '1 of 3 Pieces',
    [2, 0, 1, 1],
    ['c'],
  ]);
});
