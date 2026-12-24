import { expect, it } from 'vitest';
import { toCategoryId } from '../../../data-api/ids.ts';
import { defaultScale } from '../../../data-api/percentSetup.ts';
import type { PercentDraft } from '../model/percentDraft.ts';
import { categoriesProblem, placeCategory, splitWeights } from '../model/percentDraft.ts';

const category = (name: string, weight: number) => ({ id: toCategoryId(name), name, weight, mode: 'points' as const });
const saved = { categories: [category('Tests', 60), category('Labs', 40)], isWhole: true, scale: defaultScale() };
const draft: PercentDraft = { ...saved, saved, moves: [] };

it('moves weight between two in whole percents, and the total stays (U10, U11)', () => {
  const weights = (at: number) => splitWeights(draft, 0, at).categories.map(({ weight }) => weight);
  expect(weights(55.4)).toEqual([55, 45]);
  expect(weights(140)).toEqual([100, 0]);
});

it('says what keeps Save off (U8, U9)', () => {
  expect(categoriesProblem({ categories: [category('Tests', 90)] })).toBe('weights must total 100');
  expect(categoriesProblem({ categories: [category(' ', 100)] })).toBe('every category needs a name');
  expect(categoriesProblem({ categories: [] })).toBe('');
});

it('puts a category in a new place (U18)', () => {
  const moved = placeCategory(draft, toCategoryId('Labs'), 0);
  expect(moved.categories.map(({ name }) => name)).toEqual(['Labs', 'Tests']);
  expect(placeCategory(moved, toCategoryId('Labs'), -1)).toBe(moved);
});
