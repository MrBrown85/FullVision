import { beforeAll, expect, it } from 'vitest';
import type { ClassId } from '../../../data-api/ids.ts';
import { NOTHING_ASKED, searchFor } from '../model/asked.ts';
import { readMonth } from '../model/calendar.ts';
import { pieceHidden } from '../model/calendarAct.ts';
import { openMade } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade();
});

it('leaves out what Search leaves out and what is hidden, which is listed to show again (X3 Z10 Z13)', () => {
  const titles = (search = '') =>
    readMonth(classId, '2026-10', searchFor(NOTHING_ASKED, search)).pieces.map(({ title }) => title);
  expect(titles('quiz')).toEqual(['Quiz']);
  const quiz = readMonth(classId, '2026-10', NOTHING_ASKED).pieces.find(({ title }) => title === 'Quiz');
  if (quiz) pieceHidden(classId, quiz);
  expect(titles()).not.toContain('Quiz');
  expect(readMonth(classId, '2026-10', NOTHING_ASKED).hidden).toEqual([{ id: 'points', title: 'Quiz' }]);
});
