// @ts-check
/* grade-list-sheet.ts — the Grade tab's filter sheet, which applies as it is tapped. */

import { readCategories } from '../data-api/assessments.ts';
import { readTerms } from '../data-api/classes.ts';
import { readModules } from '../data-api/competencies.ts';
import { toClassId } from '../data-api/ids.ts';
import {
  ListState,
  _FILTER_DEFAULTS,
  _activeFilterCount,
  _cloneFilters,
  _saveFilters,
  _termValue,
} from './grade-list-filters.ts';
import { filterAssessments } from './grade-list.ts';

const MC = window.MComponents;

/* ── Filter sheet ───────────────────────────────────────────── */

/* The filter that applies as it is tapped (S7-F1): Status, Date,
       Category and Module as short lists, a check on each row picked (not
       outlined capsules: Colin, 2026-11-25), Clear All
       and Done. Each tap changes the list under the sheet at once. */

// html-safe: labels go through MC.esc; values are ours or category ids through MC.esc
function _renderLiveFilterSheet(cid: string) {
  const classId = cid ? toClassId(cid) : null; // a teacher with no class yet has none
  const categories = classId ? readCategories(classId) : [];
  const modules = classId ? readModules(classId) : [];
  const chip = function (action: string, kind: PhoneFilterKind, value: string, label: string, on: boolean) {
    return (
      '<button type="button" class="m-filter-row' +
      (on ? ' m-filter-active' : '') +
      '" data-action="' +
      action +
      '" data-kind="' +
      kind +
      '" data-val="' +
      MC.esc(value) +
      '" aria-pressed="' +
      (on ? 'true' : 'false') +
      '"><span class="m-filter-row-label">' +
      MC.esc(label) +
      '</span></button>'
    );
  };
  const one = function (kind: PhoneFilterKind, value: string, label: string) {
    return chip('m-grade-filter-seg', kind, value, label, ListState._filters[kind] === value);
  };
  // Category and Module: any number of chips, and their None.
  const many = function (kind: PhoneFilterKind, list: readonly { id: string; name: string }[], none: string) {
    return (
      list
        .map(function (x) {
          return chip('m-grade-filter-toggle', kind, x.id, x.name, ListState._filters[kind].indexOf(x.id) >= 0);
        })
        .join('') + chip('m-grade-filter-toggle', kind, '__none', none, ListState._filters[kind].indexOf('__none') >= 0)
    );
  };
  const section = function (title: string, chips: string) {
    return (
      '<div class="m-filter-sheet-section" role="group" aria-label="' +
      title +
      '"><div class="m-filter-sheet-title m-sheet-label" aria-hidden="true">' +
      title +
      '</div><div class="m-filter-list">' +
      chips +
      '</div></div>'
    );
  };
  return (
    '<div class="m-filter-sheet m-live-filter" role="dialog" aria-label="Filter">' +
    '<div class="m-live-filter-head">' +
    '<button type="button" class="m-btn-ghost m-live-filter-clear" data-action="m-grade-filter-clear">Clear All</button>' +
    '<div class="m-filter-sheet-heading">Filter</div>' +
    '<button type="button" class="m-btn-ghost m-live-filter-done" data-action="m-grade-filter-done">Done</button>' +
    '</div>' +
    section(
      'Status',
      one('gradedStatus', 'has-ungraded', 'Needs Grading') + one('gradedStatus', 'fully-graded', 'All Graded'),
    ) +
    section(
      'Date',
      one('dateRange', 'week', 'This Week') +
        one('dateRange', '30d', 'Last 30 Days') +
        (classId ? readTerms(classId) : []).map(t => one('dateRange', _termValue(t), t.name)).join(''),
    ) +
    (categories.length ? section('Category', many('category', categories, 'No Category')) : '') +
    (modules.length ? section('Module', many('module', modules, 'No Module')) : '') +
    '</div>'
  );
}
function _syncLiveChips() {
  document.querySelectorAll('#m-sheet-container .m-live-filter .m-filter-row').forEach(function (btn) {
    const kind = btn.getAttribute('data-kind') as PhoneFilterKind;
    const val = btn.getAttribute('data-val') as string;
    const on = Array.isArray(ListState._filters[kind])
      ? ListState._filters[kind].indexOf(val) >= 0
      : ListState._filters[kind] === val;
    btn.classList.toggle('m-filter-active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}
// The filters apply to the whole list: Recent would otherwise keep
// hiding older work under them without a word.
function _liveChanged() {
  _saveFilters(ListState._pickerCid as string);
  _syncLiveChips();
  filterAssessments(
    ListState._pickerCid as string,
    ListState._segmentMode === 'recent' && _activeFilterCount() > 0 ? 'all' : null,
  );
}
export function doneFilterSheet() {
  MC.dismissSheet();
}
export function openFilterSheet(cid: string) {
  MC.presentSheet(_renderLiveFilterSheet(cid));
}
/* ── Action dispatch from shell.js ──────────────────────────── */

export function onFilterTogglePill(kind: PhoneFilterKind, value: string) {
  const list = ListState._filters[kind];
  if (!Array.isArray(list)) return;
  const at = list.indexOf(value);
  if (at >= 0) list.splice(at, 1);
  else list.push(value);
  _liveChanged();
}
// A chip tapped again lets go of it.
export function onFilterSegChange(kind: PhoneFilterKind, value: string) {
  (ListState._filters as Record<string, string | string[]>)[kind] = ListState._filters[kind] === value ? 'all' : value;
  _liveChanged();
}
export function clearFilterSheet(cid: string) {
  ListState._filters = _cloneFilters(_FILTER_DEFAULTS);
  _saveFilters(cid);
  _liveChanged();
}
