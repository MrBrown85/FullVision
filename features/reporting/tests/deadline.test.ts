import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { readSavedComment } from '../../../data-api/commentSaved.ts';
import { generate } from '../model/act.ts';
import { deadlineDays, monthShown, pickDeadline } from '../model/deadline.ts';
import type { Desk } from '../model/desk.ts';
import { readDesk } from '../model/desk.ts';
import { PLACE } from './made.ts';
import { begin, saveCommentChange } from './stand.ts';

vi.mock(import('../../../data-api/commentSaved.ts'), async load => ({
  ...(await load()),
  ...(await import('./stand.ts')).savedDoor,
}));
vi.mock(import('../../../data-api/commentFacts.ts'), async load => ({
  ...(await load()),
  ...(await import('./stand.ts')).factsDoor,
}));

beforeAll(loadCommentEngine);
beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2027-01-20T19:00:00Z'), toFake: ['Date'] });
  begin();
});

function desk(): Desk {
  const now = readDesk(PLACE);
  if (!now) throw new Error('There is no desk.');
  return now;
}

it('offers today to the end of the school year, and no other day (N6 N37)', () => {
  expect(deadlineDays(PLACE.classId)).toEqual({ first: '2027-01-20', last: '2027-06-30' });
  const january = monthShown(PLACE.classId, '2027-01');
  expect([january.before, january.after, january.blanks]).toEqual(['', '2027-02', 5]);
  expect(january.days.filter(({ isOff }) => !isOff).map(({ number }) => number)).toEqual([
    20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31,
  ]);
  expect(monthShown(PLACE.classId, '2027-06').after).toBe('');
});

it('the first day picked puts its sentence in, and another changes only the day in it (N8)', () => {
  saveCommentChange(PLACE, { basis: 'ie' });
  generate(desk());
  expect(desk().rows.map(({ step }) => step)).not.toContain('ieDeadline');
  pickDeadline(desk(), '2027-02-01');
  const first = readSavedComment(PLACE).words;
  expect(first).toContain('February 1');
  pickDeadline(desk(), '2027-02-18');
  expect(readSavedComment(PLACE)).toMatchObject({
    words: first.replace('February 1', 'February 18'),
    deadline: '2027-02-18',
  });
  pickDeadline(desk(), '2027-01-02');
  expect(readSavedComment(PLACE).deadline).toBe('2027-02-18');
});
