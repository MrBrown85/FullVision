/**
 * The transcript in the grader, A10b: the pure parts (teacher/grader-transcript-model.js) — sections by
 * part, which line is lit at a time, where a comment's pin sits, how the engine's progress reads, and
 * which transcript shows.
 */
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

runInThisContext(appSource(new URL('../teacher/grader-transcript-model.js', import.meta.url)), {
  filename: 'teacher/grader-transcript-model.js',
});
const M = window.GraderTranscriptModel;

const parts = [
  { id: 'a', name: 'Opening', by: 'p' },
  { id: 'b', name: '', by: 'j' },
  { id: 'c', name: 'Closing', by: 'p' },
];
const label = (p, n) => p.name || 'Part ' + n;
const who = p => (p.by === 'p' ? 'Priya' : 'Jordan');
const lines = [
  { at: 12000, part: 'b', text: 'Second part, first line.' },
  { at: 0, part: 'a', text: 'First line.' },
  { at: 3000, part: 'a', text: 'Second line.' },
  { at: 5000, part: 'a', text: '   ' },
  { at: 20000, part: 'c', text: 'Closing line.' },
  { at: 9000, part: 'gone', text: 'A part that is not in the recording.' },
];

describe('sections by part', () => {
  it('groups the lines under each part in play order, headed by its name and speaker', () => {
    const secs = M.sections(parts, lines, label, who);
    expect(secs.map(s => [s.label, s.who])).toEqual([
      ['Opening', 'Priya'],
      ['Part 2', 'Jordan'],
      ['Closing', 'Priya'],
    ]);
    expect(secs[0].lines.map(l => l.text)).toEqual(['First line.', 'Second line.']);
  });
  it('leaves out empty lines, lines of a part that is not there, and a part with no words', () => {
    const secs = M.sections(parts.slice(0, 2), [lines[1], lines[3], lines[5]], label, who);
    expect(secs).toHaveLength(1);
    expect(secs[0].lines).toHaveLength(1);
  });
  it('numbers the lines across the sections in time order', () => {
    const secs = M.sections(parts, lines, label, who);
    expect(secs.flatMap(s => s.lines.map(l => l.i))).toEqual([0, 1, 2, 3]);
    expect(M.flatten(parts, lines).map(l => l.at)).toEqual([0, 3000, 12000, 20000]);
  });
  it('answers nothing for no transcript', () => {
    expect(M.sections(parts, null, label, who)).toEqual([]);
  });
});

describe('the lit line', () => {
  const flat = M.flatten(parts, lines);
  it('is the last line that began at or before the time', () => {
    expect(M.litAt(flat, 0)).toBe(0);
    expect(M.litAt(flat, 2999)).toBe(0);
    expect(M.litAt(flat, 3000)).toBe(1);
    expect(M.litAt(flat, 19999)).toBe(2);
    expect(M.litAt(flat, 999999)).toBe(3);
  });
  it('is none before the first line, and for an empty transcript', () => {
    expect(M.litAt([{ at: 500 }], 100)).toBe(-1);
    expect(M.litAt([], 100)).toBe(-1);
  });
});

describe('where a comment pin sits', () => {
  const flat = M.flatten(parts, lines);
  it('puts a pin beside the line it falls in', () => {
    const pins = M.pinsAt(flat, [
      { id: 'x', at: 3500 },
      { id: 'y', at: 12000 },
      { id: 'z', at: 4000 },
    ]);
    expect(pins).toEqual({ 1: ['x', 'z'], 2: ['y'] });
  });
  it('puts a moment before the first line on the first line, and none anywhere with no lines', () => {
    const early = M.pinsAt([{ at: 800 }, { at: 2000 }], [{ id: 'e', at: 100 }]);
    expect(early).toEqual({ 0: ['e'] });
    expect(M.pinsAt([], [{ id: 'e', at: 100 }])).toEqual({});
  });
});

describe('progress', () => {
  const name = n => ['Opening', 'Interview', 'Closing'][n - 1];
  it("counts the model download in the engine's own bytes", () => {
    const v = M.progressView({ stage: 'model', loaded: 40e6, total: 94e6 }, name);
    expect(v).toMatchObject({ gettingReady: 'doing', mb: 94, loadedMb: 40, pct: 42 });
  });
  it('says which part is being written out', () => {
    const v = M.progressView({ stage: 'part', index: 2, count: 3 }, name);
    expect(v).toMatchObject({ gettingReady: 'done', writing: 'Writing Out Interview', step: 'Part 2 of 3', pct: 33 });
  });
  it('names no part number for a recording of one part', () => {
    expect(M.progressView({ stage: 'part', index: 1, count: 1 }, name).step).toBe('');
  });
  it('starts as getting ready with nothing known', () => {
    expect(M.progressView(null, name)).toMatchObject({ gettingReady: 'doing', mb: 0, pct: 0 });
  });
});

describe('which transcript shows', () => {
  it("shows the students' first, then the teacher's, and the teacher's pick when there are two", () => {
    const t = { lines: [] };
    expect(M.whichShows(t, null, null)).toBe('students');
    expect(M.whichShows(null, t, null)).toBe('mine');
    expect(M.whichShows(null, null, null)).toBe('none');
    expect(M.whichShows(t, t, null)).toBe('students');
    expect(M.whichShows(t, t, 'mine')).toBe('mine');
    expect(M.whichShows(t, null, 'mine')).toBe('students');
  });
  it('keeps to the languages the menu offers, English otherwise', () => {
    expect(M.cleanLang('fr')).toBe('fr');
    expect(M.cleanLang('xx')).toBe('en');
  });
});
