import { beforeAll, expect, it } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { openMadeClasses } from '../../../tests/helpers/made-class.ts';
import { sinceReport } from '../model/facts.ts';
import { madeDesk, madeSkill, PLACE } from './made.ts';

beforeAll(async () => {
  await loadCommentEngine();
  await openMadeClasses({ id: PLACE.classId, fields: { name: 'Made 8' }, students: [] });
});

it('compares a skill with the last report, and takes under 0.05 of a level for no change (G17)', () => {
  const desk = madeDesk({ facts: { lastReport: { label: 'Report 1', endsOn: '2026-11-27' } } });
  const from = (start: number) => sinceReport(desk, { ...madeSkill('a', 'Evidence', 3), start, since: '2026-11-27' });
  expect([from(2.5), from(2.97), from(3.2)]).toEqual(['Up From 2.5', '', 'Down From 3.2']);
  expect(sinceReport(desk, madeSkill('a', 'Evidence', 3))).toBe('New Since the Report');
  expect(sinceReport(madeDesk(), madeSkill('a', 'Evidence', 3))).toBe('');
});
