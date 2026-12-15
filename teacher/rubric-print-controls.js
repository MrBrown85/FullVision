// @ts-check
/* rubric-print-controls.js — Print Rubrics' own rows in One Print Box
   (teacher/print-box.js): Copies for a blank rubric, the Pick Students
   list with each name's printed note and Mark Not Printed, and the Already
   Printed note under Students. It uses only esc() and loads before
   rubric-print.js. */
import { esc } from '../shared/html.js';

export const RubricPrintControls = (function () {
  'use strict';

  /** Copies of a blank rubric.
      @param {number} n @param {number} max */
  // html-safe: numbers and fixed markup
  function copiesRow(n, max) {
    return (
      '<div class="pb-row"><label class="pb-label" for="rp-copies">Copies</label>' +
      '<input type="number" class="pb-number" id="rp-copies" min="1" max="' +
      max +
      '" step="1" value="' +
      n +
      '"></div>'
    );
  }

  /** The note beside a name: not scored, printed on a day, changed since, not printed.
      @param {{ scored: boolean, kind: string, at: string }} r */
  function _tag(r) {
    if (!r.scored) return '<span class="pb-help">not scored</span>';
    if (r.kind === 'printed') return '<span class="pb-help">printed ' + esc(r.at) + '</span>';
    if (r.kind === 'changed') return '<span class="rp-tag is-changed">changed since ' + esc(r.at) + '</span>';
    if (r.kind === 'unprinted') return '<span class="rp-tag is-new">not printed</span>';
    return '';
  }

  /** Pick Students: a tick for each name, its note, and Mark Not Printed
      on a name already printed.
      @param {{ sid: string, name: string, on: boolean, scored: boolean, kind: string, at: string }[]} rows */
  // html-safe: names, ids and dates esc()'d
  function pickHtml(rows) {
    return (
      '<div class="pb-pick rp-pick" role="group" aria-label="Pick Students">' +
      rows
        .map(function (r) {
          var tag = _tag(r);
          var canUnmark = r.kind === 'printed' || r.kind === 'changed';
          return (
            '<div class="rp-pick-row' +
            (canUnmark ? ' can-unmark' : '') +
            '"><label class="pb-pick-option rp-pick-option"><input type="checkbox" data-pick="' +
            esc(r.sid) +
            '"' +
            (r.on ? ' checked' : '') +
            '><span>' +
            esc(r.name) +
            (tag ? ' ' + tag : '') +
            '</span></label>' +
            (canUnmark
              ? '<button type="button" class="rp-unmark" data-rp="unmark" data-sid="' +
                esc(r.sid) +
                '">Mark Not Printed</button>'
              : '') +
            '</div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /** Already Printed, under Students: how many and when, who changed since.
      @param {{ first: string, second: string }} summary */
  // html-safe: both lines esc()'d; the heading is fixed
  function printedHtml(summary) {
    return (
      '<div class="rp-printed" id="rp-printed"><span class="rp-printed-title">Already Printed</span> ' +
      esc(summary.first) +
      (summary.second ? ' ' + esc(summary.second) : '') +
      '</div>'
    );
  }

  return { copiesRow: copiesRow, pickHtml: pickHtml, printedHtml: printedHtml };
})();

window.RubricPrintControls = RubricPrintControls; // bridge until the classic files that read it import it
