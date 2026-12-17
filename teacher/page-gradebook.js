// @ts-check
/* ── page-gradebook.js — Gradebook (spreadsheet) page module ── */
import { ClassResults } from './class-results.js';
import { ObsCapture } from '../shared/obs-capture.js';
import { PageAssignments } from './page-assignments.js';
import { WritingWork } from '../shared/writing-work.js';
import { esc } from '../shared/html.js';
import { gradebookTakeBackHtml } from './take-back-ui.js';

export const PageGradebook = (function () {
  'use strict';

  /* What this file holds while its page is open: every variable that is
     assigned again as the teacher works. One object, so a part of this
     file that moves to its own file can be handed it once. */
  /**
   * @typedef {{ sid: string, status: string }} GradebookStatusMark
   * @typedef {{ cid: string, aid: string, statuses: GradebookStatusMark[], still?: () => boolean, back?: () => void }} GradebookBulkUndo
   * @typedef {{ cid: string, sid: string, aid: string, tagIds: string[], prevEntries: (FvScoreEntry | null)[], after?: string, checkIds?: string[], statuses?: undefined }} GradebookScoreUndo
   * @typedef {GradebookScoreUndo | GradebookBulkUndo} GradebookUndo
   * @typedef {{ byAid: Record<string, string[]>, bySid: Record<string, boolean>, total: number, returns: Record<string, string[]> }} GradebookDrafts
   * @typedef {{ total: number, byAid: Record<string, string[]>, bySid: Record<string, boolean>, n: Record<string, number> }} GradebookWork
   * @typedef {{ total: number, byAid: Record<string, boolean>, bySid: Record<string, boolean>, cells: Record<string, FvQuestionRow> }} GradebookQuestions
   * @typedef {{ sids: string[], head: string, rowheads: string[], rows: (string | null)[], statsHead: string | null, stats: string | null, t: GradebookDetailT | GradebookScoresT, ids: string[], students: FvStudent[], cid: string, view: string, html: string, toolbar: string | null, frame: string | null, [more: string]: any }} GradebookParts
   * @typedef {{ key: string, by?: string, dir: string }} GradebookSort
   * @typedef {{ assessments: FvAssessment[], sections: CalcSection[] }} GradebookScoresT
   * @typedef {{ date: string, collab: string, needs: boolean, maxPts: string, sep: string, text: string }} GradebookTitleMeta
   * @typedef {{ assessmentId: string, tagId: string, tagIds?: string[], tagCode: string, tagText: string, sectionColor: string, isCriterionCol?: boolean, isPointsCol?: boolean, isNameCol?: boolean, rubricCriteria?: CalcRubric[] | null, groupName?: string, colWidth?: number }} GradebookCol
   * @typedef {{ assessment: FvAssessment, startIdx: number, count: number, groupIdx: number, groupW: number }} GradebookColGroup
   * @typedef {{ cols: GradebookCol[], map: (GradebookColGroup | undefined)[], assessments: FvAssessment[], sections: CalcSection[], scores: Record<string, FvScoreEntry[]> }} GradebookDetailT
   * @typedef {{ scores: boolean, aid: string, sid: string, tid: string }} GradebookCellKey
   * @typedef {{
   *   _listeners: { type: string, handler: (e: any) => void, options?: boolean | AddEventListenerOptions }[],
   *   activeCourse: string,
   *   viewMode: string,
   *   _scoreMode: { assessmentId: string, studentIdx: number } | null,
   *   filterSections: string[],
   *   filterModules: string[],
   *   filterCategories: string[],
   *   filterStudentIds: string[],
   *   searchQuery: string,
   *   searchText: string,
   *   _averageStudents: any[] | null,
   *   sortCol: GradebookSort | null,
   *   _printShownIds: any,
   *   _toReturnOnly: boolean,
   *   _toGradeOnly: boolean,
   *   _work: GradebookWork | null,
   *   _questionsOnly: boolean,
   *   _questions: GradebookQuestions | null,
   *   _revisions: boolean,
   *   _drafts: GradebookDrafts | null,
   *   _scrollKey: string | null,
   *   _tipSource: Element | null,
   *   _lastPointer: string,
   *   _parts: GradebookParts,
   *   _drawn: GradebookParts | null,
   *   _hasRubricWork: boolean,
   *   _scoreToast: GradebookScoreUndo | null,
   *   _menuReturnFocus: HTMLElement | null,
   *   _headClickTimer: number | undefined,
   *   _bulkToast: GradebookBulkUndo | null,
   *   _mounted: boolean,
   *   _nameTipTimer: number | undefined,
   *   _colheadStopAid: string | null | undefined,
   *   _headerStop: number,
   * }} GradebookPageState
   */
  // Every field is set in the lines below, as the file loads, before any use.
  var state = /** @type {GradebookPageState} */ (/** @type {unknown} */ ({}));

  /* ── Listener tracking for cleanup ──────────────────────── */
  state._listeners = [];
  /**
   * @param {string} type
   * @param {(e: any) => void} handler
   * @param {boolean | AddEventListenerOptions} [options]
   */
  function _addDocListener(type, handler, options) {
    document.addEventListener(type, handler, options);
    state._listeners.push({ type: type, handler: handler, options: options });
  }

  /* ── State variables ────────────────────────────────────── */
  state.activeCourse = /** @type {string} */ (/** @type {unknown} */ (undefined)); // set by init() before any use
  state.viewMode = 'scores';
  /* The Competencies view shows a rubric assessment as one column per
     criterion ('criteria', the default: no score repeated across columns)
     or one per competency ('competencies'). Remembered per class for the
     teacher (getViewPref). */
  function rubricColumnsMode(/** @type {string} */ cid) {
    return getViewPref('gb_rubricColumns_' + cid) === 'competencies' ? 'competencies' : 'criteria';
  }
  function setRubricColumns(/** @type {string} */ mode) {
    saveViewPref('gb_rubricColumns_' + state.activeCourse, mode === 'criteria' ? 'criteria' : 'competencies');
    render();
  }
  /* Newest First puts the latest assessments on the left, in both views.
     On unless the teacher turned it off; remembered for the teacher. */
  function _isNewestFirst() {
    return getViewPref('gb_newestFirst') !== '0';
  }
  function toggleNewestFirst() {
    saveViewPref('gb_newestFirst', _isNewestFirst() ? '0' : '1');
    render();
  }
  var _pinnedCols = { name: true, final: true }; // pinnable: name, categories, final
  var _undoStack = /** @type {GradebookUndo[]} */ ([]);
  state._scoreMode = null; // null or { assessmentId, studentIdx }
  state.filterSections = [];
  state.filterModules = [];
  state.filterCategories = [];
  // Students a dashboard link opened the gradebook on (?students=), until cleared.
  state.filterStudentIds = [];
  state.searchQuery = '';
  state.searchText = ''; // what the box holds, spaces and capitals as typed
  state._averageStudents = null; // the class's students, for Class Average
  state.sortCol = null;
  state._printShownIds = null;
  // Draft and Returned (S1-F1): the "N to return" filter, and the drafts on
  // screen as the last render counted them (null where grades aren't held).
  state._toReturnOnly = false;
  // Work to grade (S6-F4): the "N to grade" filter, and what each cell's
  // student has in (GraderWork, shared/grader.js).
  state._toGradeOnly = false;
  state._work = null;
  // Questions From Students (S10-F4): the "N questions" filter, and the
  // questions waiting on each cell (getQuestionsWaiting, shared/data.js).
  state._questionsOnly = false;
  state._questions = null;
  // Revisions (S11): true while the class's revisions show (GraderWork.revisionsOnInClass).
  state._revisions = false;
  state._drafts = null;
  /** @type {(() => void) | null} */
  var _scrollShadowCleanup = null;
  state._scrollKey = null; // class and view of the last render, so a redraw keeps the table's scroll
  state._tipSource = null;
  // The kind of pointer that last pressed (pointerdown): a tap toggles a
  // header's tip; a mouse click keeps the tip its hover showed. Safari's
  // click carries no pointerType of its own.
  state._lastPointer = 'mouse';
  function _flushActiveScoreEditor() {
    var active = /** @type {HTMLElement | null} */ (document.activeElement);
    if (!active || typeof active.blur !== 'function' || !active.classList) return;
    if (!active.classList.contains('gb-scores-input') && !active.classList.contains('gb-pts-input')) return;
    active.blur();
  }

  function clearAllFilters() {
    _flushActiveScoreEditor();
    state.filterCategories = [];
    state.filterSections = [];
    state.filterModules = [];
    render();
  }

  /* ── Course switch ──────────────────────────────────────── */
  function toggleModuleFilter(/** @type {string} */ moduleId) {
    _flushActiveScoreEditor();
    var idx = state.filterModules.indexOf(moduleId);
    if (idx >= 0) state.filterModules.splice(idx, 1);
    else state.filterModules.push(moduleId);
    render();
  }
  async function switchCourse(/** @type {string} */ cid) {
    _flushActiveScoreEditor();
    if (window.ClassResults) ClassResults.close();
    state.activeCourse = cid;
    if (!(await switchActiveCourse(cid))) return;
    state._toReturnOnly = false;
    state._toGradeOnly = false;
    state._questionsOnly = false;
    state.filterStudentIds = [];
    state.filterSections = [];
    state.filterModules = [];
    state.filterCategories = [];
    render();
  }

  /* ── View & filter controls ─────────────────────────────── */
  // The Gradebook tab always opens on Scores; the choice lasts until the page is left.
  function setView(/** @type {string} */ mode) {
    _flushActiveScoreEditor();
    state.viewMode = mode;
    render();
  }
  function toggleSectionFilter(/** @type {string} */ secId) {
    _flushActiveScoreEditor();
    var idx = state.filterSections.indexOf(secId);
    if (idx >= 0) state.filterSections.splice(idx, 1);
    else state.filterSections.push(secId);
    render();
  }
  // Every competency in a folder on, or all off when all are already on.
  function toggleFolderFilter(/** @type {string} */ grpId) {
    _flushActiveScoreEditor();
    var gi = getGroupedSections(state.activeCourse).groups.find(
      function (/** @type {{ group: CalcSection, sections: CalcSection[] }} */ g) {
        return g.group.id === grpId;
      },
    );
    if (!gi) return;
    var ids = gi.sections.map(function (/** @type {CalcSection} */ sec) {
      return sec.id;
    });
    var all = ids.every(function (/** @type {string} */ id) {
      return state.filterSections.includes(id);
    });
    state.filterSections = state.filterSections.filter(function (id) {
      return !ids.includes(id);
    });
    if (!all) state.filterSections = state.filterSections.concat(ids);
    render();
  }
  function toggleCategoryFilter(/** @type {string} */ catId) {
    _flushActiveScoreEditor();
    var idx = state.filterCategories.indexOf(catId);
    if (idx >= 0) state.filterCategories.splice(idx, 1);
    else state.filterCategories.push(catId);
    render();
  }
  // The search box is redrawn with the page, so the new box gets the focus
  // and the caret back.
  function onSearch(/** @type {string} */ val, /** @type {number | null} */ caret) {
    state.searchText = val || '';
    state.searchQuery = state.searchText.toLowerCase().trim();
    render();
    var inp = /** @type {HTMLInputElement | null} */ (document.querySelector('.gb-search-input'));
    if (!inp) return;
    inp.focus();
    if (caret != null) inp.setSelectionRange(caret, caret);
  }
  /* Student name sort cycles on every click and loops, from the page's
     own order (last name A–Z): last Z–A, first A–Z, first Z–A, last A–Z. */
  var NAME_SORT_CYCLE = [
    { by: 'last', dir: 'asc' },
    { by: 'last', dir: 'desc' },
    { by: 'first', dir: 'asc' },
    { by: 'first', dir: 'desc' },
  ];
  function toggleSort(/** @type {string} */ key) {
    _flushActiveScoreEditor();
    if (key === 'name') {
      // No sort chosen yet is last name A–Z, the cycle's first step; from
      // the Overall sort a click goes back to it.
      var step = state.sortCol ? -1 : 0;
      const sorted = state.sortCol;
      if (sorted && sorted.key === 'name') {
        step = NAME_SORT_CYCLE.findIndex(function (c) {
          return c.by === sorted.by && c.dir === sorted.dir;
        });
      }
      var next = NAME_SORT_CYCLE[(step + 1) % NAME_SORT_CYCLE.length];
      state.sortCol = { key: 'name', by: next.by, dir: next.dir };
    } else if (state.sortCol && state.sortCol.key === key)
      state.sortCol.dir = state.sortCol.dir === 'asc' ? 'desc' : 'asc';
    else state.sortCol = { key: key, dir: 'asc' };
    render();
  }
  function sortArrow(/** @type {string} */ key) {
    if (!state.sortCol || state.sortCol.key !== key) return '';
    return '<span class="gb-sort-arrow">' + (state.sortCol.dir === 'asc' ? '▲' : '▼') + '</span>';
  }

  /* The grid corner's two sort buttons. Student says which name order is
     on (no sort chosen is last name A–Z) and what a click turns it to;
     Overall sorts by the overall grade, lowest first, then highest. */
  var NAME_SORT_TEXT = /** @type {Record<string, string>} */ ({
    'last-asc': 'Last Name A\u2013Z',
    'last-desc': 'Last Name Z\u2013A',
    'first-asc': 'First Name A\u2013Z',
    'first-desc': 'First Name Z\u2013A',
  });
  function _cornerSortButtons() {
    var byName = !state.sortCol || state.sortCol.key === 'name';
    var cur = byName ? (state.sortCol ? state.sortCol.by + '-' + state.sortCol.dir : 'last-asc') : null;
    var at = cur
      ? NAME_SORT_CYCLE.findIndex(function (c) {
          return c.by + '-' + c.dir === cur;
        })
      : -1;
    var next = NAME_SORT_CYCLE[(at + 1) % NAME_SORT_CYCLE.length];
    var nextText = NAME_SORT_TEXT[next.by + '-' + next.dir];
    var nameTip = cur
      ? 'Sorted by ' + NAME_SORT_TEXT[cur] + '. Click for ' + nextText + '.'
      : 'Click to sort by ' + nextText + '.';
    var overall = state.sortCol && state.sortCol.key === 'overall' ? state.sortCol : null;
    var overallTip = overall
      ? 'Sorted by Overall, ' +
        (overall.dir === 'asc' ? 'lowest' : 'highest') +
        ' first. Click for ' +
        (overall.dir === 'asc' ? 'highest' : 'lowest') +
        ' first.'
      : 'Click to sort by Overall, lowest first.';
    return (
      '<button type="button" class="gb-grid-corner-label gb-name-sort" data-action="toggleSort" data-sortkey="name" title="' +
      esc(nameTip) +
      '" aria-label="Student. ' +
      esc(nameTip) +
      '">Student' +
      (cur ? '<span class="gb-sort-order">' + esc(NAME_SORT_TEXT[cur]) + '</span>' : '') +
      '</button>' +
      '<button type="button" class="gb-grid-corner-label gb-name-sort gb-overall-sort" data-action="toggleSort" data-sortkey="overall" title="' +
      esc(overallTip) +
      '" aria-label="Overall. ' +
      esc(overallTip) +
      '">Overall' +
      sortArrow('overall') +
      '</button>'
    );
  }

  function _getSortedCategories(/** @type {string} */ cid) {
    return (getCategories(cid) || []).slice().sort(function (/** @type {FvCategory} */ a, /** @type {FvCategory} */ b) {
      var orderA = Number(a.displayOrder || 0);
      var orderB = Number(b.displayOrder || 0);
      if (orderA !== orderB) return orderA - orderB;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  }

  function _getAssessmentCategoryId(/** @type {FvAssessment} */ assessment) {
    return (assessment && (assessment.categoryId || assessment.category_id)) || '';
  }

  function _getCategoryName(/** @type {string} */ cid, /** @type {string} */ categoryId) {
    if (!categoryId) return 'No Category';
    var category = getCategoryById(cid, categoryId);
    return category && category.name ? category.name : 'Unknown Category';
  }

  function _getAssessmentCategoryName(/** @type {string} */ cid, /** @type {FvAssessment} */ assessment) {
    return _getCategoryName(cid, _getAssessmentCategoryId(assessment));
  }

  function _getAssessmentCategoryClass(/** @type {FvAssessment} */ assessment) {
    return _getAssessmentCategoryId(assessment) ? 'sum' : 'form';
  }

  function _getAssessmentAccentClass(/** @type {FvAssessment} */ assessment, /** @type {string} */ prefix) {
    return _getAssessmentCategoryId(assessment) ? ' ' + prefix + '-summative' : ' ' + prefix + '-formative';
  }

  function _getStudentLetterData(/** @type {string} */ cid, /** @type {string} */ sid) {
    return getCourseLetterData(cid, sid) || { Q: null, R: null, S: null };
  }

  function _getDisplayedFinalPercent(/** @type {string} */ cid, /** @type {string} */ sid) {
    var letterData = _getStudentLetterData(cid, sid);
    if (letterData.R != null) return letterData.R;
    var overall = getOverallProficiency(cid, sid);
    return overall > 0 ? oneDecimal(levelToPercent(cid, overall)) : null;
  }

  /* ══════════════════════════════════════════════════════════
     MAIN RENDER
     ══════════════════════════════════════════════════════════ */
  function render() {
    _paint(_build());
  }

  /* A draw, worked out and not yet written: its HTML, and its parts (the
     toolbar, each student's row and name, the Class Average row, and the
     rest as one string) so a redraw can write only the parts that changed
     (GradebookChrome.patch). The table builders fill in _parts. */
  state._parts = /** @type {GradebookParts} */ (/** @type {unknown} */ (null)); // set by _build() before any use
  state._drawn = null; // the draw on the page
  function _build() {
    var cid = state.activeCourse;
    state._parts = /** @type {GradebookParts} */ (
      /** @type {unknown} */ ({ sids: [], head: '', rowheads: [], rows: [], statsHead: '', stats: '', t: null })
    );
    var students = sortStudents(getStudents(cid), 'lastName');
    // The gradebook always shows the year so far (Colin, 2026-11-03): no
    // report's term is in view here.
    if (typeof setActiveTerm === 'function') setActiveTerm(cid, null);
    var everyAssessment = getAssignedAssessments(cid);
    var allAssessments = everyAssessment
      .filter(function (/** @type {FvAssessment} */ a) {
        return !_pendingDeleteAids[a.id];
      })
      .sort(function (/** @type {FvAssessment} */ a, /** @type {FvAssessment} */ b) {
        return (a.date || '').localeCompare(b.date || '');
      });
    if (_isNewestFirst()) allAssessments.reverse();
    var sections = getSections(cid);
    var course = COURSES[cid];
    var isLetter = courseShowsLetterGrades(course);
    var scores = getScores(cid);

    // Class Average is the whole class's, whoever a search or a dashboard
    // link leaves on screen.
    state._averageStudents = students;

    if (state.filterStudentIds.length) {
      students = students.filter(function (/** @type {FvStudent} */ s) {
        return state.filterStudentIds.indexOf(s.id) >= 0;
      });
    }

    if (state.searchQuery) {
      students = students.filter(function (/** @type {FvStudent} */ s) {
        return (
          displayName(s).toLowerCase().includes(state.searchQuery) ||
          (s.firstName || '').toLowerCase().includes(state.searchQuery) ||
          (s.lastName || '').toLowerCase().includes(state.searchQuery) ||
          (s.studentNumber || '').toLowerCase().includes(state.searchQuery)
        );
      });
    }

    var assessments = allAssessments;
    if (state.filterCategories.length > 0) {
      assessments = assessments.filter(function (/** @type {FvAssessment} */ a) {
        var catId = _getAssessmentCategoryId(a);
        return catId && state.filterCategories.indexOf(catId) >= 0;
      });
    }
    if (state.filterSections.length > 0) {
      assessments = assessments.filter(function (/** @type {FvAssessment} */ a) {
        return (a.tagIds || []).some(function (/** @type {string} */ tid) {
          var sec = getSectionForTag(cid, tid);
          return sec && state.filterSections.includes(sec.id);
        });
      });
    }
    if (state.filterModules.length > 0) {
      assessments = assessments.filter(function (/** @type {FvAssessment} */ a) {
        return a.moduleId && state.filterModules.includes(a.moduleId);
      });
    }

    // What Print Grades offers as "Shown in the Gradebook": the columns the
    // filter chips leave, when any chip is on.
    state._printShownIds =
      state.filterCategories.length + state.filterSections.length + state.filterModules.length > 0
        ? assessments.map(function (/** @type {FvAssessment} */ a) {
            return a.id;
          })
        : null;

    // Draft and Returned (S1-F1): the drafts among the students and columns
    // shown, and the "N to return" filter, which leaves only those.
    state._parts.ids = students.map(function (/** @type {FvStudent} */ s) {
      return s.id;
    });
    state._drafts = _countDrafts(cid, students, assessments);
    if (!state._drafts || !state._drafts.total) state._toReturnOnly = false;
    // Work to grade (S6-F4), over the students and columns shown: the same
    // count as the grader's Show bar and the dashboard's To Grade cell.
    state._work = _countWork(cid, students, assessments);
    if (!state._work || !state._work.total) state._toGradeOnly = false;
    state._revisions = !!window.GraderWork && GraderWork.revisionsOnInClass(cid);
    // Questions From Students (S10-F4), over the students and columns shown.
    state._questions = _countQuestions(cid, students, assessments);
    if (!state._questions || !state._questions.total) state._questionsOnly = false;
    // Each flag above is cleared when its count is null, so a flag that is on has its count.
    const questions = state._questions;
    if (state._questionsOnly && questions) {
      students = students.filter(function (/** @type {FvStudent} */ s) {
        return questions.bySid[s.id];
      });
      assessments = assessments.filter(function (/** @type {FvAssessment} */ a) {
        return questions.byAid[a.id];
      });
    }
    const work = state._work;
    if (state._toGradeOnly && work) {
      students = students.filter(function (/** @type {FvStudent} */ s) {
        return work.bySid[s.id];
      });
      assessments = assessments.filter(function (/** @type {FvAssessment} */ a) {
        return work.byAid[a.id];
      });
    }
    const drafts = state._drafts;
    if (state._toReturnOnly && drafts) {
      students = students.filter(function (/** @type {FvStudent} */ s) {
        return drafts.bySid[s.id];
      });
      assessments = assessments.filter(function (/** @type {FvAssessment} */ a) {
        return drafts.byAid[a.id];
      });
    }

    var html = '';

    // ── Toolbar ── (gradebook-toolbar.js)
    // The Competencies view's Rubric Columns picker sits in the grid's
    // corner, beside Newest First, so the toolbar is the same in both views.
    state._hasRubricWork = allAssessments.some(function (/** @type {FvAssessment} */ a) {
      return rubricCriterionColumns(a, cid).length > 0;
    });
    html += GradebookToolbar.html(_toolbarState(cid));
    var toolbarEnd = html.length;

    // ── Table ──
    var empty = _emptyState(cid, everyAssessment, allAssessments, assessments, students);
    var table = empty
      ? ''
      : state.viewMode === 'scores'
        ? renderScoresTable(cid, students, assessments, sections, isLetter, scores)
        : renderDetailedTable(cid, students, assessments, sections, isLetter, scores);
    var key = empty ? '' : _keyHtml();
    html += empty || table + key;
    state._parts.cid = cid;
    state._parts.view = state.viewMode;
    state._parts.html = html;
    state._parts.toolbar = html.slice(0, toolbarEnd);
    state._parts.frame = state.viewMode + (empty || state._parts.head + key);
    return state._parts;
  }

  /* What the toolbar draws (gradebook-toolbar.js): Show's choice and the
     counts on its options, and the filters. */
  function _showState() {
    return {
      show: state._toGradeOnly
        ? 'tograde'
        : state._toReturnOnly
          ? 'toreturn'
          : state._questionsOnly
            ? 'questions'
            : 'all',
      avail: !!(state._work || state._drafts || state._questions),
      counts: {
        tograde: state._work ? state._work.total : 0,
        toreturn: state._drafts ? state._drafts.total : 0,
        questions: state._questions ? state._questions.total : 0,
      },
    };
  }
  function _toolbarState(/** @type {string} */ cid) {
    return Object.assign(_showState(), {
      cid: cid,
      courses: getPickerCourses(state.activeCourse),
      view: state.viewMode,
      search: state.searchText,
      students: state.filterStudentIds.length,
      cats: _getSortedCategories(cid).map(function (/** @type {FvCategory} */ cat, /** @type {number} */ i) {
        var t = typeof categoryTintByIndex === 'function' ? categoryTintByIndex(i, cat.name) : { fg: '' };
        return { id: cat.id, name: cat.name, color: t.fg };
      }),
      filters: { cats: state.filterCategories, secs: state.filterSections, mods: state.filterModules },
    });
  }

  /* Write a draw (_build) to the page. */
  function _paint(/** @type {GradebookParts} */ b) {
    var cid = b.cid;
    var html = b.html;
    // A redraw (a saved score, a sort, a filter) leaves the table where it
    // was; another class or view starts at the top, and so does the "N to
    // return" filter's shorter grid.
    var scrollKey = cid + '|' + state.viewMode + (state._toReturnOnly ? '|toReturn' : '');
    var prevData = document.getElementById('gb-data');
    var keepScroll =
      prevData && state._scrollKey === scrollKey ? { top: prevData.scrollTop, left: prevData.scrollLeft } : null;
    state._scrollKey = scrollKey;

    var refocus = _cellKey(/** @type {HTMLElement | null} */ (document.activeElement));
    var refocusHead = /** @type {HTMLElement | null} */ (
      document.activeElement && document.activeElement.closest
        ? document.activeElement.closest('#gb-colheads .gb-grid-colhead[data-aid]')
        : null
    );
    var refocusHeadAid = refocusHead ? refocusHead.dataset.aid : null;
    // html-safe: names, titles and category/section/module names are escaped; colours go through cssColor; grades come from calc.js.
    /** @type {HTMLElement} */ (document.getElementById('main')).innerHTML = html;
    GradebookToolbar.afterDraw();
    initScrollShadows();
    initGridScrollSync();
    if (keepScroll) restoreGridScroll(keepScroll);
    initGridHoverSync();
    initHeaderResize();
    GradebookNameWidth.afterDraw();
    initColHoverTooltip();
    var again = refocus && _findCell(refocus);
    if (again) _selectCell(again);
    else _initRovingCell();
    var headAgain =
      refocusHeadAid &&
      /** @type {HTMLElement | null} */ (
        document.querySelector(
          '#gb-colheads .gb-grid-colhead[data-aid="' + CSS.escape(refocusHeadAid) + '"] .gb-grid-colhead-label',
        )
      );
    if (headAgain) _focusColhead(headAgain);
    state._drawn = b;
    if (window.ClassResults && ClassResults.isOpen()) ClassResults.refresh();
  }

  /* ── Selecting a cell ──────────────────────────────────────
     Each grid is one Tab stop: the selected cell (or the first) has
     tabindex 0, the rest -1. The selection is the .gb-focus cell and has
     the keyboard focus, so it survives a redraw and the grader. */
  function _cellKey(/** @type {HTMLElement | null | undefined} */ el) {
    if (!el || !el.matches || !el.matches('#gb-data td[data-aid][data-sid]')) return null;
    return {
      scores: el.classList.contains('gb-scores-cell'),
      aid: /** @type {string} */ (el.dataset.aid),
      sid: /** @type {string} */ (el.dataset.sid),
      tid: el.dataset.tid || '',
    };
  }
  function _findCell(/** @type {GradebookCellKey} */ key) {
    var sel =
      '#gb-data td' +
      (key.scores ? '.gb-scores-cell' : '.gb-score') +
      '[data-aid="' +
      CSS.escape(key.aid) +
      '"][data-sid="' +
      CSS.escape(key.sid) +
      '"]' +
      (key.scores ? '' : key.tid ? '[data-tid="' + CSS.escape(key.tid) + '"]' : '[data-pts="1"]');
    return /** @type {HTMLElement | null} */ (document.querySelector(sel));
  }
  /**
   * @param {HTMLElement} td
   * @param {boolean} [focus]
   */
  function _selectCell(td, focus) {
    if (state._tipSource && state._tipSource.matches && state._tipSource.matches('td')) _hideTip();
    document.querySelectorAll('#gb-data .gb-focus').forEach(function (el) {
      if (el !== td) el.classList.remove('gb-focus');
    });
    /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('#gb-data td[tabindex="0"]')).forEach(
      function (el) {
        if (el !== td) el.tabIndex = -1;
      },
    );
    td.classList.add('gb-focus');
    td.tabIndex = 0;
    if (focus !== false) td.focus({ preventScroll: true });
    GradebookChrome.scrollToCell(td);
    return td;
  }
  function _clearSelection() {
    /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('#gb-data .gb-focus')).forEach(function (el) {
      el.classList.remove('gb-focus');
      if (el === document.activeElement) el.blur();
    });
  }
  function _initRovingCell() {
    var cell = /** @type {HTMLElement | null} */ (document.querySelector('#gb-data tr[data-sid] td[tabindex]'));
    if (cell) cell.tabIndex = 0;
  }
  /* The grid's cells by row: the student rows only, never Class Average. */
  function _gridMatrix() {
    var cellSel = state.viewMode === 'scores' ? 'td.gb-scores-cell' : 'td.gb-score';
    return /** @type {NodeListOf<HTMLElement>[]} */ (
      Array.prototype.map.call(document.querySelectorAll('#gb-data tbody tr[data-sid]'), function (r) {
        return r.querySelectorAll(cellSel);
      })
    );
  }
  /* A one-line tip under a selected cell (keyboard only). */
  function _showCellTip(/** @type {HTMLElement} */ td, /** @type {string} */ text) {
    var gbTip = document.getElementById('gb-tooltip');
    if (!gbTip) return;
    gbTip.className = 'dark';
    gbTip.textContent = text;
    gbTip.style.display = 'block';
    state._tipSource = td;
    var rect = td.getBoundingClientRect();
    var left = rect.left + rect.width / 2 - gbTip.offsetWidth / 2;
    if (left < 8) left = 8;
    if (left + gbTip.offsetWidth > window.innerWidth - 8) left = window.innerWidth - gbTip.offsetWidth - 8;
    gbTip.style.left = left + 'px';
    gbTip.style.top = rect.bottom + 6 + 'px';
  }

  function _nameCellArrow(/** @type {FvDomEvent<KeyboardEvent>} */ e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return false;
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || !e.target.closest) return false;
    var rows = _gridMatrix();
    var names = /** @type {NodeListOf<HTMLElement>} */ (
      document.querySelectorAll('#gb-rowheads .gb-grid-rowhead-name')
    );
    var name = e.key === 'ArrowRight' && e.target.closest('#gb-rowheads .gb-grid-rowhead-name');
    if (name) {
      var r = Array.prototype.indexOf.call(names, name);
      if (r < 0 || !rows[r] || !rows[r][0]) return false;
      e.preventDefault();
      _selectCell(rows[r][0]);
      return true;
    }
    var cell = e.key === 'ArrowLeft' && e.target.closest('#gb-data td.gb-focus');
    if (!cell) return false;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i][0] === cell && names[i]) {
        e.preventDefault();
        _clearSelection();
        names[i].focus();
        return true;
      }
    }
    return false;
  }

  /* Scores view keys: the arrows and Tab move, Return or Space opens the
     grader, Shift+F10 or the Menu key opens the cell menu, Escape lets go. */
  function _scoresKeydown(/** @type {FvDomEvent<KeyboardEvent>} */ e) {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
    if (e.target.closest && e.target.closest('a[data-href], button, [role="menu"]')) return;
    if (state._scoreMode) return;
    var rows = _gridMatrix();
    if (!rows.length || !rows[0].length) return;
    var focused = /** @type {HTMLElement | null} */ (document.querySelector('#gb-data td.gb-scores-cell.gb-focus'));
    var nav = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Tab'];
    if (!focused) {
      if (['ArrowDown', 'ArrowRight'].indexOf(e.key) >= 0 && !e.target.closest('input, select, textarea')) {
        e.preventDefault();
        _selectCell(rows[0][0]);
      }
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openGrader(/** @type {string} */ (focused.dataset.sid), /** @type {string} */ (focused.dataset.aid), focused);
      return;
    }
    if (e.key === 'Escape') {
      _clearSelection();
      return;
    }
    if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
      e.preventDefault();
      var r = focused.getBoundingClientRect();
      showScoreContextMenu({ clientX: r.left + r.width / 2, clientY: r.bottom }, focused);
      return;
    }
    if (/^[0-9]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      _scoresTypeDigit(e, focused);
      return;
    }
    if (nav.indexOf(e.key) < 0) return;
    var row = -1,
      col = -1;
    rows.forEach(function (cells, ri) {
      var ci = Array.prototype.indexOf.call(cells, focused);
      if (ci >= 0) {
        row = ri;
        col = ci;
      }
    });
    if (row < 0) return;
    var cols = rows[0].length;
    // Tab past the row's end (or Shift+Tab before its start) leaves the grid.
    if (e.key === 'Tab' && (e.shiftKey ? col === 0 : col === cols - 1)) return;
    e.preventDefault();
    if (e.key === 'ArrowDown') row = Math.min(row + 1, rows.length - 1);
    else if (e.key === 'ArrowUp') row = Math.max(row - 1, 0);
    else if (e.key === 'ArrowRight' || (e.key === 'Tab' && !e.shiftKey)) col = Math.min(col + 1, cols - 1);
    else col = Math.max(col - 1, 0);
    if (rows[row][col]) _selectCell(rows[row][col]);
  }

  /* A digit typed on a selected Scores cell starts Edit Score with it, as
     in a spreadsheet and the Competencies view: any digit on points work,
     1–4 on a level. Work that takes no typed score says what to do. */
  function _scoresTypeDigit(/** @type {FvDomEvent<KeyboardEvent>} */ e, /** @type {HTMLElement} */ cell) {
    var cid = state.activeCourse;
    var a = getAssessments(cid).find(function (/** @type {FvAssessment} */ x) {
      return x.id === cell.dataset.aid;
    });
    if (!a) return;
    e.preventDefault();
    var status = getAssignmentStatus(cid, /** @type {string} */ (cell.dataset.sid), a.id);
    if (status === 'NS' || status === 'EXC') {
      _showCellTip(
        cell,
        (status === 'NS' ? 'Marked Missing' : 'Excused') + '. Take it off in the cell menu to score this work.',
      );
      return;
    }
    if (isCompletionScored(a)) {
      _showCellTip(cell, 'Complete or Incomplete work is marked in the grader. Press Return to open it.');
      return;
    } else if (isDibelsScored(a)) {
      _showCellTip(cell, 'Press Return to enter the scores.');
      return;
    } else if (isPointsScored(a)) {
      startCellEdit(cell);
    } else if (a.rubricId || a.rubric_id) {
      _showCellTip(cell, 'Scored on the rubric. Press Return to open it.');
      return;
    } else if (/^[1-4]$/.test(e.key)) {
      startCellEdit(cell);
    } else {
      _showCellTip(cell, 'Type a level from 1 to 4.');
      return;
    }
    var inp = cell.querySelector('.gb-scores-input');
    if (inp) /** @type {HTMLInputElement} */ (inp).value = e.key;
  }

  state._hasRubricWork = false;
  /* The corner's view options: Newest First, and in Competencies the Rubric
     Columns picker when the class has rubric work. */
  function _cornerTools(/** @type {boolean} */ withRubricCols) {
    var html = '<div class="gb-corner-tools">' + _newestFirstButton();
    if (withRubricCols && state._hasRubricWork) {
      var rubricCols = rubricColumnsMode(state.activeCourse);
      html +=
        '<select class="class-picker gb-rubric-cols-select" data-action="setRubricColumns" aria-label="Rubric columns">' +
        '<option value="competencies"' +
        (rubricCols === 'competencies' ? ' selected' : '') +
        '>Rubrics by Competency</option>' +
        '<option value="criteria"' +
        (rubricCols === 'criteria' ? ' selected' : '') +
        '>Rubrics by Criterion</option>' +
        '</select>';
    }
    return html + '</div>';
  }

  function _newestFirstButton() {
    return (
      '<button class="tb-toggle-btn gb-newest-first' +
      (_isNewestFirst() ? ' active' : '') +
      '" data-action="toggleNewestFirst" aria-pressed="' +
      _isNewestFirst() +
      '" title="Put the latest assessments on the left">Newest First</button>'
    );
  }

  /* One line under the grid: what the colours and marks mean. */
  function _keyHtml() {
    var cid = state.activeCourse;
    // Graded Separately is in the key only in a class where someone is.
    var separate = getAssessments(cid).some(function (/** @type {FvAssessment} */ a) {
      return a && Array.isArray(a.gradedSeparately) && a.gradedSeparately.length > 0;
    });
    var html = '<div class="gb-key" aria-label="Key">';
    [1, 2, 3, 4].forEach(function (n) {
      html +=
        '<span class="gb-key-item"><span class="gb-key-swatch" style="background:var(--score-' +
        n +
        ')"></span>' +
        PROF_LABELS[/** @type {ProfLevel} */ (n)] +
        '</span>';
    });
    html +=
      '<span class="gb-key-gap"></span>' +
      '<span class="gb-key-item"><span class="gb-status gb-status-ns">M</span>Missing</span>' +
      '<span class="gb-key-item"><span class="gb-status gb-status-exc">EXC</span>Excused</span>' +
      '<span class="gb-key-item"><span class="gb-late">L</span>Late</span>' +
      (separate ? '<span class="gb-key-item"><span class="gb-late gb-separate">S</span>Graded Separately</span>' : '') +
      '<span class="gb-key-item"><span class="gb-key-dash">\u2014</span>No Score</span>' +
      // The dashed mark, in a class that holds grades until they are returned.
      (state._drafts
        ? '<span class="gb-key-item gb-key-item-draft"><span class="gb-key-draft"></span>' + DRAFT_KEY_TEXT + '</span>'
        : '') +
      (state._work
        ? '<span class="gb-key-item"><span class="gb-to-grade">' +
          WORK_TRAY +
          '</span>To Grade</span>' +
          '<span class="gb-key-item">' +
          WORK_CAMERA +
          'Has photos</span>'
        : '') +
      (state._revisions ? '<span class="gb-key-item">' + REVISING_MARK + 'Returned for revision</span>' : '') +
      (state._questions ? '<span class="gb-key-item">' + QUESTION_DOT + 'Question waiting</span>' : '') +
      '</div>';
    return html;
  }

  /* \u2500\u2500 Draft and Returned (S1-F1) \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
     In a class whose student page is on (the build switch) and that returns
     grades When I Return Them, a grade is a draft until it is returned
     (shared/grade-state.js). The gradebook marks each draft with a dashed
     outline and says so in the key; the toolbar's "N to return" counts the
     drafts on screen and, pressed, leaves only the students and assessments
     that have one; each column's Return N Graded returns its drafts, and
     with a draft of pair or group work the partners' drafts, which its N
     and names include even when a search hides a partner.
     In any other class none of it is drawn: the page's HTML is what it was
     (tests/gradebook-draft-cells.test.js).

     Every count is GradeState.draftsIn, which asks GradeState.stateOf, as
     the grader dialog and GradeState.draftsWaiting (Class Settings' count)
     do: a Missing or Excused piece is never a draft, and the columns'
     counts over a whole class add up to draftsWaiting. Nothing here changes a
     number: every grade, average and roll-up in the gradebook is worked
     out from all work, drafts included (the plan, 1.3). */
  var DRAFT_KEY_TEXT = 'Draft: graded, not returned';
  // What a screen reader hears after a draft cell's score.
  var DRAFT_CELL_WORDS = ', Draft, not returned yet';

  /* The drafts among `students` in each of `assessments`:
     { byAid: { aid: [sid] }, bySid: { sid: true }, total, returns }, or
     null in a class that doesn't hold grades. `returns` is who each
     column's Return N Graded returns (GradeState.draftsReturned): the same
     students, and any partner of theirs a search has hidden. */
  function _countDrafts(
    /** @type {string} */ cid,
    /** @type {FvStudent[]} */ students,
    /** @type {FvAssessment[]} */ assessments,
  ) {
    var klass = getReturnSettings(cid);
    if (!klass.student_page || !GradeState.holds(klass)) return null;
    var ids = students.map(function (s) {
      return s.id;
    });
    var out = /** @type {GradebookDrafts} */ ({ byAid: {}, bySid: {}, total: 0, returns: {} });
    assessments.forEach(function (a) {
      var waiting = GraderWork.draftsIn(cid, a.id, ids);
      if (!waiting.length) return;
      out.byAid[a.id] = waiting;
      out.returns[a.id] = GraderWork.draftsReturned(cid, a.id, ids);
      waiting.forEach(function (sid) {
        out.bySid[sid] = true;
      });
      out.total += waiting.length;
    });
    return out;
  }

  // True when `sid`'s piece on `aid` was a draft at the last render.
  function _isDraft(/** @type {string} */ sid, /** @type {string} */ aid) {
    return !!(state._drafts && state._drafts.byAid[aid] && state._drafts.byAid[aid].indexOf(sid) >= 0);
  }

  /* ── Work to grade (S6-F4) ──────────────────────────────────
     In a class whose student page and Send Work are on: the toolbar's
     "N to grade", which pressed leaves only the students and columns with
     work waiting; "To Grade" in a cell whose work waits; a camera on a cell
     whose work came in as photos; and a hover line saying what came in
     ("Sent Oct 30 · 2 photos. Click to open in the grader."). The numbers
     are GraderWork.workCounts' (shared/grader.js): a pair or group counts
     once, as in the grader. With Send Work off none of it is drawn. */
  /* Every mark a cell can carry stays out of the cell's width, so a column
     is as wide as its tilted header whatever is in it: To Grade is a chip
     the size of Missing's M, with the Inbox's tray in it; the camera, the
     question dot and Revising sit in the cell's corners (gradebook.css,
     "A cell's corner marks"). */
  var WORK_TRAY =
    '<svg class="gb-tray" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13h5l1.5 2.5h5L16 13h5"/><path d="M6 5h12l3 8v6H3v-6z"/></svg>';
  var WORK_CAMERA =
    '<span class="gb-work-camera" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></span>';

  function _countWork(
    /** @type {string} */ cid,
    /** @type {FvStudent[]} */ students,
    /** @type {FvAssessment[]} */ assessments,
  ) {
    if (!window.GraderWork || !GraderWork.workOnInClass(cid)) return null;
    var ids = students.map(function (s) {
      return s.id;
    });
    var out = /** @type {GradebookWork} */ ({ total: 0, byAid: {}, bySid: {}, n: {} });
    assessments.forEach(function (a) {
      var c = GraderWork.workCounts(cid, a.id, ids);
      out.total += c.tograde;
      out.n[a.id] = c.tograde;
      if (c.ids.tograde.length) out.byAid[a.id] = c.ids.tograde;
      c.ids.tograde.forEach(function (/** @type {string} */ sid) {
        out.bySid[sid] = true;
      });
    });
    return out;
  }

  // What a cell's student has in on `a`, or null: { tograde, photos, words, title }.
  function _workCell(/** @type {string} */ cid, /** @type {FvAssessment} */ a, /** @type {string} */ sid) {
    if (!state._work || !GraderWork.workOn(cid, a)) return null;
    var sub = getStudentSubmission(cid, sid, a.id);
    var tograde = !!(state._work.byAid[a.id] && state._work.byAid[a.id].indexOf(sid) >= 0);
    if (!sub) return null;
    var n = (sub.files || []).length;
    var day = sub.sent_at || sub.created_at ? formatShortDate(String(sub.sent_at || sub.created_at).slice(0, 10)) : '';
    var what = sub.on_paper
      ? 'Handed in on paper'
      : (sub.sent_by === 'teacher' ? 'Added by you' : 'Sent') +
        (day ? ' ' + day : '') +
        ' · ' +
        WritingWork.words(sub, n + (n === 1 ? ' photo' : ' photos'), 0);
    return {
      tograde: tograde,
      photos: n > 0,
      words: (tograde ? ', sent, not graded' : '') + (n > 0 ? ', has photos' : ''),
      title: what + '. Click to open in the grader.',
    };
  }

  /* ── Questions From Students (S10-F4) ───────────────────────
     In a class whose student page and Reflect on Feedback are on: a yellow
     dot on the cell of a piece whose student asked a question not answered
     yet, its hover line ("Asked you a question Nov 4"), "Question waiting"
     in the key, and the toolbar's "N questions", which pressed leaves only
     the students and columns with one. Every count is getQuestionsWaiting
     (shared/data.js), the list the dashboard's Questions From Students and
     the Learner Profile read, so one answer in the grader clears all three.
     With the switch off none of it is drawn. */
  var QUESTION_DOT = '<span class="gb-question" aria-hidden="true"></span>';
  // Out for revision (S11): a grey arrow turning back, in the cell's corner.
  var REVISING_MARK =
    '<span class="gb-revising" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 3v5h5"/></svg></span>';

  function _countQuestions(
    /** @type {string} */ cid,
    /** @type {FvStudent[]} */ students,
    /** @type {FvAssessment[]} */ assessments,
  ) {
    if (typeof getReflectOnFeedback !== 'function' || !getReflectOnFeedback(cid)) return null;
    var shownS = /** @type {Record<string, boolean>} */ ({});
    students.forEach(function (s) {
      shownS[s.id] = true;
    });
    var shownA = /** @type {Record<string, boolean>} */ ({});
    assessments.forEach(function (a) {
      shownA[a.id] = true;
    });
    var out = /** @type {GradebookQuestions} */ ({ total: 0, byAid: {}, bySid: {}, cells: {} });
    getQuestionsWaiting(cid).forEach(function (/** @type {FvQuestionRow} */ r) {
      if (!shownS[r.enrollment_id] || !shownA[r.assessment_id]) return;
      out.total++;
      out.byAid[r.assessment_id] = true;
      out.bySid[r.enrollment_id] = true;
      out.cells[r.assessment_id + '|' + r.enrollment_id] = r;
    });
    return out;
  }

  // The question waiting on this cell, or null.
  function _questionCell(/** @type {string} */ aid, /** @type {string} */ sid) {
    return (state._questions && state._questions.cells[aid + '|' + sid]) || null;
  }

  // When the question waiting was asked: a follow-up's day, or the reflection's.
  function _askedOn(/** @type {FvQuestionRow} */ r) {
    var at = r.follow_up && !r.follow_up_answer ? r.sense_now_at || r.sent_at : r.sent_at;
    return at ? formatShortDate(String(at).slice(0, 10)) : '';
  }

  // The student ids of the rows on screen, top to bottom.
  function _rowIds() {
    return Array.prototype.map.call(document.querySelectorAll('#gb-data tr[data-sid]'), function (row) {
      return row.dataset.sid;
    });
  }

  /* Return N Graded: every draft in the column, among the rows on screen
     and the partners graded with them (GradeState.draftsReturned), is returned in one
     action through the one grader. True when any was. The grader is handed
     each of those students' whole pair or group, as the dialog's Return
     hands it, and returns the drafts among them. */
  function _returnDrafts(/** @type {string} */ aid) {
    var cid = state.activeCourse;
    var klass = getReturnSettings(cid);
    if (!klass.student_page || !GradeState.holds(klass)) return false;
    var waiting = GraderWork.draftsIn(cid, aid, _rowIds());
    if (!waiting.length) return false;
    Grader.returnGrades(cid, aid, GradeState.returnTogether(cid, aid, waiting));
    clearProfCache();
    render();
    return true;
  }

  /* A Competencies header's Return N Graded asks first (Colin, 2026-11-10):
     the button shows no names, so the app's confirm dialog says who gets
     their grade, the line the Scores column's menu shows above its own
     Return N Graded, which stays one click. Cancel returns nothing and
     gives the button the focus back. Return counts the drafts again from
     the rows on screen (_returnDrafts) and does nothing if none is left;
     the button goes with the drafts, so the assessment's title takes the
     focus. */
  function _askReturnDrafts(/** @type {HTMLElement} */ button) {
    var cid = state.activeCourse;
    var aid = /** @type {string} */ (button.dataset.aid);
    var waiting = state._drafts ? GraderWork.draftsReturned(cid, aid, _rowIds()) : [];
    var n = waiting.length;
    if (!n) return;
    // The dialog gives the focus back to what had it when it opened. Safari
    // does not focus a button it clicks, so the button takes it first.
    button.focus({ preventScroll: true });
    showConfirm(
      GradeState.returnQuestion(n),
      GradeState.draftsSentence(cid, waiting) + QuizPiece.leftOut(cid, aid, /** @type {string[]} */ (_rowIds())),
      GradeState.returnNGraded(n),
      'primary',
      function () {
        if (!state._mounted || state.activeCourse !== cid || !_returnDrafts(aid)) return;
        var title = Array.prototype.find.call(
          document.querySelectorAll('.gb-grid-assess-group .gb-assess-title'),
          function (t) {
            return (t.dataset.href || '').split('&open=')[1] === aid;
          },
        );
        if (title) title.focus({ preventScroll: true });
      },
    );
  }

  /* Return N Graded under a Competencies header, where the column has no
     menu: drawn only while the assessment has drafts on screen. The Scores
     view has it at the top of the column's menu (showHeaderContextMenu). */
  // html-safe: the id is ours; the names in the title go through esc
  function _returnDraftsButton(/** @type {string} */ cid, /** @type {FvAssessment} */ a) {
    var waiting = state._drafts && state._drafts.returns[a.id];
    if (!waiting) return '';
    return (
      '<button type="button" class="gb-return-drafts" data-action="returnDrafts" data-aid="' +
      a.id +
      '" title="' +
      esc(GradeState.draftsSentence(cid, waiting)) +
      '">' +
      esc(GradeState.returnNGraded(waiting.length)) +
      '</button>'
    );
  }

  /* What the page says when there is nothing to show, and the one step that
     changes it: no students, no assessments, filters that leave none, or
     a search that finds no one. */
  function _emptyState(
    /** @type {string} */ cid,
    /** @type {FvAssessment[]} */ everyAssessment,
    /** @type {FvAssessment[]} */ termAssessments,
    /** @type {FvAssessment[]} */ shownAssessments,
    /** @type {FvStudent[]} */ shownStudents,
  ) {
    var hasStudents = getStudents(cid).length > 0;
    var addStudents =
      '<a class="tb-action-btn tb-action-secondary" role="link" tabindex="0" data-href="/dashboard?course=' +
      cid +
      '&manage=students">Add Students</a>';
    var text, action;
    if (!hasStudents && !everyAssessment.length) {
      text = 'This class has no students or assessments yet.';
      action = addStudents;
    } else if (!hasStudents) {
      text = 'No students in this class yet.';
      action = addStudents;
    } else if (!everyAssessment.length) {
      text = 'No assessments in this class yet. Add one with + New Assessment.';
    } else if (!termAssessments.length) {
      text = 'No assessments in this class yet. Add one with + New Assessment.';
    } else if (!shownAssessments.length) {
      text = 'No assessments match these filters.';
      action = '<button class="tb-action-btn tb-action-secondary" data-action="clearAllFilters">Clear Filters</button>';
    } else if (!shownStudents.length && state.searchQuery) {
      text = 'No students match \u201c' + esc(state.searchText.trim()) + '\u201d.';
      action = '<button class="tb-action-btn tb-action-secondary" data-action="clearSearch">Clear Search</button>';
    } else if (!shownStudents.length) {
      text = 'None of these students are in this class.';
      action =
        '<button class="tb-action-btn tb-action-secondary" data-action="clearStudentFilter">Show All Students</button>';
    } else return '';
    return '<div class="gb-empty"><p class="gb-empty-text">' + text + '</p>' + (action || '') + '</div>';
  }

  /* The grid's row and column hover, scroll sync, header height and
     slanted header hit-test are teacher/gradebook-chrome.js. */
  function initGridHoverSync() {
    return GradebookChrome.initGridHoverSync();
  }
  function initGridScrollSync() {
    return GradebookChrome.initGridScrollSync();
  }
  function restoreGridScroll(/** @type {{ top: number, left: number }} */ pos) {
    return GradebookChrome.restoreGridScroll(pos);
  }
  function initHeaderResize() {
    return GradebookChrome.initHeaderResize();
  }
  function initColHoverTooltip() {
    return GradebookChrome.initColHoverTooltip();
  }
  function _slantedColAt(/** @type {number} */ clientX, /** @type {number} */ clientY) {
    return GradebookChrome._slantedColAt(clientX, clientY);
  }
  function _inSlantedHeads(/** @type {HTMLElement} */ target) {
    return GradebookChrome._inSlantedHeads(target);
  }

  /* ── Scroll shadow indicators ──────────────────────────── */
  function initScrollShadows() {
    if (_scrollShadowCleanup) {
      _scrollShadowCleanup();
      _scrollShadowCleanup = null;
    }
    var wrap = /** @type {HTMLElement} */ (document.querySelector('.gb-scroll-wrap')); // null is checked on the line below
    var scroller = /** @type {HTMLElement} */ (document.querySelector('.gb-scroll')); // null is checked on the line below
    if (!wrap || !scroller) return;
    function update() {
      var sl = scroller.scrollLeft;
      var maxSl = scroller.scrollWidth - scroller.clientWidth;
      wrap.classList.toggle('shadow-left', sl > 4);
      wrap.classList.toggle('shadow-right', sl < maxSl - 4);
    }
    scroller.addEventListener('scroll', update, { passive: true });
    _scrollShadowCleanup = function () {
      scroller.removeEventListener('scroll', update);
    };
    requestAnimationFrame(update);
  }

  /* What a screen reader hears on a Competencies cell, as the Scores view
     says it: "Mateo Alvarez, Density Worksheet, QAP1: 3, Proficient".
     `value` is the score's text ('' for none); a status replaces it, and
     Late follows it, then that the grade is a draft (`draft`). Escaped for
     an attribute. */
  function _compCellLabel(
    /** @type {FvStudent} */ s,
    /** @type {FvAssessment} */ assess,
    /** @type {GradebookCol} */ col,
    /** @type {string} */ status,
    /** @type {string} */ value,
    /** @type {string} */ hint,
    /** @type {boolean} */ draft,
  ) {
    var what = status === 'NS' ? 'Missing' : status === 'EXC' ? 'Excused' : value ? value : 'No score';
    if (status === 'LATE' && value) what += ', Late';
    if (draft) what += DRAFT_CELL_WORDS;
    var code = col.isPointsCol ? '' : col.tagCode ? ', ' + col.tagCode : '';
    return esc(
      fullName(s) + ', ' + ((assess && assess.title) || 'Assessment') + code + ': ' + what + (hint ? '. ' + hint : ''),
    );
  }

  /* The class's overall at the foot of the Overall column, in the Class
     Average row (a CSL reviewer, Nov 5: "Is it possible to get an overall
     class average?"). The mean of every student's Overall, worked out and
     written by calc.js (classGradeSummary), as the dashboard's top bar shows
     it; over the whole class, whoever a search leaves on screen. */
  function _classOverallHtml(/** @type {string} */ cid, /** @type {string} */ cls) {
    var ids = (state._averageStudents || getStudents(cid)).map(function (/** @type {FvStudent} */ s) {
      return s.id;
    });
    var sum = ids.length ? classGradeSummary(cid, ids) : null;
    if (!sum || !sum.text) return '';
    return (
      '<span class="' +
      cls +
      ' gb-class-overall" style="color:' +
      (PROF_COLORS[/** @type {ProfLevel} */ (sum.level)] || PROF_COLORS[0]) +
      '" title="The average of every student’s Overall">' +
      esc(sum.text) +
      '</span>'
    );
  }

  /* A student's name in the grid's left column: a link to their page. */
  /* Whether a student's grade shows a reporting basis (IE, or No Letter
     Grade for goals) for the term in view. That row keeps the name whole and
     shortens the grade with an ellipsis instead, the full text on hover. */
  function _basisRow(/** @type {string} */ cid, /** @type {string} */ sid) {
    return reportingBasis(cid, sid, viewedReportTerm(cid)) !== 'grade';
  }

  function _rowheadNameOpen(/** @type {string} */ cid, /** @type {FvStudent} */ s) {
    return (
      '<a class="gb-grid-rowhead-name" role="link" tabindex="0" data-sid="' +
      esc(s.id) +
      '" data-href="/student?id=' +
      encodeURIComponent(s.id) +
      '&course=' +
      encodeURIComponent(cid) +
      '">'
    );
  }

  /* The short code teachers know a competency by ("QAP1"). Tags loaded from
     the server have a long random id, so the id is used only when it is a
     readable code itself, as in Demo Mode. */
  function _tagShortCode(/** @type {FvTag | null | undefined} */ tag) {
    if (!tag) return '';
    return tag.code || (!_isUuid(tag.id) && tag.id) || tag.shortName || tag.label || '';
  }

  /* ══════════════════════════════════════════════════════════
     DETAILED VIEW
     ══════════════════════════════════════════════════════════ */
  /* The columns a rubric assessment gets in Criteria mode: one per
     criterion, showing the score under the criterion's first key (its first
     competency, or its own id when it has none). `tagIds` are the keys left
     after the section filter; a criterion none of whose keys survive is
     left out. Empty when the assessment has no rubric. */
  function _criterionColumns(/** @type {string} */ cid, /** @type {FvAssessment} */ a, /** @type {string[]} */ tagIds) {
    return rubricCriterionColumns(a, cid)
      .filter(function (c) {
        return c.keys.some(function (/** @type {string} */ key) {
          return tagIds.indexOf(key) >= 0;
        });
      })
      .map(function (c) {
        // Its own competencies, then the whole rubric's, which every
        // criterion feeds.
        var tags = (c.criterion.tagIds || []).slice();
        rubricWholeTagIds(cid, a).forEach(function (/** @type {string} */ t) {
          if (tags.indexOf(t) < 0) tags.push(t);
        });
        var codes = tags
          .map(function (/** @type {string} */ tid) {
            var tag = getTagById(cid, tid);
            return tag ? _tagShortCode(tag) || tag.label : '';
          })
          .filter(Boolean);
        var sec = tags.length ? getSectionForTag(cid, tags[0]) : null;
        var name = c.criterion.name || 'Criterion';
        return {
          assessmentId: a.id,
          tagId: c.keys[0],
          tagIds: c.keys,
          isCriterionCol: true,
          tagCode: name,
          sectionColor: cssColor(sec ? sec.color : 'var(--text-3)'),
          tagText: codes.length
            ? name + ' \u00b7 ' + codes.join(', ')
            : name + ': counts toward the overall grade only',
        };
      });
  }

  /* The competencies a criterion key stands for: a criterion's competencies
     and the whole rubric's, or the key itself for a competency or a
     criterion with neither. */
  function _keyCompetencyIds(/** @type {string} */ cid, /** @type {FvAssessment} */ a, /** @type {string} */ key) {
    var rubric =
      a && (a.rubricId || a.rubric_id) && !isPointsScored(a) ? getRubricById(cid, a.rubricId || a.rubric_id) : null;
    var crit =
      rubric &&
      (rubric.criteria || []).find(function (/** @type {FvCriterion} */ c) {
        return c && c.id === key;
      });
    if (!crit) return [key];
    var ids = (crit.tagIds || []).slice();
    (rubric.tagIds || []).forEach(function (/** @type {string} */ t) {
      if (ids.indexOf(t) < 0) ids.push(t);
    });
    return ids.length ? ids : [key];
  }

  /* Rubric work in the Competencies columns: a column per competency the
     criteria feed (a criterion with none keeps its own column), read from
     the criteria. Rubrics by Criterion keeps a column per criterion. */
  function _competencyColumnKeys(
    /** @type {string} */ cid,
    /** @type {FvAssessment} */ a,
    /** @type {string[]} */ keys,
  ) {
    var out = /** @type {string[]} */ ([]);
    keys.forEach(function (key) {
      _keyCompetencyIds(cid, a, key).forEach(function (/** @type {string} */ t) {
        if (out.indexOf(t) < 0) out.push(t);
      });
    });
    return out;
  }

  // html-safe: titles, names, codes and tips are escaped; colours go through cssColor; ids, levels and grades are ours or calc.js's.
  function renderDetailedTable(
    /** @type {string} */ cid,
    /** @type {FvStudent[]} */ students,
    /** @type {FvAssessment[]} */ assessments,
    /** @type {CalcSection[]} */ sections,
    /** @type {boolean} */ isLetter,
    /** @type {Record<string, FvScoreEntry[]>} */ scores,
  ) {
    var cols = /** @type {GradebookCol[]} */ ([]);
    var groups = /** @type {GradebookColGroup[]} */ ([]);
    var groupIdx = 0;
    var byCriterion = rubricColumnsMode(cid) === 'criteria';
    assessments.forEach(function (a) {
      // Competencies, rubric criteria with none, or one overall column.
      var tagIds = scoreTagIds(a, cid);
      if (!byCriterion) tagIds = _competencyColumnKeys(cid, a, tagIds);
      if (state.filterSections.length > 0) {
        tagIds = tagIds.filter(function (/** @type {string} */ tid) {
          return _keyCompetencyIds(cid, a, tid).some(function (/** @type {string} */ t) {
            var sec = getSectionForTag(cid, t);
            return sec && state.filterSections.includes(sec.id);
          });
        });
      }
      if (tagIds.length === 0) return;
      var start = cols.length;
      var criterionCols = byCriterion && !isPointsScored(a) ? _criterionColumns(cid, a, tagIds) : [];
      if (criterionCols.length > 0) {
        criterionCols.forEach(function (col) {
          cols.push(col);
        });
      } else if (isPointsScored(a)) {
        var sec = getSectionForTag(cid, tagIds[0]);
        // The header names the competencies the work feeds, as proficiency
        // columns do, or says it feeds none (its total is in the title
        // above), so work that counts toward no proficiency stands out.
        var fedCodes = /** @type {string[]} */ ([]);
        tagIds.forEach(function (/** @type {string} */ tid) {
          var code = getSectionForTag(cid, tid) ? _tagShortCode(getTagById(cid, tid)) : '';
          if (code && fedCodes.indexOf(code) < 0) fedCodes.push(code);
        });
        cols.push({
          assessmentId: a.id,
          tagId: '__pts__',
          isPointsCol: true,
          isNameCol: !fedCodes.length,
          tagCode: fedCodes.length ? fedCodes.join(' ') : 'No Competency',
          sectionColor: cssColor(sec ? sec.color : 'var(--text-3)'),
          tagText: fedCodes.length
            ? a.title + ' counts toward ' + fedCodes.join(', ')
            : a.title + ' counts toward no competency',
        });
      } else {
        tagIds.forEach(function (/** @type {string} */ tagId) {
          var key = scoreKeyInfo(cid, a, tagId);
          var sec = getSectionForTag(cid, tagId);
          // A competency column of rubric work reads the criteria that feed
          // it, looked up once here for every row.
          var rubricCriteria = byCriterion ? [] : rubricCriteriaForTag(cid, a, tagId);
          cols.push({
            assessmentId: a.id,
            tagId: tagId,
            rubricCriteria: rubricCriteria.length ? rubricCriteria : null,
            // A competency's short code, never its server id; a criterion's
            // name; '?' for one no longer in the learning map.
            tagCode: key && key.tag ? _tagShortCode(key.tag) || key.label : key ? key.label : '?',
            sectionColor: cssColor(sec ? sec.color : 'var(--text-3)'),
            tagText: key ? key.text || key.label : 'No longer in the learning map',
            groupName: sec ? sec.name || sec.shortName || '' : '',
            // A rubric criterion that feeds no competency keeps its own
            // column, headed by its name: written as named, not as a code.
            isNameCol: !!(key && !key.tag),
          });
        });
      }
      var colCount = cols.length - start;
      // The header is at least 120px; the columns under it share that
      // width, so every header sits exactly over its own columns.
      var unitW = Math.max(criterionCols.length > 0 ? 96 : 54, Math.ceil(120 / colCount));
      var groupW = colCount * unitW;
      var colW = colCount === 1 ? groupW : unitW;
      // Set colWidth on each column in this group
      for (var ci = start; ci < cols.length; ci++) cols[ci].colWidth = colW;
      groups.push({ assessment: a, startIdx: start, count: colCount, groupIdx: groupIdx++, groupW: groupW });
    });
    var colGroupMap = cols.map(function (_, i) {
      return groups.find(function (g) {
        return i >= g.startIdx && i < g.startIdx + g.count;
      });
    });
    var sortedStudents = GradebookChrome.sortRows(cid, students, state.sortCol);

    // 4-quadrant grid layout
    var html =
      '<div' +
      _headStyle('--gb-head-h', /** @type {any} */ (GradebookChrome.headerHeight([]))) +
      ' class="gb-grid gb-grid-comp">';

    // Q1: Corner (Student + Overall labels)
    html +=
      '<div class="gb-grid-corner gb-grid-corner-comp">' +
      _cornerTools(true) +
      '<div class="gb-grid-corner-row1">' +
      _cornerSortButtons() +
      '</div>' +
      '</div>';

    // Q2: Column headers — assessment names (row 1) + tag codes (row 2)
    html += '<div class="gb-grid-colheads" id="gb-colheads"><div class="gb-grid-colheads-inner gb-grid-colheads-comp">';
    // Row 1: assessment group headers
    html += '<div class="gb-grid-colheads-row1">';
    groups.forEach(function (g) {
      var a = g.assessment;
      var categoryName = _getAssessmentCategoryName(cid, a);
      var categoryClass = _getAssessmentCategoryClass(a);
      var typeClass = _getAssessmentAccentClass(a, 'gb-type');
      var tagSecs = (a.tagIds || [])
        .map(function (/** @type {string} */ tid) {
          return getSectionForTag(cid, tid);
        })
        .filter(Boolean);
      var stripeColor = cssColor(tagSecs.length > 0 ? tagSecs[0].color : 'var(--border)');
      var badges = '';
      if (isCompletionScored(a)) badges += '<span class="gb-assess-badge">\u2713/\u2717</span>';
      else if (a.scoreMode === 'points')
        badges += '<span class="gb-assess-badge">/ ' + (pieceTotal(a) || 100) + '</span>';
      if (getAssessmentWeight(a) !== 1)
        badges += '<span class="gb-assess-badge">' + esc(formatFactor(getAssessmentWeight(a))) + '</span>';
      var _catId = _getAssessmentCategoryId(a);
      var _catIdx = _catId
        ? (getCategories(cid) || []).findIndex(function (/** @type {FvCategory} */ c) {
            return c.id === _catId;
          })
        : -1;
      var catTint =
        typeof categoryTintByIndex === 'function' ? categoryTintByIndex(_catIdx, categoryName) : { bg: '', fg: '' };
      html +=
        '<div class="gb-grid-assess-group' +
        typeClass +
        '" style="width:' +
        g.groupW +
        'px">' +
        '<a class="gb-assess-title" role="link" tabindex="0" data-href="/assignments?course=' +
        cid +
        '&open=' +
        a.id +
        '">' +
        esc(a.title) +
        '</a>' +
        '<div class="gb-assess-meta">' +
        (assessmentNeedsCategory(cid, a)
          ? '<span class="gb-assess-type-pill gb-needs-category" title="' +
            esc(NEEDS_CATEGORY_TIP) +
            '">' +
            esc(NEEDS_CATEGORY_LABEL) +
            '</span>'
          : showsCategoryBadge(cid, a)
            ? '<span class="gb-assess-type-pill ' +
              categoryClass +
              '" style="background:' +
              catTint.bg +
              ';color:' +
              catTint.fg +
              '" title="' +
              esc(categoryName) +
              '">' +
              esc(categoryName) +
              '</span>'
            : '') +
        '<span class="gb-assess-date">' +
        formatShortDate(a.date) +
        '</span>' +
        badges +
        '</div>' +
        _returnDraftsButton(cid, a) +
        '<div class="gb-assess-stripe" style="background:' +
        stripeColor +
        '"></div>' +
        '</div>';
    });
    html += '</div>';
    // Row 2: tag code headers
    // A group for screen readers, saying how to move along it (_handleHeaderKeys).
    html +=
      '<div class="gb-grid-colheads-row2" role="group" aria-label="Competency columns. Use the left and right arrow keys to move between them.">';
    cols.forEach(function (col, i) {
      var g = colGroupMap[i];
      var altClass = g && g.groupIdx % 2 === 1 ? ' gb-group-alt' : '';
      var tagW = col.colWidth || 54;
      // The competencies behind the column, for the I Can statements its tip lists.
      var tipTags = col.isPointsCol ? [] : col.tagIds || (col.tagId ? [col.tagId] : []);
      html +=
        '<div class="gb-grid-tag-header' +
        altClass +
        (col.isCriterionCol || col.isNameCol ? ' gb-grid-tag-header-crit' : '') +
        // A code longer than five characters drops its spacing so it still fits.
        (!col.isCriterionCol && !col.isNameCol && String(col.tagCode || '').length > 5 ? ' gb-code-long' : '') +
        '" style="flex:0 0 ' +
        tagW +
        'px;width:' +
        tagW +
        'px;border-bottom-color:' +
        col.sectionColor +
        ';color:' +
        col.sectionColor +
        '" data-tip-code="' +
        esc(col.isCriterionCol || col.isNameCol ? '' : col.tagCode) +
        '" data-tip-text="' +
        esc(col.tagText || col.tagCode) +
        '" data-tip-group="' +
        esc(col.groupName || '') +
        '" data-tip-tags="' +
        esc(tipTags.join(',')) +
        // Focusable and tappable (Oct 21 decision: tap a code): Tab or a tap shows the tip.
        // One Tab stop for the whole row of headers (the first); the arrow
        // keys move between them (_handleHeaderKeys).
        '" tabindex="' +
        (i === (state._headerStop < cols.length ? state._headerStop : 0) ? '0' : '-1') +
        '" aria-label="' +
        esc(col.tagText || col.tagCode) +
        '">' +
        esc(col.tagCode) +
        '</div>';
    });
    html += '</div>';
    html += '</div>' + HEAD_HANDLE + '</div>';
    state._parts.head = html;
    state._parts.students = sortedStudents;
    var t = (state._parts.t = {
      cols: cols,
      map: colGroupMap,
      assessments: assessments,
      sections: sections,
      scores: scores,
    });

    // Q3: Row headers — student name + overall
    html += '<div class="gb-grid-rowheads" id="gb-rowheads">';
    sortedStudents.forEach(function (/** @type {FvStudent} */ s, /** @type {number} */ si) {
      html += _part('rowheads', _detailRowhead(cid, s, si, sections), s.id);
    });
    // Stats row header, with the class's own Overall at the foot of that column
    html += _part('statsHead', _statsHead(cid, 'detailed'));
    html += '</div>';

    // Q4: Data cells — score grid
    html +=
      '<div class="gb-grid-data" id="gb-data"><table class="gb-table" role="grid" aria-label="Scores by competency"><tbody>';
    sortedStudents.forEach(function (/** @type {FvStudent} */ s) {
      html += _part('rows', _detailRow(cid, s, t));
    });

    // Stats row (grid version — no name/overall cells, those are in Q3)
    var stats = '<tr class="gb-stats-row">';
    cols.forEach(function (col, i) {
      stats += _detailAvgCell(cid, col, i, t, state._averageStudents || sortedStudents);
    });
    html += _part('stats', stats + '</tr>');
    html += '</tbody></table></div></div>';
    return html;
  }

  /* Keep one part of the draw (_build) and hand it back for the HTML. */
  /**
   * @param {string} kind
   * @param {string} html
   * @param {string} [sid]
   */
  function _part(kind, html, sid) {
    if (Array.isArray(state._parts[kind])) state._parts[kind].push(html);
    else state._parts[kind] = html;
    if (sid) state._parts.sids.push(sid);
    return html;
  }

  /* The Class Average row's name cell, with the class's own Overall. */
  function _statsHead(/** @type {string} */ cid, /** @type {string} */ view) {
    return view === 'scores'
      ? '<div class="gb-grid-rowhead gb-grid-rowhead-stats gb-scores-stats-head">Class Average' +
          _classOverallHtml(cid, 'gb-grid-rowhead-grade') +
          '</div>'
      : '<div class="gb-grid-rowhead gb-grid-rowhead-comp gb-grid-rowhead-stats">Class Average' +
          _classOverallHtml(cid, 'gb-grid-rowhead-overall') +
          '</div>';
  }

  // A student's name and Overall in the Competencies view.
  function _detailRowhead(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ s,
    /** @type {number} */ si,
    /** @type {CalcSection[]} */ sections,
  ) {
    var altClass = si % 2 === 1 ? ' gb-scores-alt' : '';
    var overall = getOverallProficiency(cid, s.id);
    // The term in view's reporting basis (IE, or No Letter Grade for goals).
    var grade = studentGradeSummary(cid, s.id, viewedReportTerm(cid));
    var color = PROF_COLORS[/** @type {ProfLevel} */ (grade.level)] || PROF_COLORS[0];
    var label = levelWord(cid, overall);
    var basisRow = _basisRow(cid, s.id);
    return (
      '<div class="gb-grid-rowhead gb-grid-rowhead-comp' +
      altClass +
      (basisRow ? ' gb-row-basis' : '') +
      '">' +
      _rowheadNameOpen(cid, s) +
      esc(displayName(s)) +
      '</a>' +
      '<span class="gb-grid-rowhead-overall" style="color:' +
      color +
      '"' +
      (basisRow ? ' title="' + esc(grade.text) + '"' : '') +
      '>' +
      (basisRow ? '<span class="gb-grade-text">' + esc(grade.text) + '</span>' : grade.text || '\u2014') +
      (label ? '<small>' + label + '</small>' : '') +
      '</span>' +
      '</div>'
    );
  }

  /* A student's row of the Competencies grid; `t` is the draw's columns
     (renderDetailedTable). */
  // html-safe: titles, names, codes and tips are escaped; colours go through cssColor; ids, levels and grades are ours or calc.js's.
  function _detailRow(/** @type {string} */ cid, /** @type {FvStudent} */ s, /** @type {GradebookDetailT} */ t) {
    var html = '<tr data-sid="' + s.id + '">';
    t.cols.forEach(function (col, i) {
      html += _detailCell(cid, s, col, i, t);
    });
    return html + '</tr>';
  }

  // One cell of that row: column `i` of `t`.
  function _detailCell(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ s,
    /** @type {GradebookCol} */ col,
    /** @type {number} */ i,
    /** @type {GradebookDetailT} */ t,
  ) {
    var colGroupMap = t.map;
    var assessments = t.assessments;
    var scores = t.scores;
    var html = '';
    var g = colGroupMap[i];
    var startClass = g && g.groupIdx > 0 && g.startIdx === i ? ' gb-group-start' : '';
    var altClass = g && g.groupIdx % 2 === 1 ? ' gb-group-alt' : '';
    var cellW = col.colWidth || 54;
    var cellStyle = cellW !== 54 ? ' style="min-width:' + cellW + 'px;width:' + cellW + 'px"' : '';
    var assess = /** @type {FvAssessment} */ (
      assessments.find(function (a) {
        return a.id === col.assessmentId;
      })
    );
    // Not submitted and Excused replace the score.
    var cellStatus = getAssignmentStatus(cid, s.id, col.assessmentId);
    var statusMark = scoreStatusMarker(cellStatus, cid, assess);
    var lateMark = cellStatus === 'LATE' ? lateMarkHtml() : '';
    // A draft is the whole piece: each of its cells is dashed (S1-F1).
    var draft = _isDraft(s.id, col.assessmentId);
    var draftClass = draft ? ' gb-draft' : '';
    if (col.isPointsCol && isCompletionScored(assess)) {
      var mark = getCompletionMark(cid, s.id, col.assessmentId);
      html +=
        '<td class="gb-score gb-score-pts' +
        startClass +
        altClass +
        draftClass +
        '"' +
        cellStyle +
        ' tabindex="-1" role="gridcell" aria-label="' +
        _compCellLabel(
          s,
          assess,
          col,
          cellStatus,
          mark ? (mark === 'complete' ? 'Complete' : 'Incomplete') : '',
          '',
          draft,
        ) +
        '" data-aid="' +
        col.assessmentId +
        '" data-pts="1" data-cmp="1" data-sid="' +
        s.id +
        '" data-action="editScoreCell" data-kb="1" title="' +
        (mark ? (mark === 'complete' ? 'Complete' : 'Incomplete') : '') +
        '">' +
        (statusMark || completionCellHtml(mark) + (mark ? lateMark : '')) +
        '</td>';
    } else if (col.isPointsCol) {
      var max = pointsPossibleFor(cid, s.id, assess) || 100;
      var score = getPointsScore(cid, s.id, col.assessmentId);
      var pct = score != null ? oneDecimal((score / max) * 100).toFixed(1) : '0.0';
      var title = score != null ? formatPoints(score) + '/' + max + ' (' + pct + '%)' : '';
      var cellContent =
        score != null
          ? '<div class="gb-pts-display"><span class="gb-pts-score">' +
            formatPoints(score) +
            '<span class="gb-pts-max">/' +
            max +
            '</span>' +
            lateMark +
            '</span><span class="gb-pts-pct">' +
            pct +
            '%</span></div>'
          : '<span class="gb-pts-empty">\u2014</span>';
      html +=
        '<td class="gb-score gb-score-pts' +
        startClass +
        altClass +
        draftClass +
        '"' +
        cellStyle +
        ' tabindex="-1" role="gridcell" aria-label="' +
        _compCellLabel(
          s,
          assess,
          col,
          cellStatus,
          score != null ? formatPoints(score) + ' out of ' + max : '',
          '',
          draft,
        ) +
        '" data-aid="' +
        col.assessmentId +
        '" data-pts="1" data-sid="' +
        s.id +
        '" data-max="' +
        max +
        '" data-action="editScoreCell" data-kb="1" title="' +
        title +
        '">' +
        (statusMark || cellContent) +
        '</td>';
    } else {
      var studentScores = scores[s.id] || [];
      // A competency column of rubric work reads the criteria that feed
      // it, and is scored on the rubric, not here. Criteria that
      // disagree show the lowest, marked.
      var rubricCol = !!(col.rubricCriteria && assess);
      var entry = /** @type {FvScoreEntry} */ (
        rubricCol
          ? competencyLevelFromCriteria(cid, s.id, assess, col.tagId, /** @type {CalcRubric[]} */ (col.rubricCriteria))
          : studentScores.find(function (e) {
              return e.assessmentId === col.assessmentId && e.tagId === col.tagId;
            })
      );
      var levelScore = /** @type {number} */ (entry ? entry.score : 0);
      var mixed = !!(entry && entry.mixed);
      var assigned = rubricCol || (assess && scoreTagIds(assess, cid).includes(col.tagId));
      var content = statusMark
        ? statusMark
        : levelScore > 0
          ? formatScoreLevel(levelScore, entry.mod) + lateMark
          : assigned
            ? '<span class="gb-unscored">\u2014</span>'
            : '\u2014';
      var rubricTitle =
        entry && entry.whole
          ? 'Scored by the whole rubric: its criteria come to ' +
            formatPointsPercent(entry.average, 4) +
            '. Click to grade it on the rubric.'
          : mixed
            ? 'The criteria on this competency disagree, so the lowest is shown. Click to grade it on the rubric.'
            : 'Click to grade it on the rubric.';
      html +=
        '<td class="gb-score' +
        startClass +
        altClass +
        draftClass +
        '"' +
        cellStyle +
        ' tabindex="-1" role="gridcell" aria-label="' +
        _compCellLabel(
          s,
          assess,
          col,
          cellStatus,
          levelScore > 0 ? formatScoreLevel(levelScore, entry.mod) + ', ' + scoreLevelText(levelScore, entry.mod) : '',
          rubricCol ? 'Scored on the rubric. Press Return to open it.' : '',
          draft,
        ) +
        '" data-aid="' +
        col.assessmentId +
        '" data-tid="' +
        col.tagId +
        (col.tagIds && col.tagIds.length > 1 ? '" data-tids="' + esc(col.tagIds.join(',')) : '') +
        '" data-sid="' +
        s.id +
        '"' +
        (rubricCol
          ? ' data-action="editScoreCell" title="' + rubricTitle + '"'
          : ' data-action="editScoreCell" data-kb="1"') +
        '><span class="gb-score-val s' +
        levelScore +
        (mixed ? ' gb-mixed' : '') +
        '">' +
        content +
        '</span></td>';
    }
    return html;
  }

  /* One Class Average cell of the Competencies grid: column `i` of `t`. */
  function _detailAvgCell(
    /** @type {string} */ cid,
    /** @type {GradebookCol} */ col,
    /** @type {number} */ i,
    /** @type {GradebookDetailT} */ t,
    /** @type {FvStudent[]} */ students,
  ) {
    var g = t.map[i];
    var startClass = g && g.groupIdx > 0 && g.startIdx === i ? ' gb-group-start' : '';
    var altClass = g && g.groupIdx % 2 === 1 ? ' gb-group-alt' : '';
    var cellW = col.colWidth || 54;
    var wStyle = cellW !== 54 ? 'min-width:' + cellW + 'px;width:' + cellW + 'px;' : '';
    if (col.isPointsCol) {
      return _pointsAverageCell(cid, students, col, startClass + altClass, wStyle);
    }
    // calc.js's one column rule; a criterion column (Rubrics by Criterion)
    // averages every competency the criterion feeds.
    var colAssess = /** @type {FvAssessment} */ (
      t.assessments.find(function (a) {
        return a.id === col.assessmentId;
      })
    );
    var stats = classColumnAverage(cid, students, {
      assessment: colAssess,
      tagIds: col.tagIds || [col.tagId],
    });
    if (!stats)
      return (
        '<td class="gb-score gb-avg-cell' +
        startClass +
        altClass +
        '" style="' +
        wStyle +
        '"' +
        _avgCellAttrs(cid, colAssess) +
        '><span class="gb-score-val s0" style="background:transparent">\u2014</span></td>'
      );
    return (
      '<td class="gb-score gb-avg-cell' +
      startClass +
      altClass +
      '" style="' +
      wStyle +
      '"' +
      _avgCellAttrs(cid, colAssess) +
      '><span class="gb-avg-val" style="color:' +
      PROF_COLORS[/** @type {ProfLevel} */ (roundLevel(stats.avg))] +
      ';font-weight:700">' +
      formatColumnAverageLevel(cid, stats.avg) +
      '</span></td>'
    );
  }

  /* A slanted title's second line: the date, what points work is out of
     (Complete/Incomplete has no total), Pair or Group, Needs a Category.
     `text` is what it reads, for the header's height. */
  function _titleMeta(/** @type {string} */ cid, /** @type {FvAssessment} */ a) {
    var m = /** @type {GradebookTitleMeta} */ ({
      date: formatShortDate(a.date),
      collab: _collabMetaText(a),
      needs: assessmentNeedsCategory(cid, a),
    });
    const out = isPointsScored(a) && !isCompletionScored(a) ? 'Out of ' + (pieceTotal(a) || 100) : '';
    m.maxPts = out && (m.date ? ' \u00b7 ' : '') + out;
    m.sep = m.date || m.maxPts ? ' \u00b7 ' : '';
    m.text = m.date + m.maxPts + (m.collab ? m.sep + m.collab : '') + (m.needs ? m.sep + NEEDS_CATEGORY_LABEL : '');
    return m;
  }

  /* The header's height on the grid (--gb-head-h) or a title (height), written
     with the HTML; '' when it is set once the draw is on the page
     (GradebookChrome.headerHeight). The drag handle under the headers. */
  function _headStyle(/** @type {string} */ prop, /** @type {number} */ px) {
    return px ? ' style="' + prop + ':' + px + 'px"' : '';
  }
  var HEAD_HANDLE = '<div class="gb-header-resize-handle"></div>';

  /* ══════════════════════════════════════════════════════════
     SCORES VIEW — Apple Numbers-inspired spreadsheet
     ══════════════════════════════════════════════════════════ */
  // html-safe: titles, names and designations are escaped; colours go through cssColor; cell text comes from calc.js.
  function renderScoresTable(
    /** @type {string} */ cid,
    /** @type {FvStudent[]} */ students,
    /** @type {FvAssessment[]} */ assessments,
    /** @type {CalcSection[]} */ sections,
    /** @type {boolean} */ isLetter,
    /** @type {Record<string, FvScoreEntry[]>} */ scores,
  ) {
    var sortedStudents = GradebookChrome.sortRows(cid, students, state.sortCol);
    var cw = getCategoryWeights(cid);
    var rowH = '';

    // In the order the Newest First switch gives (render).
    var sortedAssess = assessments.slice();

    var html = '';
    var rowPx = 40;

    // The titles' second lines, and the header's height for them, before anything is written.
    var metas = sortedAssess.map(function (a) {
      return _titleMeta(cid, a);
    });
    var headH = GradebookChrome.headerHeight(
      /** @type {any} */ (
        sortedAssess.map(function (a, i) {
          return { name: a.title, meta: metas[i].text };
        })
      ),
    );

    // 4-quadrant grid: corner | col-headers / row-headers | data
    html += '<div' + _headStyle('--gb-head-h', /** @type {any} */ (headH)) + ' class="gb-grid">';

    // Q1: Corner (top-left, fixed)
    html +=
      '<div class="gb-grid-corner gb-grid-corner-comp">' +
      _cornerTools(false) +
      '<div class="gb-grid-corner-row1">' +
      _cornerSortButtons() +
      '</div></div>';

    // Q2: Column headers (top-right, scrolls horizontally)
    html += '<div class="gb-grid-colheads" id="gb-colheads"><div class="gb-grid-colheads-inner">';
    // The titles are one Tab stop: ← → move along them, and Return, Space
    // or Shift+F10 opens the column's menu (_colheadKeys).
    var headStop = sortedAssess.some(function (a) {
      return a.id === state._colheadStopAid;
    })
      ? state._colheadStopAid
      : sortedAssess[0] && sortedAssess[0].id;
    sortedAssess.forEach(function (a, ai) {
      var m = metas[ai];
      var categoryId = _getAssessmentCategoryId(a);
      var categoryName = _getCategoryName(cid, categoryId);
      var typeClass = _getAssessmentAccentClass(a, 'gb-scores');
      var isScoreOnly = isPointsScored(a);
      var tagSecs = (a.tagIds || [])
        .map(function (tid) {
          return getSectionForTag(cid, tid);
        })
        .filter(Boolean);
      var stripeColor = cssColor(tagSecs.length > 0 ? tagSecs[0].color : 'var(--border)');
      var fillColor = isScoreOnly ? 'var(--surface)' : stripeColor;
      var stripeBottom = isScoreOnly ? 'var(--border)' : stripeColor;
      html +=
        '<div' +
        _headStyle('height', /** @type {any} */ (headH)) +
        ' class="gb-grid-colhead' +
        typeClass +
        (isScoreOnly ? ' gb-colhead-score-only' : '') +
        '" data-aid="' +
        a.id +
        '" data-action-dblclick="startScoreMode">' +
        '<div class="gb-grid-colhead-text">' +
        '<div class="gb-grid-colhead-fill" style="background:' +
        fillColor +
        '"></div>' +
        '<div class="gb-grid-colhead-label" role="button" aria-haspopup="menu" tabindex="' +
        (a.id === headStop ? '0' : '-1') +
        '" aria-label="' +
        esc(a.title) +
        ', column menu" title="' +
        esc(a.title) +
        '">' +
        '<span class="gb-colhead-name-row"><span class="gb-scores-assess-name">' +
        esc(a.title) +
        '</span><span class="gb-colhead-menu-mark" aria-hidden="true">\u25BE</span></span>' +
        '<span class="gb-scores-assess-meta">' +
        m.date +
        m.maxPts +
        (m.collab ? m.sep + m.collab : '') +
        (m.needs
          ? m.sep +
            '<span class="gb-needs-category" title="' +
            esc(NEEDS_CATEGORY_TIP) +
            '">' +
            esc(NEEDS_CATEGORY_LABEL) +
            '</span>'
          : '') +
        '</span>' +
        '</div>' +
        '</div>' +
        '<div class="gb-grid-colhead-stripe" style="background:' +
        stripeBottom +
        '"></div>' +
        '</div>';
    });
    html += '</div>' + HEAD_HANDLE + '</div>';
    state._parts.head = html;
    state._parts.students = sortedStudents;
    var t = (state._parts.t = { assessments: sortedAssess, sections: sections });

    // Q3: Row headers (bottom-left, scrolls vertically)
    html += '<div class="gb-grid-rowheads" id="gb-rowheads">';
    sortedStudents.forEach(function (/** @type {FvStudent} */ s, /** @type {number} */ si) {
      html += _part('rowheads', _scoresRowhead(cid, s, si, sections), s.id);
    });
    html += _part('statsHead', _statsHead(cid, 'scores'));
    html += '</div>';

    // Q4: Data cells (bottom-right, scrolls both ways — drives the others)
    html +=
      '<div class="gb-grid-data" id="gb-data"><table class="gb-scores-table ' +
      rowH +
      '" role="grid" aria-label="Scores"><tbody>';
    sortedStudents.forEach(function (/** @type {FvStudent} */ s, /** @type {number} */ si) {
      html += _part('rows', _scoresRow(cid, s, si, t));
    });
    // Class Average under each column: calc.js's one column rule, written
    // as the printed sheet and the CSV write it.
    var stats = '<tr class="gb-stats-row gb-scores-stats">';
    sortedAssess.forEach(function (a) {
      stats += _scoresAvgCell(cid, a, state._averageStudents || sortedStudents);
    });
    html += _part('stats', stats + '</tr>');
    html += '</tbody></table></div></div>'; // close table + data + grid
    return html;
  }

  // A student's name and Overall in the Scores view.
  function _scoresRowhead(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ s,
    /** @type {number} */ si,
    /** @type {CalcSection[]} */ sections,
  ) {
    var altClass = si % 2 === 1 ? ' gb-scores-alt' : '';
    // The overall grade as the class is set to show it (calc.js): the
    // proficiency, the letter and %, or both stacked, each in its colour,
    // with the term in view's reporting basis (IE, or No Letter Grade).
    var badges = studentGradeBadges(cid, s.id, viewedReportTerm(cid));
    var gradeParts = /** @type {NonNullable<typeof badges.prof>[]} */ ([badges.prof, badges.letter].filter(Boolean));
    var desTags = (s.designations || [])
      .map(function (code) {
        var d = designationInfo(code);
        if (!d) return '';
        return (
          '<span class="gb-des-tag" title="' +
          esc(code) +
          ' \u2014 ' +
          esc(d.name) +
          (d.iep ? ' \u00b7 IEP' : '') +
          (d.modified ? ' \u00b7 Modified' : '') +
          '">' +
          esc(code) +
          '</span>'
        );
      })
      .join('');
    var basisRow = _basisRow(cid, s.id);
    // What this student has waiting, for Show's point to preview (gradebook.css).
    var has = /** @type {[string, GradebookWork | GradebookDrafts | GradebookQuestions | null][]} */ ([
      ['tograde', state._work],
      ['toreturn', state._drafts],
      ['questions', state._questions],
    ])
      .filter(function (k) {
        return k[1] && k[1].bySid[s.id];
      })
      .map(function (k) {
        return k[0];
      })
      .join(' ');
    return (
      '<div class="gb-grid-rowhead' +
      altClass +
      (basisRow ? ' gb-row-basis' : '') +
      '"' +
      (has ? ' data-has="' + has + '"' : '') +
      '>' +
      _rowheadNameOpen(cid, s) +
      esc(displayName(s)) +
      desTags +
      '</a>' +
      '<span class="gb-grid-rowhead-grade">' +
      (gradeParts.length
        ? gradeParts
            .map(function (p) {
              return (
                '<span class="gb-grade-text" style="color:' +
                (PROF_COLORS[/** @type {ProfLevel} */ (p.level)] || PROF_COLORS[0]) +
                '"' +
                (basisRow ? ' title="' + esc(p.text) + '"' : '') +
                '>' +
                esc(p.text) +
                '</span>'
              );
            })
            .join('') +
          // A Proficiency class's overall says its word under the number,
          // as the Competencies view does, so colour isn't the only sign.
          (gradeParts.length === 1 && badges.prof && levelWord(cid, getOverallProficiency(cid, s.id))
            ? '<small class="gb-grade-word" style="color:' +
              (PROF_COLORS[/** @type {ProfLevel} */ (badges.prof.level)] || PROF_COLORS[0]) +
              '">' +
              levelWord(cid, getOverallProficiency(cid, s.id)) +
              '</small>'
            : '')
        : '<span style="color:var(--text-3)">\u2014</span>') +
      '</span>' +
      '</div>'
    );
  }

  /* A student's row of the Scores grid; `t` is the draw's columns
     (renderScoresTable). */
  // html-safe: titles, names and designations are escaped; colours go through cssColor; cell text comes from calc.js.
  function _scoresRow(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ s,
    /** @type {number} */ si,
    /** @type {GradebookScoresT} */ t,
  ) {
    var sortedAssess = t.assessments;
    var html = '';
    var altClass = si % 2 === 1 ? ' gb-scores-alt' : '';
    html += '<tr class="gb-scores-row' + altClass + '" data-sid="' + s.id + '">';

    sortedAssess.forEach(function (a) {
      html += _scoresCell(cid, s, si, a);
    });
    return html + '</tr>';
  }

  // One cell of that row: piece `a`.
  function _scoresCell(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ s,
    /** @type {number} */ si,
    /** @type {FvAssessment} */ a,
  ) {
    var html = '';
    // What the cell holds comes from calc.js, the same value the printed
    // grade sheet prints; this view adds only its colours and markup.
    var cell = assessmentCellValue(cid, s.id, a);
    var val = cell.value;
    var display,
      cellStyle,
      cellClass = '';
    var cmpMark = cell.mark;
    var cellStatus = cell.status;
    var statusMark = cell.kind === 'status' ? scoreStatusMarker(cellStatus, cid, a) : '';
    if (statusMark) {
      // Not submitted and Excused replace the score.
      cellStyle = 'color:var(--text-3)';
      display = statusMark;
    } else if (cmpMark) {
      cellStyle = cmpMark === 'complete' ? 'color:var(--score-3)' : 'color:var(--score-1)';
      display = cell.text + (cell.late ? lateMarkHtml() : '') + (isGradedSeparately(a, s.id) ? separateMarkHtml() : '');
    } else if (cell.kind === 'points' || cell.kind === 'level') {
      var r = cell.level;
      cellStyle =
        'background:' + PROF_TINT[/** @type {ProfLevel} */ (r)] + ';color:' + PROF_COLORS[/** @type {ProfLevel} */ (r)];
      display =
        (cell.kind === 'level' ? _levelCellHtml(cid, cell.value, cell) : esc(cell.text)) +
        (cell.late ? lateMarkHtml() : '') +
        (isGradedSeparately(a, s.id) ? separateMarkHtml() : '');
      // Warning for out-of-range: above 4 on proficiency work, above the
      // extra-credit cap (twice the maximum) on points work.
      if (cell.outOfRange) cellClass = ' gb-scores-warning';
    } else if (cell.kind === 'dibels' && cell.dibels) {
      // A DIBELS benchmark's latest reading level, as a word; not a grade.
      var dl =
        { above: 4, core: 3, strategic: 2, intensive: 1 }[
          /** @type {'above' | 'core' | 'strategic' | 'intensive'} */ (cell.dibels.level)
        ] || 0;
      cellStyle = dl
        ? 'background:' +
          PROF_TINT[/** @type {ProfLevel} */ (dl)] +
          ';color:' +
          PROF_COLORS[/** @type {ProfLevel} */ (dl)]
        : 'color:var(--text-3)';
      display = '<span class="gb-scores-dibels">' + esc(cell.text) + '</span>';
    } else {
      cellStyle = 'color:var(--text-3)';
      display = '\u2014';
    }
    // A draft: the dashed outline in the level's colour, and no fill
    // (S1-F1). A Missing or Excused piece is never one.
    var draft = _isDraft(s.id, a.id);
    if (draft) {
      cellClass += ' gb-draft';
      cellStyle = cellStyle.replace(/^background:[^;]*;/, '');
    }
    // Work in (S6-F4): To Grade's chip in place of the dash while it waits,
    // the camera in the corner when photos came in, and a hover line saying
    // what. The corner marks take no width (WORK_TRAY says why).
    var corners = '';
    var work = _workCell(cid, a, s.id);
    if (work && work.tograde) {
      cellStyle = '';
      display = '<span class="gb-to-grade">' + WORK_TRAY + '</span>';
    }
    if (work && work.photos) corners += WORK_CAMERA;
    // Out for revision (S11): the turning arrow, nothing in yet.
    var revising = state._revisions && GraderWork.revisionStateOf(cid, s.id, a.id) === 'revising';
    if (revising) corners += REVISING_MARK;
    // A question waiting (S10-F4): the yellow dot and its hover line.
    var question = _questionCell(a.id, s.id);
    if (question) corners += QUESTION_DOT;
    var cellTitle = work ? work.title : '';
    if (question) {
      var asked = _askedOn(question);
      cellTitle =
        'Asked you a question' +
        (asked ? ' ' + asked : '') +
        '. ' +
        (work && work.title ? work.title : 'Click to open in the grader.');
    }
    var isScoreModeCell =
      state._scoreMode && state._scoreMode.assessmentId === a.id && si === state._scoreMode.studentIdx;
    var isScoreModeCol = state._scoreMode && state._scoreMode.assessmentId === a.id;
    html +=
      '<td class="gb-scores-cell' +
      (isScoreModeCell ? ' gb-scores-focus' : '') +
      (isScoreModeCol ? ' gb-scores-col-active' : '') +
      cellClass +
      '" style="' +
      cellStyle +
      '" tabindex="-1" role="gridcell" aria-label="' +
      esc(displayName(s)) +
      ', ' +
      esc(a.title) +
      ': ' +
      (statusMark
        ? cellStatus === 'NS'
          ? 'Missing'
          : 'Excused'
        : cmpMark
          ? cmpMark === 'complete'
            ? 'Complete'
            : 'Incomplete'
          : val > 0
            ? cell.kind === 'points'
              ? cell.text + ' out of ' + (cell.outOf || pieceTotal(a) || 100)
              : cell.text + (levelWord(cid, cell.level) ? ', ' + levelWord(cid, cell.level) : '')
            : 'no score') +
      (cell.late && !statusMark ? ', Late' : '') +
      (draft ? DRAFT_CELL_WORDS : '') +
      (work ? esc(work.words) : '') +
      (revising ? ', returned for revision' : '') +
      (question ? ', question waiting' : '') +
      '"' +
      (cellTitle ? ' title="' + esc(cellTitle) + '"' : '') +
      ' data-action="editScoreCell" data-aid="' +
      a.id +
      '" data-sid="' +
      s.id +
      '">' +
      '<span class="gb-scores-val">' +
      display +
      '</span>' +
      corners +
      '</td>';
    return html;
  }

  // One Class Average cell of the Scores grid.
  function _scoresAvgCell(
    /** @type {string} */ cid,
    /** @type {FvAssessment} */ a,
    /** @type {FvStudent[]} */ students,
  ) {
    var stats = classColumnAverage(cid, students, { assessment: a });
    if (!stats) {
      return (
        '<td class="gb-scores-avg"' +
        _avgCellAttrs(cid, a) +
        '><span class="gb-avg-val" style="color:var(--text-3)">\u2014</span></td>'
      );
    }
    var level = isPointsScored(a)
      ? pointsToProf(stats.pct != null ? stats.pct : 0, 100, getGradingScale(cid))
      : roundLevel(stats.avg);
    return (
      '<td class="gb-scores-avg"' +
      _avgCellAttrs(cid, a) +
      '><span class="gb-avg-val" style="color:' +
      (PROF_COLORS[/** @type {ProfLevel} */ (level)] || PROF_COLORS[0]) +
      '">' +
      (isCompletionScored(a)
        ? _csvAverageText(cid, a, stats)
        : isPointsScored(a)
          ? _fitColumn(_pointsAverageText(a, stats))
          : _levelCellHtml(cid, stats.avg)) +
      '</span></td>'
    );
  }

  /* A Class Average cell opens Class Results (a click, Enter or Space;
     class-results.js listens for data-action="classResults") and shows the
     Class Average card on hover or focus. */
  function _avgCellAttrs(/** @type {string} */ cid, /** @type {FvAssessment} */ a) {
    if (!a) return '';
    return (
      ' data-action="classResults" data-cid="' +
      esc(cid) +
      '" data-aid="' +
      esc(a.id) +
      '" tabindex="0" role="button" aria-label="' +
      esc('Class Results for ' + (a.title || 'this assessment')) +
      '"'
    );
  }

  /* ── Complete / Incomplete cells ───────────────────────── */
  // Class Average for a points or Complete/Incomplete column: the average
  // points (or % complete), as the course % counts them.
  function _pointsAverageCell(
    /** @type {string} */ cid,
    /** @type {FvStudent[]} */ students,
    /** @type {GradebookCol} */ col,
    /** @type {string} */ classes,
    /** @type {string} */ wStyle,
  ) {
    var assess = /** @type {FvAssessment} */ (
      getAssessments(cid).find(function (/** @type {FvAssessment} */ a) {
        return a.id === col.assessmentId;
      })
    );
    var stats = assess ? getClassPointsAverage(cid, students, assess) : null;
    var open =
      '<td class="gb-score gb-avg-cell' + classes + '" style="' + wStyle + '"' + _avgCellAttrs(cid, assess) + '>';
    if (!stats) return open + '<span class="gb-score-val s0" style="background:transparent">\u2014</span></td>';
    var r = pointsToProf(Number(stats.pct), 100, getGradingScale(cid));
    var text = isCompletionScored(assess) ? wholePercent(stats.pct) + '%' : _pointsAverageText(assess, stats);
    return (
      open +
      '<span class="gb-avg-val" style="color:' +
      PROF_COLORS[/** @type {ProfLevel} */ (r)] +
      ';font-weight:700">' +
      text +
      '</span></td>'
    );
  }

  /* A level in a Scores cell. A Both class shows the proficiency over its
     percent, so "3.0 · 75%" fits the 48px column its title leans over.
     cell: a student's cell (assessmentCellValue), whose % is the piece's
     own; none for a Class Average. */
  /**
   * @param {string} cid
   * @param {number} value
   * @param {CalcCell} [cell]
   */
  function _levelCellHtml(cid, value, cell) {
    if (courseGradeMode(cid) !== 'both') return esc(cell ? cell.text : formatColumnAverageLevel(cid, value));
    return (
      '<span class="gb-cell-both"><span>' +
      esc(formatLevelAs(cid, value, 'proficiency')) +
      '</span><small>' +
      esc(cell ? cell.percentText : formatLevelAs(cid, value, 'percent')) +
      '</small></span>'
    );
  }

  /* Late keeps the score and adds an L after it, as the printed sheet does. */
  function lateMarkHtml() {
    return '<span class="gb-late" title="Late">L</span>';
  }

  /* A Pair or Group member graded on their own (Grade Separately) gets an S
     after their score, in the same small-letter style as Late. */
  function separateMarkHtml() {
    return '<span class="gb-late gb-separate" title="Graded Separately">S</span>';
  }

  /* " · Group" or " · Pair" after the date of work graded by group. */
  function _collabMetaText(/** @type {FvAssessment} */ a) {
    var lists = a.collaboration === 'pair' ? a.pairs : a.collaboration === 'group' ? a.groups : null;
    if (!lists || !lists.length) return '';
    return a.collaboration === 'pair' ? 'Pair' : 'Group';
  }

  function completionCellHtml(/** @type {string | null | undefined} */ mark) {
    if (mark === 'complete') return '<span class="gb-cmp gb-cmp-complete">\u2713</span>';
    if (mark === 'incomplete') return '<span class="gb-cmp gb-cmp-incomplete">\u2717</span>';
    return '<span class="gb-pts-empty">\u2014</span>';
  }

  function setCellCompletion(/** @type {HTMLElement} */ td, /** @type {string | null} */ mark) {
    var cid = state.activeCourse;
    var sid = /** @type {string} */ (td.dataset.sid);
    var aid = /** @type {string} */ (td.dataset.aid);
    var assess = /** @type {FvAssessment[]} */ (getAssessments(cid)).find(function (a) {
      return a.id === aid;
    });
    var undo = _pushUndo(cid, sid, aid, assess ? scoreTagIds(assess, cid) : []);
    Grader.setMark(cid, sid, aid, mark);
    _undoSaved(undo);
    return _redrawCompetencyCell(td);
  }

  /* After an entry in the Competencies view: redraw from the saved data, so
     the student's Overall and the Class Average row follow, and give the
     grid's keyboard focus back to the same cell. Returns that cell. */
  function _redrawCompetencyCell(/** @type {HTMLElement} */ td) {
    var sel =
      '#gb-data td.gb-score[data-aid="' +
      CSS.escape(/** @type {string} */ (td.dataset.aid)) +
      '"][data-sid="' +
      CSS.escape(/** @type {string} */ (td.dataset.sid)) +
      '"]' +
      (td.dataset.tid ? '[data-tid="' + CSS.escape(td.dataset.tid) + '"]' : '[data-pts="1"]');
    clearProfCache();
    var sids = _redrawStudent(/** @type {string} */ (td.dataset.sid), /** @type {string} */ (td.dataset.aid));
    if (!sids) render();
    _sidebarAfter(sids);
    var cell = /** @type {HTMLElement | null} */ (document.querySelector(sel));
    if (cell) _selectCell(cell);
    return cell;
  }

  /* One score entered draws again only what it changes (tests/gradebook-
     redraw-one-row.test.js): the piece's cells in its student's row, and
     their name and Overall; on pair or group work the partners' too; the
     piece's Class Average cells and the class's Overall; and the piece's "N to return", Return N
     Graded and "N to grade". Returns the students drawn again, or null
     when the whole grid has to be: a sort by a grade, a filter a score can
     change (To Grade, To Return, Questions), score mode. */
  function _redrawStudent(/** @type {string} */ sid, /** @type {string} */ aid) {
    var d = /** @type {GradebookParts} */ (state._drawn);
    var cid = state.activeCourse;
    var data = /** @type {HTMLElement} */ (document.getElementById('gb-data')); // null is checked on the next line
    var heads = /** @type {HTMLElement} */ (document.getElementById('gb-rowheads')); // null is checked on the next line
    if (!d || !d.t || d.cid !== cid || d.view !== state.viewMode || !data || !heads || state._scoreMode) return null;
    if (
      state._toGradeOnly ||
      state._toReturnOnly ||
      state._questionsOnly ||
      (state.sortCol && state.sortCol.key !== 'name')
    )
      return null;
    var a = /** @type {FvAssessment} */ (
      d.t.assessments.find(function (x) {
        return x.id === aid;
      })
    );
    var trs = data.querySelectorAll('tr');
    if (!a || trs.length !== d.sids.length + 1 || heads.children.length !== d.sids.length + 1) return null;
    var show = GradebookToolbar.showHtml(/** @type {any} */ (_showState()));
    var button = _returnDraftsButton(cid, a);
    GradebookChrome.recountPiece(state._drafts, state._work, cid, a, d.ids);
    /** @type {GradebookDetailT} */ (d.t).scores = getScores(cid);
    var lists = a.collaboration === 'pair' ? a.pairs : a.collaboration === 'group' ? a.groups : null;
    var sids = /** @type {string[]} */ (
      (lists || []).find(function (/** @type {string[]} */ m) {
        return m && m.indexOf(sid) >= 0;
      }) || [sid]
    );
    sids.forEach(function (m) {
      var i = d.sids.indexOf(m);
      if (i < 0) return;
      var s = d.students[i];
      var cells = /** @type {HTMLCollectionOf<HTMLElement>} */ (trs[i].children);
      if (d.view === 'scores') _put(cells[d.t.assessments.indexOf(a)], _scoresCell(cid, s, i, a));
      else
        /** @type {GradebookDetailT} */ (d.t).cols.forEach(function (col, c) {
          if (col.assessmentId === aid)
            _put(cells[c], _detailCell(cid, s, col, c, /** @type {GradebookDetailT} */ (d.t)));
        });
      d.rows[i] = null;
      var rowheadFn = d.view === 'scores' ? _scoresRowhead : _detailRowhead;
      var head = rowheadFn(cid, s, i, d.t.sections);
      if (head !== d.rowheads[i]) _put(/** @type {HTMLElement} */ (heads.children[i]), (d.rowheads[i] = head));
    });
    var avg = /** @type {HTMLCollectionOf<HTMLElement>} */ (trs[trs.length - 1].children);
    var everyone = state._averageStudents || d.students;
    if (d.view === 'scores') _put(avg[d.t.assessments.indexOf(a)], _scoresAvgCell(cid, a, everyone));
    else
      /** @type {GradebookDetailT} */ (d.t).cols.forEach(function (col, i) {
        if (col.assessmentId === aid)
          _put(avg[i], _detailAvgCell(cid, col, i, /** @type {GradebookDetailT} */ (d.t), everyone));
      });
    d.stats = null;
    var statsHead = _statsHead(cid, d.view);
    if (statsHead !== d.statsHead) _put(/** @type {HTMLElement} */ (heads.lastElementChild), (d.statsHead = statsHead));
    // The counts on Show follow in place; an option that comes or goes redraws the bar's Show.
    if (GradebookToolbar.showHtml(/** @type {any} */ (_showState())) !== show) {
      if (!GradebookToolbar.syncShow(/** @type {any} */ (_showState()))) {
        var bar = document.querySelector('#main > .gb-toolbar');
        if (bar)
          GradebookChrome.swapHtml(
            bar.querySelector('.atb-show'),
            GradebookToolbar.showHtml(/** @type {any} */ (_showState())),
            bar.querySelector('.atb-chips, .atb-end'),
          );
      }
      d.toolbar = null;
    }
    if (d.view === 'detailed' && _returnDraftsButton(cid, a) !== button) {
      var group = Array.prototype.find.call(
        /** @type {ParentNode} */ (data.parentNode).querySelectorAll('.gb-grid-assess-group'),
        function (g) {
          var title = g.querySelector('.gb-assess-title');
          return title && (title.dataset.href || '').split('&open=')[1] === aid;
        },
      );
      if (group)
        GradebookChrome.swapHtml(
          group.querySelector('.gb-return-drafts'),
          _returnDraftsButton(cid, a),
          group.lastElementChild,
        );
      d.frame = null;
    }
    if (window.ClassResults && ClassResults.isOpen()) ClassResults.refresh();
    return sids;
  }

  // html-safe: every caller hands it a part of the draw made by its own builders (renderDetailedTable, renderScoresTable), which escape every string.
  function _put(/** @type {HTMLElement} */ el, /** @type {string} */ html) {
    el.outerHTML = html;
  }

  /* The roster beside the page after a score: the grades of `sids`, or
     all of it (null, or a roster sorted by grade). The gradebook hides
     the roster (init), and then nothing is drawn. */
  function _sidebarAfter(/** @type {string[] | null} */ sids) {
    var mount = document.getElementById('sidebar-mount');
    if (!mount || mount.style.display === 'none') return;
    var mode = typeof _rosterSortMode === 'function' ? _rosterSortMode(state.activeCourse) : '';
    if (!sids || mode === 'gradeLow' || mode === 'missing') return refreshSidebar();
    sids.forEach(function (/** @type {string} */ sid) {
      refreshSidebarGrades(sid);
    });
  }

  /* Remember the entries `keys` hold now, for Cmd+Z. Call _undoSaved with
     what this returns once the edit is saved. */
  function _pushUndo(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string[]} */ keys,
  ) {
    var entries = /** @type {FvScoreEntry[]} */ (getScores(cid)[sid] || []);
    var undo = /** @type {GradebookScoreUndo} */ ({
      cid: cid,
      sid: sid,
      aid: aid,
      tagIds: keys,
      prevEntries: keys.map(function (key) {
        var e = entries.find(function (x) {
          return x.assessmentId === aid && x.tagId === key;
        });
        return e ? structuredClone(e) : null;
      }),
    });
    _undoStack.push(undo);
    while (_undoStack.length > 50) _undoStack.shift();
    return undo;
  }

  /* What a cell's `keys` hold now: its scores, + / − and comments. An
     entry with no score and no text is the same as none, so a cleared cell
     still matches after a refresh drops or keeps its empty row. */
  function _undoCellState(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string[]} */ keys,
  ) {
    var entries = /** @type {FvScoreEntry[]} */ (getScores(cid)[sid] || []);
    var assess = getAssessments(cid).find(function (/** @type {FvAssessment} */ a) {
      return a.id === aid;
    });
    return JSON.stringify(
      keys.map(function (key) {
        var e = entries.find(function (x) {
          return x.assessmentId === aid && x.tagId === key;
        });
        if (!e) return null;
        if (!isScoreEntered(assess, e) && !e.note && !e.reportNote && !e.critNote && !e.critBeyond) return null;
        return [
          e.score == null || /** @type {unknown} */ (e.score) === '' ? null : Number(e.score),
          e.mod || 0,
          e.note || '',
          e.reportNote || '',
          e.critNote || '',
          e.critBeyond || '',
        ];
      }),
    );
  }

  /* After the edit an undo entry was pushed for: what it left, so Cmd+Z can
     tell when something else (the grader, the Assignments page, another
     device) has changed the cell since. */
  function _undoSaved(/** @type {GradebookScoreUndo} */ undo) {
    undo.after = _undoCellState(undo.cid, undo.sid, undo.aid, undo.tagIds);
  }

  /* The edit Cmd+Z undoes: the newest one made in the class on screen.
     Null when there is none, or when the cell has changed since; the newer
     work stays and that edit can no longer be undone. */
  function _takeUndo() {
    for (var i = _undoStack.length - 1; i >= 0; i--) {
      if (_undoStack[i].cid !== state.activeCourse) continue;
      var undo = _undoStack.splice(i, 1)[0];
      if (undo.statuses) return _bulkStatusStillSet(undo) ? undo : null;
      return _undoCellState(undo.cid, undo.sid, undo.aid, undo.tagIds) === undo.after ? undo : null;
    }
    return null;
  }

  /* Puts back what one score edit replaced (an entry _takeUndo or
     _takeUndoEntry handed over), ticks included, and redraws. */
  function _restoreUndo(/** @type {GradebookScoreUndo} */ undo) {
    if (state._scoreToast === undo) {
      state._scoreToast = null;
      if (typeof dismissUndoToast === 'function') dismissUndoToast();
    }
    var scores = /** @type {Record<string, FvScoreEntry[]>} */ (getScores(undo.cid));
    if (!scores[undo.sid]) scores[undo.sid] = [];
    var beforeScores = structuredClone(scores);
    // Missing or Excused work takes no score (isScoreLocked): an undo
    // puts back no level or points under the status.
    var undoAssess = getAssessments(undo.cid).find(function (/** @type {FvAssessment} */ a) {
      return a.id === undo.aid;
    });
    var undoLocked = isScoreLocked(undo.cid, undo.sid, undo.aid);
    // Restore previous entries (full objects)
    (undo.tagIds || []).forEach(function (/** @type {string} */ tid, i) {
      var prevEntry = undo.prevEntries[i];
      if (prevEntry && undoLocked && isScoreEntered(undoAssess, prevEntry)) prevEntry = null;
      // Remove current entry for this tag
      var idx = scores[undo.sid].findIndex(function (e) {
        return e.assessmentId === undo.aid && e.tagId === tid;
      });
      if (idx >= 0) scores[undo.sid].splice(idx, 1);
      // Restore previous entry if it existed
      if (prevEntry) scores[undo.sid].push(prevEntry);
    });
    Grader.undoCell(undo.cid, undo.sid, undo.aid, beforeScores, scores);
    // The Advanced Rubric ticks Clear Score took off.
    (undo.checkIds || []).forEach(function (/** @type {string} */ id) {
      Grader.setTick(undo.cid, undo.sid, undo.aid, id, true);
    });
    clearProfCache();
    if (state._mounted && state.activeCourse === undo.cid) render();
  }

  /* `undo` taken off the stack for its toast's Undo, when the cell still
     holds what the edit left. Null when it is gone or the cell has changed. */
  function _takeUndoEntry(/** @type {GradebookScoreUndo} */ undo) {
    var i = _undoStack.indexOf(undo);
    if (i < 0) return null;
    _undoStack.splice(i, 1);
    return _undoCellState(undo.cid, undo.sid, undo.aid, undo.tagIds) === undo.after ? undo : null;
  }

  /* Whether what an edit replaced held a score, so clearing it is worth a toast. */
  function _undoHadScore(/** @type {GradebookScoreUndo} */ undo) {
    var assess = getAssessments(undo.cid).find(function (/** @type {FvAssessment} */ a) {
      return a.id === undo.aid;
    });
    return undo.prevEntries.some(function (e) {
      return e && isScoreEntered(assess, e);
    });
  }

  /* After a score is cleared: an Undo toast, as elsewhere in the app. Its
     Undo and Cmd+Z put back the same thing. */
  state._scoreToast = null; // the clear the Undo toast on screen is for
  function _showClearToast(/** @type {GradebookScoreUndo} */ undo) {
    if (typeof showUndoToast !== 'function') return;
    var student = getStudents(undo.cid).find(function (/** @type {FvStudent} */ s) {
      return s.id === undo.sid;
    });
    state._scoreToast = undo;
    showUndoToast(
      'Score cleared' + (student ? ' for ' + displayNameWithLast(student) : ''),
      function () {
        state._scoreToast = null;
        var taken = _takeUndoEntry(undo);
        if (taken) _restoreUndo(taken);
      },
      function () {
        if (state._scoreToast === undo) state._scoreToast = null;
      },
      10000,
    );
  }

  /* The points assessment a Competencies-view cell is on, or null. */
  function _cellPointsAssess(/** @type {HTMLElement} */ td) {
    var a = td.dataset.aid
      ? getAssessments(state.activeCourse).find(function (/** @type {FvAssessment} */ x) {
          return x.id === td.dataset.aid;
        })
      : null;
    return a && a.scoreMode === 'points' ? a : null;
  }

  /* The score keys a Competencies-view cell writes: its one key, or every
     key of its rubric criterion (data-tids) in Criteria mode. */
  /** @param {HTMLElement} td */
  function _cellScoreKeys(td) {
    var tids = (td.dataset.tids || '').split(',').filter(Boolean);
    return tids.length ? tids : [/** @type {string} */ (td.dataset.tid)];
  }

  // + / − on the focused cell's level; pressing the same key again clears it.
  function toggleCellMod(/** @type {HTMLElement} */ td, /** @type {number} */ mod) {
    var cid = state.activeCourse;
    var aid = td.dataset.aid;
    var tid = td.dataset.tid;
    var sid = td.dataset.sid;
    if (!aid || !tid || !sid) return;
    var entry = /** @type {FvLevelEntry} */ (
      /** @type {FvScoreEntry[]} */ (getScores(cid)[sid] || []).find(function (e) {
        return e.assessmentId === aid && e.tagId === tid;
      })
    );
    if (!entry || !(entry.score > 0)) return;
    var current = normalizeScoreMod(entry.score, entry.mod);
    var next = current === mod ? 0 : mod;
    if (normalizeScoreMod(entry.score, next) !== next) return;
    var assess = getAssessments(cid).find(function (/** @type {FvAssessment} */ a) {
      return a.id === aid;
    });
    var tids = _cellScoreKeys(td);
    var undo = _pushUndo(cid, sid, aid, tids);
    var level = entry.score;
    tids.forEach(function (key) {
      Grader.typePlusMinus(
        cid,
        /** @type {string} */ (sid),
        /** @type {string} */ (aid),
        key,
        level,
        assess ? assess.date : courseToday(cid),
        scoreTypeFor(assess),
        entry.note || '',
        next,
      );
    });
    _undoSaved(undo);
    _redrawCompetencyCell(td);
  }

  /* ── Points-mode inline input ──────────────────────────── */
  function showPointsInput(/** @type {HTMLElement} */ td, /** @type {FvAssessment} */ assess) {
    if (td.querySelector('.gb-pts-input')) return;
    var cid = state.activeCourse;
    var aid = /** @type {string} */ (td.dataset.aid);
    var sid = /** @type {string} */ (td.dataset.sid);
    var isPtsCol = td.dataset.pts === '1';
    var max = (isPtsCol && pointsPossibleFor(cid, sid, assess)) || pieceTotal(assess) || 100;
    var current = isPtsCol
      ? getPointsScore(cid, sid, aid)
      : (function () {
          var scores = /** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid));
          var entries = scores[sid] || [];
          var e = entries.find(function (e) {
            return e.assessmentId === aid && e.tagId === td.dataset.tid;
          });
          return e ? e.score : 0;
        })();
    var existing = /** @type {HTMLElement | null} */ (
      td.querySelector('.gb-pts-display') || td.querySelector('.gb-pts-empty')
    );
    if (existing) existing.style.display = 'none';
    var wrap = document.createElement('div');
    wrap.className = 'gb-pts-input-wrap';
    var inp = document.createElement('input');
    inp.type = 'number';
    inp.min = '0';
    inp.step = 'any';
    inp.max = String(max * POINTS_EXTRA_CREDIT_FACTOR);
    inp.inputMode = 'decimal';
    var hasCurrent = isPtsCol ? current != null : /** @type {number} */ (current) > 0;
    inp.value = hasCurrent ? formatPoints(current) : '';
    inp.className = 'gb-pts-input';
    var pctLabel = document.createElement('span');
    pctLabel.className = 'gb-pts-live-pct';
    pctLabel.innerHTML = hasCurrent ? pointsPctHtml(current, max, 1) : '';
    wrap.appendChild(inp);
    wrap.appendChild(pctLabel);
    td.appendChild(wrap);
    inp.focus();
    inp.select();
    inp.addEventListener('input', function () {
      pctLabel.innerHTML = pointsPctHtml(parsePointsInput(inp.value, max), max, 1);
    });
    // Removing the input (Escape, or the redraw after a save) blurs it, and
    // blur commits; once is enough.
    var done = false;
    function commit() {
      if (done) return;
      done = true;
      // A number box reads a typo ("8..5", "7-", any letter in Safari) as
      // blank. It isn't one: the saved score stays.
      if (inp.validity && inp.validity.badInput) {
        _redrawCompetencyCell(td);
        return;
      }
      var raw = parsePointsInput(inp.value, max);
      var undo = _pushUndo(
        cid,
        sid,
        aid,
        isPtsCol ? scoreTagIds(assess, cid) : [/** @type {string} */ (td.dataset.tid)],
      );
      if (isPtsCol) {
        Grader.setPoints(cid, sid, aid, raw);
      } else {
        var tidVal = /** @type {string} */ (td.dataset.tid);
        Grader.typeLevel(cid, sid, aid, tidVal, raw || 0, assess.date || courseToday(cid), scoreTypeFor(assess));
      }
      _undoSaved(undo);
      _redrawCompetencyCell(td);
    }
    inp.addEventListener('blur', commit);
    // Return saves and moves to the next student, as levels and C / I do;
    // Tab saves and moves right.
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) {
        e.preventDefault();
        commit();
        var cell = /** @type {HTMLElement | null} */ (document.querySelector('#gb-data td.gb-focus'));
        if (!cell) return;
        if (e.key === 'Enter') kbAdvanceDown(/** @type {HTMLElement} */ (document.querySelector('.gb-table')), cell);
        else {
          var row = /** @type {NodeListOf<HTMLElement>} */ (
            /** @type {HTMLElement} */ (cell.parentElement).querySelectorAll('td.gb-score')
          );
          var next = row[Array.prototype.indexOf.call(row, cell) + 1];
          if (next) _selectCell(next);
        }
      } else if (e.key === 'Escape') {
        done = true;
        wrap.remove();
        if (existing) existing.style.display = '';
        td.focus({ preventScroll: true });
      }
      e.stopPropagation();
    });
  }

  /* ── Scores tab: new assignment popover ──────────────────── */
  function dismissAddAssessPopover() {
    var existing = document.querySelector('.gb-add-popover');
    if (existing) existing.remove();
  }

  function showAddAssessPopover(/** @type {HTMLElement} */ anchor) {
    dismissAddAssessPopover();
    var cid = state.activeCourse;
    var sections = getSections(cid);
    var categories = _getSortedCategories(cid);
    var today = courseToday(cid);

    var pop = document.createElement('div');
    pop.className = 'gb-add-popover';
    // html-safe: category and section names are escaped, colours go through cssColor; ids and today's date are ours.
    pop.innerHTML =
      '<div class="gb-add-popover-title">New Assignment</div>' +
      '<div class="gb-add-field"><label>Title</label><input type="text" id="gb-new-title" placeholder="e.g. Chapter 3 Quiz" autofocus></div>' +
      '<div class="gb-add-row">' +
      '<div class="gb-add-field"><label>Date</label><input type="date" id="gb-new-date" value="' +
      today +
      '"></div>' +
      // A class with categories needs one on every assessment, or the work
      // counts toward no letter grade (Schoology and Teams both require it).
      '<div class="gb-add-field"><label>Category</label><select id="gb-new-category">' +
      (categories.length === 0 ? '<option value="">No Category</option>' : '') +
      categories
        .map(function (/** @type {FvCategory} */ category) {
          return '<option value="' + category.id + '">' + esc(category.name) + '</option>';
        })
        .join('') +
      '</select></div>' +
      '</div>' +
      '<div class="gb-add-row">' +
      '<div class="gb-add-field"><label>Score Mode</label><select id="gb-new-scoremode"><option value="proficiency">Proficiency (1-4)</option><option value="points">Points</option><option value="complete">Complete/Incomplete</option></select></div>' +
      '<div class="gb-add-field" id="gb-new-pts-wrap" style="display:none"><label>Max Points</label><input type="number" id="gb-new-maxpts" value="100" min="1"></div>' +
      '</div>' +
      (categories.length === 0
        ? '<div class="gb-add-field"><div style="font-size:0.875rem;color:var(--text-3)">No grading categories are configured for this course yet.</div></div>'
        : '') +
      '<div class="gb-add-field"><label>Competencies <span style="font-weight:400;color:var(--text-3)">(optional)</span></label>' +
      '<div class="gb-add-tags">' +
      sections
        .map(function (/** @type {CalcSection} */ sec) {
          return (
            '<label class="gb-add-tag"><input type="checkbox" value="' +
            (sec.tags[0] ? sec.tags[0].id : sec.id) +
            '" checked>' +
            '<span style="color:' +
            cssColor(sec.color) +
            '">' +
            esc(sec.shortName || sec.name) +
            '</span></label>'
          );
        })
        .join('') +
      '</div>' +
      '</div>' +
      '<div class="gb-add-actions">' +
      '<button class="gb-add-cancel" data-action="cancelAddAssess">Cancel</button>' +
      '<button class="gb-add-confirm" data-action="confirmAddAssess">Create</button>' +
      '</div>';
    document.body.appendChild(pop);

    // Show/hide points field
    var smSel = /** @type {HTMLSelectElement} */ (pop.querySelector('#gb-new-scoremode'));
    smSel.addEventListener('change', function () {
      /** @type {HTMLElement} */ (pop.querySelector('#gb-new-pts-wrap')).style.display =
        smSel.value === 'points' ? '' : 'none';
    });

    // Position near button
    var rect = anchor.getBoundingClientRect();
    pop.style.top = rect.bottom + 8 + 'px';
    pop.style.right = window.innerWidth - rect.right + 'px';

    // Close on outside click (after a tick)
    setTimeout(function () {
      document.addEventListener('mousedown', function handler(ev) {
        if (!pop.contains(/** @type {Node | null} */ (ev.target)) && ev.target !== anchor) {
          dismissAddAssessPopover();
          document.removeEventListener('mousedown', handler);
        }
      });
    }, 0);

    // Focus title
    setTimeout(function () {
      var t = /** @type {HTMLElement | null} */ (pop.querySelector('#gb-new-title'));
      if (t) t.focus();
    }, 50);
  }

  function confirmAddAssess() {
    var cid = state.activeCourse;
    var title = /** @type {HTMLInputElement} */ (document.getElementById('gb-new-title') || {}).value;
    if (!title || !title.trim()) {
      var el = /** @type {HTMLInputElement | null} */ (document.getElementById('gb-new-title'));
      if (el) {
        el.style.border = '2px solid var(--score-1)';
        el.focus();
      }
      return;
    }
    var date =
      /** @type {HTMLInputElement} */ (document.getElementById('gb-new-date') || {}).value ||
      courseToday(state.activeCourse);
    var categoryId = /** @type {HTMLInputElement} */ (document.getElementById('gb-new-category') || {}).value || '';
    var scoreMode =
      /** @type {HTMLInputElement} */ (document.getElementById('gb-new-scoremode') || {}).value || 'proficiency';
    var maxPoints =
      parseInt(/** @type {HTMLInputElement} */ (document.getElementById('gb-new-maxpts') || {}).value, 10) || 100;
    var tagIds = Array.from(
      /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('.gb-add-tag input:checked')),
    ).map(function (cb) {
      return cb.value;
    });

    var assessments = getAssessments(cid);
    var newAssess = /** @type {AssignNewAssessment} */ ({
      id: uid(),
      title: title.trim(),
      date: date,
      dateAssigned: date,
      type: 'summative',
      tagIds: tagIds,
      notes: '',
      created: new Date().toISOString(),
    });
    if (categoryId) {
      newAssess.categoryId = categoryId;
      newAssess.category_id = categoryId;
    }
    if (scoreMode === 'points') {
      newAssess.scoreMode = 'points';
      newAssess.maxPoints = maxPoints;
    } else if (scoreMode === 'complete') {
      newAssess.scoreMode = 'complete';
      newAssess.maxPoints = COMPLETE_MAX_POINTS;
    }
    assessments.push(newAssess);
    saveAssessments(cid, assessments);
    dismissAddAssessPopover();
    render();
  }

  /* A points Class Average on screen, in both views: "6/10". */
  function _pointsAverageText(/** @type {FvAssessment} */ a, /** @type {FvColumnStats | null} */ stats) {
    return classPointsAverageText(a, stats);
  }

  /* A points Class Average in the Scores grid's 48px column: four
     characters fit on a line ("7/10") even in a Chromebook's or Windows'
     wider font; a longer one ("44/60", "59.6/80") goes on two,
     the points over their "/80", as a Both class's level sits over its
     percent. A wider average would widen the column past its tilted title. */
  // html-safe: `text` is _pointsAverageText's, numbers and a slash
  function _fitColumn(/** @type {string} */ text) {
    var cut = text.indexOf('/');
    if (text.length <= 4 || cut < 0) return text;
    return (
      '<span class="gb-cell-both"><span>' + text.slice(0, cut) + '</span><small>' + text.slice(cut) + '</small></span>'
    );
  }

  /* A Class Average as the CSV prints it, the printed sheet's way. */
  function _csvAverageText(
    /** @type {string} */ cid,
    /** @type {FvAssessment} */ a,
    /** @type {FvColumnStats | null} */ stats,
  ) {
    if (!stats) return '';
    if (isCompletionScored(a)) return wholePercent(stats.pct) + '%';
    if (isPointsScored(a)) return stats.mixed ? wholePercent(stats.pct) + '%' : formatPoints(oneDecimal(stats.avg));
    return formatColumnAverageLevel(cid, stats.avg, 'proficiency');
  }

  /* Export CSV is teacher/gradebook-csv.js. */
  function exportScoresCSV() {
    GradebookCsv.configure(state.activeCourse, {
      _getStudentLetterData: _getStudentLetterData,
      _getDisplayedFinalPercent: _getDisplayedFinalPercent,
      _csvAverageText: _csvAverageText,
    });
    GradebookCsv.exportScoresCSV();
  }

  /* ── Scores tab: context menus ──────────────────────────── */
  /* Opens a right-click menu at the pointer, flipped up or left when it
     would run past the bottom or right edge of the window. */
  function _placeContextMenu(/** @type {HTMLElement} */ menu, /** @type {number} */ x, /** @type {number} */ y) {
    document.body.appendChild(menu);
    var w = menu.offsetWidth;
    var h = menu.offsetHeight;
    if (x + w > window.innerWidth - 8) x = Math.max(8, x - w);
    if (y + h > window.innerHeight - 8) y = Math.max(8, y - h);
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
  }

  /* A cell or column menu: arrow keys move through its items, Return or
     Space picks one, Escape closes it and gives focus back. The click that
     closes it does nothing else, so it can't open the grader under it. */
  state._menuReturnFocus = null;
  state._headClickTimer = undefined;
  function _wireMenu(/** @type {HTMLElement} */ menu, /** @type {HTMLElement} */ invoker) {
    menu.setAttribute('role', 'menu');
    menu.tabIndex = -1;
    /** @type {NodeListOf<HTMLElement>} */ (menu.querySelectorAll('.gb-ctx-item')).forEach(function (item) {
      item.setAttribute('role', 'menuitem');
      item.tabIndex = -1;
    });
    menu.querySelectorAll('.gb-ctx-divider').forEach(function (d) {
      d.setAttribute('role', 'separator');
    });
    state._menuReturnFocus = /** @type {HTMLElement | null} */ (
      invoker && invoker.hasAttribute('tabindex') ? invoker : document.activeElement
    );
    menu.addEventListener('keydown', _menuKeydown);
    document.addEventListener('click', _menuClickAway, true);
    menu.focus({ preventScroll: true });
  }

  function _menuClickAway(/** @type {MouseEvent} */ e) {
    var menu = document.querySelector('.gb-ctx-menu');
    if (menu && menu.contains(/** @type {Node | null} */ (e.target))) return;
    if (menu) {
      e.preventDefault();
      e.stopPropagation();
    }
    _dismissContextMenu();
  }

  function _menuKeydown(/** @type {KeyboardEvent} */ e) {
    var menu = /** @type {HTMLElement} */ (e.currentTarget);
    var items = /** @type {HTMLElement[]} */ (
      Array.prototype.filter.call(menu.querySelectorAll('.gb-ctx-item'), function (it) {
        return !it.classList.contains('is-disabled');
      })
    );
    var at = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      if (!items.length) return;
      var next =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? items.length - 1
            : e.key === 'ArrowDown'
              ? (at + 1) % items.length
              : at <= 0
                ? items.length - 1
                : at - 1;
      items[next].focus();
    } else if ((e.key === 'Enter' || e.key === ' ') && at >= 0) {
      items[at].click();
    } else if (e.key === 'Escape') {
      _dismissContextMenu(true);
    } else if (e.key === 'Tab') {
      _dismissContextMenu(true);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  /** @param {boolean} [restoreFocus] */
  function _dismissContextMenu(restoreFocus) {
    document.removeEventListener('click', _menuClickAway, true);
    var existing = document.querySelector('.gb-ctx-menu');
    if (existing) existing.remove();
    document.querySelectorAll('.gb-col-menu').forEach(function (el) {
      el.classList.remove('gb-col-menu');
    });
    var back = state._menuReturnFocus;
    state._menuReturnFocus = null;
    if (restoreFocus === true && back && back.isConnected && back.focus) back.focus({ preventScroll: true });
  }

  var STATUS_LOCKED_TITLE =
    'This student has a score or feedback on this work. Clear it first to mark Missing or Excused.';
  /* One cell or column menu item: its line icon, then its label, as on the
     Assignments page's menus. A disabled item says why in its title. */
  // html-safe: ctx, icon, cls and title are fixed; callers escape any label that is not
  /**
   * @param {string} ctx
   * @param {string} icon
   * @param {string} label
   * @param {string} [cls]
   * @param {string} [title]
   * @param {string} [after]
   */
  function _ctxItem(ctx, icon, label, cls, title, after) {
    return (
      '<div class="gb-ctx-item' +
      (cls ? ' ' + cls : '') +
      '"' +
      (cls && cls.indexOf('is-disabled') !== -1 ? ' aria-disabled="true"' : '') +
      (title ? ' title="' + title + '"' : '') +
      ' data-ctx="' +
      ctx +
      '">' +
      icon +
      '<span class="gb-ctx-label">' +
      label +
      '</span>' +
      (after || '') +
      '</div>'
    );
  }
  function showScoreContextMenu(
    /** @type {{ clientX: number, clientY: number }} */ e,
    /** @type {HTMLElement} */ cell,
  ) {
    _dismissContextMenu();
    var aid = /** @type {string} */ (cell.dataset.aid);
    var sid = /** @type {string} */ (cell.dataset.sid);
    var status = getAssignmentStatus(state.activeCourse, sid, aid);
    // Missing and Excused never go on work with a score or feedback.
    function statusItem(
      /** @type {string} */ ctx,
      /** @type {string} */ key,
      /** @type {string} */ icon,
      /** @type {string} */ label,
    ) {
      var locked = !canSetAssignmentStatus(state.activeCourse, sid, aid, key);
      return _ctxItem(ctx, icon, label, locked ? 'is-disabled' : '', locked ? STATUS_LOCKED_TITLE : '');
    }
    // Clear Score has nothing to clear on a cell with no score (Nov 3 sweep).
    var cellAssess = getAssessments(state.activeCourse).find(function (/** @type {FvAssessment} */ a) {
      return a.id === aid;
    });
    var hasScore =
      /** @type {FvScoreEntry[]} */ (getScores(state.activeCourse)[sid] || []).some(function (en) {
        return en && en.assessmentId === aid && isScoreEntered(cellAssess, en);
      }) || getRubricCheckIds(state.activeCourse, sid, aid).length > 0;
    var menu = document.createElement('div');
    menu.className = 'gb-ctx-menu';
    // html-safe: _ctxItem gets only fixed actions, icons and labels.
    menu.innerHTML =
      _ctxItem('editCell', LINE_ICONS.edit, 'Edit Score') +
      _ctxItem(
        'clearCell',
        LINE_ICONS.clear,
        'Clear Score',
        hasScore ? '' : 'is-disabled',
        hasScore ? '' : 'There is no score to clear.',
      ) +
      '<div class="gb-ctx-divider"></div>' +
      statusItem('markMissing', 'NS', LINE_ICONS.missing, status === 'NS' ? 'Undo Missing' : 'Mark Missing') +
      statusItem('excuseCell', 'EXC', LINE_ICONS.excused, status === 'EXC' ? 'Undo Excuse' : 'Excuse') +
      statusItem('lateCell', 'LATE', LINE_ICONS.late, status === 'LATE' ? 'Undo Late' : 'Mark Late') +
      '<div class="gb-ctx-divider"></div>' +
      _ctxItem('addObservation', LINE_ICONS.observe, 'Add Observation') +
      gradebookTakeBackHtml(state.activeCourse, aid, [sid], false);
    _placeContextMenu(menu, e.clientX, e.clientY);
    _wireMenu(menu, cell);
    menu.addEventListener('click', function (ev) {
      var item = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (ev.target).closest('[data-ctx]'));
      if (!item || item.classList.contains('is-disabled')) return;
      var action = item.dataset.ctx;
      // The cell takes the focus back first, so it keeps it through the
      // redraw the item makes (Gradebook sweep 4).
      _dismissContextMenu(true);
      if (action === 'editCell') startCellEdit(cell);
      else if (action === 'addObservation') openObservationDialog(sid, aid);
      else if (action === 'clearCell') {
        var cid = state.activeCourse;
        var scores = /** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid));
        var assess = getAssessments(cid).find(function (/** @type {FvAssessment} */ a) {
          return a.id === aid;
        });
        if (assess && scores[sid]) {
          // ⌘Z puts it back, as it does for Edit Score, ticks included.
          var clearIds = scoreTagIds(assess, cid);
          var checkIds = getRubricCheckIds(cid, sid, aid);
          var undo = _pushUndo(cid, sid, aid, clearIds);
          undo.checkIds = checkIds;
          // An Advanced Rubric's ticks go with the score, so reopening it
          // doesn't suggest a level for work that has none.
          checkIds.forEach(function (id) {
            Grader.setTick(cid, sid, aid, id, false);
          });
          var hadScore = _undoHadScore(undo) || checkIds.length > 0;
          Grader.clearScore(cid, scores, sid, assess, clearIds);
          _undoSaved(undo);
          clearProfCache();
          render();
          Grader.clearScoreOnServer(cid, sid, aid);
          if (hadScore) _showClearToast(undo);
        }
      } else if (action === 'markMissing' || action === 'excuseCell' || action === 'lateCell') {
        // Same path as the Assignments page's NS / EXC / Late buttons; picking
        // the cell's current status again takes it off.
        var next = action === 'markMissing' ? 'NS' : action === 'excuseCell' ? 'EXC' : 'LATE';
        Grader.setStatus(state.activeCourse, sid, aid, status === next ? null : next);
        clearProfCache();
        render();
      }
      _dismissContextMenu();
    });
  }

  /* The shared capture strip in a dialog, with this cell's student and
     assessment fixed. */
  function openObservationDialog(/** @type {string} */ sid, /** @type {string} */ aid) {
    var cid = state.activeCourse;
    var student = getStudents(cid).find(function (/** @type {FvStudent} */ s) {
      return s.id === sid;
    });
    var assess = getAssessments(cid).find(function (/** @type {FvAssessment} */ a) {
      return a.id === aid;
    });
    if (!student || !assess) return;
    ObsCapture.openDialog({
      cid: cid,
      title: 'Add Observation',
      subtitle: displayName(student) + ' \u00b7 ' + (assess.title || 'Assessment'),
      students: [sid],
      lockStudents: true,
      assessmentId: aid,
      lockAssessment: true,
      draftKey: 'gb-cell|' + sid + '|' + aid,
    });
  }

  /* The cells Mark Blank Cells Missing / Excused set in one column, kept on
     this device so Undo Marking Blank Cells can take them off again. */
  function _bulkStatusUndo(/** @type {string} */ cid, /** @type {string} */ aid) {
    try {
      return /** @type {GradebookStatusMark[]} */ (
        JSON.parse(localStorage.getItem('gb_bulkStatus_' + cid + '_' + aid) || 'null') || []
      );
    } catch (e) {
      return [];
    }
  }
  function _saveBulkStatusUndo(
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {GradebookStatusMark[]} */ list,
  ) {
    try {
      if (list.length) localStorage.setItem('gb_bulkStatus_' + cid + '_' + aid, JSON.stringify(list));
      else localStorage.removeItem('gb_bulkStatus_' + cid + '_' + aid);
    } catch (e) {}
  }

  /* One use of Mark Blank Cells Missing / Excused, for its Undo toast and
     Cmd+Z: true while every cell it marked still holds that status. */
  function _bulkStatusStillSet(/** @type {GradebookBulkUndo} */ undo) {
    if (undo.still) return undo.still(); // a use of the name's menu
    var st = getAssignmentStatuses(undo.cid);
    return undo.statuses.every(function (u) {
      return st[u.sid + ':' + undo.aid] === u.status;
    });
  }

  /* Takes off the statuses one use set, where a cell still holds it, and
     drops them from Undo Marking Blank Cells' list. */
  function _undoBulkStatus(/** @type {GradebookBulkUndo} */ undo) {
    if (undo.back) return undo.back();
    var i = _undoStack.indexOf(undo);
    if (i >= 0) _undoStack.splice(i, 1);
    var st = getAssignmentStatuses(undo.cid);
    undo.statuses.forEach(function (u) {
      var key = u.sid + ':' + undo.aid;
      if (st[key] === u.status) delete st[key];
    });
    Grader.undoMarkBlankCells(undo.cid, undo.aid, st);
    _saveBulkStatusUndo(
      undo.cid,
      undo.aid,
      _bulkStatusUndo(undo.cid, undo.aid).filter(function (u) {
        return !undo.statuses.some(function (x) {
          return x.sid === u.sid && x.status === u.status;
        });
      }),
    );
    if (state._bulkToast === undo) {
      state._bulkToast = null;
      if (typeof dismissUndoToast === 'function') dismissUndoToast();
    }
    clearProfCache();
    if (state._mounted && state.activeCourse === undo.cid) render();
  }
  state._bulkToast = null; // the use the Undo toast on screen is for

  /* Mark Blank Cells Missing / Excused, from the column's menu (the rows on
     screen) and from Class Results' Unmarked list: each of `sids` with
     nothing in the column (no score, no mark, no status) becomes NS
     (counted as 0) or EXC, with an Undo toast and Cmd+Z. */
  function _markBlankCells(/** @type {string} */ aid, /** @type {string} */ next, /** @type {string[]} */ sids) {
    var assess = getAssessments(state.activeCourse).find(function (/** @type {FvAssessment} */ a) {
      return a.id === aid;
    });
    if (!assess) return;
    var statuses = getAssignmentStatuses(state.activeCourse);
    var undo = _bulkStatusUndo(state.activeCourse, aid);
    var marked = /** @type {GradebookStatusMark[]} */ ([]);
    (sids || []).forEach(function (/** @type {string} */ sid) {
      var cell = assessmentCellValue(state.activeCourse, sid, assess);
      if (cell.kind === 'none' && !cell.status && canFillBlank(state.activeCourse, sid, aid, next)) {
        statuses[sid + ':' + aid] = next;
        undo.push({ sid: sid, status: next });
        marked.push({ sid: sid, status: next });
      }
    });
    if (!marked.length) return;
    Grader.markBlankCells(state.activeCourse, aid, statuses);
    _saveBulkStatusUndo(state.activeCourse, aid, undo);
    clearProfCache();
    render();
    // Undo from the toast or Cmd+Z takes off just these.
    var use = /** @type {GradebookBulkUndo} */ ({ cid: state.activeCourse, aid: aid, statuses: marked });
    _undoStack.push(use);
    while (_undoStack.length > 50) _undoStack.shift();
    state._bulkToast = use;
    showUndoToast(
      marked.length +
        (marked.length === 1 ? ' blank cell' : ' blank cells') +
        ' marked ' +
        (next === 'NS' ? 'Missing' : 'Excused'),
      function () {
        _undoBulkStatus(use);
      },
      function () {
        if (state._bulkToast === use) state._bulkToast = null;
      },
      10000,
    );
  }

  function showHeaderContextMenu(
    /** @type {{ clientX: number, clientY: number }} */ e,
    /** @type {HTMLElement} */ header,
  ) {
    _dismissContextMenu();
    var aid = /** @type {string} */ (header.dataset.aid);
    var menu = document.createElement('div');
    menu.className = 'gb-ctx-menu';
    var assess = getAssessments(state.activeCourse).find(function (/** @type {FvAssessment} */ a) {
      return a.id === aid;
    });
    // View Class Results shows the column's Class Average beside it.
    var avgHint = '';
    if (assess && !isDibelsScored(assess)) {
      var colAvg = classColumnAverage(state.activeCourse, state._averageStudents || getStudents(state.activeCourse), {
        assessment: assess,
      });
      if (colAvg) avgHint = 'Avg ' + classColumnAverageText(state.activeCourse, assess, colAvg);
    }
    // Print Rubrics (or Print Scores), as on Class Results and the grader.
    var printLabel = window.RubricPrint ? RubricPrint.printLabel(state.activeCourse, assess) : '';
    // Return N Graded and who is waiting, when the column has drafts (S1-F1).
    var waiting = state._drafts ? GraderWork.draftsReturned(state.activeCourse, aid, _rowIds()) : [];
    // html-safe: the hint is a figure from calc.js, escaped; the drafts line's names go through esc
    menu.innerHTML =
      (waiting.length
        ? '<div class="gb-ctx-note">' +
          esc(GradeState.draftsSentence(state.activeCourse, waiting)) +
          '</div>' +
          _ctxItem('returnDrafts', LINE_ICONS.send, esc(GradeState.returnNGraded(waiting.length)), 'gb-ctx-return') +
          '<div class="gb-ctx-divider"></div>'
        : '') +
      _ctxItem('scoreMode', LINE_ICONS.grade, 'Grade This Assessment') +
      _ctxItem(
        'viewResults',
        LINE_ICONS.results,
        'View Class Results',
        '',
        '',
        avgHint ? '<span class="gb-ctx-hint">' + esc(avgHint) + '</span>' : '',
      ) +
      _ctxItem('editAssess', LINE_ICONS.edit, 'Edit Assessment Details') +
      (printLabel ? _ctxItem('printRubrics', LINE_ICONS.print, esc(printLabel)) : '') +
      '<div class="gb-ctx-divider"></div>' +
      _ctxItem('markUngradedNS', LINE_ICONS.missing, 'Mark Blank Cells Missing') +
      _ctxItem('markUngradedEXC', LINE_ICONS.excused, 'Mark Blank Cells Excused') +
      (_bulkStatusUndo(state.activeCourse, aid).length
        ? _ctxItem('undoBulkStatus', LINE_ICONS.undo, 'Undo Marking Blank Cells')
        : '') +
      gradebookTakeBackHtml(state.activeCourse, aid, /** @type {string[]} */ (_rowIds()), true) +
      '<div class="gb-ctx-divider"></div>' +
      _ctxItem('deleteAssess', LINE_ICONS.trash, 'Delete Assessment', 'gb-ctx-danger');
    // The column stays highlighted while its menu is open, so it is clear
    // which assignment the menu acts on.
    header.classList.add('gb-col-menu');
    /** @type {NodeListOf<HTMLElement>} */ (
      document.querySelectorAll('.gb-scores-cell[data-aid="' + aid + '"]')
    ).forEach(function (cell) {
      cell.classList.add('gb-col-menu');
    });
    _placeContextMenu(menu, e.clientX, e.clientY);
    _wireMenu(menu, header.querySelector('.gb-grid-colhead-label') || header);
    menu.addEventListener('click', function (ev) {
      var item = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (ev.target).closest('[data-ctx]'));
      if (!item) return;
      var action = item.dataset.ctx;
      _dismissContextMenu(true);
      if (action === 'returnDrafts') _returnDrafts(aid);
      else if (action === 'scoreMode') {
        // The grader opens on the top student in the order shown.
        var firstRow = /** @type {HTMLElement | null} */ (document.querySelector('.gb-scores-row[data-sid]'));
        if (firstRow) openGrader(/** @type {string} */ (firstRow.dataset.sid), aid);
      } else if (action === 'viewResults') {
        if (window.ClassResults)
          ClassResults.open(state.activeCourse, aid, {
            from: header.querySelector('.gb-grid-colhead-label') || header,
          });
      } else if (action === 'editAssess') Router.navigate('/assignments?course=' + state.activeCourse + '&edit=' + aid);
      else if (action === 'printRubrics') {
        if (window.RubricPrint) RubricPrint.open(state.activeCourse, aid);
      } else if (action === 'markUngradedNS' || action === 'markUngradedEXC') {
        // Every student row on screen with nothing in this column.
        _markBlankCells(
          aid,
          action === 'markUngradedNS' ? 'NS' : 'EXC',
          /** @type {string[]} */ (
            Array.prototype.map.call(
              document.querySelectorAll('.gb-scores-row[data-sid]'),
              function (/** @type {HTMLElement} */ row) {
                return row.dataset.sid;
              },
            )
          ),
        );
      } else if (action === 'undoBulkStatus') {
        // Takes off only the NS / EXC the bulk items set, and only where the
        // cell still holds that status.
        var st = getAssignmentStatuses(state.activeCourse);
        _bulkStatusUndo(state.activeCourse, aid).forEach(function (u) {
          var key = u.sid + ':' + aid;
          if (st[key] === u.status) delete st[key];
        });
        Grader.undoMarkBlankCells(state.activeCourse, aid, st);
        _saveBulkStatusUndo(state.activeCourse, aid, []);
        clearProfCache();
        render();
      } else if (action === 'deleteAssess') {
        // P7.8: replace native confirm with the in-app dialog so the dialog
        // can spell out irreversibility and stay consistent with other
        // destructive actions in the gradebook.
        // The dialog names the assignment so a click on the wrong column is
        // caught before anything happens.
        var title = assess && assess.title ? assess.title : 'this assessment';
        // A linked copy in another class stays; say so, as Assignments does.
        var copyNote = window.AssessmentCopy && assess ? AssessmentCopy.deleteNote(state.activeCourse, assess) : '';
        // Photos students sent for it go too (S8-F1, Colin's ruling 102). A class
        // whose work this session has not read is read first; if that read fails
        // the dialog says photos go rather than miss them.
        var cid = state.activeCourse;
        _photosBeforeDelete(cid, aid, function (/** @type {number} */ sentPhotos, /** @type {boolean} */ maybe) {
          if (state.activeCourse !== cid) return;
          var sent = sentPhotos
            ? 'the photos ' + sentPhotos + (sentPhotos === 1 ? ' student' : ' students') + ' sent for it.'
            : maybe
              ? 'any photos students sent for it.'
              : '';
          showConfirm(
            'Delete “' + title + '”?',
            sent
              ? 'All scores, statuses, and observations linked to this assessment will be removed, and ' +
                  sent +
                  copyNote +
                  " You can undo this for a few seconds. After that, deleted photos can't come back."
              : 'All scores, statuses, and observations linked to this assessment will be removed.' +
                  copyNote +
                  ' You can undo this for a few seconds.',
            'Delete',
            'danger',
            function () {
              _deleteAssessWithUndo(cid, aid, title);
            },
          );
        });
      }
      _dismissContextMenu();
    });
  }

  /* The same, read from the server first when this session has not read the
     class's work (readStudentWorkForDelete: Send Work off reads nothing
     else); then(count, maybe), maybe true when that read failed. At once
     when nothing needs reading. */
  function _photosBeforeDelete(
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {(count: number, maybe: boolean) => void} */ then,
  ) {
    var read = typeof readStudentWorkForDelete === 'function' ? readStudentWorkForDelete(cid) : null;
    if (!read) return then(_studentsWithSentPhotos(cid, aid), false);
    return read.then(function (/** @type {{ known?: boolean } | null} */ res) {
      return then(_studentsWithSentPhotos(cid, aid), !(res && res.known));
    });
  }

  /* S8-F1: how many students have photos sent for `aid`, which Delete
     Assessment deletes with it: students not pages, whoever sent it
     (CmStudentPage.studentsWithPhotos, the one question). 0, and the dialog
     reads as it always has, while the class's build switch is off or nothing
     has been sent. Send Work is not asked: photos sent before it was turned
     off are still deleted. */
  function _studentsWithSentPhotos(/** @type {string} */ cid, /** @type {string} */ aid) {
    if (!aid || typeof CmStudentPage === 'undefined' || !CmStudentPage.studentsWithPhotos) return 0;
    return Object.keys(CmStudentPage.studentsWithPhotos(cid, aid)).length;
  }

  /* Delete Assignment hides the column and offers Undo (the toast's button or
     Cmd/Ctrl+Z). The delete reaches the data layer only when the toast closes
     without Undo: it times out, another toast replaces it, or the page is left. */
  var _pendingDeleteAids = /** @type {Record<string, string>} */ ({}); // aid → cid, hidden until the Undo window closes
  var DELETE_UNDO_MS = 10000;
  state._mounted = false;

  function _deleteAssessWithUndo(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string} */ title) {
    if (_pendingDeleteAids[aid]) return;
    _pendingDeleteAids[aid] = cid;
    render();
    var settled = false;
    showUndoToast(
      'Deleted “' + title + '”',
      function () {
        if (settled) return;
        settled = true;
        delete _pendingDeleteAids[aid];
        if (state._mounted && state.activeCourse === cid) render();
      },
      function () {
        if (settled) return;
        settled = true;
        delete _pendingDeleteAids[aid];
        _commitDeleteAssess(cid, aid);
        if (state._mounted && state.activeCourse === cid) render();
      },
      DELETE_UNDO_MS,
    );
  }

  // Closing the tab inside the undo window still deletes.
  if (typeof window.addEventListener === 'function')
    window.addEventListener('pagehide', function () {
      if (Object.keys(_pendingDeleteAids).length && typeof dismissUndoToast === 'function') dismissUndoToast();
    });

  function _commitDeleteAssess(/** @type {string} */ cid, /** @type {string} */ aid) {
    var assessments = getAssessments(cid).filter(function (/** @type {FvAssessment} */ a) {
      return a.id !== aid;
    });
    saveAssessments(cid, assessments);
    var scores = /** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid));
    Object.keys(scores).forEach(function (sid) {
      scores[sid] = scores[sid].filter(function (e) {
        return e.assessmentId !== aid;
      });
    });
    Grader.deleteAssessmentScores(cid, aid, scores);
    // P6.5: previously this branch only cleaned scores+assessments,
    // leaving status pills + observations orphaned in LS and on the
    // server. Mirror page-assignments.js's deleteAssess so the two
    // delete entry points produce the same canonical end state.
    var statuses = getAssignmentStatuses(cid);
    var statusChanged = false;
    Object.keys(statuses).forEach(function (k) {
      if (k.endsWith(':' + aid)) {
        delete statuses[k];
        statusChanged = true;
      }
    });
    if (statusChanged) Grader.deleteAssessmentStatuses(cid, aid, statuses);
    deleteAssessmentObservations(cid, aid);
    clearProfCache();
  }

  /* ── Scores tab: column-focus score mode ────────────────── */
  function enterScoreMode(/** @type {string} */ assessmentId) {
    state._scoreMode = { assessmentId: assessmentId, studentIdx: 0 };
    render();
    setTimeout(function () {
      var firstCell = /** @type {HTMLElement | null} */ (document.querySelector('.gb-scores-cell.gb-scores-focus'));
      if (firstCell) startCellEdit(firstCell);
    }, 50);
    // Click anywhere outside the active column exits score mode
    setTimeout(function () {
      document.addEventListener('mousedown', _scoreModeClickAway);
    }, 100);
  }

  function _scoreModeClickAway(/** @type {MouseEvent} */ e) {
    if (!state._scoreMode) {
      document.removeEventListener('mousedown', _scoreModeClickAway);
      return;
    }
    // If clicking a cell in the same column, stay in score mode
    var cell = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('.gb-scores-cell'));
    if (cell && cell.dataset.aid === state._scoreMode.assessmentId) return;
    // Clicking anywhere else exits score mode
    _flushActiveScoreEditor();
    exitScoreMode();
  }

  function exitScoreMode() {
    state._scoreMode = null;
    document.removeEventListener('mousedown', _scoreModeClickAway);
    render();
  }

  function advanceScoreMode() {
    if (!state._scoreMode) return;
    state._scoreMode.studentIdx++;
    render();
    setTimeout(function () {
      var target = /** @type {HTMLElement | null} */ (document.querySelector('.gb-scores-cell.gb-scores-focus'));
      if (target) startCellEdit(target);
      // If no focus cell found (past last student), just stay in column mode
      // User clicks away to exit
    }, 50);
  }

  /* ── Scores tab: inline cell editing ────────────────────── */
  /* Clicking a score opens the Assignments page's grader for that student
     and assessment in a dialog: the rubric, Complete/Incomplete, points or
     levels, whichever the work uses. Previous/Next steps through the rows
     in the order shown; closing redraws the gradebook. While it is open the
     gradebook's own listeners stand aside (_graderOpen). */
  /* The grader steps through the students shown, in their order. The cell
     stays selected when it closes, so the keyboard carries on from it. */
  /**
   * @param {string} sid
   * @param {string} aid
   * @param {HTMLElement} [cell]
   */
  function openGrader(sid, aid, cell) {
    if (!window.PageAssignments || !sid || !aid) return;
    var ids = /** @type {string[]} */ (
      Array.prototype.map.call(
        document.querySelectorAll('#gb-data tr[data-sid]'),
        function (/** @type {HTMLElement} */ row) {
          return row.dataset.sid;
        },
      )
    );
    var key = _cellKey(cell);
    _hideTip();
    PageAssignments.openGrader(state.activeCourse, aid, sid, {
      studentIds: ids,
      // Closing selects the cell of the student the grader ended on.
      onClose: function (/** @type {string} */ lastSid) {
        _redraw();
        var at = key ? Object.assign({}, key) : { scores: state.viewMode === 'scores', aid: aid, sid: sid, tid: '' };
        if (lastSid) at.sid = lastSid;
        var back =
          _findCell(at) ||
          /** @type {HTMLElement | null} */ (
            document.querySelector(
              '#gb-data tr[data-sid="' +
                CSS.escape(at.sid) +
                '"] td[data-aid="' +
                CSS.escape(aid) +
                '"][data-sid="' +
                CSS.escape(at.sid) +
                '"]',
            )
          );
        if (back) _selectCell(back);
      },
    });
  }
  /* Draw again after a change that may be anywhere (the grader closing):
     only the parts that differ are written (GradebookChrome.patch). */
  function _redraw() {
    clearProfCache();
    var b = _build();
    if (GradebookChrome.patch(/** @type {any} */ (state._drawn), /** @type {any} */ (b)) < 0) return _paint(b);
    state._drawn = b;
    if (window.ClassResults && ClassResults.isOpen()) ClassResults.refresh();
  }
  function _graderOpen() {
    return !!(window.PageAssignments && PageAssignments.graderOpen());
  }

  function startCellEdit(/** @type {HTMLElement} */ td) {
    if (td.querySelector('.gb-scores-input')) return;
    var cid = state.activeCourse;
    var aid = /** @type {string} */ (td.dataset.aid);
    var sid = /** @type {string} */ (td.dataset.sid);
    var assess = getAssessments(cid).find(function (/** @type {FvAssessment} */ a) {
      return a.id === aid;
    });
    if (!assess) return;
    // Rubric work is scored criterion by criterion, and Complete/Incomplete
    // has two marks, so neither takes a typed number: they open the grader.
    if (isCompletionScored(assess) || (!isPointsScored(assess) && (assess.rubricId || assess.rubric_id))) {
      openGrader(sid, aid, td);
      return;
    }
    var tagIds = scoreTagIds(assess, cid);
    var studentScores = /** @type {FvScoreEntry[]} */ (getScores(cid)[sid] || []);
    // Get current average for display
    var tagScores = tagIds
      .map(function (/** @type {string} */ tid) {
        var e = studentScores.find(function (e) {
          return e.assessmentId === aid && e.tagId === tid;
        });
        return e ? /** @type {number} */ (scoreModValue(e)) : 0;
      })
      .filter(function (/** @type {number} */ v) {
        return v > 0;
      });
    var currentVal =
      tagScores.length > 0
        ? tagScores.reduce(function (/** @type {number} */ a, /** @type {number} */ b) {
            return a + b;
          }, 0) / tagScores.length
        : 0;

    // A points assessment is edited as its points (33.5 of 40), not a level.
    var isPts = isPointsScored(assess);
    var maxPts = (isPts && pointsPossibleFor(cid, sid, assess)) || pieceTotal(assess) || 100;
    var span = /** @type {HTMLElement | null} */ (td.querySelector('.gb-scores-val'));
    if (span) span.style.display = 'none';
    var inp = document.createElement('input');
    inp.type = 'number';
    inp.step = isPts ? 'any' : '1';
    inp.min = isPts ? '0' : '1';
    inp.max = isPts ? String(maxPts * POINTS_EXTRA_CREDIT_FACTOR) : '4';
    if (isPts) inp.inputMode = 'decimal';
    inp.className = 'gb-scores-input';
    var currentPts = isPts ? getPointsScore(cid, sid, aid) : null;
    if (isPts) inp.value = currentPts != null ? formatPoints(currentPts) : '';
    else inp.value = currentVal > 0 ? String(roundLevel(currentVal)) : '';
    td.appendChild(inp);
    inp.focus();
    inp.select();
    // What the cell opened with. A Scores cell shows one value for the whole
    // assessment (the average of its competencies), so writing it back
    // unchanged would flatten each competency's own score and +/−.
    var openedValue = inp.value;

    function save() {
      // A number box reads a typo ("8..5", "7-", any letter in Safari) as
      // blank. It isn't one: the saved score stays.
      if (inp.validity && inp.validity.badInput) return;
      var typed = String(inp.value).trim();
      var val = isPts ? parsePointsInput(typed, maxPts) : Number(typed);
      // Only a blank box clears: null for points (where 0 is a score), 0 for
      // levels. Anything else that isn't a score (a typo, 3.5 or 9 as a
      // proficiency) leaves the saved score alone.
      if (typed === '') val = isPts ? null : 0;
      else if (isPts ? val == null || isNaN(val) : !(val >= 1 && val <= 4 && Number.isInteger(val))) return;
      var undo = _pushUndo(cid, sid, aid, tagIds);
      // Apply score to all tags in this assessment. A save this device
      // couldn't keep shows on the sync dot (data.js), not here.
      if (isPts) {
        // One value for the whole assessment, mirrored onto each competency.
        Grader.setPoints(cid, sid, aid, val);
      } else {
        tagIds.forEach(function (/** @type {string} */ tid) {
          Grader.typeLevel(cid, sid, aid, tid, val, assess.date || courseToday(cid), scoreTypeFor(assess), '');
        });
      }
      _undoSaved(undo);
      return true;
    }

    // After a save, the student's row (_redrawStudent), or else everything;
    // nothing saved leaves the grid as it is.
    function redraw(/** @type {boolean | undefined} */ saved) {
      if (saved && !_redrawStudent(sid, aid)) render();
    }

    function commit(/** @type {string | null} */ navDir) {
      var saved = inp.value !== openedValue && save();
      clearProfCache();
      inp.remove();
      if (span) span.style.display = '';
      if (state._scoreMode) {
        advanceScoreMode();
        return;
      }
      // Navigate to adjacent cell
      if (navDir) {
        // Capture data attributes BEFORE re-render destroys DOM
        var row = /** @type {HTMLTableRowElement} */ (td.closest('tr'));
        var cells = /** @type {HTMLElement[]} */ (Array.from(row.querySelectorAll('.gb-scores-cell')));
        var colIdx = cells.indexOf(td);
        var rows = /** @type {HTMLElement[]} */ (Array.from(document.querySelectorAll('.gb-scores-row')));
        var rowIdx = rows.indexOf(row);
        /** @type {string | null | undefined} */
        var targetAid = null,
          targetSid = /** @type {string | null | undefined} */ (null);
        if (navDir === 'right' && colIdx < cells.length - 1) {
          targetAid = cells[colIdx + 1].dataset.aid;
          targetSid = cells[colIdx + 1].dataset.sid;
        } else if (navDir === 'left' && colIdx > 0) {
          targetAid = cells[colIdx - 1].dataset.aid;
          targetSid = cells[colIdx - 1].dataset.sid;
        } else if (navDir === 'down' && rowIdx < rows.length - 1) {
          var nextCells = /** @type {NodeListOf<HTMLElement>} */ (rows[rowIdx + 1].querySelectorAll('.gb-scores-cell'));
          if (nextCells[colIdx]) {
            targetAid = nextCells[colIdx].dataset.aid;
            targetSid = nextCells[colIdx].dataset.sid;
          }
        }
        if (targetAid && targetSid) {
          redraw(saved);
          setTimeout(function () {
            var newCell = /** @type {HTMLElement | null} */ (
              document.querySelector('.gb-scores-cell[data-aid="' + targetAid + '"][data-sid="' + targetSid + '"]')
            );
            if (newCell) startCellEdit(newCell);
          }, 30);
          return;
        }
      }
      var commitKey = _refocusAfterCommit ? _cellKey(td) : null;
      redraw(saved);
      var commitBack = commitKey && _findCell(commitKey);
      if (commitBack) _selectCell(commitBack);
    }

    var _refocusAfterCommit = false;
    /** @type {string | null} */
    var _navDir = null; // 'down' | 'right' | null
    var _cancelled = false; // Escape: removing the input blurs it, and blur saves
    inp.addEventListener('blur', function (ev) {
      if (_cancelled) return;
      // Focus going nowhere (Return or Tab at a row's end, a click on the
      // page) comes back to the cell; a click on another control keeps it.
      _refocusAfterCommit = !ev || !ev.relatedTarget;
      commit(_navDir);
    });
    inp.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        _navDir = 'down';
        inp.blur();
      } else if (ev.key === 'Tab') {
        ev.preventDefault();
        _navDir = ev.shiftKey ? 'left' : 'right';
        inp.blur();
      } else if (ev.key === 'Escape') {
        _cancelled = true;
        var escKey = _cellKey(td);
        inp.remove();
        if (span) span.style.display = '';
        exitScoreMode();
        // The cell keeps the keyboard, as after the grader.
        var escBack = escKey && _findCell(escKey);
        if (escBack) _selectCell(escBack);
      }
    });
  }

  /* ── Keyboard Navigation ────────────────────────────────── */
  function kbAdvanceDown(/** @type {HTMLElement} */ table, /** @type {HTMLElement} */ focused) {
    var rows = table.querySelectorAll('tbody tr:not(.gb-stats-row)');
    var colsPerRow = rows[0] ? rows[0].querySelectorAll('td.gb-score').length : 0;
    if (colsPerRow === 0) return;
    var curRow = -1,
      curCol = -1;
    rows.forEach(function (r, ri) {
      r.querySelectorAll('td.gb-score').forEach(function (c, ci) {
        if (c === focused) {
          curRow = ri;
          curCol = ci;
        }
      });
    });
    if (curRow < 0) return;
    var newRow = Math.min(curRow + 1, rows.length - 1);
    if (newRow === curRow) return;
    var newCell = rows[newRow]
      ? /** @type {HTMLElement} */ (rows[newRow].querySelectorAll('td.gb-score')[curCol])
      : null;
    if (newCell) _selectCell(newCell);
  }

  function _handleKeydown(/** @type {FvDomEvent<KeyboardEvent>} */ e) {
    if (_graderOpen()) return;
    // The filter panel's and ⋯'s keys: Escape, the arrows.
    if (GradebookToolbar.keydown(e)) return;
    // Escape closes a tooltip first (WCAG 1.4.13: dismissible without moving).
    if (e.key === 'Escape' && state._tipSource) _hideTip();
    // Escape in the search box clears it; the box keeps the focus.
    if (e.key === 'Escape' && e.target.matches && e.target.matches('.gb-search-input') && state.searchText) {
      e.preventDefault();
      onSearch('', 0);
      return;
    }
    // Cmd+Z undoes the last score in either view; in a text field it stays
    // the field's own undo.
    var inTextField =
      e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable === true;
    // While a deleted assignment can still be brought back, Cmd+Z does that first.
    if (
      (e.metaKey || e.ctrlKey) &&
      e.key === 'z' &&
      !e.shiftKey &&
      !inTextField &&
      Object.keys(_pendingDeleteAids).length &&
      typeof executeUndo === 'function'
    ) {
      e.preventDefault();
      executeUndo();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !e.shiftKey && !inTextField && _undoStack.length > 0) {
      e.preventDefault();
      var undo = _takeUndo();
      if (!undo) return;
      if (undo.statuses) {
        _undoBulkStatus(undo);
        return;
      }
      _restoreUndo(undo);
      return;
    }
    if (_colheadKeys(e)) return;
    // Keys on a competency header move along the headers (_handleHeaderKeys), not the grid.
    if (e.target.closest && e.target.closest('.gb-grid-tag-header')) return;
    // → on a student's name goes to their first score; ← on a first score
    // goes back to the name.
    if (_nameCellArrow(e)) return;
    if (state.viewMode === 'scores') {
      _scoresKeydown(e);
      return;
    }
    if (state.viewMode !== 'detailed') return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
    // Keys on a focused link or button (a student's name, the toolbar) are
    // theirs: Tab moves on and Enter follows the link, not the grid.
    if (e.target.closest && e.target.closest('a[data-href], button')) return;
    var table = /** @type {HTMLElement | null} */ (document.querySelector('.gb-table'));
    if (!table) return;
    var rows = /** @type {NodeListOf<HTMLElement>} */ (table.querySelectorAll('tbody tr:not(.gb-stats-row)'));
    if (rows.length === 0) return;
    var colsPerRow = rows[0].querySelectorAll('td.gb-score').length;
    if (colsPerRow === 0) return;
    var focused = /** @type {HTMLElement | null} */ (table.querySelector('.gb-focus'));
    if (!focused && !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Enter', 'Tab'].includes(e.key)) return;
    if (!focused && ['ArrowDown', 'ArrowRight', 'Tab'].includes(e.key)) {
      e.preventDefault();
      var first = /** @type {HTMLElement | null} */ (rows[0] ? rows[0].querySelector('td.gb-score') : null);
      if (first) _selectCell(first);
      return;
    }
    if (!focused) return;
    var curRow = -1,
      curCol = -1;
    rows.forEach(function (r, ri) {
      r.querySelectorAll('td.gb-score').forEach(function (c, ci) {
        if (c === focused) {
          curRow = ri;
          curCol = ci;
        }
      });
    });
    if (curRow < 0) return;
    var newRow = curRow,
      newCol = curCol;
    if (e.key === 'ArrowRight' || (e.key === 'Tab' && !e.shiftKey)) {
      e.preventDefault();
      newCol++;
      if (newCol >= colsPerRow) {
        newCol = 0;
        newRow++;
      }
      if (newRow >= rows.length) {
        newRow = rows.length - 1;
        newCol = colsPerRow - 1;
      }
    } else if (e.key === 'ArrowLeft' || (e.key === 'Tab' && e.shiftKey)) {
      e.preventDefault();
      newCol--;
      if (newCol < 0) {
        newCol = colsPerRow - 1;
        newRow--;
      }
      if (newRow < 0) {
        newRow = 0;
        newCol = 0;
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      newRow = Math.min(curRow + 1, rows.length - 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      newRow = Math.max(curRow - 1, 0);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      focused.click();
      return;
    } else if (e.key === 'Escape') {
      _clearSelection();
      return;
    } else if (
      !focused.dataset.kb &&
      (['+', '=', '-', '_', 'Backspace', 'Delete'].includes(e.key) || /^[0-9]$/.test(e.key))
    ) {
      // A competency of rubric work is scored on the rubric: Enter or a
      // click opens the grader (editScoreCell), and typed scores do nothing;
      // the cell says so.
      e.preventDefault();
      _showCellTip(focused, 'Scored on the rubric. Press Return to open it.');
      return;
    } else if (['+', '=', '-', '_'].includes(e.key)) {
      e.preventDefault();
      if (focused.dataset.pts !== '1') toggleCellMod(focused, e.key === '+' || e.key === '=' ? 1 : -1);
      return;
    } else if (focused.dataset.cmp === '1' && ['c', 'C', '1', 'i', 'I', 'x', 'X'].includes(e.key)) {
      // Complete/Incomplete cell: C or 1 marks Complete, I or X marks Incomplete.
      e.preventDefault();
      var marked = setCellCompletion(focused, ['c', 'C', '1'].includes(e.key) ? 'complete' : 'incomplete');
      if (marked) kbAdvanceDown(/** @type {HTMLElement} */ (document.querySelector('.gb-table')), marked);
      return;
    } else if (
      ['1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(e.key) ||
      // On points work 0 is a score, typed like any other digit; on a level
      // it clears (below).
      (e.key === '0' && _cellPointsAssess(focused))
    ) {
      var ptsAssess = _cellPointsAssess(focused);
      if (ptsAssess) {
        e.preventDefault();
        showPointsInput(focused, ptsAssess);
        var pi = /** @type {HTMLInputElement | null} */ (focused.querySelector('.gb-pts-input'));
        if (pi) {
          pi.value = e.key;
          pi.dispatchEvent(new Event('input'));
        }
        return;
      }
      if (!['1', '2', '3', '4'].includes(e.key)) return;
      e.preventDefault();
      var val = parseInt(e.key, 10);
      var aid = focused.dataset.aid;
      var tid = focused.dataset.tid;
      var sid = focused.dataset.sid;
      if (aid && tid && sid) {
        var assess = getAssessments(state.activeCourse).find(function (/** @type {FvAssessment} */ a) {
          return a.id === aid;
        });
        // Every key the cell writes, as a click does (a criterion's
        // competencies in Criteria mode).
        var keys = _cellScoreKeys(focused);
        var keyUndo = _pushUndo(state.activeCourse, sid, aid, keys);
        keys.forEach(function (key) {
          Grader.typeLevel(
            state.activeCourse,
            /** @type {string} */ (sid),
            /** @type {string} */ (aid),
            key,
            val,
            assess ? assess.date : courseToday(state.activeCourse),
            scoreTypeFor(assess),
            '',
          );
        });
        _undoSaved(keyUndo);
        focused = /** @type {HTMLElement | null} */ (_redrawCompetencyCell(focused));
        table = /** @type {HTMLElement | null} */ (document.querySelector('.gb-table'));
      }
      if (focused && table) kbAdvanceDown(table, focused);
      return;
    } else if (e.key === '0' || e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      var aid = focused.dataset.aid;
      var tid = focused.dataset.tid;
      var sid = focused.dataset.sid;
      if (aid && sid && focused.dataset.cmp === '1') {
        setCellCompletion(focused, null);
        var cmpUndo = /** @type {GradebookScoreUndo} */ (_undoStack[_undoStack.length - 1]);
        if (cmpUndo && cmpUndo.aid === aid && cmpUndo.sid === sid && _undoHadScore(cmpUndo)) _showClearToast(cmpUndo);
        return;
      }
      if (aid && sid) {
        var assess = getAssessments(state.activeCourse).find(function (/** @type {FvAssessment} */ a) {
          return a.id === aid;
        });
        /** @type {GradebookScoreUndo | null} */
        var clearUndo = null;
        if (focused.dataset.pts === '1') {
          clearUndo = _pushUndo(state.activeCourse, sid, aid, assess ? scoreTagIds(assess, state.activeCourse) : []);
          Grader.setPoints(state.activeCourse, sid, aid, null);
          _undoSaved(clearUndo);
        } else if (tid) {
          var clearKeys = _cellScoreKeys(focused);
          clearUndo = _pushUndo(state.activeCourse, sid, aid, clearKeys);
          clearKeys.forEach(function (key) {
            Grader.typeLevel(
              state.activeCourse,
              /** @type {string} */ (sid),
              /** @type {string} */ (aid),
              key,
              0,
              assess ? assess.date : courseToday(state.activeCourse),
              scoreTypeFor(assess),
              '',
            );
          });
          _undoSaved(clearUndo);
        }
        _redrawCompetencyCell(focused);
        if (clearUndo && _undoHadScore(clearUndo)) _showClearToast(clearUndo);
      }
      return;
    } else return;
    var newCell = rows[newRow]
      ? /** @type {HTMLElement} */ (rows[newRow].querySelectorAll('td.gb-score')[newCol])
      : null;
    if (newCell) _selectCell(newCell);
  }

  /* ── Tooltip ─────────────────────────────────────────────── */
  state._nameTipTimer = undefined;
  function _handleMouseover(/** @type {FvDomEvent<MouseEvent>} */ e) {
    if (_graderOpen()) return;
    var name = /** @type {HTMLElement} */ (e.target.closest('.gb-grid-rowhead-name'));
    if (name) {
      // A short pause first, so moving across the names doesn't flash cards.
      if (name !== state._tipSource) {
        clearTimeout(state._nameTipTimer);
        state._nameTipTimer = setTimeout(function () {
          if (name.isConnected && name.matches(':hover')) _showNameTip(name);
        }, 400);
      }
      return;
    }
    var avgCell = /** @type {HTMLElement | null} */ (
      e.target.closest('#gb-data .gb-stats-row td[data-action="classResults"]')
    );
    if (avgCell) {
      if (avgCell !== state._tipSource) _showAvgTip(avgCell);
      return;
    }
    var assessGroup = /** @type {HTMLElement | null} */ (e.target.closest('.gb-grid-assess-group'));
    if (assessGroup) {
      _showAssessTitleTip(assessGroup);
      return;
    }
    var codeHead = /** @type {HTMLElement | null} */ (e.target.closest('.gb-grid-tag-header'));
    if (codeHead && codeHead !== state._tipSource) _showCodeTip(codeHead);
  }

  /* The Class Average card: above the cell (the row is at the foot of the
     grid), below it when there is no room. Not while Class Results is open
     on that column; DIBELS work has no card. */
  function _showAvgTip(/** @type {HTMLElement} */ td) {
    var gbTip = document.getElementById('gb-tooltip');
    if (!gbTip || !window.ClassResults) return;
    var aid = td.dataset.aid;
    if (ClassResults.isOpen() && td.classList.contains('cr-is-open')) return;
    var a = getAssessments(state.activeCourse).find(function (/** @type {FvAssessment} */ x) {
      return x.id === aid;
    });
    var tipHtml = a
      ? ClassResults.cardHtml(state.activeCourse, state._averageStudents || getStudents(state.activeCourse), a)
      : '';
    if (!tipHtml) return;
    gbTip.className = 'gb-tip-avg';
    // html-safe: ClassResults.cardHtml escapes every string; figures come from calc.js.
    gbTip.innerHTML = tipHtml;
    gbTip.style.display = 'block';
    state._tipSource = td;
    var rect = td.getBoundingClientRect();
    var h = gbTip.offsetHeight;
    var w = gbTip.offsetWidth;
    var top = rect.top - h - 6;
    if (top < 8) top = rect.bottom + 6;
    if (top + h > window.innerHeight - 8) top = Math.max(8, window.innerHeight - h - 8);
    var left = rect.left + rect.width / 2 - w / 2;
    if (left < 8) left = 8;
    if (left + w > window.innerWidth - 8) left = Math.max(8, window.innerWidth - w - 8);
    gbTip.style.left = left + 'px';
    gbTip.style.top = top + 'px';
  }

  /* A competency code's header: at once, the code, its wording and its group
     (a criterion column: its whole name). */
  function _showCodeTip(/** @type {HTMLElement} */ head) {
    var gbTip = document.getElementById('gb-tooltip');
    if (!gbTip || !head.dataset.tipText) return;
    var code = head.dataset.tipCode;
    var group = head.dataset.tipGroup;
    gbTip.className = 'dark';
    // The I Can statements of each competency behind the column, named when
    // there are several (a rubric criterion on two competencies).
    var cid = state.activeCourse;
    var tags = String(head.dataset.tipTags || '')
      .split(',')
      .filter(Boolean)
      .map(function (id) {
        return getTagById(cid, id);
      })
      .filter(function (/** @type {FvTag} */ t) {
        return t && (t.i_can_statements || []).some(Boolean);
      });
    var icans = tags
      .map(function (/** @type {FvTag} */ t) {
        return (
          (tags.length > 1 ? '<div class="gb-code-tip-sub">' + esc(_tagShortCode(t) || t.label || '') + '</div>' : '') +
          '<ul class="gb-code-tip-icans">' +
          /** @type {string[]} */ (t.i_can_statements)
            .filter(Boolean)
            .map(function (/** @type {string} */ x) {
              return '<li>' + esc(x) + '</li>';
            })
            .join('') +
          '</ul>'
        );
      })
      .join('');
    // html-safe: code, wording, group and every I Can statement through esc
    gbTip.innerHTML =
      '<div class="gb-code-tip">' +
      (code ? '<strong>' + esc(code) + '</strong> ' : '') +
      esc(head.dataset.tipText) +
      (group ? '<div class="gb-code-tip-group">' + esc(group) + '</div>' : '') +
      icans +
      '</div>';
    gbTip.style.display = 'block';
    state._tipSource = head;
    var rect = head.getBoundingClientRect();
    var left = rect.left + rect.width / 2 - gbTip.offsetWidth / 2;
    if (left < 8) left = 8;
    if (left + gbTip.offsetWidth > window.innerWidth - 8) left = window.innerWidth - gbTip.offsetWidth - 8;
    gbTip.style.left = left + 'px';
    // A long I Can list stays inside the window.
    var top = rect.bottom + 6;
    if (top + gbTip.offsetHeight > window.innerHeight - 8)
      top = Math.max(8, window.innerHeight - gbTip.offsetHeight - 8);
    gbTip.style.top = top + 'px';
  }

  // The card on a student's name (GradebookChrome.showNameTip).
  function _showNameTip(/** @type {HTMLElement} */ name) {
    if (GradebookChrome.showNameTip(name, state.activeCourse)) state._tipSource = name;
  }

  // Show Only This Student in the name's menu; no `sid` shows everyone. The address follows, for a reload.
  /** @param {string} [sid] */
  function _showOnly(sid) {
    state.filterStudentIds = sid ? [sid] : [];
    Router.setUrl('/gradebook?course=' + state.activeCourse + (sid ? '&students=' + sid : ''));
    render();
  }

  // A click or right-click on a name opens its menu (gradebook-student-menu.js), as a column's title does.
  function _studentMenu(/** @type {MouseEvent} */ e, /** @type {HTMLElement} */ name) {
    e.preventDefault();
    clearTimeout(state._nameTipTimer);
    _hideTip();
    GradebookStudentMenu.open(e, name, {
      cid: state.activeCourse,
      item: _ctxItem,
      place: _placeContextMenu,
      wire: _wireMenu,
      dismiss: _dismissContextMenu,
      undoStack: _undoStack,
      only: state.filterStudentIds,
      showOnly: _showOnly,
      redraw: function (/** @type {string} */ cid) {
        if (state._mounted && state.activeCourse === cid) render();
      },
    });
  }

  /* A Competencies-view header clamps its title to two lines; hovering the
     header or focusing its link shows the whole title. */
  function _showAssessTitleTip(/** @type {HTMLElement} */ group) {
    var gbTip = document.getElementById('gb-tooltip');
    var link = group.querySelector('.gb-assess-title');
    if (!gbTip || !link || link.scrollHeight <= link.clientHeight + 1) return;
    gbTip.className = 'dark';
    gbTip.textContent = link.textContent;
    gbTip.style.display = 'block';
    state._tipSource = group;
    var rect = group.getBoundingClientRect();
    var left = rect.left + rect.width / 2 - gbTip.offsetWidth / 2;
    if (left < 8) left = 8;
    if (left + gbTip.offsetWidth > window.innerWidth - 8) left = window.innerWidth - gbTip.offsetWidth - 8;
    gbTip.style.left = left + 'px';
    gbTip.style.top = rect.bottom + 6 + 'px';
  }

  /* ← and → move between the competency headers, carrying the one Tab stop
     with the focus, so Tab reaches the score grid after a single header. */
  // The header that holds the Tab stop, kept across redraws.
  /* Keys on a Scores column title: ← → Home End move along the titles,
     Return, Space, Shift+F10 or the Menu key open the column's menu. True
     when the key was used. */
  state._colheadStopAid = null;
  function _colheadKeys(/** @type {FvDomEvent<KeyboardEvent>} */ e) {
    var label = /** @type {HTMLElement | null} */ (
      e.target.closest && e.target.closest('#gb-colheads .gb-grid-colhead-label')
    );
    if (!label) return false;
    var head = /** @type {HTMLElement} */ (label.closest('.gb-grid-colhead'));
    if (e.key === 'Enter' || e.key === ' ' || (e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
      e.preventDefault();
      var r = label.getBoundingClientRect();
      showHeaderContextMenu({ clientX: r.left + r.width / 2, clientY: r.bottom }, head);
      return true;
    }
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(e.key) < 0) return false;
    var labels = /** @type {HTMLElement[]} */ (
      Array.prototype.slice.call(document.querySelectorAll('#gb-colheads .gb-grid-colhead-label'))
    );
    var at = labels.indexOf(label);
    var to = e.key === 'Home' ? 0 : e.key === 'End' ? labels.length - 1 : e.key === 'ArrowRight' ? at + 1 : at - 1;
    e.preventDefault();
    var next = labels[to];
    if (!next || next === label) return true;
    _focusColhead(next);
    return true;
  }
  function _focusColhead(/** @type {HTMLElement} */ label) {
    /** @type {NodeListOf<HTMLElement>} */ (
      document.querySelectorAll('#gb-colheads .gb-grid-colhead-label[tabindex="0"]')
    ).forEach(function (el) {
      if (el !== label) el.tabIndex = -1;
    });
    label.tabIndex = 0;
    var head = /** @type {HTMLElement | null} */ (label.closest('.gb-grid-colhead'));
    state._colheadStopAid = head ? head.dataset.aid : null;
    label.focus({ preventScroll: true });
    // The header row follows the grid's scroll, so the grid scrolls to it.
    var data = document.getElementById('gb-data');
    var colheads = document.getElementById('gb-colheads');
    if (data && colheads && head) {
      var box = colheads.getBoundingClientRect();
      var r = head.getBoundingClientRect();
      if (r.right > box.right) data.scrollLeft += r.right - box.right + 8;
      else if (r.left < box.left) data.scrollLeft -= box.left - r.left + 8;
    }
  }

  state._headerStop = 0;
  function _handleHeaderKeys(/** @type {FvDomEvent<KeyboardEvent>} */ e) {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(e.key) < 0) return;
    var head = /** @type {HTMLElement | null} */ (e.target.closest && e.target.closest('.gb-grid-tag-header'));
    if (!head) return;
    var heads = /** @type {HTMLElement[]} */ (
      Array.prototype.slice.call(
        /** @type {HTMLElement} */ (head.parentElement).querySelectorAll('.gb-grid-tag-header'),
      )
    );
    var at = heads.indexOf(head);
    var to = e.key === 'Home' ? 0 : e.key === 'End' ? heads.length - 1 : e.key === 'ArrowRight' ? at + 1 : at - 1;
    var next = heads[to];
    e.preventDefault();
    if (!next || next === head) return;
    head.setAttribute('tabindex', '-1');
    next.setAttribute('tabindex', '0');
    state._headerStop = to;
    // The header row follows the score grid's scroll (a transform), so the
    // grid scrolls to bring the header into view rather than the row itself.
    next.focus({ preventScroll: true });
    var data = document.getElementById('gb-data');
    var colheads = document.getElementById('gb-colheads');
    if (data && colheads) {
      var box = colheads.getBoundingClientRect();
      var r = next.getBoundingClientRect();
      if (r.right > box.right) data.scrollLeft += r.right - box.right + 8;
      else if (r.left < box.left) data.scrollLeft -= box.left - r.left + 8;
    }
  }

  function _hideTip() {
    var gbTip = document.getElementById('gb-tooltip');
    if (gbTip) {
      gbTip.style.display = 'none';
      gbTip.className = '';
    }
    state._tipSource = null;
  }

  function _handleFocusin(/** @type {FvDomEvent<FocusEvent>} */ e) {
    if (_graderOpen()) return;
    if (!e.target.closest) return;
    // Tabbing into a grid selects the cell that takes the focus.
    var cell = /** @type {HTMLElement | null} */ (e.target.closest('#gb-data td[data-aid][data-sid]'));
    if (cell) {
      if (!cell.classList.contains('gb-focus')) _selectCell(cell, false);
      return;
    }
    var name = /** @type {HTMLElement | null} */ (e.target.closest('.gb-grid-rowhead-name'));
    if (name) {
      _showNameTip(name);
      return;
    }
    var avgCell = /** @type {HTMLElement | null} */ (
      e.target.closest('#gb-data .gb-stats-row td[data-action="classResults"]')
    );
    if (avgCell) {
      _showAvgTip(avgCell);
      return;
    }
    var link = /** @type {HTMLElement | null} */ (e.target.closest('.gb-grid-assess-group .gb-assess-title'));
    if (link) _showAssessTitleTip(/** @type {HTMLElement} */ (link.closest('.gb-grid-assess-group')));
    var codeHead = /** @type {HTMLElement | null} */ (e.target.closest('.gb-grid-tag-header'));
    if (codeHead) _showCodeTip(codeHead);
  }

  function _handleFocusout(/** @type {FocusEvent} */ e) {
    if (state._tipSource && state._tipSource.contains(/** @type {Node | null} */ (e.target))) _hideTip();
  }

  function _handleMouseout(/** @type {FvDomEvent<MouseEvent>} */ e) {
    if (e.target.closest && e.target.closest('.gb-grid-rowhead-name')) clearTimeout(state._nameTipTimer);
    if (state._tipSource) {
      var related = e.relatedTarget;
      if (!related || !state._tipSource.contains(/** @type {Node} */ (related))) _hideTip();
    }
  }

  /* ── Delegated click handler ──────────────────────────────── */
  function _handleClick(/** @type {FvDomEvent<MouseEvent>} */ e) {
    if (_graderOpen()) return;
    // A click selects the cell it lands on (and opens the grader below);
    // a click anywhere else lets the selection go.
    var td = /** @type {HTMLElement | null} */ (e.target.closest('#gb-data td.gb-score, #gb-data td.gb-scores-cell'));
    if (td && td.closest('.gb-stats-row')) td = null;
    if (td) _selectCell(td);
    else if (!e.target.closest('#grader-overlay, .gb-ctx-menu')) {
      document.querySelectorAll('#gb-data .gb-focus').forEach(function (el) {
        el.classList.remove('gb-focus');
      });
    }

    // A plain click on a name opens its menu; Cmd, Ctrl or Shift + click still opens the page in a new tab.
    var who = /** @type {HTMLElement | false | null} */ (
      !e.metaKey && !e.ctrlKey && !e.shiftKey && e.target.closest('#gb-rowheads .gb-grid-rowhead-name')
    );
    if (who) return _studentMenu(e, who);
    // The toolbar's own: the filter panel, a folder in it, the ⋯ menu.
    if (GradebookToolbar.click(e)) return;

    // A click on a slanted column title opens its menu, after the
    // double-click time so a double-click (Score Mode) doesn't also open it.
    if (_inSlantedHeads(e.target)) {
      var hit = _slantedColAt(e.clientX, e.clientY);
      // A click on a title is that title's column.
      var onLabel = /** @type {HTMLElement | null} */ (e.target.closest('.gb-grid-colhead-label'));
      if (onLabel) hit = /** @type {any} */ ({ el: /** @type {HTMLElement} */ (onLabel.closest('.gb-grid-colhead')) });
      clearTimeout(state._headClickTimer);
      if (hit && e.detail <= 1) {
        var at = { clientX: e.clientX, clientY: e.clientY };
        state._headClickTimer = setTimeout(function () {
          if (/** @type {any} */ (hit).el.isConnected && !_graderOpen())
            showHeaderContextMenu(at, /** @type {any} */ (hit).el);
        }, 260);
      }
      return;
    }

    // A tap on a competency's header shows its tip, and a second tap hides it.
    var codeHead = /** @type {HTMLElement | null} */ (e.target.closest('.gb-grid-tag-header'));
    if (codeHead) {
      if (state._tipSource === codeHead && state._lastPointer !== 'mouse') _hideTip();
      else _showCodeTip(codeHead);
      return;
    }

    var el = /** @type {FvActionEl} */ (e.target.closest('[data-action]'));
    if (!el) return;
    var action = el.dataset.action;
    if (el.dataset.stopProp === 'true') e.stopPropagation();
    var handlers = /** @type {Record<string, () => void>} */ ({
      setView: function () {
        setView(el.dataset.mode);
      },
      toggleNewestFirst: toggleNewestFirst,
      clearStudentFilter: _showOnly,
      // A filter changed: the page draws again, and the keyboard stays on its row.
      toggleCategoryFilter: function () {
        var back = GradebookToolbar.keep(el);
        toggleCategoryFilter(el.dataset.catid);
        back();
      },
      toggleSectionFilter: function () {
        var back = GradebookToolbar.keep(el);
        toggleSectionFilter(el.dataset.secid);
        back();
      },
      // A folder's box ticks every competency in it, or lets them all go once all are ticked.
      toggleFolderFilter: function () {
        var back = GradebookToolbar.keep(el);
        toggleFolderFilter(el.dataset.grpid);
        back();
      },
      toggleModuleFilter: function () {
        var back = GradebookToolbar.keep(el);
        toggleModuleFilter(el.dataset.moduleid);
        back();
      },
      clearAllFilters: function () {
        var back = GradebookToolbar.keep(el);
        clearAllFilters();
        back();
      },
      clearSearch: function () {
        onSearch('', 0);
      },
      // Show: All, To Grade, To Return (S1-F1) or Questions, one at a time; the pressed
      // one clicked again, or All, shows everything. The bar is redrawn with the
      // page, so the new button takes the focus.
      setShow: function () {
        _flushActiveScoreEditor();
        var show = el.dataset.show;
        var was = _showState().show;
        state._toGradeOnly = show === 'tograde' && was !== show;
        state._toReturnOnly = show === 'toreturn' && was !== show;
        state._questionsOnly = show === 'questions' && was !== show;
        render();
        var again = /** @type {HTMLElement | null} */ (
          document.querySelector('.atb-show [data-show="' + show + '"]') ||
            document.querySelector('.atb-show [data-show="all"]')
        );
        if (again) again.focus({ preventScroll: true });
      },
      // A Competencies header's Return N Graded.
      returnDrafts: function () {
        _askReturnDrafts(el);
      },
      toggleSort: function () {
        toggleSort(el.dataset.sortkey);
      },
      editScoreCell: function () {
        openGrader(el.dataset.sid, el.dataset.aid, el);
      },
      startScoreMode: function () {
        enterScoreMode(el.dataset.aid);
      },
      showAddAssessPopover: function () {
        showAddAssessPopover(el);
      },
      confirmAddAssess: function () {
        confirmAddAssess();
      },
      cancelAddAssess: function () {
        dismissAddAssessPopover();
      },
      exportScoresCSV: function () {
        exportScoresCSV();
      },
      printGrades: function () {
        // grades-print.js loads the first time Print Grades is pressed (router.js _onDemand).
        Router.withScripts('gradesPrint', function () {
          if (window.GradesPrint) GradesPrint.open(state.activeCourse, { shownIds: state._printShownIds });
        });
      },
      stopPropOnly: function () {
        /* just stop propagation */
      },
    });
    if (handlers[action]) {
      if (action !== 'stopPropOnly' && el.tagName !== 'SELECT') e.preventDefault();
      handlers[action]();
    }
  }

  function _handleInput(/** @type {FvDomEvent<Event> & { target: HTMLInputElement }} */ e) {
    if (_graderOpen()) return;
    if (e.target.matches('[data-action-input="gbSearch"]')) {
      onSearch(e.target.value, e.target.selectionStart);
    }
  }

  function _handleChange(/** @type {FvDomEvent<Event> & { target: HTMLInputElement }} */ e) {
    if (_graderOpen()) return;
    if (e.target.matches('[data-action="switchCourse"]')) {
      switchCourse(e.target.value);
    } else if (e.target.matches('[data-action="setRubricColumns"]')) {
      setRubricColumns(e.target.value);
    }
  }

  /* ── init / destroy ─────────────────────────────────────── */
  function init(/** @type {Record<string, string>} */ params) {
    state._mounted = true;
    state.activeCourse = params.course || getActiveCourse();
    setActiveCourse(state.activeCourse);
    state.viewMode = 'scores';
    state.filterSections = [];
    state.filterModules = [];
    state.filterCategories = [];
    // From a dashboard link: these students, and one competency's columns.
    state.filterStudentIds = params.students ? String(params.students).split(',').filter(Boolean) : [];
    state._toReturnOnly = false;
    state._toGradeOnly = false;
    state._questionsOnly = false;
    state._drafts = null;
    var linkedSection = params.section;
    if (
      linkedSection &&
      getSections(state.activeCourse).some(function (/** @type {CalcSection} */ sec) {
        return sec.id === linkedSection;
      })
    )
      state.filterSections = [linkedSection];
    state.searchQuery = '';
    state.searchText = '';
    state.sortCol = null;
    GradebookToolbar.reset();
    state._scrollKey = null;
    state._tipSource = null;

    // For gradebook.css: the grid fills the page and #main does not scroll.
    /** @type {HTMLElement} */ (document.getElementById('main')).classList.add('page-gradebook');
    // No sidebar for gradebook
    /** @type {HTMLElement} */ (document.getElementById('page-layout')).classList.add('sidebar-hidden');
    /** @type {HTMLElement} */ (document.getElementById('sidebar-mount')).style.display = 'none';
    var _sidebarToggle = /** @type {HTMLElement | null} */ (document.querySelector('[data-action="toggleSidebar"]'));
    if (_sidebarToggle) _sidebarToggle.style.display = 'none';

    window._pageSwitchCourse = switchCourse;

    // What Class Results' buttons do here: Grade This Assessment opens the
    // grader on the top student shown; a change redraws the gradebook,
    // which redraws the panel.
    if (window.ClassResults)
      ClassResults.setPage(function () {
        return {
          beforeOpen: _hideTip,
          grade: function (/** @type {string} */ aid) {
            var firstRow = /** @type {HTMLElement | null} */ (document.querySelector('#gb-data tr[data-sid]'));
            if (firstRow) openGrader(/** @type {string} */ (firstRow.dataset.sid), aid);
          },
          onChange: function () {
            clearProfCache();
            render();
          },
          markBlank: _markBlankCells,
        };
      });

    _addDocListener('pointerdown', function (/** @type {PointerEvent} */ e) {
      state._lastPointer = e.pointerType || 'mouse';
    });
    _addDocListener('click', _handleClick);
    _addDocListener('contextmenu', function (/** @type {FvDomEvent<MouseEvent>} */ e) {
      if (_graderOpen()) return;
      // Scores tab context menus
      var cell = /** @type {HTMLElement | null} */ (e.target.closest('.gb-scores-cell'));
      if (cell) {
        e.preventDefault();
        // From the keyboard the event has no pointer position: under the cell.
        if (!e.clientX && !e.clientY) {
          var r = cell.getBoundingClientRect();
          showScoreContextMenu({ clientX: r.left + r.width / 2, clientY: r.bottom }, cell);
        } else showScoreContextMenu(e, cell);
        return;
      }
      var who = /** @type {HTMLElement | null} */ (e.target.closest('#gb-rowheads .gb-grid-rowhead-name'));
      if (who) return _studentMenu(e, who);
      var header = /** @type {HTMLElement | null} */ (e.target.closest('.gb-grid-colhead, .gb-scores-assess-head'));
      // A slanted title acts on the column it leans along, not the box under the pointer.
      if (_inSlantedHeads(e.target)) {
        var hit = _slantedColAt(e.clientX, e.clientY);
        var onLabel = /** @type {HTMLElement | null} */ (e.target.closest('.gb-grid-colhead-label'));
        header = /** @type {HTMLElement | null} */ (
          onLabel ? onLabel.closest('.gb-grid-colhead') : hit ? hit.el : null
        );
        if (!header) e.preventDefault();
      }
      if (header) {
        e.preventDefault();
        showHeaderContextMenu(e, header);
        return;
      }
    });
    _addDocListener('dblclick', function (/** @type {FvDomEvent<MouseEvent>} */ e) {
      if (_graderOpen()) return;
      clearTimeout(state._headClickTimer);
      var el = /** @type {HTMLElement | null} */ (e.target.closest('[data-action-dblclick]'));
      if (_inSlantedHeads(e.target)) {
        var hit = _slantedColAt(e.clientX, e.clientY);
        var onLabel = /** @type {HTMLElement | null} */ (e.target.closest('.gb-grid-colhead-label'));
        el = /** @type {HTMLElement | null} */ (onLabel ? onLabel.closest('.gb-grid-colhead') : hit ? hit.el : null);
      }
      if (!el) return;
      e.preventDefault();
      var action = el.dataset.actionDblclick;
      if (action === 'startScoreMode') enterScoreMode(/** @type {string} */ (el.dataset.aid));
    });
    _addDocListener('input', _handleInput);
    _addDocListener('change', _handleChange);
    _addDocListener('keydown', _handleKeydown);
    _addDocListener('keydown', _handleHeaderKeys);
    _addDocListener('mouseover', _handleMouseover);
    _addDocListener('mouseout', _handleMouseout);
    _addDocListener('focusin', _handleFocusin);
    _addDocListener('focusout', _handleFocusout);

    render();

    requestAnimationFrame(function () {
      /** @type {HTMLElement} */ (document.getElementById('main')).scrollTop = 0;
    });
  }

  function destroy() {
    state._mounted = false;
    if (window.ClassResults) ClassResults.setPage(null);
    if (_graderOpen()) PageAssignments.closeGrader();
    ObsCapture.closeDialog();
    if (window.GradesPrint) GradesPrint.close();
    _flushActiveScoreEditor();
    if (state._scoreMode) exitScoreMode();
    state._listeners.forEach(function (l) {
      document.removeEventListener(l.type, l.handler, l.options);
    });
    state._listeners = [];
    if (_scrollShadowCleanup) {
      _scrollShadowCleanup();
      _scrollShadowCleanup = null;
    }
    var gbTip = document.getElementById('gb-tooltip');
    if (gbTip) {
      gbTip.style.display = 'none';
      gbTip.className = '';
    }
    state._tipSource = null;
    /** @type {HTMLElement} */ (document.getElementById('main')).classList.remove('page-gradebook');
    delete window._pageSwitchCourse;
  }

  /* ── Public API ─────────────────────────────────────────── */
  return {
    init: init,
    destroy: destroy,
    render: render,
  };
})();

window.PageGradebook = PageGradebook; // bridge until the classic files that read it import it
