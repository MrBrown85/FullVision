import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import { nextToApprove } from '../model/review.ts';
import { PLACE } from './made.ts';
import { begin, saveCommentChange, STUDENTS } from './stand.ts';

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
  begin();
});

const placeOf = (id: string) => ({ ...PLACE, studentId: toStudentId(id) });

it('goes to the next student not approved, round to the top, and to nobody once they all are (M1 M2)', () => {
  const next = () => nextToApprove(PLACE.classId, PLACE.report, STUDENTS, toStudentId('cy'));
  saveCommentChange(placeOf('noor'), { words: 'Hi.', approvedAt: 'now' });
  expect(next()).toBe('ben');
  for (const id of ['ben', 'cy']) saveCommentChange(placeOf(id), { words: 'Hi.', approvedAt: 'now' });
  expect(next()).toBeNull();
});
