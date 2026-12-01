import { describe, expect, it } from 'vitest';
import './setup-mobile.js';

const M = window.MGradeAudioModel;
const part = (id, ms, extra) =>
  Object.assign({ id, name: '', by: 'p', speakers: ['p'], ms, keep: [[0, ms]], mime: 'audio/webm' }, extra);
const rec = {
  parts: [
    part('a', 220000, { name: 'Opening' }),
    part('b', 245000, { name: 'Interview', by: 'j', speakers: ['j'] }),
    part('c', 72000),
  ],
  members: [
    { id: 'p', name: 'Priya Kaur', initials: 'PK' },
    { id: 'j', name: 'Jordan Lee', initials: 'JL' },
  ],
};

describe('the part rows on a recording card (artboard 61)', () => {
  it('number and name over who and length, and Playing on the one playing', () => {
    const rows = M.partRows(rec, 1);
    expect(rows.map(r => r.title)).toEqual(['1 · Opening', '2 · Interview', 'Part 3']);
    expect(rows[0].line).toBe('Priya · 3:40');
    expect(rows[1].line).toBe('Jordan · 4:05 · Playing');
    expect(rows[1].playing).toBe(true);
    expect(rows[2].line).toBe('Priya · 1:12');
  });
  it('a part with two speakers names both, and one nobody spoke names its recorder', () => {
    const r = {
      ...rec,
      parts: [part('a', 5000, { speakers: ['p', 'j'] }), part('b', 5000, { speakers: [], by: 'j' })],
    };
    expect(M.whoOf(r, r.parts[0])).toBe('Priya and Jordan');
    expect(M.whoOf(r, r.parts[1])).toBe('Jordan');
  });
  it('a name left as "Part 2" is not said twice', () => {
    const r = { ...rec, parts: [part('a', 5000), part('b', 5000, { name: 'Part 2' })] };
    expect(M.partRows(r, -1)[1].title).toBe('Part 2');
  });
});

describe('a comment at a moment (artboard 62)', () => {
  it('hears the five seconds up to it', () => {
    expect(M.windowOf(306000)).toEqual({ from: 301000, to: 306000 });
    expect(M.windowText(306000)).toBe('5:01 to 5:06');
    expect(M.windowOf(2000).from).toBe(0);
  });
  it('says the part and who, naming the part only when it has a name', () => {
    expect(M.whereText(rec, 100000)).toBe('Part 1 · Opening · Priya');
    expect(M.whereText(rec, 306000)).toBe('Part 2 · Interview · Jordan');
    expect(M.whereText(rec, 500000)).toBe('Part 3 · Priya');
  });
  it('moves five seconds and stays inside the recording', () => {
    expect(M.nudge(306000, -1, 537000)).toBe(301000);
    expect(M.nudge(306000, 1, 537000)).toBe(311000);
    expect(M.nudge(3000, -1, 537000)).toBe(0);
    expect(M.nudge(535000, 1, 537000)).toBe(537000);
  });
  it('puts a pin as a percent of the wave', () => {
    expect(M.percent(134000, 537000)).toBeCloseTo(24.95, 1);
    expect(M.percent(10, 0)).toBe(0);
    expect(M.percent(9e9, 100)).toBe(100);
  });
});

describe('moments under criteria', () => {
  const list = [
    { id: 'x', at: 330000, crit: 'c2', text: 'b' },
    { id: 'y', at: 134000, crit: 'c1', text: 'a' },
    { id: 'z', at: 90000, crit: null, text: 'g' },
    { id: 'w', at: 60000, crit: 'c1', text: 'earlier' },
  ];
  it('groups by criterion in time order, General under the empty key', () => {
    const g = M.byCriterion(list);
    expect(g.c1.map(c => c.id)).toEqual(['w', 'y']);
    expect(g.c2.map(c => c.id)).toEqual(['x']);
    expect(g[''].map(c => c.id)).toEqual(['z']);
  });
  it('a pin is named with its time and criterion', () => {
    expect(M.pinLabel(list[1], { c1: 'Communicating' })).toBe('Comment at 2:14, Communicating');
    expect(M.pinLabel(list[2], {})).toBe('Comment at 1:30');
  });
});

describe('speed and the lock screen', () => {
  it('goes 1×, 1.5×, 2× and round', () => {
    expect(M.nextSpeed(1)).toBe(1.5);
    expect(M.nextSpeed(1.5)).toBe(2);
    expect(M.nextSpeed(2)).toBe(1);
    expect(M.speedText(1.5)).toBe('1.5×');
  });
  it('says the student and part over the piece', () => {
    expect(M.mediaTitles(1, 'Priya Kaur', 'The Conscription Crisis')).toEqual({
      title: 'Priya Kaur · Part 2',
      artist: 'The Conscription Crisis',
    });
  });
});

describe('the card’s own markup', () => {
  it('the wave’s pins are named by their time and criterion, placed as a fraction of the wave', () => {
    const pins = window.MGradeAudioMoments.pinList([{ id: 'a', at: 134000, crit: 'c1' }], 536000, {
      c1: 'Communicating',
    });
    expect(pins).toEqual([{ id: 'a', at: 134000 / 536000, label: '', name: 'Comment at 2:14, Communicating' }]);
  });
  it('with the flag off the card has no place for a recording', () => {
    localStorage.setItem('fv-build-recordings', '0');
    try {
      expect(window.MGradeAudio.html('sci8', { id: 'x' }, { id: 'y' })).toBe('');
    } finally {
      localStorage.removeItem('fv-build-recordings');
    }
  });
  it('a line about the work stays as it was when no recording is there', () => {
    expect(window.MGradeAudio.words({ assessment_id: 'x', enrollment_id: 'y' }, 2, '2 photos')).toBe('2 photos');
    expect(window.MGradeAudio.words(null, 0, '0 photos')).toBe('0 photos');
  });
});

describe('the wave for the whole recording', () => {
  it('lays the parts end to end, the loudest under each slice', () => {
    const parts = [part('a', 1000, { peaks: [10, 90] }), part('b', 1000, { peaks: [30, 30] })];
    expect(M.peaksOf(parts, 4)).toEqual([10, 90, 30, 30]);
  });
  it('follows the kept ranges and gives 0 for a part with no peaks', () => {
    const parts = [part('a', 2000, { peaks: [10, 20, 30, 40], keep: [[1000, 2000]] }), part('b', 1000)];
    expect(M.peaksOf(parts, 2)).toEqual([40, 0]);
  });
});
