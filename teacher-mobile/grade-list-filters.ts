// @ts-check
/* grade-list-filters.ts — the Grade tab's list as it stands (segment and filters), what passes them, and what the list
   says of a piece: how many are graded, how many wait, and its category. */

import { type Assessment, readAssessments, readCategories } from '../data-api/assessments.ts';
import { readTerms, type Term } from '../data-api/classes.ts';
import { type AssessmentId, type ClassId, type StudentId, toClassId } from '../data-api/ids.ts';
import { readGraded } from '../data-api/marks.ts';
import { takesSentWork } from '../data-api/recentWork.ts';
import { readReturnLists } from '../data-api/returns.ts';
import { readStudents } from '../data-api/students.ts';
import { readQuizToGrade, readWaiting, takesWork } from '../data-api/waiting.ts';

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
export const _FILTER_DEFAULTS = {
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
/* The dateRange value for a term: 'term:<ordinal>'. */
export function _termValue(term: Term) {
  return 'term:' + term.number;
}
/* The term a dateRange value names, or null for the fixed ranges, and for a term the class no longer has. */
function _termForValue(cid: string, value: unknown) {
  if (!cid || typeof value !== 'string' || value.indexOf('term:') !== 0) return null;
  return readTerms(toClassId(cid)).find(term => _termValue(term) === value) || null;
}
/* A saved dateRange is kept only if it is still an option. The old
 * 'term' value (last 90 days) and a term the class no longer has fall
 * back to all time. */
function _validDateRange(cid: string, value: string) {
  if (['all', 'week', '30d'].indexOf(value) >= 0) return value;
  return _termForValue(cid, value) ? value : 'all';
}
/* This device's own, under the name it has always had. */
export function _loadFilters(cid: string) {
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem('gb-grade-filters-' + cid) || 'null');
  } catch (e) {
    /* storage blocked, or nothing that can be read: no filter */
  }
  if (!raw || typeof raw !== 'object') return _cloneFilters(_FILTER_DEFAULTS);
  return {
    category: Array.isArray(raw.category) ? raw.category.slice() : [],
    module: Array.isArray(raw.module) ? raw.module.slice() : [],
    dateRange: _validDateRange(cid, raw.dateRange),
    gradedStatus: ['all', 'has-ungraded', 'fully-graded'].indexOf(raw.gradedStatus) >= 0 ? raw.gradedStatus : 'all',
  };
}
export function _saveFilters(cid: string) {
  try {
    localStorage.setItem('gb-grade-filters-' + cid, JSON.stringify(ListState._filters));
  } catch (e) {
    /* storage blocked or full: the filter lasts until the app closes */
  }
}
export function _activeFilterCount() {
  let n = 0;
  if (ListState._filters.category.length > 0) n++;
  if (ListState._filters.module.length > 0) n++;
  if (ListState._filters.dateRange !== 'all') n++;
  if (ListState._filters.gradedStatus !== 'all') n++;
  return n;
}
export function _updateFilterBadge() {
  const badge = document.querySelector('.m-grade-filter-badge') as HTMLElement | null;
  if (!badge) return;
  const n = _activeFilterCount();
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

/* ── What the list says of a piece ──────────────────────────── */

/* A day as this device has it, for comparing and for "Dec 14". */
function _day(day: string) {
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(day) ? day + 'T00:00:00' : day);
}
export function _dayText(day: string) {
  return day ? _day(day).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) : 'No Date';
}
/* The name on a piece's category badge. '' where it shows none: a piece with no category, in a class with none. */
export function _categoryName(classId: ClassId, a: Assessment) {
  const all = readCategories(classId);
  if (!a.categoryId) return all.length ? 'No Category' : '';
  const own = all.find(category => category.id === a.categoryId);
  return (own && own.name) || 'Unknown Category';
}
/* The whole class, by last name: the phone's lists hide nobody. */
export function _rosterIds(classId: ClassId): readonly StudentId[] {
  return readStudents(classId, 'lastName').map(({ id }) => id);
}
/* The sent work waiting on a piece: a pair or group graded together is one. 0 where it takes none. */
export function _sentToGrade(classId: ClassId, id: AssessmentId) {
  if (!takesWork(classId, id)) return 0;
  return readWaiting(classId, _rosterIds(classId), [id]).toGrade?.total ?? 0;
}
/* The students with nothing in, by last name. None where it takes no work. */
export function _notIn(classId: ClassId, id: AssessmentId): readonly StudentId[] {
  return takesWork(classId, id) ? (readReturnLists(classId, id)?.notIn ?? []) : [];
}
/* The class lists To Grade: its students send work, or a quiz has answers waiting. */
export function _listsWork(classId: ClassId) {
  return takesSentWork(classId) || readAssessments(classId).some(({ id }) => readQuizToGrade(classId, id) > 0);
}
/* All the work waiting in a class that lists it. */
export function _classToGrade(classId: ClassId) {
  const ids = readAssessments(classId).map(({ id }) => id);
  const sent = readWaiting(classId, _rosterIds(classId), ids).toGrade;
  return sent ? sent.total : ids.reduce((sum, id) => sum + readQuizToGrade(classId, id), 0);
}

