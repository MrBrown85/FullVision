/**
 * GradeChange (teacher/grade-change.js) for a piece with no date assigned. calc.js counts such a piece in
 * every reporting term's grade (assessmentInYearToDate), so giving it a date after a term's end takes it
 * out of that term's grade, and taking its date away puts it back in. Both ask first, in Bulk Edit, the
 * form and the calendar alike. No grade math changes here: only when the question is asked.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const CID = 'gc-no-date';
let was;
beforeEach(() => {
  was = globalThis.getReportingTerms;
  globalThis.getReportingTerms = () => [
    { ordinal: 1, label: 'Term 1', starts_on: '2026-09-01', ends_on: '2026-11-27' },
    { ordinal: 2, label: 'Term 2', starts_on: '2026-11-30', ends_on: '2027-01-29' },
  ];
});
afterEach(() => {
  globalThis.getReportingTerms = was;
});

const undated = { id: 'a', title: 'Lab', scoreMode: 'proficiency' };
const dated = day => ({ ...undated, date: day });

describe('a date assigned from nothing, or to nothing', () => {
  it('from nothing to a day after a term’s end: it leaves that term’s grade, so it asks', () => {
    expect(GradeChange.moves(CID, undated, 'date', '2026-12-01')).toBe(true);
    const q = GradeChange.question(CID, [undated], 'date', '2026-12-01', false);
    expect(q.message).toContain('Term 1');
  });

  it('from nothing to a day inside the first term: it stays in every term, so nothing is asked', () => {
    expect(GradeChange.moves(CID, undated, 'date', '2026-10-01')).toBe(false);
  });

  it('from a day after a term’s end to nothing: it joins that term’s grade, so it asks', () => {
    expect(GradeChange.moves(CID, dated('2026-12-01'), 'date', '')).toBe(true);
  });

  it('from a day inside the first term to nothing: it was in every term already, so nothing is asked', () => {
    expect(GradeChange.moves(CID, dated('2026-10-01'), 'date', '')).toBe(false);
  });

  it('the calendar’s datesQuestion asks for a piece given its first date after a term’s end', () => {
    const q = GradeChange.datesQuestion(CID, [undated], { a: '2026-12-01' }, 'Change Date');
    expect(q && q.ok).toBe('Change Date');
  });

  it('two days on one side of every term’s end still ask nothing', () => {
    expect(GradeChange.moves(CID, dated('2026-12-01'), 'date', '2026-12-08')).toBe(false);
  });
});
