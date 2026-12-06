// @ts-check
/* Your Rubric as printed, where the screen is wide enough (an iPad or a computer; s/fb-rubric.css shows it from
   640 px wide): one row per criterion, a column per level from the highest, the student's level outlined with
   its plus or minus, and the teacher's comment on a row of its own under that criterion, as on the printout
   (teacher/rubric-print.js; Colin, Dec 5 2026: "put the comment in a row under the criterion row, like it
   actually is on the printout"). Every word is the view's (shared/student-view.js). */
(function () {
  'use strict';

  var TICKED =
    '<svg class="sp-fbr-box" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M7.5 12.3l3 3 6-6.3" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var NOT_YET =
    '<svg class="sp-fbr-box sp-fbr-box-open" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/></svg>';

  /** @param {unknown} level */
  function lvClass(level) {
    var lv = Math.round(Number(level));
    return lv >= 1 && lv <= 4 ? lv : 0;
  }

  /** @param {any[]} checks */
  function checksHtml(checks) {
    return (checks || [])
      .map(function (k) {
        return (
          '<span class="sp-fbr-check' +
          (k.ticked ? '' : ' sp-fbr-check-open') +
          '">' +
          (k.ticked ? TICKED : NOT_YET) +
          '<span>' +
          esc(k.label) +
          '<span class="sp-vh">' +
          (k.ticked ? ', ticked' : ', not ticked') +
          '</span></span></span>'
        );
      })
      .join('');
  }

  // The column heads: the level names of the first row, highest first.
  /** @param {any[]} rows */
  function headHtml(rows) {
    var levels = (rows[0] && rows[0].whole) || [];
    return (
      '<thead><tr><th scope="col" class="sp-fbg-corner"><span class="sp-vh">Criterion</span></th>' +
      levels
        .slice()
        .reverse()
        .map(function (l) {
          return '<th scope="col" class="sp-fbg-lv sp-fbr-c' + lvClass(l.level) + '">' + esc(l.name) + '</th>';
        })
        .join('') +
      '</tr></thead>'
    );
  }

  /** @param {any} row @param {any} l @param {any} o */
  function cellHtml(row, l, o) {
    var four = (row.whole || []).length === 4;
    return (
      '<td class="sp-fbg-cell sp-fbr-c' +
      lvClass(l.level) +
      (l.you ? ' sp-fbg-you' : '') +
      '">' +
      (l.you
        ? '<span class="sp-fbg-mine"><span class="sp-vh">Your level: </span>' +
          esc(four ? l.name : row.levelName || l.name) +
          (four ? o.sign(o.signOf(row.text)) : '') +
          '</span>'
        : '') +
      (l.descriptor ? '<span class="sp-fbr-words">' + esc(l.descriptor) + '</span>' : '') +
      checksHtml(l.checks) +
      '</td>'
    );
  }

  /** @param {any} row */
  function saidHtml(row) {
    var whose = window.RowOwner ? RowOwner.lineHtml(row) : '';
    if (!row.comment && !row.own) return '';
    return (
      whose +
      (row.comment ? '<p class="sp-fbr-note">' + esc(row.comment) + '</p>' : '') +
      (row.own ? '<p class="sp-fbr-note sp-fbr-own">' + esc(row.own) + '</p>' : '')
    );
  }

  /** @param {any} row @param {any} o @param {number} span */
  function rowHtml(row, o, span) {
    var fix = (o.fixing || []).indexOf(row.name) >= 0;
    var said = saidHtml(row);
    return (
      '<tr class="sp-fbg-row' +
      (fix ? ' sp-fbr-fix' : '') +
      '"><th scope="row" class="sp-fbg-name"><span class="sp-fbg-crit">' +
      esc(row.name) +
      '</span>' +
      (row.text
        ? '<span class="sp-fbr-given sp-lvt-' + lvClass(row.level) + '">' + esc(row.text) + '</span>'
        : '<span class="sp-fbr-given sp-fbr-none">Not Graded</span>') +
      (row.was ? '<span class="sp-fbr-wasline">' + esc('Was ' + row.was) + '</span>' : '') +
      '</th>' +
      (row.whole || [])
        .slice()
        .reverse()
        .map(function (l) {
          return cellHtml(row, l, o);
        })
        .join('') +
      '</tr>' +
      (said
        ? '<tr class="sp-fbg-saidrow"><td></td><td colspan="' +
          span +
          '"><div class="sp-fbr-said">' +
          said +
          '</div></td></tr>'
        : '')
    );
  }

  /* The table, or nothing for a rubric whose rows do not share one set of columns. */
  /** @param {any} p @param {{ fixing: string[], sign: (s: string) => string, signOf: (t: string) => string }} o */
  function html(p, o) {
    var rows = p.rubric.rows || [];
    var span = rows.length && rows[0].whole ? rows[0].whole.length : 0;
    if (
      !span ||
      rows.some(function (r) {
        return !r.whole || r.whole.length !== span;
      })
    )
      return '';
    return (
      '<table class="sp-fbg">' +
      '<caption class="sp-vh">' +
      esc(p.rubric.name || 'Your Rubric') +
      '</caption>' +
      headHtml(rows) +
      '<tbody>' +
      rows
        .map(function (row) {
          return rowHtml(row, o, span);
        })
        .join('') +
      '</tbody></table>'
    );
  }

  /** @type {any} */ (window).FbRubricGrid = { html: html };
})();
