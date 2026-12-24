import { expect, it, vi } from 'vitest';
import { noteChoice } from '../../../data-api/changes.ts';
import { readCompetencyStandings } from '../../../data-api/competencyLevels.ts';
import { toClassId, toStudentId } from '../../../data-api/ids.ts';
import { readCompetenciesTab } from '../model/competencies.ts';
import { levelAt, standing } from './made.ts';

vi.mock(import('../../../data-api/competencyLevels.ts'), async load => ({
  ...(await load()),
  readCompetencyStandings: vi.fn(),
}));

const tab = (whole: 'whole' | '', ...competencies: ReturnType<typeof standing>[]) => {
  vi.mocked(readCompetencyStandings).mockReturnValue({ method: 'Average', competencies, folders: [], loose: [] });
  noteChoice();
  return readCompetenciesTab(toClassId('eng'), toStudentId('ana'), 'lowest', whole);
};

it('lists the lowest first, with those not assessed yet last (L1)', () => {
  const { groups, assessed } = tab('whole', standing('none', 0), standing('high', 3), standing('low', 2));
  expect(groups.flatMap(({ rows }) => rows.map(({ name }) => name))).toEqual(['low', 'high', 'none']);
  expect(assessed).toBe('2 of 3');
});

it('says a level set by hand is, and moves only when the level it shows does (L7 L10)', () => {
  const same = { ...standing('same', 3), moved: { from: levelAt(3), to: { ...levelAt(3.04), text: '3' } } };
  const [row] = tab('whole', { ...same, isOverridden: true }).groups[0]?.rows ?? [];
  expect(row).toMatchObject({ way: 'steady', moved: 'Steady at 3', isOverridden: true });
  expect(row?.facts.at(-1)?.value).toBe('Set by you');
});

it('says none only of a class known to be whole', () => {
  const [row] = tab('', standing('none', 0, null, 0)).groups[0]?.rows ?? [];
  expect([row?.badge.text, row?.evidence, row?.moved]).toEqual(['', '', '']);
});
