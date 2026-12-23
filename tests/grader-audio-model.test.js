/**
 * Grading a recording, A5: the pure parts (teacher/grader-audio-model.ts, grader-audio-keymap.js) —
 * comments at a moment, the mark a level click leaves, the part strip's shares, a typed time and the keys.
 */
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

for (const f of ['grader-audio-model', 'grader-audio-keymap']) {
  runInThisContext(appSource(new URL(`../teacher/${f}.ts`, import.meta.url)), {
    filename: `teacher/${f}.ts`,
  });
}
const M = window.GraderAudioModel;
const K = window.GraderAudioKeymap;

describe('a typed time', () => {
  it('reads m:ss, h:mm:ss and plain seconds', () => {
    expect(M.parseClock('2:14')).toBe(134000);
    expect(M.parseClock('1:02:10')).toBe(3730000);
    expect(M.parseClock('90')).toBe(90000);
  });
  it('refuses what is not a time', () => {
    expect(M.parseClock('2:75')).toBeNull();
    expect(M.parseClock('abc')).toBeNull();
    expect(M.parseClock('')).toBeNull();
    expect(M.parseClock('1:2:3:4')).toBeNull();
  });
});

describe('comments at a moment', () => {
  it('keeps comments in time order', () => {
    let list = M.add([], { id: 'b', at: 5000, text: 'later' });
    list = M.add(list, { id: 'a', at: 1000, text: 'sooner' });
    expect(list.map(c => c.id)).toEqual(['a', 'b']);
  });
  it('edits and removes by id', () => {
    let list = M.add([], { id: 'a', at: 1000, text: 'x' });
    list = M.edit(list, 'a', { text: 'y', crit: 'k1' });
    expect(list[0]).toMatchObject({ text: 'y', crit: 'k1' });
    expect(M.remove(list, 'a')).toEqual([]);
  });
  it('drops an empty untagged comment but keeps a mark and a tagged moment', () => {
    let list = M.add([], { id: 'a', at: 1, text: '  ' });
    list = M.add(list, { id: 'b', at: 2, crit: 'k2', text: '' });
    list = M.mark(list, 'k1', 2000);
    expect(M.kept(list).map(c => c.id)).toEqual(['b', 'mk-k1']);
  });
  it('last criterion used is the latest tagged', () => {
    let list = M.add([], { id: 'a', at: 1, crit: 'k1', text: 'x' });
    list = M.add(list, { id: 'b', at: 2, crit: null, text: 'y' });
    list = M.add(list, { id: 'c', at: 3, crit: 'k2', text: 'z' });
    expect(M.lastCrit(list)).toBe('k2');
    expect(M.lastCrit([])).toBeNull();
  });
});

describe('the moment a level click marks', () => {
  it('marks a criterion once, moving the mark on a second click', () => {
    let list = M.mark([], 'k1', 5000);
    list = M.mark(list, 'k1', 9000);
    expect(list).toHaveLength(1);
    expect(M.momentFor(list, 'k1')).toBe(9000);
  });
  it('points the chip at the mark, else the first comment, else nothing', () => {
    let list = M.add([], { id: 'a', at: 7000, crit: 'k1', text: 'x' });
    expect(M.momentFor(list, 'k1')).toBe(7000);
    list = M.mark(list, 'k1', 3000);
    expect(M.momentFor(list, 'k1')).toBe(3000);
    expect(M.momentFor(list, 'k2')).toBeNull();
  });
  it('words typed into a mark make it an ordinary comment', () => {
    let list = M.mark([], 'k1', 3000);
    list = M.edit(list, 'mk-k1', { text: 'Clear voice here' });
    expect(M.isMark(list[0])).toBe(false);
    expect(list[0].text).toBe('Clear voice here');
  });
  it('keeps every letter typed into a mark, and keeps the words when the level is clicked again', () => {
    let list = M.mark([], 'k1', 3000);
    for (const text of ['C', 'Cl', 'Clear']) list = M.edit(list, 'mk-k1', { text });
    expect(list.map(c => c.text)).toEqual(['Clear']);
    list = M.mark(list, 'k1', 9000);
    expect(list.map(c => [c.at, c.text])).toEqual([
      [3000, 'Clear'],
      [9000, ''],
    ]);
    expect(M.momentFor(list, 'k1')).toBe(9000);
    expect(new Set(list.map(c => c.id)).size).toBe(2);
  });
});

describe('the part strip', () => {
  const parts = [
    { id: 'p1', by: 'e1', ms: 220000 },
    { id: 'p2', by: 'e2', ms: 245000 },
    { id: 'p3', by: 'e1', ms: 72000 },
  ];
  const members = [
    { id: 'e1', name: 'Priya', initials: 'P' },
    { id: 'e2', name: 'Jordan', initials: 'J' },
  ];
  const rows = M.strip(
    parts,
    members,
    p => p.ms,
    (p, n) => 'Part ' + n,
  );
  it('gives each part its share of the time', () => {
    expect(rows.map(r => Math.round(r.share * 1000))).toEqual([410, 456, 134]);
    expect(rows.reduce((s, r) => s + r.share, 0)).toBeCloseTo(1);
  });
  it('names who spoke', () => {
    expect(rows[1].who).toBe('Jordan');
    expect(rows[0].label).toBe('Part 1');
  });
  it('finds the part holding a moment', () => {
    expect(M.partAt(parts, 0)).toBe(0);
    expect(M.partAt(parts, 220000)).toBe(1);
    expect(M.partAt(parts, 9e9)).toBe(2);
  });
});

