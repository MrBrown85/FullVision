// @ts-check
/* cm-pct-view.js — Class Settings › Grading › Course Percentage, drawn.

   Locked until Edit, with Points and Proficiency (docs/DECISIONS.md, "Course
   Percentage locks with Points and Proficiency"). At rest the header has Edit;
   the weight bar has no lines to drag; each category is a line of text (its
   name, its %, its Calculation), and so is Show the % As. Nothing on the card
   can be typed in, dragged or picked. Editing, the header has Cancel and Save
   (Points and Proficiency's own, from CmPtsEdit) and the card is the form it
   always was, less Save Categories, which Save took over.

   The categories' state and handlers stay in CmEditActions; what Edit adds is
   CmPctEdit's. Text goes in through esc. */
import { CmGradingBars } from './cm-grading-bars.js';
import { CmPtsEdit } from './cm-pts-edit.js';
import { esc } from '../shared/html.js';

/** @typedef {{ name?: string, weight?: number | string | null, id?: string, calcMode?: string, calc_mode?: string }} CatRow */

export const CmPctView = (function () {
  'use strict';

  /** @returns {any} */
  function A() {
    return /** @type {any} */ (window).CmEditActions;
  }
  /** @param {string | null} cid */
  function editing(cid) {
    return !!cid && CmPtsEdit.editing(cid);
  }

  /* A category's Calculation: Total Points or Average of Percentages
     (category.calc_mode, docs/DECISIONS.md "Category calculation"). */
  var CM_CAT_MODES = [
    ['points', 'Total Points'],
    ['percent', 'Average of Percentages'],
  ];
  var ROUND = { whole: 'Whole Number (86%)', decimal: 'One Decimal (85.9%)' };
  var MODE_HINT =
    '<div class="cm-hint cm-cat-mode-hint">Total Points adds up every assessment’s points, so a rubric with more criteria counts more. Average of Percentages makes each assessment count the same. Factor still counts an assessment more than once.</div>';

  // Edit at rest; Cancel and Save while editing: Points and Proficiency's buttons, for the same edit.
  /** @param {string} cid */
  function headHtml(cid) {
    var buttons = editing(cid)
      ? '<button type="button" class="cm-action-btn" id="cm-pct-cancel" data-action="cmPtsCancel">Cancel</button>' +
        '<button type="button" class="cm-pts-btn-fill" id="cm-pct-save" data-action="cmPtsSave"' +
        (CmPctEdit.saveable(cid) ? '' : ' disabled') +
        '>Save</button>'
      : '<button type="button" class="cm-pts-btn-tint" id="cm-pct-edit-btn" data-action="cmPtsEdit">Edit</button>';
    return (
      '<div class="cm-pts-head cm-pct-head"><h2 class="cm-grade-title">Course Percentage</h2>' +
      '<div class="cm-pts-head-actions">' +
      buttons +
      '</div></div>'
    );
  }

  // The weight bar, the categories and Show the % As.
  /** @param {string} cid */
  function bodyHtml(cid) {
    var ed = editing(cid);
    return (
      '<div class="cm-pct-body ' +
      (ed ? 'is-editing' : 'is-rest') +
      '">' +
      CmGradingBars.renderWeightBar(cid, ed) +
      categoriesHtml(cid, ed) +
      roundHtml(cid, ed) +
      '</div>'
    );
  }

  /** @param {string | null} cid @param {boolean} ed */
  function categoriesHtml(cid, ed) {
    if (!cid) return '';
    var st = A()._cmCatState(cid);
    A()._cmCatPrepare(cid, st);
    CmPctEdit.settle(cid);
    var rows = st.rows || [];
    var list = rows
      .map(function (/** @type {CatRow} */ row, /** @type {number} */ idx) {
        if (!ed) return restRowHtml(row);
        return st.moving && st.moving.idx === idx ? moveHtml(cid, row, idx) : editRowHtml(row, idx);
      })
      .join('');
    return (
      '<div class="cm-field cm-cat-field">' +
      '<label class="cm-label">Categories</label>' +
      A()._cmCatNoticeHtml(st) +
      '<div class="cm-cat-list' +
      (ed ? '' : ' is-rest') +
      '">' +
      (rows.length ? list : emptyHtml(ed)) +
      '</div>' +
      (rows.length ? MODE_HINT : '') +
      uncategorizedHtml(cid, ed) +
      (ed ? footerHtml(cid) : '') +
      '</div>'
    );
  }

  /** @param {boolean} ed */
  function emptyHtml(ed) {
    return (
      '<div class="cm-hint" style="padding:6px 0">No categories yet. Letter grades use total points earned out of total points possible. ' +
      (ed ? 'Add categories to weight groups of assessments.' : 'Press Edit to add categories.') +
      '</div>'
    );
  }

  /** @param {CatRow} row */
  function modeLabel(row) {
    var mode = categoryCalcMode(row);
    var m = CM_CAT_MODES.find(function (x) {
      return x[0] === mode;
    });
    return m ? m[1] : CM_CAT_MODES[0][1];
  }

  // At rest: a line of text, not a field.
  /** @param {CatRow} row */
  function restRowHtml(row) {
    return (
      '<div class="cm-cat-row is-rest">' +
      '<span class="cm-cat-name-text">' +
      esc((row.name || '').trim() || 'Unnamed') +
      '</span>' +
      '<span class="cm-cat-weight-text">' +
      esc(String(Number(row.weight) || 0)) +
      '%</span>' +
      '<span class="cm-cat-mode-text">' +
      esc(modeLabel(row)) +
      '</span></div>'
    );
  }

  /** @param {CatRow} row @param {number} idx */
  function editRowHtml(row, idx) {
    return (
      '<div class="cm-cat-row"' +
      (row.id ? ' draggable="true" data-cat-drag="' + esc(row.id) + '"' : '') +
      '>' +
      '<span class="cm-cat-handle" aria-hidden="true">⋮⋮</span>' +
      '<input class="cm-input cm-cat-name" value="' +
      esc(row.name) +
      '" placeholder="Category name" data-action-input="cmCatNameLive" data-idx="' +
      idx +
      '">' +
      '<input class="cm-input cm-cat-weight" type="number" min="0" max="100" step="1" value="' +
      (row.weight != null ? esc(String(row.weight)) : '') +
      '" data-action-input="cmCatWeightLive" data-idx="' +
      idx +
      '" aria-label="Weight percent">' +
      '<span class="cm-cat-pct">%</span>' +
      modeSelectHtml(row, idx) +
      '<button class="cm-delete-mini" data-action="cmCatDelete" data-idx="' +
      idx +
      '" title="Delete category" aria-label="Delete category">✕</button>' +
      '</div>'
    );
  }

  /** @param {CatRow} row @param {number} idx */
  function modeSelectHtml(row, idx) {
    var mode = categoryCalcMode(row);
    return (
      '<select class="cm-input cm-cat-mode" data-action-change="cmCatMode" data-idx="' +
      idx +
      '" aria-label="' +
      esc((row.name || 'Category') + ' calculation') +
      '">' +
      CM_CAT_MODES.map(function (m) {
        return '<option value="' + m[0] + '"' + (mode === m[0] ? ' selected' : '') + '>' + m[1] + '</option>';
      }).join('') +
      '</select>'
    );
  }

  /** @param {string} cid @param {string | null} [exceptId] */
  function optionsHtml(cid, exceptId) {
    return A()
      ._cmCatState(cid)
      .rows.filter(function (/** @type {CatRow} */ r) {
        return r.id && r.id !== exceptId;
      })
      .map(function (/** @type {CatRow} */ r) {
        return '<option value="' + esc(r.id) + '">' + esc(r.name || 'Unnamed') + '</option>';
      })
      .join('');
  }

  /** @param {string} cid @param {CatRow} row @param {number} idx */
  function moveHtml(cid, row, idx) {
    var n = A()._cmAssessmentsInCategory(cid, row.id).length;
    return (
      '<div class="cm-cat-row cm-cat-move">' +
      '<span class="cm-hint">Move ' +
      n +
      (n === 1 ? ' assessment' : ' assessments') +
      ' in ' +
      esc(row.name || 'this category') +
      ' to</span>' +
      '<select class="cm-input" id="cm-cat-move-target" aria-label="Move to category">' +
      optionsHtml(cid, row.id) +
      '</select>' +
      '<button class="btn btn-ghost" data-action="cmCatMoveCancel">Cancel</button>' +
      '<button class="btn btn-primary" data-action="cmCatMoveDelete" data-idx="' +
      idx +
      '">Move and delete</button>' +
      '</div>'
    );
  }

  /** @param {string} cid @param {boolean} ed */
  function uncategorizedHtml(cid, ed) {
    var n = A()._cmUncategorizedAssessments(cid).length;
    if (n === 0) return '';
    var said =
      n +
      (n === 1 ? ' assessment has' : ' assessments have') +
      ' no category, so ' +
      (n === 1 ? 'it doesn’t' : 'they don’t') +
      ' count toward the letter grade.';
    if (!ed) return '<div class="cm-cat-row cm-cat-move is-rest"><span class="cm-hint">' + said + '</span></div>';
    return (
      '<div class="cm-cat-row cm-cat-move">' +
      '<span class="cm-hint">' +
      said +
      ' Move to</span>' +
      // Nothing is chosen for the teacher (docs/DECISIONS.md, "A category on
      // every assessment"): a second click on Save must not move the work to the first one.
      '<select class="cm-input" id="cm-cat-uncat-target" aria-label="Move to category">' +
      '<option value="" selected>Choose a Category</option>' +
      optionsHtml(cid, null) +
      '</select>' +
      '<button class="btn btn-primary" data-action="cmCatAssignUncategorized">Move</button>' +
      '</div>'
    );
  }

  /** @param {string} cid */
  function footerHtml(cid) {
    return (
      '<div class="cm-cat-footer">' +
      '<button class="cm-add-link" data-action="cmCatAdd">+ Add Category</button>' +
      '<button class="cm-add-link" data-action="cmCatCopyFrom">Copy From Another Class</button>' +
      '<div class="' +
      A()._cmCatSumClass(cid) +
      '" id="cm-cat-sum-' +
      esc(cid) +
      '">' +
      A()._cmCatSumHtml(cid) +
      '</div>' +
      '</div>'
    );
  }

  // Show the % As: a menu while editing, its words at rest.
  /** @param {string} cid @param {boolean} ed */
  function roundHtml(cid, ed) {
    var whole = ed ? CmPctEdit.roundOf(cid) : getRoundWholePercent(cid);
    var value = ed
      ? '<select class="cm-input" id="cm-round-percent" data-action-change="cmRoundPercentSelect">' +
        '<option value="whole"' +
        (whole ? ' selected' : '') +
        '>' +
        ROUND.whole +
        '</option>' +
        '<option value="decimal"' +
        (whole ? '' : ' selected') +
        '>' +
        ROUND.decimal +
        '</option></select>'
      : '<div class="cm-rest-value" id="cm-round-percent">' + (whole ? ROUND.whole : ROUND.decimal) + '</div>';
    return (
      '<div class="cm-field">' +
      (ed
        ? '<label class="cm-label" for="cm-round-percent">Show the % As</label>'
        : '<span class="cm-label">Show the % As</span>') +
      value +
      '<div class="cm-hint">BC report cards for grades 10–12 show a whole %.</div>' +
      '</div>'
    );
  }

  return { headHtml: headHtml, bodyHtml: bodyHtml };
})();

window.CmPctView = CmPctView; // bridge until the classic files that read it import it
