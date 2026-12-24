import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import { answerReview, endReview, readReview } from '../../../data-api/ownSentences.ts';
import { approve, changeSentence, generate } from '../model/act.ts';
import type { Desk } from '../model/desk.ts';
import { readDesk } from '../model/desk.ts';
import { isReviewReady, nextToApprove } from '../model/review.ts';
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

function desk(): Desk {
  const now = readDesk(PLACE);
  if (!now) throw new Error('There is no desk.');
  return now;
}

const placeOf = (id: string) => ({ ...PLACE, studentId: toStudentId(id) });
const OF = { classId: PLACE.classId, report: PLACE.report };
const ORDER = STUDENTS.map(({ id }) => id);
const isReady = () => isReviewReady(PLACE.classId, PLACE.report, STUDENTS, true);

it('goes to the next student not approved, round to the top, and to nobody once they all are (M1 M2)', () => {
  const next = () => nextToApprove(PLACE.classId, PLACE.report, STUDENTS, toStudentId('cy'));
  saveCommentChange(placeOf('noor'), { words: 'Hi.', approvedAt: 'now' });
  expect(next()).toBe('ben');
  for (const id of ['ben', 'cy']) saveCommentChange(placeOf(id), { words: 'Hi.', approvedAt: 'now' });
  expect(next()).toBeNull();
});

it('offers changed sentences once the last comment is approved, keeps none unasked, and Done ends it (L26 L27 L28)', () => {
  generate(desk());
  const at = desk().rows.findIndex(({ step }) => step === 'overall');
  changeSentence(desk(), at, 'Noor explains clearly why each source can be trusted.');
  approve(PLACE);
  expect(isReady()).toBe(false);
  for (const id of ['ben', 'cy']) saveCommentChange(placeOf(id), { words: 'Hi.', approvedAt: 'now' });
  expect(isReady()).toBe(true);
  const [first] = readReview(OF, ORDER).waiting;
  expect(first).toMatchObject({ from: 'Noor', text: 'Noor explains clearly why each source can be trusted.' });
  answerReview(OF, ORDER, first?.key ?? '', 'skipped');
  expect(readReview(OF, ORDER).waiting).toEqual([]);
  endReview(OF, 'done');
  expect(isReady()).toBe(false);
});
