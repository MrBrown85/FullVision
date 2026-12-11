/**
 * Grading a recording by a group of any size, G4t: the pure parts (teacher/grader-audio-group-model.js) —
 * when the group layout shows, who spoke, each member's share, the list of every part, the words under the rubric.
 */
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

for (const f of ['shared/recording-model', 'teacher/grader-audio-group-model']) {
  runInThisContext(appSource(new URL(`../${f}.js`, import.meta.url)), { filename: f + '.js' });
}
const G = window.GraderAudioGroupModel;
const RM = window.RecordingModel;

const members = ['Ali Hassan', 'Noor Al-Rashid', 'Mateo Cruz', 'Fatima Hassan'].map((name, i) => ({
  id: 'm' + i,
  name,
  initials: name
    .split(' ')
    .map(w => w[0])
    .join(''),
}));
const part = (id, by, speakers, ms, name) => ({ id, by, speakers, ms, keep: [[0, ms]], name });

describe('when the group layout shows', () => {
  it('needs more than six parts or more than two people', () => {
    expect(G.isGroup(new Array(6).fill({}), members.slice(0, 2))).toBe(false);
    expect(G.isGroup(new Array(7).fill({}), members.slice(0, 2))).toBe(true);
    expect(G.isGroup([{}, {}], members.slice(0, 3))).toBe(true);
    expect(G.isGroup([], [])).toBe(false);
  });
});

describe('who spoke in a part', () => {
  it('is its speakers, else whoever recorded it, and its colour is the first', () => {
    const p = part('p', 'm1', ['m0', 'm1', 'm2'], 1000);
    expect(G.speakersOf(p)).toEqual(['m0', 'm1', 'm2']);
    expect(G.colourId(p)).toBe('m0');
    expect(G.speakersOf({ id: 'q', by: 'm3' })).toEqual(['m3']);
    expect(G.colourId({ id: 'q', by: 'm3' })).toBe('m3');
    expect(G.speakersOf({ id: 'r' })).toEqual([]);
  });
  it('names them by first name, and in full only when two share one', () => {
    expect(G.whoWords(part('p', 'm0', ['m0', 'm1', 'm2'], 1), members)).toBe('Ali, Noor, Mateo');
    const twins = [
      { id: 'a', name: 'Sam Lee' },
      { id: 'b', name: 'Sam Park' },
    ];
    expect(G.whoWords({ speakers: ['a', 'b'] }, twins)).toBe('Sam Lee, Sam Park');
  });
});

describe('Who Spoke', () => {
  const parts = [part('1', 'm0', ['m0'], 60000), part('2', 'm1', ['m1', 'm2'], 120000), part('3', 'm1', ['m1'], 30000)];
  const rows = G.whoRows(parts, members, RM.fmt, RM.talkTime);
  it('is one row a member, in the group order', () => {
    expect(rows.map(r => r.id)).toEqual(['m0', 'm1', 'm2', 'm3']);
  });
  it('shares a part between its speakers', () => {
    expect(rows.map(r => r.ms)).toEqual([60000, 90000, 60000, 0]);
    expect(rows.map(r => r.parts)).toEqual([1, 2, 1, 0]);
  });
  it('draws each bar against the most time, and an empty one at nothing', () => {
    expect(rows.map(r => r.pct)).toEqual([67, 100, 67, 0]);
  });
  it('words the note, and says Hasn’t Recorded for a member with no parts', () => {
    expect(G.whoNote(rows[0])).toBe('1 Part · 1:00');
    expect(G.whoNote(rows[1])).toBe('2 Parts · 1:30');
    expect(G.whoNote(rows[3])).toBe('Hasn’t Recorded · 0:00');
    expect(rows[3].none).toBe(true);
  });
  it('knows who is speaking in a part', () => {
    expect(G.speakingAt(parts, 1)).toEqual(['m1', 'm2']);
    expect(G.speakingAt(parts, -1)).toEqual([]);
    expect(G.speakingAt(parts, 9)).toEqual([]);
  });
});

describe('the words under the rubric', () => {
  const none = id => ({ id, parts: 0 });
  const some = id => ({ id, parts: 1 });
  it('names one member who has not recorded', () => {
    expect(G.missingWords(members, [some('m0'), some('m1'), some('m2'), none('m3')])).toBe(
      'Fatima hasn’t recorded a part.',
    );
  });
  it('names several, and nobody when all have', () => {
    expect(G.missingWords(members, [some('m0'), none('m1'), none('m2'), some('m3')])).toBe(
      'Noor and Mateo haven’t recorded a part.',
    );
    expect(G.missingWords(members, [none('m0'), none('m1'), none('m2'), some('m3')])).toBe(
      'Ali, Noor and Mateo haven’t recorded a part.',
    );
    expect(
      G.missingWords(
        members,
        members.map(m => some(m.id)),
      ),
    ).toBe('');
  });
});

describe('the list of every part', () => {
  const parts = [part('1', 'm0', ['m0'], 65000, 'Interview, Part 1'), part('2', 'm1', ['m1', 'm2'], 9000, '')];
  it('numbers each part with its name, who and length, and marks the one playing', () => {
    const list = G.partList(parts, members, 1, RM.fmt, RM.partMs, RM.label);
    expect(list).toEqual([
      { id: '1', n: 1, name: 'Interview, Part 1', who: 'Ali', len: '1:05', playing: false },
      { id: '2', n: 2, name: 'Part 2', who: 'Noor, Mateo', len: '0:09', playing: true },
    ]);
  });
  it('heads the card with the part, of how many, and its name when it has one', () => {
    expect(G.headLine(parts[0], 3, 11)).toBe('Part 4 of 11 · Interview, Part 1');
    expect(G.headLine(parts[1], 1, 2)).toBe('Part 2 of 2');
  });
});

describe('the times under the waveform', () => {
  it('are a few, evenly spaced, from start to end, however many parts', () => {
    expect(G.evenTicks(1100000, 600)).toEqual([0, 220000, 440000, 660000, 880000, 1100000]);
    expect(G.evenTicks(1000, 100)).toEqual([0, 1000]);
  });
});
