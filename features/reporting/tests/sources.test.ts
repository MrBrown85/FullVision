import { beforeAll, expect, it, vi } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { printedSources, screenSources } from '../model/sources.ts';
import { madeDesk } from './made.ts';

vi.mock(import('../../../data-api/reportParts.ts'), () => ({
  readReflections: () => ['About Me', 'Goals'],
  readReportParts: () => ({
    on: [
      { key: 'learner-dimensions', name: 'Work Habits' },
      { key: 'self-assessment', name: 'In Their Words' },
    ],
    off: [
      { key: 'legend', name: 'Legend' },
      { key: 'parent-response', name: 'Response' },
    ],
  }),
}));
beforeAll(loadCommentEngine);

it('says how many habits are rated, and who each part of the report came from (C11 C12 C13 C15)', () => {
  const desk = madeDesk({ habits: { completes: 4, ready: 3, part: 1 } });
  const habits = 'Rated by you, Rarely to Consistently: three of six so far. Only the habits you rate are used.';
  expect(screenSources(desk).find(({ part }) => part === 'Work Habits')?.from).toBe(habits);
  expect(printedSources(desk)).toEqual({
    parts: [
      { part: 'Work Habits', from: habits, who: 'You' },
      { part: 'In Their Words', from: 'About Me and Goals, on phones.', who: 'Student' },
    ],
    leftOff: 'Legend · Response',
  });
});
