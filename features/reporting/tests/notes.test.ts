import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import { keepHabitNote, switchHabit } from '../model/act.ts';
import type { Desk } from '../model/desk.ts';
import { readDesk } from '../model/desk.ts';
import { habitNote, twinOf } from '../model/notes.ts';
import { PLACE } from './made.ts';
import { begin, moveFacts, saveCommentChange, STUDENTS } from './stand.ts';

vi.mock(import('../../../data-api/commentSaved.ts'), async load => ({
  ...(await load()),
  ...(await import('./stand.ts')).savedDoor,
}));
vi.mock(import('../../../data-api/commentFacts.ts'), async load => ({
  ...(await load()),
  ...(await import('./stand.ts')).factsDoor,
}));

vi.mock(import('../../../data-api/students.ts'), async load => ({ ...(await load()), readStudents: () => STUDENTS }));

beforeAll(loadCommentEngine);
beforeEach(() => begin());

function desk(): Desk {
  const now = readDesk(PLACE);
  if (!now) throw new Error('There is no desk.');
  return now;
}

const missing = (count: number) => ({ notHandedIn: { count, titles: ['Essay', 'Map'].slice(0, count), groups: [] } });

it('Keep It settles the note until more work goes missing (M17 M18)', () => {
  moveFacts(missing(1));
  saveCommentChange(PLACE, { habits: { completes: 4 } });
  switchHabit(desk(), 'completes', true);
  expect(habitNote(desk())).toMatchObject({ lower: 3, lowerWord: 'Usually' });
  keepHabitNote(desk());
  expect(habitNote(desk())).toBeNull();
  moveFacts(missing(2));
  expect(habitNote(desk())?.words).toMatch(/^This says she .*hands in her work on time\. /);
});

it('two comments are too alike at five sentences the same, not four (D6 M19)', () => {
  const said = ['maps', 'essays', 'poems', 'songs', 'plays'].map(each => `She has written many good ${each} here.`);
  saveCommentChange(PLACE, { words: said.join(' ') });
  const ben = { ...PLACE, studentId: toStudentId('ben') };
  saveCommentChange(ben, { words: said.slice(0, 4).join(' ') });
  expect(twinOf(desk())).toBeNull();
  saveCommentChange(ben, { words: `Hello there. ${said.join(' ')}` });
  expect(twinOf(desk())).toMatchObject({ name: 'Ben', countWord: 'Five', theirs: [1, 2, 3, 4, 5] });
});
