// Whose a file is. That it matches as today's page does is tests/add-work-same.test.js.
import { beforeEach, expect, it, vi } from 'vitest';
import { matchFileName, readReceivers } from '../../../data-api/addWork.ts';
import { matchIn, whyWords } from '../model/match.ts';
import { ash, EVERYONE, maple, match, PLACES } from './made.ts';

vi.mock('../../../data-api/addWork.ts', () => ({ matchFileName: vi.fn(), readReceivers: vi.fn(), MOST_PAGES: 30 }));
beforeEach(() => void vi.mocked(readReceivers).mockReturnValue(EVERYONE.filter(({ studentId }) => studentId !== ash)));

it('never gives a file to a student who isn’t on the page, nor to a classmate in their place', () => {
  vi.mocked(matchFileName).mockReturnValue(match({ kind: 'one', studentIds: [ash] }));
  expect(matchIn(PLACES, 'Ash.pdf')).toMatchObject({ kind: 'none', studentIds: [], doubt: 'not_listed' });
  const two = match({ kind: 'many', studentIds: [ash, maple], word: 'Stone' });
  vi.mocked(matchFileName).mockReturnValue(two);
  const found = matchIn(PLACES, 'Stone.pdf');
  expect(found).toMatchObject({ kind: 'many', studentIds: [maple] });
  expect(whyWords(found)).toBe('Two students are named Stone.');
});

it('says why each file waits', () => {
  const why = (more: Parameters<typeof match>[0]) => whyWords(match(more));
  expect(why({ kind: 'many', count: 3, word: 'Stone' })).toBe('3 students are named Stone.');
  expect(why({ kind: 'many', count: 2 })).toBe('More than one student could fit.');
  expect(why({ kind: 'close', doubt: 'spelling' })).toBe('The spelling is close, not the same.');
  expect(why({ kind: 'close', doubt: 'part', word: 'Lake' })).toBe('The file name also says “Lake”.');
  expect(why({ kind: 'close', doubt: 'other' })).toBe('Another student’s name is in it too.');
  expect(why({ kind: 'close', doubt: 'date' })).toBe('That could be a date.');
  expect(why({ doubt: 'not_listed' })).toBe('That student is graded with a group on this assessment.');
  expect(why({ doubt: 'unknown' })).toBe('No student here has that name.');
  expect(why({ doubt: 'no_name' })).toBe('No name in the file name.');
  expect(why({ kind: 'one' })).toBe('Choose where it goes.');
});
