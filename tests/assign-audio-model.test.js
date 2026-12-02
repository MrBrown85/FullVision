/**
 * The pure parts of recordings on the Assignments page and in the Inbox (teacher/assign-audio-model.js,
 * slice A6): the listening time's words, the part chips coloured by person, who plays next in Listen to
 * All, the bars of a waveform and where each part begins.
 */
import { describe, expect, it } from 'vitest';

const M = () => window.AssignAudioModel;

const rec = {
  members: [
    { id: 'a', name: 'Priya Kaur', initials: 'PK' },
    { id: 'b', name: 'Jordan Kim', initials: 'JK' },
  ],
  parts: [
    { id: 'p1', name: 'Opening', by: 'a', speakers: ['a'], ms: 4000, keep: [[0, 4000]], peaks: [10, 80, 30, 60] },
    { id: 'p2', name: '', by: 'b', speakers: ['b'], ms: 4000, keep: [[0, 4000]], peaks: [20, 20, 90, 40] },
  ],
};

describe('the listening time', () => {
  it('reads "24 Min", and nothing for none', () => {
    expect(M().minutesText(24)).toBe('24 Min');
    expect(M().minutesText(0)).toBe('');
    expect(M().minutesText(null)).toBe('');
  });
  it('goes on the Grade Submissions button after a dot', () => {
    expect(M().gradeWords(24)).toBe('Grade Submissions · 24 Min');
    expect(M().gradeWords(0)).toBe('Grade Submissions');
  });
  it('reads "3:02 / 8:57"', () => {
    expect(M().timeText(182000, 537000)).toBe('3:02 / 8:57');
    expect(M().timeText(182000, 537000, null)).toBe('3:02 / 8:57');
  });
  it('past the Maximum Length, the total says how far over', () => {
    expect(M().timeText(182000, 537000, 300000)).toBe('3:02 / 8:57 (3:57 over)');
    expect(M().timeText(182000, 537000, 600000)).toBe('3:02 / 8:57');
  });
});

describe('what came with the recording', () => {
  it('counts photos, links and writing', () => {
    expect(M().alsoSentCount(null)).toBe(0);
    expect(M().alsoSentCount({ files: [{}, {}], links: [{}], writing: { chars: 40 } })).toBe(4);
    expect(M().alsoSentCount({ files: [], writing: { chars: 0 } })).toBe(0);
  });
});

describe('the part chips', () => {
  it('name the part and the person, coloured by the person', () => {
    const chips = M().partChips(rec);
    expect(chips.map(c => c.text)).toEqual(['Opening · Priya', 'Part 2 · Jordan']);
    expect(chips[0].text_colour).toBe(RecordingModel.PALETTE[0].text);
    expect(chips[1].text_colour).toBe(RecordingModel.PALETTE[1].text);
  });
  it('find the part under the playhead', () => {
    expect(M().partIndexAt(rec, 1000)).toBe(0);
    expect(M().partIndexAt(rec, 5000)).toBe(1);
  });
});

describe('whose it is', () => {
  it('names one, two or more', () => {
    expect(M().whose({ members: [{ name: 'Priya Kaur' }] })).toBe('Priya Kaur');
    expect(M().whose(rec)).toBe('Priya Kaur and Jordan Kim');
    expect(M().whose({ members: [{ name: 'A' }, { name: 'B' }, { name: 'C' }] })).toBe('A and 2 more');
  });
});

describe('Listen to All', () => {
  const order = ['s1', 's2', 's3', 's4'];
  const recs = { s1: rec, s2: null, s3: rec, s4: { parts: [{ id: 'z' }] } };
  const all = () => true;
  it('lists the recordings in the page order, a group once, none without sound', () => {
    const q = M().queue(order, sid => recs[sid], all);
    expect(q.map(x => x.sid)).toEqual(['s1', 's4']);
  });
  it('leaves out work that no longer waits', () => {
    const q = M().queue(
      order,
      sid => recs[sid],
      sid => sid !== 's1',
    );
    expect(q.map(x => x.sid)).toEqual(['s3', 's4']);
  });
  it('goes on to the next, then ends', () => {
    expect(M().nextIndex(-1, 3)).toBe(0);
    expect(M().nextIndex(1, 3)).toBe(2);
    expect(M().nextIndex(2, 3)).toBe(-1);
  });
});

describe('the waveform', () => {
  it('takes each bar from the part that plays there', () => {
    const bars = M().barsOf(rec, 8);
    expect(bars).toHaveLength(8);
    expect(bars.slice(0, 4).every(b => b.who === 'a')).toBe(true);
    expect(bars.slice(4).every(b => b.who === 'b')).toBe(true);
    expect(bars[1].h).toBe(80);
    expect(bars[6].h).toBe(90);
  });
  it('says where the second part begins', () => {
    expect(M().boundaries(rec)).toEqual([0.5]);
  });
  it('tints a colour toward white', () => {
    expect(M().tint('#0066cc')).toBe('#b8d4f1');
    expect(M().tint('#000000', 0)).toBe('#ffffff');
  });
});
