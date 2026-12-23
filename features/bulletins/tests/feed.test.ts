// The Bulletins page's own rules. That it says what today's page says is tests/bulletins-same-as-today.test.js. Each test
// names the lines of docs/plans/observations-bulletins-parity.md it proves.
import { expect, it } from 'vitest';
import type { Bulletin } from '../../../data-api/bulletins.ts';
import { toBulletinId } from '../../../data-api/ids.ts';
import { feedOf, readersWords } from '../model/feed.ts';

const TODAY = '2026-11-17'; // a Tuesday
const at = (day: string, time = '10:15'): string => new Date(`${day}T${time}`).toISOString();
const bulletin = (more: Partial<Bulletin> = {}): Bulletin => ({
  id: toBulletinId('one'),
  kind: 'announcement',
  words: 'Bring a calculator.',
  link: null,
  files: [],
  isPinned: false,
  pinnedUntil: '',
  posted: at(TODAY),
  state: 'posted',
  seen: 0,
  canSee: 26,
  seenWords: 'Not Seen Yet',
  reactions: '',
  work: null,
  ...more,
});
const only = (more: Partial<Bulletin>) => {
  const [section] = feedOf('here', [bulletin(more)], TODAY).sections;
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
  expect(words.map(each => each && [`${each.title} ${each.hint}`.trim(), each.canTryAgain])).toEqual([
    ['Nothing posted yet. Write the first bulletin above.', false],
    null,
    ['Bulletins could not be read. Try again in a moment.', true],
    ['Bulletins are not available yet.', false],
  ]);
});

it('says nobody has seen one that no student has', () => {
  expect(only({ state: 'waiting' })).toMatchObject({ problem: 'Not Sent Yet', seen: null });
  expect(only({ state: 'stalled', reactions: '👍 2' })).toMatchObject({ seen: null, reactions: '' });
});

it('names one or two paused students, and counts more, or ones it has no names for (N2 N3)', () => {
  const said = (paused: number, pausedNames: string[], withoutCard = 0) =>
    readersWords({ isPageOn: true, hasStudents: true, withoutCard, paused, pausedNames });
  expect(said(2, ['Ana Ruiz', 'Ben Lee'], 4)).toEqual({
    withoutCard: '4 Have No Card Yet',
    paused: 'Ana Ruiz and Ben Lee Not Counted (Page Paused)',
  });
  expect(said(3, ['Ana', 'Ben', 'Cy']).paused).toBe('3 Not Counted (Page Paused)');
  expect(said(1, []).paused).toBe('1 Not Counted (Page Paused)');
  expect(said(0, [])).toEqual({ withoutCard: '', paused: '' });
});
