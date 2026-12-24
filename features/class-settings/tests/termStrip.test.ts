import { expect, it } from 'vitest';
import type { TermDates } from '../../../data-api/termDates.ts';
import { termStrip } from '../model/termStrip.ts';

const term = (starts: string, ends: string): TermDates => ({ number: null, name: 'T', starts, ends });

it('runs September to June, and longer when a term does (X13)', () => {
  const year = termStrip([term('2026-09-01', '2027-06-30')]);
  expect(year?.terms).toEqual([{ name: 'T', title: 'T: Sep 1 – Jun 30', left: 0, width: 100 }]);
  expect(year?.months).toHaveLength(10);
  expect(year?.months[0]).toEqual({ name: 'Sep', left: 0 });
  expect(termStrip([term('2026-10-01', '2027-06-30')])?.terms[0]?.left).toBeGreaterThan(0);
  const longer = termStrip([term('2026-08-20', '2027-07-31')]);
  expect(longer?.terms[0]).toMatchObject({ left: 0, width: 100 });
  expect(longer?.months[0]?.left).toBeGreaterThan(0);
});

it('marks days in two terms, one shared day too, and draws no half-typed term (X13)', () => {
  const strip = termStrip([term('2026-09-08', '2026-11-20'), term('2026-11-20', '2027-01-26'), term('', '2027-06-24')]);
  expect(strip?.terms).toHaveLength(2);
  expect(strip?.overlaps).toHaveLength(1);
  expect(strip?.overlaps[0]?.width).toBe(0.6);
  expect(termStrip([term('', '')])).toBeNull();
});
