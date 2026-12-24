import { expect, it, vi } from 'vitest';
import { readCategories } from '../../../data-api/assessments.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import { readClassState } from '../../../data-api/classes.ts';
import { toCategoryId, toClassId } from '../../../data-api/ids.ts';
import type { Readiness } from '../model/ready.ts';
import { isWhole, readinessOf } from '../model/ready.ts';

vi.mock('../../../data-api/assessments.ts', () => ({ readCategories: vi.fn() }));
vi.mock('../../../data-api/classes.ts', () => ({ readClassState: vi.fn() }));

const CLASS = toClassId('sci8');
const TESTS = { id: toCategoryId('tests'), name: 'Tests', colour: '', pill: { fill: '', words: '' }, weight: 100 };

it.each<[ClassState, boolean, Readiness]>([
  ['here', true, 'ready'],
  ['offline', true, 'ready'],
  ['unchecked', false, 'coming'],
  ['coming', false, 'coming'],
  ['failed', false, 'failed'],
])('with no categories to see and the class %s, says there are none: %s', (state, isKnown, readiness) => {
  vi.mocked(readClassState).mockReturnValue(state);
  vi.mocked(readCategories).mockReturnValue([]);
  expect(isWhole(CLASS)).toBe(isKnown);
  expect(readinessOf(CLASS)).toBe(readiness);
  vi.mocked(readCategories).mockReturnValue([TESTS]); // a saved copy is enough to work from
  expect(readinessOf(CLASS)).toBe('ready');
});
