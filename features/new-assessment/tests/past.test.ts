import { expect, it, vi } from 'vitest';
import { toAssessmentId, toCategoryId, toClassId } from '../../../data-api/ids.ts';
import { readPastStart } from '../../../data-api/pastWork.ts';
import { workOf } from '../model/draft.ts';
import { openForm } from '../model/form.ts';
import { startedFrom } from '../model/past.ts';

vi.mock('../../../data-api/pastWork.ts', () => ({ readPastStart: vi.fn() }));
vi.mock('../../../data-api/otherClasses.ts', () => ({
  readOtherClasses: () => [{ id: 'b', name: 'Block B', shortName: 'B', isSameCourse: true }],
}));

const [here, b] = [toClassId('a'), toClassId('b')];
const id = toAssessmentId('lab');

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
