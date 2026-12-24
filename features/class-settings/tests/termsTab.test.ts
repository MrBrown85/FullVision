import { expect, it } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import type { TermDates } from '../../../data-api/termDates.ts';
import { startTerms } from '../model/termsDraft.ts';
import { alsoSaved, readTermsTab, reportsSaid } from '../model/termsTab.ts';

const term = (number: number, starts: string, ends: string): TermDates => ({
  number,
  name: `Term ${number}`,
  starts,
  ends,
});
const third = term(3, '2027-02-01', '2027-04-15');
const fourth = term(4, '2027-04-16', '2027-06-30');

it('says which reports the terms are (X2, X8, X17, X19)', () => {
  expect(reportsSaid([])).toBe('No terms: every page shows the whole year.');
  expect(reportsSaid([third])).toBe('Report 3 on the Reports page matches these terms.');
  expect(reportsSaid([third, fourth])).toBe('Report 3–4 on the Reports page match these terms.');
  expect(reportsSaid([term(1, '2026-09-08', '2026-11-20'), third])).toBe(
    'Report 1, 3 on the Reports page match these terms.',
  );
  expect(reportsSaid([fourth, third])).toBe('Report 3–4 on the Reports page match these terms.');
  expect(reportsSaid([third, { ...fourth, starts: '' }])).toBe('Every term needs a start date and an end date.');
});

it('gives no other class an empty set of terms (X16)', () => {
  const draft = { ...startTerms({ saved: [], today: '2026-10-20' }), also: [toClassId('c2')] };
  expect(alsoSaved(toClassId('c1'), draft)).toEqual([]);
});

it('has no tab for a class that isn’t theirs', () => {
  expect(readTermsTab(toClassId('nobody’s'), startTerms({ saved: [], today: '2026-10-20' }))).toBeNull();
});
