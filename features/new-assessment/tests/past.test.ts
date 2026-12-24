import { expect, it, vi } from 'vitest';
import { toAssessmentId, toCategoryId, toClassId } from '../../../data-api/ids.ts';
import type { PastWork } from '../../../data-api/pastWork.ts';
import { readPastStart, readPastWork } from '../../../data-api/pastWork.ts';
import { workOf } from '../model/draft.ts';
import { openForm } from '../model/form.ts';
import { pastGroups, startedFrom } from '../model/past.ts';

vi.mock('../../../data-api/pastWork.ts', () => ({ readPastWork: vi.fn(), readPastStart: vi.fn() }));
vi.mock('../../../data-api/otherClasses.ts', () => ({
  readOtherClasses: () => [{ id: 'b', name: 'Block B', shortName: 'B', isSameCourse: true }],
}));

const [here, b] = [toClassId('a'), toClassId('b')];
const id = toAssessmentId('lab');
const lab: PastWork = { id, title: 'Density Lab', assigned: '2026-10-05', scoring: 'points', outOf: 20 };

it('lists this class first, 200 at most, and says when none matches (M13)', () => {
  vi.mocked(readPastWork).mockImplementation(classId =>
    classId === here ? Array.from({ length: 199 }, () => lab) : [lab, lab],
  );
  const groups = pastGroups(here, 'density');
  expect(groups.map(({ name, rows }) => [name, rows.length])).toEqual([
    ['This Class', 199],
    ['Block B', 1],
  ]);
  expect(groups[0]?.rows[0]?.about).toBe('2026-10-05 · 20 Points');
  expect(pastGroups(here, 'essay')).toEqual([]);
});

it('brings no Type, dates or students, and a category only from this class (M15, M19)', () => {
  const form = openForm(here);
  const work = {
    ...workOf(form.draft),
    title: 'Density Lab',
    categoryId: toCategoryId('tests'),
    description: 'Goggles',
    kind: 'lab',
    assigned: '2026-10-05',
    due: '',
    scoring: 'points' as const,
    outOf: 20,
    factor: 2,
  };
  vi.mocked(readPastStart).mockReturnValue({ work, competencyIds: [], rubric: null });
  const { assigned, due, kind, together } = form.draft;
  const brought = { title: 'Density Lab', scoring: 'points', points: '20', factor: 2, assigned, due, kind, together };
  expect(startedFrom(form, here, id)).toMatchObject({ ...brought, categoryId: 'tests', description: 'Goggles' });
  expect(startedFrom(form, b, id)).toMatchObject({ ...brought, categoryId: null, description: '' });
});
