// @ts-check
/* rec-sheet.js — a part opened (artboard 30): its play button, its sound as
   bars, and what can be done to it: Rename, Edit (Trim and Cut) once the
   editing slice is in, Record It Again, Move Up, Move Down, Delete This Part.
   Anyone in the group can rename or move a part; only the person who
   recorded it gets Record It Again and Delete (Colin's rulings). Delete asks
   once, in the sheet. Pure drawing. */
import { esc } from '../shared/html.js';

export const RecSheet = (function () {
  'use strict';
  var U = window.RecUi;

  /** One action row. @param {string} act @param {string} ic @param {string} label @param {{off?:boolean, danger?:boolean}} [o] */
  function action(act, ic, label, o) {
    var off = !!(o && o.off);
    return (
      '<button type="button" class="sp-rec-act' +
      (o && o.danger ? ' is-danger' : '') +
      '" data-act="' +
      act +
      '"' +
      (off ? ' disabled' : '') +
      '>' +
      U.icon(ic, 20, 2) +
      esc(label) +
      '</button>'
    );
  }

  /** @param {any} R @param {any} p @param {number} i */
  function actions(R, p, i) {
    var rec = R.rec;
    var mine = p.by === rec.me;
    var rows = [action('rec-rename', 'rename', 'Rename')];
    if (window.RecGroup && window.RecGroup.is(rec)) rows.push(window.RecGroup.sheetAction(R, p));
    if (mine && window.RecEdit) rows.push(action('rec-edit', 'edit', 'Edit (Trim and Cut)'));
    if (mine) rows.push(action('rec-redo', 'mic', 'Record It Again'));
    rows.push(action('rec-up', 'up', 'Move Up', { off: i === 0 }));
    rows.push(action('rec-down', 'down', 'Move Down', { off: i === rec.parts.length - 1 }));
    if (mine) rows.push(action('rec-delete', 'trash', 'Delete This Part', { danger: true }));
    return '<div class="sp-rec-acts">' + rows.join('') + '</div>';
  }

  /** The question that stands in for the actions before a part is deleted. @param {any} p */
  function ask(p) {
    return (
      '<div class="sp-rec-ask"><p class="sp-rec-ask-q" id="sp-rec-ask-q">' +
      esc('Delete ' + (p.name || 'this part') + '? It cannot be brought back.') +
      '</p>' +
      U.btn('danger', 'rec-delete-yes', 'trash', 'Delete This Part') +
      U.btn('line', 'rec-delete-no', 'close', 'Keep It') +
      '</div>'
    );
  }

  /** The sheet for the part named in R.sheet, or ''. @param {any} R */
  function html(R) {
    var M = window.RecordingModel;
    var rec = R.rec;
    var i = rec.parts.findIndex((/** @type {any} */ x) => x.id === R.sheet);
    if (i < 0) return '';
    var p = rec.parts[i];
    if (R.sheetAsk === 'who' && window.RecGroupWho) return window.RecGroupWho.html(R, p, i);
    var name = M.label(p, i + 1);
    var c = M.colour(rec.members, p.by, rec.me);
    var line =
      (p.name ? 'Part ' + (i + 1) + ' · ' : '') +
      '<span style="color:' +
      c.text +
      ';font-weight:600">' +
      esc(U.who(rec, p.by)) +
      '</span> · ' +
      esc(M.fmt(M.partMs(p)));
    return (
      '<div class="sp-rec-sheet-wrap"><div class="sp-rec-backdrop" data-act="rec-sheet-close"></div>' +
      '<div class="sp-rec-sheet" role="dialog" aria-modal="true" aria-labelledby="sp-rec-sheet-title"><span class="sp-rec-grab" aria-hidden="true"></span>' +
      '<div class="sp-rec-sheet-head">' +
      window.RecHome.playBtn('part:' + p.id, name, 'background:var(--active-fill);color:#fff', 20).replace(
        'class="sp-rec-play"',
        'class="sp-rec-play sp-rec-play-big"',
      ) +
      '<div class="sp-rec-sheet-words"><h2 class="sp-rec-sheet-name" id="sp-rec-sheet-title" tabindex="-1">' +
      esc(name) +
      '</h2><span class="sp-rec-row-line">' +
      line +
      '</span></div>' +
      '<button type="button" class="sp-rec-x" data-act="rec-sheet-close" aria-label="Close">' +
      U.icon('close', 16, 2.4) +
      '</button></div>' +
      '<div class="sp-rec-wave" data-pbars="part:' +
      esc(p.id) +
      '" aria-hidden="true">' +
      U.bars(p.peaks, 48, 42) +
      '</div>' +
      (R.sheetAsk === 'delete' ? ask(p) : actions(R, p, i)) +
      '</div></div>'
    );
  }

  return { html: html };
})();

window.RecSheet = RecSheet; // bridge until the classic files that read it import it
