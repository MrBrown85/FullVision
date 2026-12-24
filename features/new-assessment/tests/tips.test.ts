import { expect, it, vi } from 'vitest';
import { readClass } from '../../../data-api/classes.ts';
import { readCoreMore } from '../../../data-api/competencyUse.ts';
import { toClassId } from '../../../data-api/ids.ts';
import { coreTip, factorTip } from '../model/tips.ts';

vi.mock('../../../data-api/classes.ts', () => ({ readClass: vi.fn(() => null) }));
vi.mock('../../../data-api/competencyUse.ts', () => ({ readCoreMore: vi.fn() }));

const CLASS = toClassId('sci8');

it('says what a Factor does, with the course percent only where one is shown', () => {
  expect(readClass(CLASS)).toBeNull();
  expect(factorTip(CLASS, 2).text).toBe('Counts twice toward each competency it scores and the course %.');
  expect(factorTip(CLASS, 1.5).text).toMatch(/^Counts 1\.5× toward/);
});

it('says how often a Core Competency is tagged', () => {
  vi.mocked(readCoreMore).mockReturnValue({ words: '', group: 'Thinking', use: { count: 0, last: '' }, of: 3 });
  expect(coreTip(CLASS, 'CT', [])).toMatchObject({
    title: 'Creative Thinking',
    foot: 'Thinking · tagged on 0 of 3 assessments',
  });
});
