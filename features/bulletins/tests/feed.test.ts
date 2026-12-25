// The Bulletins page's own rules. That it says what today's page says is tests/bulletins-same-as-today.test.js. Each test
// names the lines of docs/plans/observations-bulletins-parity.md it proves.
import { expect, it } from 'vitest';
import type { Bulletin } from '../../../data-api/bulletins.ts';
import { feedOf, readersWords, writtenAt } from '../model/feed.ts';
import { madeBulletin, madeFile } from './made.ts';

const TODAY = '2026-11-17'; // a Tuesday
const at = (day: string, time = '10:15'): string => new Date(`${day}T${time}`).toISOString();
const only = (more: Partial<Bulletin>) => {
  const [section] = feedOf('here', [madeBulletin(more)], TODAY).sections;
  return { name: section?.name, ...section?.cards[0] };
};

it('names the days as a list does, and says the day with the time (S2 T2)', () => {
  const said = ['2026-11-17', '2026-11-16', '2026-11-15', '2026-11-11', '2026-11-10', '2026-09-08', '2025-12-09'].map(
    day => {
      const { name, time } = only({ posted: at(day) });
      return [name, time];
    },
  );
  expect(said).toEqual([
    ['Today', '10:15 a.m.'],
    ['Yesterday', 'Yesterday 10:15 a.m.'],
    ['Sunday', 'Sunday 10:15 a.m.'],
    ['Wednesday', 'Wednesday 10:15 a.m.'],
    ['Tue, Nov 10', 'Tue, Nov 10 10:15 a.m.'],
    ['Tue, Sep 8', 'Tue, Sep 8 10:15 a.m.'],
    ['Tue, Dec 9, 2025', 'Tue, Dec 9, 2025 10:15 a.m.'],
  ]);
  expect(only({ posted: at(TODAY, '00:05') }).time).toBe('12:05 a.m.');
});

it('says none are posted only when it knows (M9 M10 M11)', () => {
  const words = (['here', 'coming', 'failed', 'missing'] as const).map(state => feedOf(state, [], TODAY).empty);
  expect(words.map(each => each && `${each.title} ${each.hint}`.trim())).toEqual([
    'Nothing Posted Yet Write the first bulletin above.',
    null,
    'Bulletins Didn’t Load Try again in a moment.',
    'Bulletins are not available yet.',
  ]);
});

it('counts a file’s pages', () => {
  const files = [1, 12].map(madeFile);
  expect(only({ files }).files?.map(({ pages }) => pages)).toEqual(['1 Page', '12 Pages']);
  expect(only({ files }).files?.map(({ pictures, more }) => [pictures, more])).toEqual([
    [1, ''],
    [4, '+8 more'],
  ]);
});

it('says why no student has one', () => {
  const problems = (['posted', 'waiting', 'stalled'] as const).map(state => only({ state }).problem);
  expect(problems).toEqual(['', 'Not Sent Yet', 'Its file didn’t finish uploading. Delete it and post again.']);
});

it('names one or two paused students, and counts more, or ones it has no names for (N2 N3)', () => {
  const said = (paused: number, pausedNames: string[], withoutCard = 0) =>
    readersWords({ isPageOn: true, mayViewAsStudent: true, withoutCard, paused, pausedNames });
  expect(said(2, ['Ana Ruiz', 'Ben Lee'], 4)).toEqual({
    withoutCard: '4 Have No Card Yet',
    paused: 'Ana Ruiz and Ben Lee Not Counted (Page Paused)',
  });
  expect(said(3, ['Ana', 'Ben', 'Cy']).paused).toBe('3 Not Counted (Page Paused)');
  expect(said(1, []).paused).toBe('1 Not Counted (Page Paused)');
  expect(said(0, [])).toEqual({ withoutCard: '', paused: '' });
});

it('shows one not sent yet though the others did not come (R3)', () => {
  const { sections, empty } = feedOf('failed', [madeBulletin({ state: 'waiting' })], TODAY);
  expect(sections[0]?.cards[0]?.problem).toBe('Not Sent Yet');
  expect(empty?.title).toBe('Bulletins Didn’t Load');
});

it('says when one that came back was written (R8)', () => {
  const days = [TODAY, '2026-11-16', '2026-11-15', '2026-05-01'];
  expect(days.map(day => writtenAt(at(day, '12:17'), TODAY))).toEqual([
    '12:17 p.m.',
    'yesterday at 12:17 p.m.',
    'Sunday at 12:17 p.m.',
    'Fri, May 1 at 12:17 p.m.',
  ]);
});
