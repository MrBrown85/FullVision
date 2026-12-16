import { describe, it, expect } from 'vitest';
import { countByFile, check, lowered } from '../scripts/strict-ratchet.mjs';

describe('strict ratchet', () => {
  it('counts errors per file and skips continuation lines', () => {
    const out = [
      "shared/a.js(3,5): error TS7006: Parameter 'x' implicitly has an 'any' type.",
      "shared/a.js(9,1): error TS2322: Type 'a' is not assignable to type 'b'.",
      "  Type 'a' is not assignable to type 'b'.",
      "teacher/b.js(1,1): error TS7006: Parameter 'y' implicitly has an 'any' type.",
    ].join('\n');
    expect(countByFile(out)).toEqual({ 'shared/a.js': 2, 'teacher/b.js': 1 });
  });

  it('passes a file at its baseline', () => {
    expect(check({ 'a.js': 3 }, { 'a.js': 3 }, ['a.js'])).toEqual([]);
  });

  it('fails an entry above its file, so a fall is locked in by --update', () => {
    const [msg, ...rest] = check({ 'a.js': 3 }, { 'a.js': 1 }, ['a.js']);
    expect(rest).toEqual([]);
    expect(msg).toContain('a.js fell to 1');
    expect(msg).toContain('allows 3');
    expect(msg).toContain('--update');
    expect(check({ 'a.js': 3 }, {}, ['a.js'])[0]).toContain('a.js passes strict now');
    expect(check({ 'gone.js': 2 }, {}, ['a.js'])[0]).toContain('gone.js is gone');
  });

  it('passes once --update has lowered the entries', () => {
    const counts = { 'a.js': 1, 'b.js': 4 };
    const files = ['a.js', 'b.js', 'c.js'];
    const baseline = { 'a.js': 3, 'b.js': 4, 'c.js': 2, 'gone.js': 5 };
    expect(check(baseline, counts, files)).toHaveLength(3);
    expect(check(lowered(baseline, counts), counts, files)).toEqual([]);
  });

  it('fails a file over its baseline, naming file and numbers', () => {
    const [msg, ...rest] = check({ 'a.js': 3 }, { 'a.js': 4 }, ['a.js']);
    expect(rest).toEqual([]);
    expect(msg).toContain('a.js');
    expect(msg).toContain('4');
    expect(msg).toContain('3');
  });

  it('fails a file with errors and no entry (new or already clean)', () => {
    const out = check({}, { 'new.js': 1 }, ['new.js', 'clean.js']);
    expect(out).toHaveLength(1);
    expect(out[0]).toContain('new.js');
  });

  it('lets a fall in one file hide nothing in another', () => {
    const out = check({ 'a.js': 5 }, { 'a.js': 1, 'new.js': 2 }, ['a.js', 'new.js']);
    expect(out.filter(m => m.includes('new.js'))).toHaveLength(1);
    expect(out.find(m => m.includes('new.js'))).toContain('no baseline entry');
  });

  it('ignores errors in files that are not app files', () => {
    expect(check({}, { 'types/x.d.ts': 9 }, ['a.js'])).toEqual([]);
  });

  it('lowers entries, drops those at 0, and never raises or adds', () => {
    expect(lowered({ 'a.js': 5, 'b.js': 2, 'c.js': 1 }, { 'a.js': 3, 'b.js': 9, 'new.js': 4 })).toEqual({
      'a.js': 3,
      'b.js': 2,
    });
  });
});
