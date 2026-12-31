/**
 * Phone class sweep — teacher-mobile/sweep.ts (docs/DECISIONS.md,
 * "Observations (2026-10-18)", Mockup B).
 *
 * Done comes from the data (any observation dated today); Skip is per
 * device and per day. Save and next writes through addQuickOb and Undo
 * removes exactly that observation.
 */

import './helpers/page-names.js';
import './setup-mobile.js';

const H = MSweep._helpers;
const CID = 'sweep-test';
const TODAY = getTodayStr();

const STUDENTS = [
  { id: 's1', firstName: 'Cece', lastName: 'Adams', preferred: '' },
  { id: 's2', firstName: 'Noor', lastName: 'Baker', preferred: '' },
  { id: 's3', firstName: 'Sam', lastName: 'Chen', preferred: '' },
  { id: 's4', firstName: 'Sam', lastName: 'Diaz', preferred: '' },
];

function ago(days) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

describe('sweep helpers', () => {
  it('counts a student done only for an observation dated today', () => {
    const done = H.doneSet(
      [
        { studentId: 's1', created: new Date().toISOString() },
        { studentId: 's2', created: ago(2) },
      ],
      TODAY,
    );
    expect(done).toEqual({ s1: true });
  });

  it('adds a last initial for duplicate first names, the last name if that collides', () => {
    expect(H.tileNames(STUDENTS)).toEqual({ s1: 'Cece', s2: 'Noor', s3: 'Sam C.', s4: 'Sam D.' });
    const names = H.tileNames([
      { id: 'a', firstName: 'Ana', lastName: 'Lee' },
      { id: 'b', firstName: 'Ana', lastName: 'Lopez' },
      { id: 'c', firstName: 'Ben', lastName: 'Ng', preferred: 'Benji' },
    ]);
    expect(names).toEqual({ a: 'Ana Lee', b: 'Ana Lopez', c: 'Benji' });
  });

  it('roster order keeps the roster; longest since observed puts never-observed first', () => {
    const last = H.lastObserved([
      { studentId: 's1', created: ago(1) },
      { studentId: 's1', created: ago(9) },
      { studentId: 's2', created: ago(5) },
      { studentId: 's4', created: ago(1) },
    ]);
    expect(H.orderIds(STUDENTS, 'roster', last)).toEqual(['s1', 's2', 's3', 's4']);
    // s3 never observed; s2 five days ago; s1 and s4 both a day ago (roster breaks the tie).
    expect(H.orderIds(STUDENTS, 'longest', last)).toEqual(['s3', 's2', 's1', 's4']);
  });

  it('next student skips done and skipped, wraps round, and is null when no one is left', () => {
    const ids = ['s1', 's2', 's3', 's4'];
    expect(H.nextStudent(ids, { s2: true }, { s3: true }, 's1')).toBe('s4');
    expect(H.nextStudent(ids, {}, {}, 's4')).toBe('s1');
    expect(H.nextStudent(ids, { s1: true }, {}, null)).toBe('s2');
    expect(H.nextStudent(ids, { s1: true, s2: true, s3: true }, {}, 's4')).toBe(null);
    expect(H.nextStudent(ids, { s1: true, s2: true, s3: true, s4: true }, {}, null)).toBe(null);
  });

  it("puts the chosen type's starters first and keeps bank order otherwise", () => {
    const items = [
      { key: 'a', sentiment: 'strength' },
      { key: 'b', sentiment: 'growth' },
      { key: 'c', sentiment: 'strength' },
    ];
    expect(H.sortStarters(items, null).map(t => t.key)).toEqual(['a', 'b', 'c']);
    expect(H.sortStarters(items, 'growth').map(t => t.key)).toEqual(['b', 'a', 'c']);
  });

  it('keeps skipped per course and day, and drops older days', () => {
    localStorage.clear();
    localStorage.setItem('gb-sweep-skipped-' + CID + '-2026-01-01', '["s1"]');
    localStorage.setItem('gb-sweep-skipped-other-2026-01-01', '["s9"]');
    H.writeSkipped(CID, TODAY, { s2: true });
    expect(H.readSkipped(CID, TODAY)).toEqual({ s2: true });
    expect(localStorage.getItem('gb-sweep-skipped-' + CID + '-2026-01-01')).toBe(null);
    expect(localStorage.getItem('gb-sweep-skipped-other-2026-01-01')).toBe('["s9"]');
  });
});
