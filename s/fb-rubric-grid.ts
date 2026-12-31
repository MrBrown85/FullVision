// @ts-check
/* Your Rubric as printed, where the screen is wide enough (an iPad or a computer; s/fb-rubric.css shows it from
   640 px wide): one row per criterion, a column per level from the highest, the student's level outlined with
   its plus or minus, and the teacher's comment on a row of its own under that criterion, as on the printout
   (teacher/rubric-print.js; Colin, Dec 5 2026: "put the comment in a row under the criterion row, like it
   actually is on the printout"). Every word is the view's (shared/student-view.js). */
import { esc } from '../shared/html.ts';

/** What the cards hand the grid: the rows being fixed and the cards' own drawing helpers. */
export interface FbGridOpts {
  fixing: string[];
  sign: (s: string) => string;
  signOf: (t: string) => string;
  lvClass: (level: unknown) => number;
  checksHtml: (checks: SvCheck[]) => string;
}

export const FbRubricGrid = (function () {
  'use strict';

  /* Shared with the cards (s/fb-rubric.js), handed over on each call: the level's colour class and the boxes. */
  let lvClass: (level: unknown) => number = (): number => 0;
  let checksHtml: (checks: SvCheck[]) => string = (): string => '';

  // The column heads: the level names of the first row, highest first.
  function headHtml(rows: SvRow[]) {
    const levels = (rows[0] && rows[0].whole) || [];
    return (
      '<thead><tr><th scope="col" class="sp-fbg-corner"><span class="sp-vh">Criterion</span></th>' +
      levels
        .slice()
        .reverse()
        .map(function (l: import('../types/strict/L1-09').SvWhole) {
          return '<th scope="col" class="sp-fbg-lv sp-fbr-c' + lvClass(l.level) + '">' + esc(l.name) + '</th>';
        })
        .join('') +
      '</tr></thead>'
    );
  }

  function cellHtml(row: SvRow, l: import('../types/strict/L1-09').SvWhole, o: FbGridOpts) {
    const four = (row.whole || []).length === 4;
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

  function saidHtml(row: SvRow) {
    const whose = window.RowOwner ? RowOwner.lineHtml(row) : '';
    if (!row.comment && !row.own) return whose;
    return (
      whose +
      (row.comment ? '<p class="sp-fbr-note">' + esc(row.comment) + '</p>' : '') +
      (row.own ? '<p class="sp-fbr-note sp-fbr-own">' + esc(row.own) + '</p>' : '')
    );
  }

  function rowHtml(row: SvRow, o: FbGridOpts, span: number) {
    const fix = (o.fixing || []).indexOf(row.name) >= 0;
    const said = saidHtml(row);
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
        .map(function (l: import('../types/strict/L1-09').SvWhole) {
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
  function html(p: SvPiece, o: FbGridOpts) {
    lvClass = o.lvClass;
    checksHtml = o.checksHtml;
    const rows = p.rubric!.rows || [];
    const span = rows.length && rows[0].whole ? rows[0].whole.length : 0;
    if (
      !span ||
      rows.some(function (r: SvRow) {
        return !r.whole || r.whole.length !== span;
      })
    )
      return '';
    return (
      '<table class="sp-fbg">' +
      '<caption class="sp-vh">' +
      esc(p.rubric!.name || 'Your Rubric') +
      '</caption>' +
      headHtml(rows) +
      '<tbody>' +
      rows
        .map(function (row: SvRow) {
          return rowHtml(row, o, span);
        })
        .join('') +
      '</tbody></table>'
    );
  }

  return { html: html };
})();

window.FbRubricGrid = FbRubricGrid; // bridge until the classic files that read it import it
