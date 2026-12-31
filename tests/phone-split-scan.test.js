/**
 * Split a Scan on the phone (Add Work for the Class, B7): the parts with no
 * DOM (teacher-mobile/split-scan-model.ts). The scan's model, the
 * name matching, the staging and the run are the desktop's own modules,
 * tested in tests/add-work-split.test.js and tests/add-work-class.test.js;
 * here, what the phone adds: which assessment comes first, what Return in
 * a name box takes, the named pieces staged on their students, and the
 * pieces that leave the scan once their students' work is added.
 */
import './setup-mobile.js';
import { afterEach, describe, expect, it } from 'vitest';

const fakePage = n => ({
  blob: new Blob(['b' + n], { type: 'image/jpeg' }),
  thumb: new Blob(['t' + n], { type: 'image/jpeg' }),
  hash: String(n).padStart(64, 'a'),
  width: 1545,
  height: 2000,
  name: 'page-' + n + '.jpg',
  page: n,
});
const scan = (n, blank = []) =>
  Array.from({ length: n }, (_, i) => ({ page: fakePage(i + 1), blank: blank.indexOf(i + 1) >= 0 }));

const CLASS = [
  { id: 's1', firstName: 'Avery', lastName: 'Chen' },
  { id: 's2', firstName: 'Liam', lastName: 'Chen' },
  { id: 's3', firstName: 'Zoë', lastName: 'Okafor' },
  { id: 's4', firstName: 'Theodore', lastName: 'Nguyen', preferred: 'Theo' },
];

// The globals the model reads, swapped for the test and put back after.
const swapped = {};
afterEach(() => {
  Object.keys(swapped).forEach(k => {
    globalThis[k] = swapped[k];
    delete swapped[k];
  });
});

const M = () => window.MSplitScanModel;

describe('Return in a name box', () => {
  it('takes a student only when the letters fit exactly one', () => {
    expect(M().typed(CLASS, 'Ave')).toBe('s1');
    expect(M().typed(CLASS, 'zoe')).toBe('s3');
    expect(M().typed(CLASS, 'Theo')).toBe('s4');
  });
  it('takes no one when two or more fit', () => {
    expect(M().typed(CLASS, 'Chen')).toBe('');
    expect(M().typed(CLASS, 'c')).toBe('');
  });
  it('takes no one for an empty box or letters that fit nobody', () => {
    expect(M().typed(CLASS, '')).toBe('');
    expect(M().typed(CLASS, '   ')).toBe('');
    expect(M().typed(CLASS, 'Xavier')).toBe('');
  });
});

describe('after Add Work', () => {
  it('takes only the added students’ pieces off the scan; the others keep their names', () => {
    const m = window.AddWorkSplitModel.model(scan(8, [4]), CLASS);
    m.setPer(2);
    m.name(0, 's2');
    m.name(1, 's1');
    m.name(2, 's3');
    const gone = M().settle(m, { s1: true, s3: true });
    // s1's piece took the blank page between its pages with it.
    expect(gone).toEqual([3, 4, 5, 6, 7]);
    expect(m.pieces().map(p => [p.nos, p.sid])).toEqual([
      [[1, 2], 's2'],
      [[8], ''],
    ]);
  });
  it('changes nothing when no one was added', () => {
    const m = window.AddWorkSplitModel.model(scan(4), CLASS);
    m.setPer(2);
    m.name(0, 's1');
    expect(M().settle(m, {})).toEqual([]);
    expect(m.pieces().map(p => [p.nos, p.sid])).toEqual([
      [[1, 2], 's1'],
      [[3, 4], ''],
    ]);
  });
});
