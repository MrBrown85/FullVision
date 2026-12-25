import { expect, it } from 'vitest';
import { linkShown, notRecorded, partAdded, recordingCard } from '../model/recording.ts';
import { ana, ben, cy, madePart, madePerson, madeRecording } from './made.ts';

it('names each part with less where it is narrow, and says what changed when it is sent again (J3 J5 J36)', () => {
  const parts = [madePart('one', 80_000, 'Opening'), madePart('two', 15_000), madePart('three', 5000, 'End')];
  const card = recordingCard(madeRecording({ parts }));
  expect(card?.strip.map(({ name, who }) => [name, who])).toEqual([
    ['1 · Opening · 1:20', 'Ana Abe'],
    ['Part 2 · 0:15', 'Ana'],
    ['3 · End', 'Ana'],
  ]);
  const first = { parts: parts.slice(0, 1), day: 'Dec 1', againDay: 'Dec 3', sentAt: '2026-12-03' };
  const again = recordingCard(madeRecording({ parts, first }));
  expect(again?.strip.map(({ stands }) => stands)).toEqual(['same', 'added', 'added']);
  expect(again?.again).toMatchObject({
    versions: [{ name: 'First Time · Dec 1' }, { name: 'Sent Again · Dec 3' }],
    changed: 'Play What Changed · 0:20',
    from: 'two',
  });
  expect(recordingCard(madeRecording({ parts, first }), true)?.parts).toHaveLength(1);
});

it('gives a group its own card, with everyone’s time and who has none, in the group’s order (J39–J42)', () => {
  const recording = madeRecording({
    people: [ana, ben, cy].map(madePerson),
    parts: [madePart('one', 60_000, 'Interview', [ben.id, ana.id]), madePart('two', 30_000, '', [ana.id])],
  });
  const card = recordingCard(recording);
  expect(card?.strip).toEqual([]);
  expect(card?.list?.map(({ title, who, time }) => [title, who, time])).toEqual([
    ['Part 1 of 2 · Interview', 'Ben, Ana', '1:00'],
    ['Part 2 of 2', 'Ana', '0:30'],
  ]);
  expect(card?.people.map(({ name, note, share }) => [name, note, share])).toEqual([
    ['Ana Abe', '2 Parts · 1:00', 1],
    ['Ben Bo', '1 Part · 0:30', 0.5],
    ['Cy Cole', 'Hasn’t Recorded · 0:00', 0],
  ]);
  expect(notRecorded(recording)).toBe('Cy hasn’t recorded a part.');
});

it('tells the teacher of a part added since, once (J6)', () => {
  const { parts } = madeRecording();
  const [one, two] = parts.map(({ id }) => id);
  expect(partAdded(parts, null)).toBe(null);
  expect(one && partAdded(parts, [one])).toEqual({
    id: two,
    words: 'Part 2 was added after you started grading.',
    play: 'Play Part 2',
  });
  expect(one && two && partAdded(parts, [one, two])).toBe(null);
});

it('opens only a web address (J32)', () => {
  expect(linkShown('https://www.example.org/x?y')).toEqual({
    site: 'example.org',
    opens: 'https://www.example.org/x?y',
  });
  for (const url of ['javascript:alert(1)', 'data:text/html,x', 'example.org']) expect(linkShown(url).opens).toBe('');
  expect(recordingCard(madeRecording({ parts: [], link: { url: 'https://example.org', sent: '' } }))).toBe(null);
});
