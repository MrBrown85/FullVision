import { expect, it } from 'vitest';
import type { Bulletin } from '../../../data-api/bulletins.ts';
import { toBulletinFileId, toBulletinId } from '../../../data-api/ids.ts';
import { noteOf, picked } from '../model/bulletins.ts';

const NOW = new Date(2026, 10, 18, 14, 0);
const at = (day: number, hour: number): string => new Date(2026, 10, day, hour, 15).toISOString();
const bulletin = (id: string, more: Partial<Bulletin> = {}): Bulletin => ({
  id: toBulletinId(id),
  key: id,
  takeBackKey: '',
  reactionsOn: true,
  kind: 'announcement',
  words: 'Bring  a\nruler',
  link: null,
  files: [],
  isPinned: false,
  pinnedUntil: '',
  posted: at(18, 10),
  state: 'posted',
  seen: { words: 'Seen by 24 of 26', notSeen: '2 Not Seen', percent: 92 },
  reactions: '',
  work: null,
  ...more,
});

it('puts the pinned one first through its last day, then the newest, five at most (V1)', () => {
  const pin = (pinnedUntil: string) => bulletin('pin', { isPinned: true, pinnedUntil, posted: at(2, 9) });
  const rest = [3, 9, 5, 7, 8, 6].map(day => bulletin(String(day), { posted: at(day, 9) }));
  const ids = (list: readonly Bulletin[]) => picked(list, '2026-11-18').map(({ id }) => id);
  expect(ids([...rest, pin('2026-11-18')])).toEqual(['pin', '9', '8', '7', '6']);
  expect(ids([...rest, pin('2026-11-17')])).toEqual(['9', '8', '7', '6', '5']);
});

it('says when, and who has seen it or why no one has (V2–V5 V9)', () => {
  const reminder = noteOf(bulletin('r', { kind: 'reminder', pinnedUntil: '2026-11-19' }), NOW);
  expect(reminder).toMatchObject({
    until: 'Until Thu',
    words: 'Bring a ruler',
    time: '10:15',
    seen: 'Seen by 24 of 26',
  });
  expect(reminder.spoken).toBe('Reminder · Until Thu: Bring a ruler, 10:15 a.m.');
  const times = [
    bulletin('a', { posted: NOW.toISOString() }),
    ...[17, 16, 9].map(day => bulletin('b', { posted: at(day, 8) })),
  ];
  expect(times.map(each => noteOf(each, NOW).time)).toEqual(['Just Now', 'Yesterday', 'Mon', 'Mon, Nov 9']);
  const states = (['waiting', 'stalled'] as const).map(state => noteOf(bulletin('w', { state, seen: null }), NOW).seen);
  expect(states).toEqual(['Not Sent Yet', 'Didn’t Finish Uploading']);
});

it('names its kind, and gives its words, or what stands in for them (V2)', () => {
  const file = { id: toBulletinFileId('f'), name: '', pages: 1, hasPictures: true };
  const photo = { ...file, kind: 'photo' } as const;
  const link = { name: 'Lab Safety Quiz', href: 'https://example.org', site: 'example.org' };
  const says = (more: Partial<Bulletin>) => {
    const { kind, words } = noteOf(bulletin('b', more), NOW);
    return [kind, words];
  };
  expect(says({})).toEqual(['Announcement', 'Bring a ruler']);
  expect(says({ words: '', files: [photo] })).toEqual(['Photo', 'A photo']);
  expect(says({ words: '', files: [photo], link })).toEqual(['Announcement', 'Lab Safety Quiz']);
  expect(says({ words: '', files: [{ ...file, kind: 'pdf', name: 'Unit 3.pdf' }] })).toEqual([
    'Announcement',
    'Unit 3.pdf',
  ]);
});
