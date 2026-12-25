import { expect, it, vi } from 'vitest';
import { noteChoice } from '../../../data-api/changes.ts';
import { readCompetencyStandings } from '../../../data-api/competencyLevels.ts';
import { readGradeLine } from '../../../data-api/gradeLine.ts';
import { toClassId, toStudentId } from '../../../data-api/ids.ts';
import type { StudentOutlook } from '../../../data-api/studentPieces.ts';
import { readOutlook, readPieces } from '../../../data-api/studentPieces.ts';
import { readOverview } from '../model/overview.ts';
import { levelAt, OUTLOOK, standing } from './made.ts';

vi.mock(import('../../../data-api/competencyLevels.ts'), async load => ({
  ...(await load()),
  readCompetencyStandings: vi.fn(),
}));
vi.mock(import('../../../data-api/gradeLine.ts'), () => ({ readGradeLine: vi.fn() }));
vi.mock(import('../../../data-api/studentPieces.ts'), async load => ({
  ...(await load()),
  readOutlook: vi.fn(),
  readPieces: vi.fn(),
}));

const overview = (more: Partial<StudentOutlook> = {}, ...competencies: ReturnType<typeof standing>[]) => {
  vi.mocked(readCompetencyStandings).mockReturnValue({ method: '', competencies, folders: [], loose: [] });
  vi.mocked(readGradeLine).mockReturnValue({ days: [], today: '2026-10-05', isByLevel: false, marks: [] });
  vi.mocked(readPieces).mockReturnValue([]);
  vi.mocked(readOutlook).mockReturnValue({ ...OUTLOOK, ...more });
  noteChoice();
  return readOverview(toClassId('eng'), toStudentId('ana'), 'whole');
};

it('shows the letter with the level under it only in a class with both, and else the level (E2)', () => {
  expect(overview().now).toMatchObject({ big: 'B', beside: '78%', pill: { text: '3 Proficient' } });
  expect(overview({ showsLevel: false }).now.pill).toBeNull();
  expect(overview({ now: null }).now).toMatchObject({ big: '3', beside: 'Proficient', pill: null });
  expect(overview({ now: null, level: levelAt(0) }).now).toMatchObject({ big: '', beside: 'No grade yet' });
});

it('says what missing work costs only with the grade it would bring (E3 E4 E7 E8)', () => {
  const withAll = { letter: 'A', percent: '88%', value: 88, cost: 10 };
  const { withAll: ahead, missing } = overview({ withAll });
  expect(ahead).toMatchObject({ big: 'A', change: 'B → A', note: 'at your usual level' });
  expect(missing).toMatchObject({ cost: 'Costing you 10%', handedIn: '4 of 6 handed in' });
  expect(overview().missing).toMatchObject({ cost: '', countsAs: 'Each counts as 0 until it’s in.' });
  expect(overview({ now: null }).missing.countsAs).toBe('');
});

it('names what is assessed so far until any can be ranked, and splits the levels with Not Yet last (G3 G7)', () => {
  const { competencies } = overview({}, standing('a', 3), standing('none', 0));
  expect(competencies?.groups.map(({ name }) => name)).toEqual(['Assessed So Far']);
  expect(competencies?.split.map(({ name, count }) => [name, count])).toEqual([
    ['Proficient', 1],
    ['Not Yet', 1],
  ]);
});
