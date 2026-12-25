import { expect, it } from 'vitest';
import { nextReportCard } from '../model/nextReport.ts';

it('says how many comments are approved, and when the report ends (C14 C15)', () => {
  const report = { name: 'Report 2', ends: '2027-06-30', hasEnded: false, ready: 13 };
  expect(nextReportCard(report, 26)).toMatchObject({
    value: '13',
    after: 'of 26 ready',
    fill: 50,
    ends: 'ends ',
    weekday: 'Wed, ',
    day: 'Jun 30',
  });
  expect(nextReportCard({ ...report, hasEnded: true }, 26).ends).toBe('ended ');
  expect(nextReportCard(null, 26)).toMatchObject({ value: '—', name: 'No report dates set', day: '' });
});