describe('speeds', () => {
  it('steps one way or the other and stops at the ends', () => {
    expect(M.stepRate(1, 1)).toBe(1.5);
    expect(M.stepRate(1.5, 1)).toBe(2);
    expect(M.stepRate(2, 1)).toBe(2);
    expect(M.stepRate(1, -1)).toBe(1);
  });
});

describe('the keys', () => {
  const key = (k, extra = {}) => K.actionFor(Object.assign({ key: k }, extra));
  it('maps the free keys', () => {
    expect(key(' ', { code: 'Space' })).toBe('play');
    expect(key('c')).toBe('comment');
    expect(key('C')).toBe('comment');
    expect(key('l')).toBe('loop');
    expect(key('[')).toBe('slower');
    expect(key(']')).toBe('faster');
    expect(key(',')).toBe('back');
    expect(key('.')).toBe('forward');
    expect(key('?', { shiftKey: true })).toBe('keys');
    expect(key('!', { shiftKey: true, code: 'Digit1' })).toBe('part:1');
  });
  it('never takes a key the grader already uses', () => {
    for (const k of ['1', '2', '3', '4', '5', '6', '+', '-', '=', '_', 'm', 'M', 'h', 'H', 'Escape', 'Enter']) {
      expect(key(k)).toBeNull();
    }
    for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) expect(key(k)).toBeNull();
    expect(key('Enter', { metaKey: true })).toBeNull();
  });
  it('is silent in a field, with a modifier and on a button for Space', () => {
    expect(key('c', { inField: true })).toBeNull();
    expect(key('c', { metaKey: true })).toBeNull();
    expect(key(' ', { code: 'Space', onButton: true })).toBeNull();
  });
  it('lets only Escape through while the picker is open', () => {
    expect(key('c', { pickerOpen: true })).toBeNull();
    expect(key('Escape', { pickerOpen: true })).toBe('close-picker');
  });
  it('lists every key it takes', () => {
    expect(K.LIST.map(r => r.does).join('|')).toMatch(/Play.*Comment.*Loop.*Slower.*Jump to Part/);
  });
  it('loops: start here, end here, off', () => {
    let l = K.nextLoop({ a: null, b: null }, 1000);
    expect(l).toEqual({ a: 1000, b: null });
    l = K.nextLoop(l, 4000);
    expect(l).toEqual({ a: 1000, b: 4000 });
    expect(K.nextLoop(l, 5000)).toEqual({ a: null, b: null });
  });
});

describe('the bars and the quiet', () => {
  const part = { id: 'p', ms: 4000, peaks: [50, 60, 2, 2, 2, 2, 70, 80] };
  const segs = [{ part, from: 0, to: 4000, offset: 0 }];
  it('shows the loudest of each slice', () => {
    expect(M.barsOf(segs, 4000, 4).map(b => b.h)).toEqual([60, 2, 2, 80]);
    expect(M.barsOf(segs, 4000, 4)[0].part).toBe(part);
  });
  it('follows only the kept range', () => {
    const half = [{ part, from: 2000, to: 4000, offset: 0 }];
    expect(M.barsOf(half, 2000, 2).map(b => b.h)).toEqual([2, 80]);
  });
  it('finds long quiet stretches only', () => {
    expect(M.silencesOf(part, 1500)).toEqual([[1000, 3000]]);
    expect(M.silencesOf(part, 2500)).toEqual([]);
  });
});

describe('a recording sent again', () => {
  const len = p => p.ms;
  const first = [
    { id: 'a', ms: 220000 },
    { id: 'b', ms: 245000 },
    { id: 'c', ms: 72000 },
  ];
  const now = [
    { id: 'a', ms: 220000 },
    { id: 'b2', ms: 232000 },
    { id: 'c', ms: 72000 },
  ];
  it('says which parts are the same, redone or added', () => {
    expect(M.compare(first, now)).toEqual(['same', 'redone', 'same']);
    expect(M.compare(first, now.concat([{ id: 'd', ms: 1000 }]))).toEqual(['same', 'redone', 'same', 'added']);
  });
  it('adds up what changed', () => {
    expect(M.changedMs(now, M.compare(first, now), len)).toBe(232000);
  });
  it('keeps an earlier comment’s place in a part that is the same', () => {
    expect(M.whereNow({ at: 134000 }, first, now, len)).toEqual({ at: 134000, part: 0, state: 'same' });
    // Part 3 is the same but sits after a shorter part 2 now.
    expect(M.whereNow({ at: 220000 + 245000 + 5000 }, first, now, len)).toEqual({
      at: 220000 + 232000 + 5000,
      part: 2,
      state: 'same',
    });
  });
  it('takes a comment in a part done again to that part’s start', () => {
    expect(M.whereNow({ at: 300000 }, first, now, len)).toEqual({ at: 220000, part: 1, state: 'redone' });
  });
});
