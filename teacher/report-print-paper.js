// @ts-check
/* report-print-paper.js — Progress Reports: the Print Reports box's
   Sheets line (teacher/report-print-box.js), and the sentence a saved
   copy's reprint shows for its paper.

   The app cannot know what paper is in a printer, so the box asks: a
   Paper switch like the toolbar's (Letter | Legal), and right under it a
   plain sentence saying what that paper needs. Pages laid out for Legal
   and printed on Letter come out shrunken. Moved out of page-reports.js
   with the box's Sheets line on 2026-11-13. */
export const ReportPrintPaper = (function () {
  'use strict';

  var COUNTING = 'Counting Sheets…';

  /** @type {Record<string, string>} */
  var SENTENCE = {
    letter: 'Letter paper (8.5 × 11 in).',
    legal: 'Load Legal paper (8.5 × 14 in).',
  };

  /** What a paper needs, in one plain sentence (fixed text, no markup).
      @param {unknown} paper  'letter' or 'legal'; anything else reads as Letter. */
  function sentence(paper) {
    return paper === 'legal' ? SENTENCE.legal : SENTENCE.letter;
  }

  /** The Sheets line: "27 students · 1 sheet each", "24 on 1 sheet, 3 on 2".
      @param {number[]} sheets  each student's sheet count */
  function sheetsLine(sheets) {
    var n = sheets.length;
    /** @type {Record<number, number>} */
    var bySheets = {};
    sheets.forEach(function (k) {
      bySheets[k] = (bySheets[k] || 0) + 1;
    });
    var counts = Object.keys(bySheets)
      .map(Number)
      .sort(function (a, b) {
        return a - b;
      });
    var rest =
      counts.length > 1
        ? counts
            .map(function (k) {
              return bySheets[k] + ' on ' + k + (k === 1 ? ' sheet' : '');
            })
            .join(', ')
        : counts[0] > 1
          ? counts[0] + ' sheets' + (n === 1 ? '' : ' each')
          : n === 1
            ? '1 sheet'
            : '1 sheet each';
    return n + (n === 1 ? ' student' : ' students') + ' · ' + rest;
  }

  return { COUNTING: COUNTING, sentence: sentence, sheetsLine: sheetsLine };
})();

window.ReportPrintPaper = ReportPrintPaper; // bridge until the classic files that read it import it
