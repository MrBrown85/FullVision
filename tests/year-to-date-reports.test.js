/**
 * A report's grade is the year to date as of the report's end date (Colin,
 * 2026-11-03, decision 15). Teachers grade cumulatively; a reporting term is
 * a checkpoint, not a fresh start. Colin's example from the term-scoping
 * audit: Mean, one competency, a 2 in October and a 4 in December. Report 1
 * (to Nov 27) is 2.0; Report 2 (to Jan 29) is 3.0, not Term 2's 4.0 alone;
 * the gradebook is 3.0. Every report surface reads it: the Academic Summary,
 * Proficiency, Assignment Grades' Course Grade and category grade, the Quick
 * Report, Generate's facts and the phone report.
 */
import './setup.js';
import './helpers/page-names.js';
import { expect, it } from 'vitest';

/* Review follow-ups (2026-11-03). */

it('7. Strongest still needs 3 pieces, counted year to date', () => {
  const pts = n => Array.from({ length: n }, (_, i) => ({ id: 'w' + i, v: 3, d: '2026-10-0' + (i + 1) }));
  const comps = [
    { id: 'a', level: 3.8, scores: pts(3) },
    { id: 'b', level: 2.5, scores: pts(3) },
  ];
  expect(CommentBank.strongestOf(comps).map(c => c.id)).toEqual(['a']);
  comps[0].scores = pts(2);
  expect(CommentBank.strongestOf(comps)).toEqual([]);
});
