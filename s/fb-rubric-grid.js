// @ts-check
/* Your Rubric as printed, where the screen is wide enough (an iPad or a computer; s/fb-rubric.css shows it from
   640 px wide): one row per criterion, a column per level from the highest, the student's level outlined with
   its plus or minus, and the teacher's comment on a row of its own under that criterion, as on the printout
   (teacher/rubric-print.js; Colin, Dec 5 2026: "put the comment in a row under the criterion row, like it
   actually is on the printout"). Every word is the view's (shared/student-view.js). */
import { esc } from '../shared/html.js';

export const FbRubricGrid = (function () {
  'use strict';

  /* Shared with the cards (s/fb-rubric.js), handed over on each call: the level's colour class and the boxes. */
  /** @type {(level: unknown) => number} */
  let lvClass = () => 0;
  /** @type {(checks: any[]) => string} */
  let checksHtml = () => '';

  // The column heads: the level names of the first row, highest first.
  /** @param {any[]} rows */
  function headHtml(rows) {
    let levels = (rows[0] && rows[0].whole) || [];
    return (
      '<thead><tr><th scope="col" class="sp-fbg-corner"><span class="sp-vh">Criterion</span></th>' +
      levels
        .slice()
        .reverse()
        .map(function (/** @type {import('../types/strict/L1-09').SvWhole} */ l) {
          return '<th scope="col" class="sp-fbg-lv sp-fbr-c' + lvClass(l.level) + '">' + esc(l.name) + '</th>';
        })
        .join('') +
      '</tr></thead>'
    );
  }

  /** @param {any} row @param {any} l @param {any} o */
  function cellHtml(row, l, o) {
    let four = (row.whole || []).length === 4;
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
    let whose = window.RowOwner ? RowOwner.lineHtml(row) : '';
    if (!row.comment && !row.own) return whose;
    return (
      whose +
      (row.comment ? '<p class="sp-fbr-note">' + esc(row.comment) + '</p>' : '') +
      (row.own ? '<p class="sp-fbr-note sp-fbr-own">' + esc(row.own) + '</p>' : '')
    );
  }

  /** @param {any} row @param {any} o @param {number} span */
  function rowHtml(row, o, span) {
    let fix = (o.fixing || []).indexOf(row.name) >= 0;
    let said = saidHtml(row);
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
        .map(function (/** @type {import('../types/strict/L1-09').SvWhole} */ l) {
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
  /** @param {any} p @param {{ fixing: string[], sign: (s: string) => string, signOf: (t: string) => string, lvClass: (level: unknown) => number, checksHtml: (checks: any[]) => string }} o */
  function html(p, o) {
    lvClass = o.lvClass;
    checksHtml = o.checksHtml;
    let rows = p.rubric.rows || [];
    let span = rows.length && rows[0].whole ? rows[0].whole.length : 0;
    if (
      !span ||
      rows.some(function (/** @type {SvRow} */ r) {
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
        .map(function (/** @type {SvRow} */ row) {
          return rowHtml(row, o, span);
        })
        .join('') +
      '</tbody></table>'
    );
  }

  return { html: html };
})();

window.FbRubricGrid = FbRubricGrid; // bridge until the classic files that read it import it
