// @ts-check
/* grade-list-filters.ts — the Grade tab's list as it stands (segment and filters), and what passes them. */

import { MGradeQuiz } from './grade-quiz.ts';

/* The list as it stands, one copy. _pickerCid: the class it was last drawn for. */
export const ListState = {
  _filters: null as unknown as ReturnType<typeof _cloneFilters>, // set just below, once the defaults are
  _segmentMode: 'recent',
  _pickerCid: null as string | null,
};

/* ── Filter state ─────────────────────────────────────────────
 * Per-course, persisted to localStorage under gb-grade-filters-<cid>.
 * `category` / `module` are inclusive allowlists (empty = no filter).
 * '__none' sentinel in either array matches assessments with no
 * categoryId / moduleId. `dateRange` and `gradedStatus` are single-
 * value selectors. Defaults are the "no filter applied" state. */
export var _FILTER_DEFAULTS = {
  category: [],
  module: [],
  dateRange: 'all', //  'all' | 'week' | '30d' | 'term:<ordinal>' (a reporting term)
  gradedStatus: 'all', //  'all' | 'has-ungraded' | 'fully-graded'
};
export function _cloneFilters(f: PhoneFilterState) {
  return {
    category: (f.category || []).slice(),
    module: (f.module || []).slice(),
    dateRange: f.dateRange || 'all',
    gradedStatus: f.gradedStatus || 'all',
  };
}
/* The class's reporting terms (shared/data.js). Empty when it has none. */
export function _terms(cid: string) {
  return typeof getReportingTerms === 'function' ? getReportingTerms(cid) || [] : [];
}
/* The dateRange value for a term: 'term:<ordinal>'. */
export function _termValue(term: PhoneReportingTerm) {
  return 'term:' + term.ordinal;
}
/* The term a dateRange value names, or null for the fixed ranges. */
function _termForValue(cid: string, value: unknown) {
  if (typeof value !== 'string' || value.indexOf('term:') !== 0) return null;
  var ordinal = Number(value.slice(5));
  return (
    _terms(cid).find(function (t: PhoneReportingTerm) {
      return t.ordinal === ordinal;
    }) || null
  );
}
/* A saved dateRange is kept only if it is still an option. The old
 * 'term' value (last 90 days) and a term the class no longer has fall
 * back to all time. */
function _validDateRange(cid: string, value: string) {
  if (['all', 'week', '30d'].indexOf(value) >= 0) return value;
  return _termForValue(cid, value) ? value : 'all';
}
export function _loadFilters(cid: string) {
  var raw = typeof _safeParseLS === 'function' ? _safeParseLS('gb-grade-filters-' + cid, null) : null;
  if (!raw || typeof raw !== 'object') return _cloneFilters(_FILTER_DEFAULTS);
  return {
    category: Array.isArray(raw.category) ? raw.category.slice() : [],
    module: Array.isArray(raw.module) ? raw.module.slice() : [],
    dateRange: _validDateRange(cid, raw.dateRange),
    gradedStatus: ['all', 'has-ungraded', 'fully-graded'].indexOf(raw.gradedStatus) >= 0 ? raw.gradedStatus : 'all',
  };
}
export function _saveFilters(cid: string) {
  if (typeof _safeLSSet === 'function') {
    _safeLSSet('gb-grade-filters-' + cid, JSON.stringify(ListState._filters));
  }
}
export function _activeFilterCount() {
  var n = 0;
  if (ListState._filters.category.length > 0) n++;
  if (ListState._filters.module.length > 0) n++;
  if (ListState._filters.dateRange !== 'all') n++;
  if (ListState._filters.gradedStatus !== 'all') n++;
  return n;
}
export function _updateFilterBadge() {
  var badge = document.querySelector('.m-grade-filter-badge') as HTMLElement | null;
  if (!badge) return;
  var n = _activeFilterCount();
  if (n > 0) {
    badge.textContent = String(n);
    badge.hidden = false;
  } else {
    badge.textContent = '';
    badge.hidden = true;
  }
}
export function _setHidden(el: HTMLElement, hidden: boolean) {
  if (hidden) el.setAttribute('hidden', '');
  else el.removeAttribute('hidden');
}
/* ── Filter evaluation ──────────────────────────────────────── */

export function _gradedCountFor(a: FvAssessment, students: FvStudent[], allScores: PhoneScoreMap) {
  var n = 0;
  students.forEach(function (st: FvStudent) {
    var stScores = allScores[st.id] || [];
    if (
      stScores.some(function (s: FvScoreEntry) {
        return s.assessmentId === a.id && isScoreEntered(a, s);
      })
    )
      n++;
  });
  return n;
}
/* Returns true if the assessment passes every active filter dimension
 * plus the current segment mode. `ctx` pre-computes shared values so
 * we're not rebuilding dates/counts in a hot loop. */
export function _matchesAllFilters(a: FvAssessment, ctx: PhoneListContext) {
  // Segment: 'recent' narrows to last 30 days regardless of sheet state.
  // An undated assessment is in no date range, as in no term.
  if (ListState._segmentMode === 'recent') {
    if (ctx.recentCutoff && (!a.date || parseLocalDate(a.date) < ctx.recentCutoff)) return false;
  }
  // To Grade: only the pieces with work waiting (S7-F1).
  if (ListState._segmentMode === 'tograde' && !MGradeQuiz.anyWaiting(ctx.cid, a)) return false;
  // Category: '__none' sentinel matches assessments with no categoryId.
  if (ListState._filters.category.length > 0) {
    var cat = a.categoryId || '__none';
    if (ListState._filters.category.indexOf(cat) === -1) return false;
  }
  // Module: same sentinel pattern.
  if (ListState._filters.module.length > 0) {
    var mod = a.moduleId || '__none';
    if (ListState._filters.module.indexOf(mod) === -1) return false;
  }
  // Date range: segment === 'recent' already applied above, don't double-cut.
  if (ListState._segmentMode !== 'recent' && ListState._filters.dateRange !== 'all') {
    if (ctx.term) {
      // A reporting term keeps the assessments dated inside it. An
      // undated assessment is in no term (docs/DECISIONS.md, "Reporting
      // periods" item 2).
      if (!a.date) return false;
      var day = parseLocalDate(a.date);
      if (day < parseLocalDate(ctx.term.starts_on) || day > parseLocalDate(ctx.term.ends_on)) return false;
    } else {
      var cutoff = ctx.dateCutoffs[ListState._filters.dateRange];
      if (cutoff && (!a.date || parseLocalDate(a.date) < cutoff)) return false;
    }
  }
  // Graded status.
  if (ListState._filters.gradedStatus !== 'all') {
    var graded = _gradedCountFor(a, ctx.students, ctx.allScores);
    var total = ctx.students.length;
    if (ListState._filters.gradedStatus === 'has-ungraded' && graded >= total) return false;
    if (ListState._filters.gradedStatus === 'fully-graded' && graded < total) return false;
  }
  return true;
}
/* ── Filter assessment list ─────────────────────────────────── */
export function _filterCtx(cid: string) {
  var now = new Date();
  return {
    cid: cid,
    students: getStudents(cid),
    allScores: getScores(cid),
    recentCutoff: new Date(now.getTime() - 30 * 86400000),
    dateCutoffs: {
      week: new Date(now.getTime() - 7 * 86400000),
      '30d': new Date(now.getTime() - 30 * 86400000),
    },
    term: _termForValue(cid, ListState._filters.dateRange),
  };
}
ListState._filters = _cloneFilters(_FILTER_DEFAULTS);
