import { describe, expect, it } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'vm';

const load = file => runInThisContext(appSource(file), { filename: file });
load('s/rec-edit-math.js');
load('s/rec-data-split.js');
const E = () => window.RecEditMath;
const MS = 220000;
const whole = [[0, MS]];

describe('the start and the end', () => {
  it('Start Here drops what is before the playhead', () => {
    expect(E().setStart(whole, MS, 8000)).toEqual([[8000, MS]]);
  });
  it('End Here drops what is after it', () => {
    expect(E().setEnd(whole, MS, 208000)).toEqual([[0, 208000]]);
  });
  it('moving an end back out gives the trimmed sound back', () => {
    const trimmed = E().setEnd(E().setStart(whole, MS, 8000), MS, 208000);
    expect(trimmed).toEqual([[8000, 208000]]);
    expect(E().setStart(trimmed, MS, 2000)).toEqual([[2000, 208000]]);
    expect(E().setEnd(trimmed, MS, 215000)).toEqual([[8000, 215000]]);
  });
  it('the ends never cross, and never close up to less than half a second', () => {
    const k = [[8000, 20000]];
    expect(E().setStart(k, MS, 30000)).toEqual([[19500, 20000]]);
    expect(E().setEnd(k, MS, 1000)).toEqual([[8000, 8500]]);
    expect(E().setStart(k, MS, -50)).toEqual([[0, 20000]]);
    expect(E().setEnd(k, MS, MS + 5000)).toEqual([[8000, MS]]);
  });
  it('a cut in the middle stays cut when an end moves', () => {
    const cut = [
      [0, 50000],
      [60000, MS],
    ];
    expect(E().setStart(cut, MS, 5000)).toEqual([
      [5000, 50000],
      [60000, MS],
    ]);
    expect(E().setEnd(cut, MS, 100000)).toEqual([
      [0, 50000],
      [60000, 100000],
    ]);
  });
  it('span is the first start and the last end', () => {
    expect(
      E().span([
        [8000, 50000],
        [60000, 208000],
      ]),
    ).toEqual([8000, 208000]);
    expect(E().span([])).toEqual([0, 0]);
  });
});

describe('cutting', () => {
  it('removes the range from what is kept', () => {
    expect(E().cutOut(whole, MS, 60000, 80000)).toEqual([
      [0, 60000],
      [80000, MS],
    ]);
  });
  it('a range given backwards cuts the same', () => {
    expect(E().cutOut(whole, MS, 80000, 60000)).toEqual(E().cutOut(whole, MS, 60000, 80000));
  });
  it('refuses a cut that would leave almost nothing', () => {
    expect(E().cutOut(whole, MS, 0, MS)).toBeNull();
    expect(E().cutOut(whole, MS, 100, MS)).toBeNull();
  });
});

describe('places on the kept timeline', () => {
  const k = [
    [1000, 3000],
    [5000, 9000],
  ];
  it('kept time to file time and back', () => {
    expect(E().length(k)).toBe(6000);
    expect(E().toFile(k, 0)).toBe(1000);
    expect(E().toFile(k, 2500)).toBe(5500);
    expect(E().toKept(k, 5500)).toBe(2500);
    expect(E().toKept(k, 4000)).toBe(2000);
    expect(E().toKept(k, 0)).toBe(0);
    expect(E().toKept(k, 99999)).toBe(6000);
  });
  it('the grey is what is not kept', () => {
    expect(E().trimmed(k, 10000)).toEqual([
      [0, 1000],
      [3000, 5000],
      [9000, 10000],
    ]);
    expect(E().trimmed(whole, MS)).toEqual([]);
  });
});

describe('split', () => {
  it('needs a second of kept sound each side: just under is refused, a second is enough', () => {
    expect(E().splittable(whole, 999)).toBe(false);
    expect(E().splittable(whole, 1000)).toBe(true);
    expect(E().splittable(whole, MS - 1000)).toBe(true);
    expect(E().splittable(whole, MS - 999)).toBe(false);
  });
  it('counts kept sound, not file time: a 0.2 s range then a gap leaves too little before', () => {
    const cut = [
      [0, 200],
      [5000, 9000],
    ];
    expect(E().splittable(cut, 5000)).toBe(false);
    expect(E().splittable(cut, 5799)).toBe(false);
    expect(E().splittable(cut, 5800)).toBe(true);
    expect(window.RecDataSplit.halves(cut, 5000)).toBe(null);
    expect(window.RecDataSplit.halves(cut, 5800)).toEqual([
      [
        [0, 200],
        [5000, 5800],
      ],
      [[5800, 9000]],
    ]);
  });
  it('the page and Demo Mode draw the line in the same place', () => {
    for (const at of [999, 1000, 41000, MS - 1000, MS - 999]) {
      expect(window.RecDataSplit.halves(whole, at) !== null).toBe(E().splittable(whole, at));
    }
  });
  it('needs sound each side', () => {
    expect(E().splittable(whole, 82000)).toBe(true);
    expect(E().splittable(whole, 200)).toBe(false);
    expect(E().splittable(whole, MS - 100)).toBe(false);
    expect(
      E().splittable(
        [
          [0, 1000],
          [5000, 9000],
        ],
        3000,
      ),
    ).toBe(false);
  });
});

describe('silence trimmed for you', () => {
  it('takes the quiet off both ends and leaves a quarter second', () => {
    expect(E().silence(120000, 3000, 2500)).toEqual({ keep: [[2750, 117750]], gone: 5000 });
  });
  it('leaves a take alone when there is little to take', () => {
    expect(E().silence(120000, 600, 500)).toBeNull();
    expect(E().silence(120000, 0, 0)).toBeNull();
  });
  it('trims one end only when that is the quiet one', () => {
    expect(E().silence(60000, 0, 4000)).toEqual({ keep: [[0, 56250]], gone: 3750 });
  });
  it('never trims a take down to nothing', () => {
    expect(E().silence(3000, 2900, 0)).toBeNull();
  });
});

describe('same', () => {
  it('compares ranges', () => {
    expect(E().same([[0, 5]], [[0, 5]])).toBe(true);
    expect(E().same([[0, 5]], [[0, 6]])).toBe(false);
    expect(E().same([[0, 5]], [])).toBe(false);
  });
});

describe('bars', () => {
  it('keeps the loudest of each slice, and never more than asked for', () => {
    const peaks = Array.from({ length: 240 }, (_, i) => (i % 10 === 3 ? 90 : 20));
    const b = E().bars(peaks, 72);
    expect(b).toHaveLength(72);
    expect(Math.max(...b)).toBe(90);
    expect(E().bars([5, 6, 7], 72)).toEqual([5, 6, 7]);
    expect(E().bars([], 72)).toEqual([0]);
  });
});
