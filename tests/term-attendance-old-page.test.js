/** Tests of the old computer app (teacher/), from tests/term-attendance.test.js. They go with it. */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const CID = 'term-attendance';
const MAX = { id: 'stu-max', firstName: 'Max', lastName: 'Lind', pronouns: 'he/him' };

describe('term attendance', () => {
  beforeEach(() => {
    localStorage.clear();
    delete _cache.termRatings[CID];
  });

  it('prints this year and this term on the report card, and nothing without totals', () => {
    _cache.students[CID] = [MAX];
    COURSES[CID] = { id: CID, name: 'Science 8', gradingSystem: 'proficiency' };
    const ctx = { termId: 'term-3', termLabel: 'Year-End' };
    expect(ReportBlocks.renderBlockAttendance(CID, MAX, ctx, {})).toBe('');
    saveTermAttendance(CID, MAX.id, 'term-1', 4, 3);
    saveTermAttendance(CID, MAX.id, 'term-3', 10, 5);
    const html = ReportBlocks.renderBlockAttendance(CID, MAX, ctx, {});
    // This term by default (the totals less the last report's), the year on request.
    expect(html).toContain('Classes Absent</span> <b>6</b>');
    expect(html).toContain('Times Late</span> <b>2</b>');
    expect(html).toContain('This Term');
    const year = ReportBlocks.renderBlockAttendance(CID, MAX, ctx, { period: 'year' });
    expect(year).toContain('Classes Absent</span> <b>10</b>');
    expect(year).toContain('Times Late</span> <b>5</b>');
    expect(year).toContain('Year to Date');
    expect(ReportBlocks.renderBlockAttendance(CID, MAX, ctx, { late: false })).not.toContain('Times Late');
  });
});

describe('Report 2 with Report 1’s attendance blank (Colin, 2026-11-03: “Year total, no ‘this term’”)', () => {
  // The teacher left Report 1's attendance blank and entered Max's year
  // total of 14 at Report 2: nobody knows how many of the 14 were this term.
  beforeEach(() => {
    localStorage.clear();
    delete _cache.termRatings[CID];
    _cache.students[CID] = [MAX];
    COURSES[CID] = { id: CID, name: 'Science 8', gradingSystem: 'proficiency' };
    saveTermAttendance(CID, MAX.id, 'term-2', 14, '');
  });

  it('prints the total under Year to Date, not This Term', () => {
    const html = ReportBlocks.renderBlockAttendance(CID, MAX, { termId: 'term-2' }, {});
    expect(html).toContain('Classes Absent</span> <b>14</b>');
    expect(html).toContain('Year to Date');
    expect(html).not.toContain('This Term');
    const half = ReportBlocks.renderBlockAttendance(CID, MAX, { termId: 'term-2' }, { size: 'half' });
    expect(half).toContain('Year to Date');
    expect(half).not.toContain('This Term');
  });
});

describe('the comment says the year’s total (Colin, 2026-11-25: “The year’s total”, “so far this year”)', () => {
  // Report 1 had 5 absences and 2 lates; Report 2 has 14 and 6. This term's
  // share is 9 and 4; the comment says 14 and 6.
  beforeEach(() => {
    localStorage.clear();
    delete _cache.termRatings[CID];
    _cache.students[CID] = [MAX];
    COURSES[CID] = { id: CID, name: 'Science 8', gradingSystem: 'proficiency' };
    saveTermAttendance(CID, MAX.id, 'term-1', 5, 2);
    saveTermAttendance(CID, MAX.id, 'term-2', 14, 6);
  });

  it('the Attendance card and the printed block still read the term’s own figures', () => {
    const att = getTermAttendance(CID, MAX.id, 'term-2');
    expect(att).toMatchObject({ absences: 14, lates: 6, absencesThisTerm: 9, latesThisTerm: 4 });
    const html = ReportBlocks.renderBlockAttendance(CID, MAX, { termId: 'term-2' }, {});
    expect(html).toContain('Classes Absent</span> <b>9</b>');
    expect(html).toContain('This Term');
  });
});

describe('the Attendance card’s boxes (live run: 99999999 and 1e+21 printed, 2.7 became “two”)', () => {
  const RQ = ReportQuestionnaire;
  let hadDoc, oldDoc, els;
  const input = (value, badInput) => {
    const cls = new Set();
    const attrs = {};
    return {
      value,
      validity: { badInput: !!badInput },
      classList: { toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)), contains: c => cls.has(c) },
      setAttribute: (k, v) => (attrs[k] = v),
      removeAttribute: k => delete attrs[k],
      attrs,
    };
  };
  beforeEach(() => {
    localStorage.clear();
    delete _cache.termRatings[CID];
    hadDoc = 'document' in globalThis;
    oldDoc = globalThis.document;
    els = { 'tq-att-absences': input(''), 'tq-att-lates': input(''), 'tq-att-note': { innerHTML: '' } };
    globalThis.document = {
      getElementById: id => els[id] || null,
      querySelector: () => null,
      querySelectorAll: () => [],
    };
    // No student on screen: the card saves and redraws its note only.
    RQ.configure({ activeCourse: CID, renderReports: () => {} });
    RQ.tqStudentIndex = 0;
  });
  afterEach(() => {
    if (hadDoc) globalThis.document = oldDoc;
    else delete globalThis.document;
  });
  const enter = (a, l) => {
    els['tq-att-absences'].value = a;
    els['tq-att-lates'].value = l;
    RQ.tqSetAttendance(MAX.id);
    return getTermAttendance(CID, MAX.id, ReportBlocks.getTermId());
  };

  it('reads a box as a whole number from 0 to 200, or not at all', () => {
    expect(RQ.attendanceValue(input('3'))).toBe(3);
    expect(RQ.attendanceValue(input(' 0 '))).toBe(0);
    expect(RQ.attendanceValue(input('200'))).toBe(200);
    expect(RQ.attendanceValue(input(''))).toBe('');
    ['2.7', '-4', '201', '99999999', '1e+21', 'abc'].forEach(v => expect(RQ.attendanceValue(input(v))).toBeNull());
    expect(RQ.attendanceValue(input('', true))).toBeNull();
  });

  it('saves nothing from a box that holds anything else, and says so plainly', () => {
    expect(enter('3', '1')).toMatchObject({ absences: 3, lates: 1 });
    expect(els['tq-att-note'].innerHTML).toBe('Added to the comment.');
    for (const [a, l] of [
      ['99999999', '1e+21'],
      ['2.7', '1.2'],
      ['-4', '-1'],
      ['5', '201'],
    ]) {
      expect(enter(a, l)).toMatchObject({ absences: 3, lates: 1 });
      expect(els['tq-att-note'].innerHTML).toContain('Enter a whole number from 0 to 200.');
    }
    expect(els['tq-att-absences'].classList.contains('bad')).toBe(false);
    expect(els['tq-att-lates'].classList.contains('bad')).toBe(true);
    expect(els['tq-att-lates'].attrs['aria-invalid']).toBe('true');
    expect(enter('4', '2')).toMatchObject({ absences: 4, lates: 2 });
    expect(els['tq-att-lates'].classList.contains('bad')).toBe(false);
    expect(els['tq-att-note'].innerHTML).toBe('Added to the comment.');
  });
});
