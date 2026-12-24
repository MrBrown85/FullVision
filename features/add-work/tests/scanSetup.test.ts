import { expect, it, vi } from 'vitest';
import { newScan } from '../model/scan.ts';
import { likeLastTime, startedFresh } from '../model/scanSetup.ts';

vi.mock('../../../data-api/addWork.ts', () => ({ MOST_PAGES: 30 }));

const pages = (count: number) =>
  newScan(
    Array.from({ length: count }, () => false),
    3,
  );

it('brings back last time’s choices but never its order, and an even scan keeps its own share (J6 J7 J8)', () => {
  const last = { perStudent: 4, leavesBlanksOut: false, title: 'Cell Lab' };
  const { scan, said } = likeLastTime(pages(7), last, 3);
  expect([scan.perStudent, scan.leavesBlanksOut, scan.isInListOrder]).toEqual([4, false, false]);
  expect(said).toBe('From Cell Lab: 4 pages per student, blank pages kept. Change anything below.');
  expect(likeLastTime(pages(6), { ...last, leavesBlanksOut: true }, 3)).toMatchObject({ said: '' });
  expect(startedFresh(scan, pages(7)).said).toBe('Started fresh: 1 page per student, blank pages left out.');
});
