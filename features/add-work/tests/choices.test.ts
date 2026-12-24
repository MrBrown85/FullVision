import { expect, it, vi } from 'vitest';
import { picked, pickOf, standingOf } from '../model/choices.ts';
import { NO_FILES } from '../model/pile.ts';
import { maple, work } from './made.ts';

vi.mock('../../../data-api/addWork.ts', () => ({ MOST_PAGES: 30 }));

const pick = (seen: string | null, choice: 'usual' | 'replace' | 'add' | null) => ({
  studentId: maple,
  forId: null,
  seen,
  choice,
});

it('adds more pages unless told otherwise, and only replaces a mark for paper (D1 D2)', () => {
  expect(standingOf(work(), pick('first', 'usual'))).toMatchObject({
    choices: ['add', 'replace', 'skip'],
    chosen: 'add',
  });
  const paper = standingOf(work({ isOnPaper: true }), pick('first', 'usual'));
  expect(paper).toMatchObject({ choices: ['replace', 'skip'], chosen: 'replace' });
  expect(standingOf(work({ photos: 30 }), pick('first', 'usual')).chosen).toBeNull();
});

it('asks again when the work is not what the choice was made about (D7 D8 D9)', () => {
  expect(standingOf(work({ seen: 'newer' }), pick('first', 'replace'))).toMatchObject({ chosen: null, since: 'came' });
  expect(standingOf(work(), pick(null, 'usual'))).toMatchObject({ chosen: null, since: 'came' });
  expect(standingOf(work({ isOnPaper: true }), pick(null, 'usual')).since).toBe('paper');
  expect(standingOf(null, pick('first', 'replace'))).toMatchObject({ choices: [], since: 'gone' });
  // The teacher's own, still going up.
  expect(standingOf(work({ seen: '' }), pick(null, 'usual')).chosen).toBe('add');
});

it('keeps one choice for a student and assessment, about the work that is in', () => {
  const spot = { studentId: maple, forId: null };
  const twice = picked(picked(NO_FILES, spot, work(), 'add'), spot, work({ seen: 'newer' }), 'replace');
  expect(twice.picks).toHaveLength(1);
  expect(pickOf(twice, maple, null)).toMatchObject({ seen: 'newer', choice: 'replace' });
});
