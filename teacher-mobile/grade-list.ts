// @ts-check
/* grade-list.ts — the Grade tab's list of assessments: Recent or To Grade, To Return and All. */

import {
  ListState,
  _activeFilterCount,
  _filterCtx,
  _loadFilters,
  _matchesAllFilters,
  _saveFilters,
  _setHidden,
  _updateFilterBadge,
} from './grade-list-filters.ts';
import { MGradeQuiz } from './grade-quiz.ts';
import { _caughtUpHtml, _rowHtml, _toGradeSegHtml } from './grade-list-rows.ts';
import { _holdsGrades } from './grade-shared.ts';
import {
  _toReturnHtml,
  _toReturnRows,
  _toReturnSegHtml,
  _toReturnSegLabel,
  refreshToReturn,
} from './grade-list-return.ts';

const MC = window.MComponents;

var _FILTER_ICON_SVG =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>';
/* ── Assessment Picker Screen ───────────────────────────────── */

export function renderPicker(cid: string) {
  var nav = MC.tabBar(cid, { id: 'grade-picker' });

  var assessments = getAssignedAssessments(cid);

  // Load persisted filters for this course. Cells that don't match are
  // drawn hidden, so the list never flashes unfiltered.
  ListState._filters = _loadFilters(cid);
  // To Return (S1-F3) is offered only in a class that holds grades. The
  // list stays on it when the tab is drawn again for the same class.
  var holds = _holdsGrades(cid);
  var onToReturn = holds && ListState._segmentMode === 'toreturn' && ListState._pickerCid === cid;
  ListState._pickerCid = cid;
  // Saved filters cover the whole list; with none, the list opens on
  // Recent, or on To Grade in a class whose students send work (S7-F1).
  var work = MGradeQuiz.lists(cid);
  var first = work ? 'tograde' : 'recent';
  ListState._segmentMode = onToReturn ? 'toreturn' : _activeFilterCount() > 0 ? 'all' : first;
  var ctx = _filterCtx(cid);

  // Sort by date, newest first
  var sorted = assessments.slice().sort(function (a: FvAssessment, b: FvAssessment) {
    return (b.date as string).localeCompare(a.date as string);
  });

  // Filter bar: quick segments + a "more filters" icon button that opens
  // the multi-dimension bottom sheet. Ungraded moved into the sheet as
  // gradedStatus='has-ungraded' (richer: also supports fully-graded).
  var activeN = _activeFilterCount();
  var toReturnRows = holds ? _toReturnRows(cid) : [];
  var toReturnN = toReturnRows.reduce(function (sum: number, row: PhoneToReturnRow) {
    return sum + row.waiting.length;
  }, 0);
  // In a class that holds grades each segment also says whether it is
  // the one chosen (aria-pressed), and To Return sits between the two.
  var pressed = function (mode: string) {
    return holds ? ' aria-pressed="' + (ListState._segmentMode === mode) + '"' : '';
  };
  var segmented =
    '<div class="m-grade-filter-bar">' +
    '<div class="m-segmented' +
    (holds ? ' m-seg-three' : '') +
    '">' +
    (work
      ? _toGradeSegHtml(cid, ListState._segmentMode === 'tograde', holds)
      : '<button class="m-seg-btn' +
        (ListState._segmentMode === 'recent' ? ' m-seg-active' : '') +
        '" data-action="m-grade-seg" data-val="recent"' +
        pressed('recent') +
        '>Recent</button>') +
    (holds
      ? '<button class="m-seg-btn' +
        (onToReturn ? ' m-seg-active' : '') +
        '" data-action="m-grade-seg" data-val="toreturn"' +
        pressed('toreturn') +
        (toReturnN ? ' aria-label="' + _toReturnSegLabel(toReturnN) + '"' : '') +
        '>' +
        _toReturnSegHtml(toReturnN) +
        '</button>'
      : '') +
    '<button class="m-seg-btn' +
    (ListState._segmentMode === 'all' ? ' m-seg-active' : '') +
    '" data-action="m-grade-seg" data-val="all"' +
    pressed('all') +
    '>All</button>' +
    '</div>' +
    '<button class="m-grade-filter-btn" data-action="m-grade-filter-open" aria-label="Filter assessments"' +
    ' aria-haspopup="dialog"' +
    '>' +
    _FILTER_ICON_SVG +
    '<span class="m-grade-filter-badge"' +
    (activeN > 0 ? '' : ' hidden') +
    '>' +
    (activeN > 0 ? activeN : '') +
    '</span>' +
    '</button>' +
    '</div>';

  var cells = '';
  if (!sorted.length) {
    cells =
      '<div class="m-empty"><div class="m-empty-title">No Assessments</div><div class="m-empty-subtitle">Create assessments on the desktop app</div></div>';
  } else {
    cells = '<div class="m-tg-list" id="m-grade-list">';
    sorted.forEach(function (a: FvAssessment) {
      cells += _rowHtml(cid, a, _matchesAllFilters(a, ctx));
    });
    cells += '</div>';
  }
  // To Grade with nothing waiting (S7-F1).
  if (work) cells += _caughtUpHtml(cid, sorted, ctx);
  // The To Return list has its own box beside the list of assessments;
  // the segment shows one or the other (_showSegment).
  if (holds)
    cells =
      '<div id="m-grade-main"' +
      (onToReturn ? ' hidden' : '') +
      '>' +
      cells +
      '</div><div id="m-grade-to-return"' +
      (onToReturn ? '' : ' hidden') +
      '>' +
      _toReturnHtml(cid, toReturnRows) +
      '</div>';

  return (
    '<div class="m-screen" id="m-screen-grade-picker">' +
    nav +
    '<div class="m-screen-content">' +
    segmented +
    cells +
    '</div></div>'
  );
}
// The list of assessments or the To Return list, whichever the segment says.
function _showSegment(cid: string) {
  if (!_holdsGrades(cid)) return;
  var main = document.getElementById('m-grade-main');
  var panel = document.getElementById('m-grade-to-return');
  if (!main || !panel) return;
  var onToReturn = ListState._segmentMode === 'toreturn';
  if (onToReturn) refreshToReturn(cid);
  // See All Assessments is in the box it hides: the chosen segment takes
  // the focus it had.
  var hiding = onToReturn ? main : panel;
  var held = !!document.activeElement && hiding.contains(document.activeElement);
  _setHidden(main, onToReturn);
  _setHidden(panel, !onToReturn);
  if (!held) return;
  var seg = document.querySelector('.m-seg-btn[data-action="m-grade-seg"][data-val="' + ListState._segmentMode + '"]');
  if (seg) (seg as HTMLElement).focus({ preventScroll: true });
}
export function filterAssessments(cid: string, mode?: string | null) {
  // To Return is a segment only in a class that holds grades (S1-F3).
  if (mode === 'toreturn' && !_holdsGrades(cid)) mode = null;
  // To Grade is a segment only in a class whose students send work (S7-F1).
  if (mode === 'tograde' && !MGradeQuiz.lists(cid)) mode = 'recent';
  if (mode) ListState._segmentMode = mode;
  // Recent is itself a date range, so it replaces the sheet's.
  if (mode === 'recent' && ListState._filters.dateRange !== 'all') {
    ListState._filters.dateRange = 'all';
    _saveFilters(cid);
  }

  var assessments = getAssignedAssessments(cid);
  var ctx = _filterCtx(cid);

  // Update segmented control active state
  document.querySelectorAll('.m-seg-btn[data-action="m-grade-seg"]').forEach(function (btn) {
    btn.classList.toggle('m-seg-active', btn.getAttribute('data-val') === ListState._segmentMode);
    if (btn.hasAttribute('aria-pressed'))
      btn.setAttribute('aria-pressed', btn.getAttribute('data-val') === ListState._segmentMode ? 'true' : 'false');
  });
  _showSegment(cid);

  document.querySelectorAll('#m-grade-list .m-tg-row').forEach(function (row) {
    var aid = row.getAttribute('data-aid');
    var a = assessments.find(function (x: FvAssessment) {
      return x.id === aid;
    });
    _setHidden(row as HTMLElement, !a || !_matchesAllFilters(a, ctx));
  });
  _syncWorkList(cid, assessments, ctx);

  _updateFilterBadge();
}
/* All Caught Up (a class whose students send work), for the list as
       it is now. */
function _syncWorkList(cid: string, assessments: FvAssessment[], ctx: PhoneListContext) {
  var shown = assessments.filter(function (a: FvAssessment) {
    return _matchesAllFilters(a, ctx);
  }).length;
  var caught = MGradeQuiz.lists(cid) ? document.getElementById('m-grade-caught') : null;
  if (caught) _setHidden(caught, !(ListState._segmentMode === 'tograde' && !shown));
}
