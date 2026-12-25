import { expect, it, vi } from 'vitest';
import type { CopyPlan } from '../../../data-api/classCopies.ts';
import { planCopy } from '../../../data-api/classCopies.ts';
import { toCategoryId, toClassId } from '../../../data-api/ids.ts';
import { readOtherClasses } from '../../../data-api/otherClasses.ts';
import { datesIn, mustPickCategory, needsCheck, plansFor, targetsOf, withDates, withTicked } from '../model/classes.ts';
import { firstDraft, NO_LINK } from '../model/draft.ts';
import { isWhole } from '../model/ready.ts';

vi.mock('../../../data-api/otherClasses.ts', () => ({ readOtherClasses: vi.fn(() => []) }));
vi.mock('../../../data-api/classCopies.ts', () => ({
  planCopy: vi.fn(),
  readTargets: () => [],
  takesWork: (id: string) => id !== 'math',
}));
vi.mock('../model/ready.ts', () => ({ isWhole: vi.fn(), readinessOf: () => 'ready' }));

const [here, b, math, away] = [toClassId('a'), toClassId('b'), toClassId('math'), toClassId('away')];
const start = firstDraft(here, NO_LINK);
const draft = {
  ...start,
  assigned: '2026-10-05',
  due: '2026-10-12',
  classes: withTicked(withTicked(start.classes, b), math),
};
const PILL = { fill: '', words: '' };
const plan: CopyPlan = {
  to: { classId: b, assigned: '', due: '' },
  className: 'Block B',
  categoryId: null,
  categoryWas: '',
  categories: [],
  needsCategory: false,
  tagIds: [],
  dropped: [],
  rubricId: null,
  rubricCopied: '',
  moduleLost: '',
  losesTeams: false,
};

it('gives every class the same dates, until each has its own (N3)', () => {
  const own = { ...draft, classes: { ...withDates(draft, b, { due: '' }), isPerClass: true } };
  expect(datesIn(own, b)).toEqual({ assigned: '2026-10-05', due: '' });
  expect(targetsOf(own, '2026-10-01').map(({ due }) => due)).toEqual(['', '2026-10-12']);
  const same = { ...own, assigned: '', classes: { ...own.classes, isPerClass: false } };
  expect(targetsOf(same, '2026-10-01')[0]).toEqual({ classId: b, assigned: '2026-10-01', due: '2026-10-12' });
});

it('leaves out a class that can’t take it, or that didn’t load, and names each (N9)', () => {
  vi.mocked(planCopy).mockReturnValue(plan);
  vi.mocked(isWhole).mockImplementation(id => id !== away);
  vi.mocked(readOtherClasses).mockReturnValue(
    [b, math, away].map(id => ({ id, name: `Class ${id}`, shortName: '', isSameCourse: false })),
  );
  const targets = [b, math, away].map(classId => ({ classId, assigned: '', due: '' }));
  const { plans, refused } = plansFor(here, {}, targets);
  expect(plans).toHaveLength(1);
  expect(refused).toMatch(/^Not added to Class math: DIBELS .* Not added to Class away\./);
});

it('checks first only when something has no match there (N5)', () => {
  const categories = [{ id: toCategoryId('tests'), name: 'Tests', colour: '', pill: PILL, weight: 100 }];
  expect(needsCheck(plan)).toBe(false);
  expect(needsCheck({ ...plan, dropped: ['Reason'] })).toBe(true);
  expect(mustPickCategory({ ...plan, categories })).toBe(true);
});
