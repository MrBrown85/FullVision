// @ts-check
/* report-print-who.js — Progress Reports, the Print Reports box's Which
   Students and Name groups (teacher/page-reports.js _printDialogHtml), and
   which students each choice prints.

   Opened on One Student, the box starts on This Student, the student on
   the canvas, named; the class is the next choice. Opened on Everyone it
   starts on the class, as before. Colin, 2026-11-29: on One Student with
   one student chosen, Print Reports "defaults to printing all students
   from that class. It shouldn't." The title and the Sheets line count
   what the choice prints. Moved out of page-reports.js with this change,
   which took that file past its size limit.

   `state` is the box's (page-reports.js _issueState): oneSid, the student
   on the canvas or null; who, 'one' | 'all' | 'changed'; counting, a paper
   being counted. `c` is its counts (page-reports.js _issueCounts). */
window.ReportPrintWho = (function () {
  'use strict';

  // The box's other parts, loaded before this file (teacher/router.js).
  /** @returns {any} */
  function paperRows() {
    return /** @type {any} */ (window).ReportPrintPaper;
  }

  /** The student on the canvas, if their report is in the counts; else null.
      @param {any} state @param {any} c @returns {string | null} */
  function oneSid(state, c) {
    var sid = state && state.oneSid;
    return sid && c.summary.perStudent[sid] ? sid : null;
  }

  /** Which Students as chosen, falling back to the class when the choice
      is not on offer.
      @param {any} state @param {any} c @returns {string} */
  function who(state, c) {
    var w = (state && state.who) || 'all';
    if (w === 'one' && !oneSid(state, c)) return 'all';
    if (w === 'changed' && !(c.last && c.changed.length)) return 'all';
    return w;
  }

  /** The students a choice prints.
      @param {any} state @param {any} c @param {string} w @returns {string[]} */
  function ids(state, c, w) {
    if (w === 'one') return [/** @type {string} */ (oneSid(state, c))];
    return w === 'changed' ? c.changed : c.ids;
  }

  /** @param {number} n */
  function title(n) {
    return 'Print ' + n + (n === 1 ? ' Report' : ' Reports');
  }

  /** @param {string} value @param {boolean} on @param {string} words @param {boolean} [off] */
  function option(value, on, words, off) {
    return (
      '<label class="issue-option"><input type="radio" name="issue-who" value="' +
      value +
      '"' +
      (on ? ' checked' : '') +
      (off ? ' disabled' : '') +
      '><span>' +
      words +
      '</span></label>'
    );
  }

  /** The Which Students and Name groups.
      @param {any} state @param {any} c @param {unknown} wait  a paper being counted
      @param {unknown} nameStyle  the Letterhead's name option
      @returns {string} */
  // html-safe: the student's name and the issue label esc()'d; counts are numbers; the rest is fixed markup
  function groupsHtml(state, c, wait, nameStyle) {
    var w = who(state, c);
    var one = oneSid(state, c);
    var html = '<fieldset class="issue-group"><legend>Which Students</legend>';
    if (one) {
      var name = esc(c.summary.perStudent[one].name);
      html += option('one', w === 'one', 'This Student <span class="issue-help">(' + name + ')</span>');
    }
    html += option('all', w === 'all', 'All ' + c.ids.length);
    if (c.last) {
      var count = wait ? paperRows().COUNTING : c.changed.length + (c.changed.length === 1 ? ' student' : ' students');
      html += option(
        'changed',
        w === 'changed',
        'Changed since the last print <span class="issue-help">(' +
          esc(/** @type {any} */ (window).ReportIssues.label(c.last).replace(/^Printed /, '')) +
          ' · ' +
          count +
          ')</span>',
        !(c.changed.length && !wait),
      );
    }
    html += '</fieldset>';
    // The Letterhead's Name option, here too so it can be set at print time.
    html += '<fieldset class="issue-group"><legend>Name</legend>';
    html +=
      '<label class="issue-option"><input type="radio" name="issue-name" value="preferred"' +
      (nameStyle !== 'first' ? ' checked' : '') +
      '><span>Preferred Name <span class="issue-help">(first name if none)</span></span></label>';
    html +=
      '<label class="issue-option"><input type="radio" name="issue-name" value="first"' +
      (nameStyle === 'first' ? ' checked' : '') +
      '><span>First Name</span></label>';
    html += '<div class="issue-help">The last name always follows.</div>';
    return html + '</fieldset>';
  }

  /** Which Students changed: the title and the Sheets line count what will print.
      @param {HTMLElement} overlay @param {any} state */
  function sync(overlay, state) {
    var c = state.counts;
    var chosen = ids(state, c, who(state, c));
    var head = overlay.querySelector('#issue-title');
    if (head) head.textContent = title(chosen.length);
    var sheets = overlay.querySelector('#issue-sheets');
    if (sheets && !state.counting) {
      sheets.textContent = paperRows().sheetsLine(
        chosen.map(function (sid) {
          return c.summary.perStudent[sid].sheets;
        }),
      );
    }
  }

  return { oneSid: oneSid, who: who, ids: ids, title: title, groupsHtml: groupsHtml, sync: sync };
})();