/* ── Filter evaluation ──────────────────────────────────────── */

export type ListContext = ReturnType<typeof _filterCtx>;

/* Returns true if the assessment passes every active filter dimension
 * plus the current segment mode. `ctx` pre-computes shared values so
 * we're not rebuilding dates/counts in a hot loop. */
export function _matchesAllFilters(a: Assessment, ctx: ListContext) {
  // Segment: 'recent' narrows to last 30 days regardless of sheet state.
  // An undated assessment is in no date range, as in no term.
  if (ListState._segmentMode === 'recent') {
    if (!a.assigned || _day(a.assigned) < ctx.recentCutoff) return false;
  }
  // To Grade: only the pieces with work waiting (S7-F1).
  if (ListState._segmentMode === 'tograde' && !_sentToGrade(ctx.classId, a.id) && !readQuizToGrade(ctx.classId, a.id))
    return false;
  // Category: '__none' sentinel matches assessments with no categoryId.
  if (ListState._filters.category.length > 0) {
    const cat = a.categoryId || '__none';
    if (ListState._filters.category.indexOf(cat) === -1) return false;
  }
  // Module: same sentinel pattern.
  if (ListState._filters.module.length > 0) {
    const mod = a.moduleId || '__none';
    if (ListState._filters.module.indexOf(mod) === -1) return false;
  }
  // Date range: segment === 'recent' already applied above, don't double-cut.
  if (ListState._segmentMode !== 'recent' && ListState._filters.dateRange !== 'all') {
    if (ctx.term) {
      // A reporting term keeps the assessments dated inside it. An
      // undated assessment is in no term (docs/DECISIONS.md, "Reporting
      // periods" item 2).
      if (!a.assigned) return false;
      const day = _day(a.assigned);
      if (day < _day(ctx.term.starts) || day > _day(ctx.term.ends)) return false;
    } else {
      const cutoff = ctx.dateCutoffs[ListState._filters.dateRange];
      if (cutoff && (!a.assigned || _day(a.assigned) < cutoff)) return false;
    }
  }
  // Graded status.
  if (ListState._filters.gradedStatus !== 'all') {
    const graded = ctx.graded[a.id].length;
    if (ListState._filters.gradedStatus === 'has-ungraded' && graded >= ctx.total) return false;
    if (ListState._filters.gradedStatus === 'fully-graded' && graded < ctx.total) return false;
  }
  return true;
}
/* ── Filter assessment list ─────────────────────────────────── */
export function _filterCtx(classId: ClassId) {
  const now = new Date();
  return {
    classId: classId,
    total: _rosterIds(classId).length,
    graded: readGraded(classId),
    recentCutoff: new Date(now.getTime() - 30 * 86400000),
    dateCutoffs: {
      week: new Date(now.getTime() - 7 * 86400000),
      '30d': new Date(now.getTime() - 30 * 86400000),
    } as Record<string, Date>,
    term: _termForValue(classId, ListState._filters.dateRange),
  };
}
ListState._filters = _cloneFilters(_FILTER_DEFAULTS);
