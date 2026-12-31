/**
 * The class fit off the click (speed assessment R1). The fit line counts
 * every student's sheets; a tick, an edit or a saved comment used to lay
 * the whole class out in one task straight after the click. Now the
 * click lays out nothing for the fit, the class is laid out a piece at a
 * time while the page is idle, and each student's layout is kept by what
 * it reads, so a change to one student lays out that student only.
 * Counted, not timed.
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

describe('a report’s hash, kept per text (R7)', () => {
  // The hash as it was: djb2 over the text, a print date's text left out.
  const djb2 = str => {
    let h = 5381;
    const s = String(str || '').replace(/(<[^>]*\sdata-print-date\b[^>]*>)[^<]*/g, '$1');
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(16);
  };
  it('is the same hash, asked once or many times', () => {
    const html = '<div class="x"><span data-print-date="1">As of Nov 13</span> Cece</div>';
    expect(ReportIssues.hash(html)).toBe(djb2(html));
    expect(ReportIssues.hash(html)).toBe(djb2(html));
    expect(ReportIssues.hash(html.replace('Nov 13', 'Nov 14'))).toBe(djb2(html));
    expect(ReportIssues.hash('')).toBe(djb2(''));
    expect(ReportIssues.hash(null)).toBe(djb2(null));
    for (let i = 0; i < 600; i++) expect(ReportIssues.hash('<p>' + i + '</p>')).toBe(djb2('<p>' + i + '</p>'));
  });
});
