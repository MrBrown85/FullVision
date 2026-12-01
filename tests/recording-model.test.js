import { describe, expect, it } from 'vitest';

const M = window.RecordingModel;
const part = (id, ms, extra) =>
  Object.assign({ id, name: '', by: 'a', speakers: ['a'], ms, mime: 'audio/webm' }, extra);

describe('lengths', () => {
  it('a part with no keep is its whole length; keep ranges are summed', () => {
    expect(M.partMs(part('p', 5000))).toBe(5000);
    expect(
      M.partMs(
        part('p', 5000, {
          keep: [
            [0, 1000],
            [2000, 2500],
          ],
        }),
      ),
    ).toBe(1500);
    expect(M.total([part('a', 1000), part('b', 2500)])).toBe(3500);
  });
  it('clips a range to the file and drops empty ones', () => {
    expect(
      M.partMs(
        part('p', 1000, {
          keep: [
            [-50, 400],
            [900, 2000],
            [500, 500],
          ],
        }),
      ),
    ).toBe(500);
  });
});

describe('fmt and label', () => {
  it('writes minutes and seconds, and hours', () => {
    expect(M.fmt(537000)).toBe('8:57');
    expect(M.fmt(5000)).toBe('0:05');
    expect(M.fmt(3730000)).toBe('1:02:10');
    expect(M.fmt(-4)).toBe('0:00');
  });
  it('names a part or falls back to Part N', () => {
    expect(M.label(part('p', 1, { name: ' Opening ' }), 3)).toBe('Opening');
    expect(M.label(part('p', 1), 3)).toBe('Part 3');
  });
});

describe('segments, locate, offsetOf', () => {
  const parts = [
    part('a', 3000, {
      keep: [
        [500, 1500],
        [2000, 3000],
      ],
    }),
    part('b', 4000),
  ];
  it('lists kept ranges in play order with their offsets', () => {
    expect(M.segments(parts).map(s => [s.part.id, s.from, s.to, s.offset])).toEqual([
      ['a', 500, 1500, 0],
      ['a', 2000, 3000, 1000],
      ['b', 0, 4000, 2000],
    ]);
  });
  it('finds the part, the place in its kept length and in its file', () => {
    expect(M.locate(parts, 1500)).toMatchObject({ index: 0, within: 1500, at: 2500 });
    expect(M.locate(parts, 2500)).toMatchObject({ index: 1, within: 500, at: 500 });
    expect(M.locate(parts, 99999)).toMatchObject({ index: 1, within: 4000 });
    expect(M.locate([], 5)).toBeNull();
  });
  it('says where a part starts', () => {
    expect(M.offsetOf(parts, 'b')).toBe(2000);
    expect(M.offsetOf(parts, 'zz')).toBe(-1);
  });
});

describe('move', () => {
  const parts = [part('a', 1), part('b', 1), part('c', 1)];
  it('moves one place and returns a new array', () => {
    expect(M.move(parts, 'b', -1).map(p => p.id)).toEqual(['b', 'a', 'c']);
    expect(M.move(parts, 'b', 'down').map(p => p.id)).toEqual(['a', 'c', 'b']);
    expect(parts.map(p => p.id)).toEqual(['a', 'b', 'c']);
  });
  it('stops at the ends', () => {
    expect(M.move(parts, 'a', -1).map(p => p.id)).toEqual(['a', 'b', 'c']);
    expect(M.move(parts, 'c', 1).map(p => p.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('edits as keep ranges', () => {
  const p = part('p', 10000);
  it('cut removes a span', () => {
    const c = M.cut(p, 2000, 4000);
    expect(c.keep).toEqual([
      [0, 2000],
      [4000, 10000],
    ]);
    expect(M.partMs(c)).toBe(8000);
    expect(M.cut(c, 1000, 5000).keep).toEqual([
      [0, 1000],
      [5000, 10000],
    ]);
    expect(p.keep).toBeUndefined();
  });
  it('trim keeps a span', () => {
    expect(M.trim(p, 1000, 9000).keep).toEqual([[1000, 9000]]);
    expect(M.trim(M.cut(p, 4000, 6000), 3000, 7000).keep).toEqual([
      [3000, 4000],
      [6000, 7000],
    ]);
  });
  it('split makes two parts; the second is new and unnamed', () => {
    const named = Object.assign({}, p, { name: 'Intro' });
    const [a, b] = M.split(named, 4000);
    expect(a).toMatchObject({ id: 'p', name: 'Intro', keep: [[0, 4000]] });
    expect(b).toMatchObject({ id: 'p~2', name: '', isNew: true, keep: [[4000, 10000]] });
    expect(M.partMs(a) + M.partMs(b)).toBe(10000);
  });
  it('split at an end does nothing', () => {
    expect(M.split(p, 0)).toEqual([p]);
    expect(M.split(p, 10000)).toEqual([p]);
  });
});

describe('talkTime', () => {
  it('gives each speaker an equal share', () => {
    const members = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const parts = [part('1', 6000, { speakers: ['a', 'b'] }), part('2', 2000, { by: 'c', speakers: [] })];
    expect(M.talkTime(parts, members)).toEqual([
      { id: 'a', ms: 3000, parts: 1 },
      { id: 'b', ms: 3000, parts: 1 },
      { id: 'c', ms: 2000, parts: 1 },
    ]);
  });
});

describe('colour', () => {
  const members = Array.from({ length: 10 }, (_, i) => ({ id: 'm' + i }));
  it('teacher view: by place, the ninth repeats the first', () => {
    expect(M.colour(members, 'm0', null).solid).toBe('#0066cc');
    expect(M.colour(members, 'm1', null).solid).toBe('#7c4dcc');
    expect(M.colour(members, 'm8', null).solid).toBe('#0066cc');
  });
  it('student view: me is blue, the others take the rest', () => {
    expect(M.colour(members, 'm3', 'm3').solid).toBe('#0066cc');
    expect(M.colour(members, 'm0', 'm3').solid).toBe('#7c4dcc');
    expect(M.colour(members, 'm4', 'm3').solid).toBe('#795548');
    const seen = new Set(members.filter(m => m.id !== 'm3').map(m => M.colour(members, m.id, 'm3').solid));
    expect(seen.has('#0066cc')).toBe(false);
    expect(seen.size).toBe(7);
  });
  it('has no level colour among the eight', () => {
    expect(M.PALETTE.length).toBe(8);
  });
});

describe('minutesToGrade', () => {
  it('rounds the sent, ungraded listening up to whole minutes', () => {
    const sent = { status: 'sent', parts: [part('a', 61000)] };
    const back = { status: 'returned', parts: [part('b', 600000)] };
    expect(M.minutesToGrade([sent, back])).toBe(2);
    expect(M.minutesToGrade([])).toBe(0);
  });
});

describe('samplePeaks', () => {
  it('is the same for a seed, at most 400, each 0 to 100', () => {
    const a = M.samplePeaks(3, 900);
    expect(a).toEqual(M.samplePeaks(3, 900));
    expect(a.length).toBe(400);
    expect(a.every(n => n >= 0 && n <= 100)).toBe(true);
  });
});
