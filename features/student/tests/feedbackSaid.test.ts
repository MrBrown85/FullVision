import { expect, it, vi } from 'vitest';
import { noteChoice } from '../../../data-api/changes.ts';
import type { FeedbackSaid } from '../../../data-api/feedbackSaid.ts';
import { readFeedbackSaid } from '../../../data-api/feedbackSaid.ts';
import { toAssessmentId, toClassId, toStudentId } from '../../../data-api/ids.ts';
import { readFeedbackShown } from '../model/feedbackSaid.ts';

vi.mock(import('../../../data-api/feedbackSaid.ts'), () => ({ readFeedbackSaid: vi.fn() }));

const said = (id: string, more: Partial<FeedbackSaid>): FeedbackSaid => ({
  assessmentId: toAssessmentId(id),
  title: id,
  grade: null,
  at: '2026-10-04',
  makesSense: false,
  question: null,
  makesSenseNow: false,
  followUp: null,
  plan: null,
  proudOf: '',
  ...more,
});
const shown = (filter: 'all' | 'plans') => {
  noteChoice();
  return readFeedbackShown(toClassId('eng'), toStudentId('ana'), 'Ana', filter, 'here');
};

it('leads while a question waits, a follow-up too, and says what became of a plan (Y2 Y6 Y7 Y8 Y9)', () => {
  const asked = { words: 'Why?', answer: 'Because.', answeredAt: '2026-10-05' };
  const again = { words: 'Still why?', answer: '', answeredAt: '' };
  const plan = { words: 'Check units', isShown: true, followed: 'partly' as const };
  vi.mocked(readFeedbackSaid).mockReturnValue({
    said: [said('a', { question: asked, followUp: again }), said('b', { plan })],
    returned: 3,
    waiting: 1,
    workingOn: null,
  });
  const all = shown('all');
  expect(all?.isWaiting).toBe(true);
  expect(all?.cards[0]?.lines.map(({ kind }) => kind)).toEqual(['student', 'teacher', 'student', 'waits']);
  expect(shown('plans')?.cards.map(({ title }) => title)).toEqual(['b']);
  expect(all?.cards[1]?.lines.at(-1)).toEqual({
    kind: 'line',
    label: '',
    words: 'Did it on the next one? Ana says: Partly',
  });
});

it('is nothing while the class has it off (Y1)', () => {
  vi.mocked(readFeedbackSaid).mockReturnValue(null);
  expect(shown('all')).toBeNull();
});
