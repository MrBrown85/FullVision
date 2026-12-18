// @ts-check
/* tab-grade.js — the phone's Grade tab: the list of assessments and the speed grader */

import { Grader } from '../shared/grader.ts';
import { MCritOwn } from './crit-own.ts';
import { MGradeLook } from './grade-look.ts';
import { MGradeQuiz } from './grade-quiz.ts';
import { phoneTakeBackHtml } from './grade-take-back.ts';
import { MGroupMoves } from './grade-group-moves.ts';
import { MGroupRows } from './grade-group-rows.ts';
import { QuizPiece } from '../shared/quiz-piece.ts';
import { RubricChecks } from '../shared/rubric-checks.ts';
import { tellRefusedPoints } from '../shared/points-typed.ts';
import { TeamPhone } from './team-phone.ts';

export type GradeSwiperStudent = { cid: string; sid: string; aids: string[]; kinds: string[] };

export const MGrade = (function () {
  'use strict';

  var MC = window.MComponents;

  /* The tab is two parts, which share only the two helpers below:
     - the list (List): the assessments under Recent, To Return and All,
       the filter sheet, and the To Return lists, the tab's and the
       student card's;
     - the grader (Speed): one assessment's cards, the strip of students,
       every write, and Return and Next. The place on a card where the
       student's work shows is teacher-mobile/grade-photos.js's.
     MGrade is the two together, as shell.js and the card widgets use it. */

  /* ── Draft and Returned (S1-F3) ───────────────────────────────
     In a class whose student page is on (the build switch) and that returns
     grades When I Return Them, a grade is a draft until it is returned
     (shared/grade-state.js). The phone then has three more things:
     - the grading screen's bar above the tab bar: the Draft mark, "Saved.
       Not returned yet." and Return and Next, or "Returned Nov 3";
     - the Grade tab's To Return list: each assessment with drafts, who is
       waiting, and Return N, which asks first;
     - the student card's To Return list (teacher-mobile/card-widgets.js).
     In any other class none of it is drawn and nothing here runs past
     _holdsGrades: the phone's HTML is what it was
     (tests/phone-return.test.js).

     Every count is GradeState.draftsIn, which asks GradeState.stateOf, as
     the desktop's grader, gradebook and Class Settings do: a Missing or
     Excused piece is never a draft, a DIBELS benchmark has no state, and
     the To Return list's rows add up to GradeState.draftsWaiting. Every
     return goes through Grader.returnGrades.

     Who a Return returns (pair and group partners included), the line of
     names and the question's words are shared/grade-state.js's, as they
     are the gradebook's (S1-T5). */
  function _holdsGrades(cid: string) {
    if (!cid || typeof getReturnSettings !== 'function' || !window.GradeState) return false;
    var klass = getReturnSettings(cid);
    return !!klass.student_page && GradeState.holds(klass);
  }

  function _assessmentById(cid: string, aid: string | null | undefined) {
    return (
      (getAssignedAssessments(cid) || []).find(function (a: FvAssessment) {
        return a.id === aid;
      }) || null
    );
  }

  /* ══ The list ════════════════════════════════════════════════ */
  var List = (function () {
    /* ── Filter state ─────────────────────────────────────────────
     * Per-course, persisted to localStorage under gb-grade-filters-<cid>.
     * `category` / `module` are inclusive allowlists (empty = no filter).
     * '__none' sentinel in either array matches assessments with no
     * categoryId / moduleId. `dateRange` and `gradedStatus` are single-
     * value selectors. Defaults are the "no filter applied" state. */
    var _FILTER_DEFAULTS = {
      category: [],
      module: [],
      dateRange: 'all', //  'all' | 'week' | '30d' | 'term:<ordinal>' (a reporting term)
      gradedStatus: 'all', //  'all' | 'has-ungraded' | 'fully-graded'
    };
    var _filters = _cloneFilters(_FILTER_DEFAULTS);
    var _segmentMode = 'recent';
    var _FILTER_ICON_SVG =
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>';

    function _cloneFilters(f: PhoneFilterState) {
      return {
        category: (f.category || []).slice(),
        module: (f.module || []).slice(),
        dateRange: f.dateRange || 'all',
        gradedStatus: f.gradedStatus || 'all',
      };
    }

    /* The class's reporting terms (shared/data.js). Empty when it has none. */
    function _terms(cid: string) {
      return typeof getReportingTerms === 'function' ? getReportingTerms(cid) || [] : [];
    }

    /* The dateRange value for a term: 'term:<ordinal>'. */
    function _termValue(term: PhoneReportingTerm) {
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

    function _loadFilters(cid: string) {
      var raw = typeof _safeParseLS === 'function' ? _safeParseLS('gb-grade-filters-' + cid, null) : null;
      if (!raw || typeof raw !== 'object') return _cloneFilters(_FILTER_DEFAULTS);
      return {
        category: Array.isArray(raw.category) ? raw.category.slice() : [],
        module: Array.isArray(raw.module) ? raw.module.slice() : [],
        dateRange: _validDateRange(cid, raw.dateRange),
        gradedStatus: ['all', 'has-ungraded', 'fully-graded'].indexOf(raw.gradedStatus) >= 0 ? raw.gradedStatus : 'all',
      };
    }

    function _saveFilters(cid: string) {
      if (typeof _safeLSSet === 'function') {
        _safeLSSet('gb-grade-filters-' + cid, JSON.stringify(_filters));
      }
    }

    function _activeFilterCount() {
      var n = 0;
      if (_filters.category.length > 0) n++;
      if (_filters.module.length > 0) n++;
      if (_filters.dateRange !== 'all') n++;
      if (_filters.gradedStatus !== 'all') n++;
      return n;
    }

    function _updateFilterBadge() {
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

    function _assessmentBadgeData(cid: string, assessment: FvAssessment) {
      var categoryId = getAssessmentCategoryId(assessment);
      return {
        label: getAssessmentCategoryName(cid, assessment),
        className:
          categoryId || (assessment && assessment.type === 'summative') ? 'm-type-summative' : 'm-type-formative',
      };
    }

    // Every student in the class: the phone's lists hide nobody.
    function _rosterIds(cid: string) {
      return sortStudents(getStudents(cid), 'lastName').map(function (s: FvStudent) {
        return s.id;
      });
    }

    /* Return the drafts `sids` hold on `aid`, and their partners': the
       grader is handed each one's whole pair or group, as the desktop's
       Return hands it, and returns the drafts among them. The drafts are
       counted again here, so a question answered late returns what is
       waiting now. True when any was returned. */
    function _returnDrafts(cid: string, aid: string, sids: string[]) {
      if (!_holdsGrades(cid)) return false;
      var waiting = GraderWork.draftsIn(cid, aid, sids);
      if (!waiting.length) return false;
      Grader.returnGrades(cid, aid, GradeState.returnTogether(cid, aid, waiting));
      return true;
    }

    /* A Return that returns more than the one grade on screen, or names
       nobody, asks first (Colin, 2026-11-10), in the desktop's words: "Return
       3 Grades Now?", who is waiting and who a quiz leaves out, Return 3
       Graded and Cancel. `then` runs once the drafts are returned. */
    function _askReturn(
      cid: string,
      aid: string,
      waiting: string[],
      sids: string[],
      from: HTMLElement | null | undefined,
      then: () => void,
    ) {
      var n = waiting.length;
      MC.confirmSheet(
        GradeState.returnQuestion(n),
        GradeState.draftsSentence(cid, waiting) + QuizPiece.leftOut(cid, aid, sids),
        GradeState.returnNGraded(n),
        function () {
          if (_returnDrafts(cid, aid, sids)) MC.haptic();
          then();
        },
        from!,
      );
    }

    /* ── The Grade tab's To Return list ──────────────────────────── */

    // The assessments with a draft, newest first, each with who is waiting.
    function _toReturnRows(cid: string) {
      var ids = _rosterIds(cid);
      return getAssignedAssessments(cid)
        .slice()
        .sort(function (a: FvAssessment, b: FvAssessment) {
          return (b.date || '').localeCompare(a.date || '');
        })
        .map(function (a: FvAssessment) {
          return { a: a, waiting: GraderWork.draftsReturned(cid, a.id, ids) };
        })
        .filter(function (row: PhoneToReturnRow) {
          return row.waiting.length > 0;
        });
    }

    // html-safe: n is a number
    function _toReturnSegHtml(n: number) {
      return 'To Return' + (n ? '<span class="m-seg-count" aria-hidden="true">' + n + '</span>' : '');
    }

    function _toReturnSegLabel(n: number) {
      return n ? 'To Return, ' + n + (n === 1 ? ' draft' : ' drafts') : '';
    }

    // html-safe: titles, names, the category and the class name go through MC.esc; ids are ours; counts are numbers
    function _toReturnHtml(cid: string, rows: PhoneToReturnRow[]) {
      if (!rows.length) {
        var course = COURSES[cid];
        return (
          '<div class="m-empty m-to-return-empty"><div class="m-empty-title">Nothing to Return</div>' +
          '<div class="m-empty-subtitle">' +
          MC.esc('No grades are waiting as drafts in ' + ((course && course.name) || 'this class') + '.') +
          '</div>' +
          '<button type="button" class="m-btn-ghost" data-action="m-grade-seg" data-val="all">See All Assessments</button>' +
          '</div>'
        );
      }
      return (
        '<div class="m-list m-to-return-list">' +
        rows
          .map(function (row: PhoneToReturnRow) {
            var a = row.a;
            var n = row.waiting.length;
            var meta = [];
            if (showsCategoryBadge(cid, a)) meta.push(getAssessmentCategoryName(cid, a));
            meta.push(
              a.date
                ? parseLocalDate(a.date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
                : 'No Date',
            );
            return (
              '<div class="m-to-return-row" data-aid="' +
              a.id +
              '">' +
              // Opens the grading screen on the first draft.
              '<button type="button" class="m-to-return-open" data-action="m-grade-assess" data-open="draft" data-aid="' +
              a.id +
              '">' +
              '<span class="m-to-return-title">' +
              MC.esc(a.title) +
              '</span>' +
              '<span class="m-to-return-who"><span class="m-draft-mark">' +
              n +
              (n === 1 ? ' draft' : ' drafts') +
              '</span><span class="m-to-return-names">' +
              MC.esc(GradeState.draftNames(cid, row.waiting).join(', ')) +
              '</span></span>' +
              '<span class="m-to-return-meta">' +
              MC.esc(meta.join(' · ')) +
              '</span>' +
              '</button>' +
              '<button type="button" class="m-return-btn" data-action="m-grade-return-all" data-aid="' +
              a.id +
              '" aria-label="' +
              MC.esc(GradeState.returnNGraded(n) + ', ' + a.title) +
              '"><span>Return ' +
              n +
              '</span></button>' +
              '</div>'
            );
          })
          .join('') +
        '</div>' +
        '<p class="m-to-return-note">Graded but not returned. Students see these after you return them.</p>'
      );
    }

    /* The To Return list and its count, drawn again from the class as it is
       now: after a return, and when the Grade tab comes back from a grading
       screen (shell.js). Nothing is drawn in a class that holds no grades. */
    function refreshToReturn(cid: string) {
      if (!_holdsGrades(cid)) return;
      var panel = document.getElementById('m-grade-to-return');
      if (!panel) return;
      var rows = _toReturnRows(cid);
      var n = rows.reduce(function (sum: number, row: PhoneToReturnRow) {
        return sum + row.waiting.length;
      }, 0);
      // html-safe: built by _toReturnHtml
      panel.innerHTML = _toReturnHtml(cid, rows);
      var seg = document.querySelector('.m-seg-btn[data-action="m-grade-seg"][data-val="toreturn"]');
      if (!seg) return;
      // html-safe: built by _toReturnSegHtml
      seg.innerHTML = _toReturnSegHtml(n);
      if (n) seg.setAttribute('aria-label', _toReturnSegLabel(n));
      else seg.removeAttribute('aria-label');
    }

    /* Return N on a To Return row. The button shows a count and no names,
       so it asks first, for one draft too. Afterwards the list is drawn
       again; the row is gone, so the next row, or the To Return tab, takes
       the focus. */
    function askReturnAll(cid: string, aid: string, button: HTMLElement | null | undefined) {
      if (!_holdsGrades(cid)) return;
      var ids = _rosterIds(cid);
      var waiting = GraderWork.draftsReturned(cid, aid, ids);
      if (!waiting.length) return refreshToReturn(cid);
      _askReturn(cid, aid, waiting, ids, button, function () {
        var rows = Array.prototype.slice.call(document.querySelectorAll('#m-grade-to-return .m-to-return-row'));
        var at = rows.findIndex(function (r) {
          return r.getAttribute('data-aid') === aid;
        });
        refreshToReturn(cid);
        var left = document.querySelectorAll('#m-grade-to-return .m-to-return-open');
        var next =
          left[Math.min(Math.max(at, 0), left.length - 1)] ||
          document.querySelector('.m-seg-btn[data-action="m-grade-seg"][data-val="toreturn"]');
        if (next) (next as HTMLElement).focus({ preventScroll: true });
      });
    }

    /* ── The student card's To Return list ───────────────────────── */

    /* The assessments on which `sid` has a draft, newest first: the rows of
       the card's To Return list (teacher-mobile/card-widgets.js). Empty in a
       class that holds no grades. */
    function studentDrafts(cid: string, sid: string) {
      if (!_holdsGrades(cid)) return [];
      return getAssignedAssessments(cid)
        .filter(function (a: FvAssessment) {
          return GraderWork.draftsIn(cid, a.id, [sid]).length > 0;
        })
        .sort(function (a: FvAssessment, b: FvAssessment) {
          return (b.date || '').localeCompare(a.date || '');
        });
    }

    /* Return on a row of the card's To Return list. The row names the
       student and shows the grade, so returning that one grade is one tap.
       On pair or group work a partner's draft is returned with it, so it
       asks first and names everyone. `then` runs once the return is done. */
    function returnFromCard(
      cid: string,
      aid: string,
      sid: string,
      button: HTMLElement | null | undefined,
      then: () => void,
    ) {
      if (!_holdsGrades(cid)) return;
      var waiting = GraderWork.draftsReturned(cid, aid, [sid]);
      if (!waiting.length) return then();
      if (waiting.length > 1) return _askReturn(cid, aid, waiting, [sid], button, then);
      if (_returnDrafts(cid, aid, [sid])) MC.haptic();
      then();
    }

    /* ── Student work on the list (S7-F1) ────────────────────────
       In a class whose students send work (MGradePhotos.on: the build
       switch and Send Work), the list opens on To Grade: the pieces with
       work waiting, each saying how many are waiting and how many are not
       in, with a ⋯ menu. With nothing waiting it says All Caught Up. The
       filter sheet applies as it is tapped. In any other class none of
       this is drawn. */
    var _MORE_ROW_ICON =
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
    var _CAMERA_ICON =
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';

    // html-safe: n is a number
    function _toGradeSegHtml(cid: string, active: boolean, holds: boolean) {
      var n = MGradePhotos.classToGrade(cid);
      return (
        '<button class="m-seg-btn' +
        (active ? ' m-seg-active' : '') +
        '" data-action="m-grade-seg" data-val="tograde"' +
        (holds ? ' aria-pressed="' + active + '"' : '') +
        ' aria-label="To Grade, ' +
        n +
        '">To Grade<span class="m-seg-count" aria-hidden="true">' +
        n +
        '</span></button>'
      );
    }

    /* One piece on the list: its name and ⋯ (in a class that takes work), what
       waits ("3 to Grade" strong, "20 Not In" a chip) and the bar. The line of
       category, date and count stays on a piece with nothing waiting, where
       it tells one piece from another. */
    // html-safe: the title and category go through MC.esc; ids are ours; counts are numbers; dateStr is a date
    function _rowHtml(cid: string, a: FvAssessment, shown: boolean) {
      var students = getStudents(cid);
      var dateStr = a.date
        ? parseLocalDate(a.date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
        : 'No Date';
      var gradedCount = _gradedCountFor(a, students, getScores(cid));
      var total = students.length;
      var pct = total > 0 ? Math.min(100, Math.max(0, Math.round((gradedCount / total) * 100))) : 0;
      var takes = MGradePhotos.on(cid);
      // GraderWork's counts (grade-photos.js): a group graded together is one to grade; a quiz's, grade-quiz.js.
      const quiz = MGradeQuiz.waiting(cid, a);
      var waiting = quiz || (takes ? MGradePhotos.toGradeCount(cid, a) : 0);
      var out = takes ? MGradePhotos.notIn(cid, a).length : 0;
      var counts = TeamPhone.pill(cid, a);
      if (waiting) counts += '<span class="m-tg-pill">' + (quiz ? '' : _CAMERA_ICON) + waiting + ' to Grade</span>';
      if (out) counts += '<span class="m-tg-notin">' + out + ' Not In</span>';
      if (!counts && takes && MGradePhotos.takes(cid, a) && gradedCount >= total && total > 0)
        counts = '<span class="m-tg-done">All Graded</span>';
      var line = '';
      if (!waiting) {
        var tagCount = (a.tagIds || []).length;
        var badge = _assessmentBadgeData(cid, a);
        line =
          '<div class="m-tg-line">' +
          // A class with no categories shows no "No Category" chip.
          (showsCategoryBadge(cid, a)
            ? '<span class="m-type-badge ' + badge.className + '">' + MC.esc(badge.label) + '</span>'
            : '') +
          '<span>' +
          dateStr +
          '</span>' +
          (takes ? '' : '<span>' + tagCount + (tagCount !== 1 ? ' competencies' : ' competency') + '</span>') +
          '</div>';
      }
      return (
        '<div class="m-tg-row" data-action="' +
        (quiz ? 'm-grade-row-menu' : 'm-grade-assess') + // a quiz's sheet says where it is graded (grade-quiz.js)
        '" data-aid="' +
        a.id +
        '" data-tg="' +
        waiting +
        '"' +
        (shown ? '' : ' hidden') +
        '><div class="m-tg-body"><div class="m-tg-title">' +
        MC.esc(a.title) +
        '</div>' +
        (counts ? '<div class="m-tg-counts">' + counts + '</div>' : '') +
        line +
        '<div class="m-progress-bar"><div class="m-progress-fill" style="width:' +
        pct +
        '%"></div></div></div>' +
        (takes
          ? '<button type="button" class="m-tg-more" data-action="m-grade-row-menu" data-aid="' +
            a.id +
            '" aria-label="' +
            MC.esc('More for ' + a.title) +
            '">' +
            _MORE_ROW_ICON +
            '</button>'
          : MC.ICONS.chevronRight) +
        '</div>'
      );
    }

    // html-safe: the class name goes through MC.esc
    function _caughtUpHtml(cid: string, sorted: FvAssessment[], ctx: PhoneListContext) {
      var any = sorted.some(function (a: FvAssessment) {
        return _matchesAllFilters(a, ctx);
      });
      var course = COURSES[cid];
      return (
        '<div class="m-empty m-tg-caught" id="m-grade-caught"' +
        (_segmentMode === 'tograde' && !any ? '' : ' hidden') +
        '><div class="m-tg-caught-icon" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>' +
        '<div class="m-empty-title">All Caught Up</div>' +
        '<div class="m-empty-subtitle">' +
        MC.esc('Nothing is waiting to grade in ' + ((course && course.name) || 'this class') + '.') +
        '</div>' +
        '<button type="button" class="m-tg-caught-btn" data-action="m-grade-seg" data-val="all">See All Assessments</button>' +
        '</div>'
      );
    }

    // "Logan F., Olivia M."
    function _shortNames(cid: string, sids: string[]) {
      var byId = {} as Record<string, FvStudent>;
      getStudents(cid).forEach(function (st: FvStudent) {
        byId[st.id] = st;
      });
      return sids
        .map(function (sid: string) {
          var st = byId[sid];
          if (!st) return '';
          var last = String(st.lastName || '');
          return (displayNameFirst(st) || '') + (last ? ' ' + last.charAt(0) + '.' : '');
        })
        .filter(Boolean)
        .join(', ');
    }

    /* The ⋯ on a row: Grade the N Waiting (from the first waiting), Add
       Work for the N Not In (the not-in pile, S7-F3), Work Wall (S14-F1,
       shared/work-wall.js) and Grade Everyone (the whole class, in roster
       order). */
    // The row menu's icons (paths inside a 24-unit box).
    var _MENU_ICONS = {
      check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
      camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
      grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
      pencil: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>',
      scan: '<path d="M7 3h7l4 4v14H7z"/><path d="M4 12h16"/>',
    };

    function openRowMenu(cid: string, aid: string, from: HTMLElement | null | undefined) {
      var a = _assessmentById(cid, aid);
      if (!a || MGradeQuiz.menu(cid, a)) return;
      var waiting = MGradePhotos.toGrade(cid, a);
      var students = getStudents(cid);
      var dateStr = a.date
        ? parseLocalDate(a.date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
        : 'No Date';
      var meta = [];
      if (showsCategoryBadge(cid, a)) meta.push(getAssessmentCategoryName(cid, a));
      meta.push(dateStr); // no "27/27 graded" count (Colin, Dec 6 2026, the grey text audit)
      var firstSt = waiting.length
        ? students.find(function (st: FvStudent) {
            return st.id === waiting[0];
          })
        : null;
      var notIn = MGradePhotos.notIn(cid, a);
      var wall = !!(window.WorkWall && window.GraderWork && GraderWork.workOn(cid, a));
      var item = function (attrs: string, title: string, sub: string, action: string | null, icon: string) {
        return (
          '<button type="button" class="m-tg-menu-item" data-action="' +
          (action || 'm-grade-assess') +
          '" data-aid="' +
          a.id +
          '"' +
          attrs +
          '><span class="m-tg-menu-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
          (_MENU_ICONS as Record<string, string>)[icon] +
          '</svg></span><span class="m-tg-menu-text"><span class="m-tg-menu-title">' +
          MC.esc(title) +
          '</span><span class="m-tg-menu-sub">' +
          MC.esc(sub) +
          '</span></span></button>'
        );
      };
      // html-safe: every text goes through MC.esc in item() or here; ids are ours
      MC.presentSheet(
        '<div class="m-tg-menu m-tg-action" role="dialog" aria-label="' +
          MC.esc(a.title) +
          '"><div class="m-tg-action-card"><div class="m-tg-menu-head"><div class="m-tg-menu-name">' +
          MC.esc(a.title) +
          '</div><div class="m-tg-menu-sub">' +
          MC.esc(meta.join(' · ')) +
          '</div></div>' +
          (waiting.length
            ? item(
                ' data-only="tograde"',
                'Grade the ' + MGradePhotos.toGradeCount(cid, a) + ' Waiting',
                firstSt ? 'Starts with ' + displayNameWithLast(firstSt) : '',
                null,
                'check',
              )
            : '') +
          (notIn.length
            ? item(
                ' data-sid="' + notIn[0] + '"',
                'Add Work for the ' + notIn.length + ' Not In',
                _shortNames(cid, notIn),
                'm-add-work',
                'camera',
              )
            : '') +
          // Split a Scan (B7): where the desktop offers Add Work for the Class.
          (window.MSplitScan && window.AddWorkClass && AddWorkClass.offered(cid, a)
            ? item('', 'Split a Scan', 'One PDF of everyone’s pages', 'm-split-scan', 'scan')
            : '') +
          (wall ? item('', 'Work Wall', 'Everyone’s work side by side', 'm-work-wall', 'grid') : '') +
          item('', 'Grade Everyone', 'All ' + students.length + ', in roster order', null, 'pencil') +
          // Cancel is a card of its own (the board "Grade Tab, Row Menu").
          '</div><button type="button" class="m-tg-menu-cancel" data-action="m-sheet-cancel">Cancel</button>' +
          '</div>',
        { action: true },
      );
    }

    /* ── Assessment Picker Screen ───────────────────────────────── */
    var _pickerCid = null as string | null;
    function renderPicker(cid: string) {
      var nav = MC.tabBar(cid, { id: 'grade-picker' });

      var assessments = getAssignedAssessments(cid);

      // Load persisted filters for this course. Cells that don't match are
      // drawn hidden, so the list never flashes unfiltered.
      _filters = _loadFilters(cid);
      // To Return (S1-F3) is offered only in a class that holds grades. The
      // list stays on it when the tab is drawn again for the same class.
      var holds = _holdsGrades(cid);
      var onToReturn = holds && _segmentMode === 'toreturn' && _pickerCid === cid;
      _pickerCid = cid;
      // Saved filters cover the whole list; with none, the list opens on
      // Recent, or on To Grade in a class whose students send work (S7-F1).
      var work = MGradeQuiz.lists(cid);
      var first = work ? 'tograde' : 'recent';
      _segmentMode = onToReturn ? 'toreturn' : _activeFilterCount() > 0 ? 'all' : first;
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
        return holds ? ' aria-pressed="' + (_segmentMode === mode) + '"' : '';
      };
      var segmented =
        '<div class="m-grade-filter-bar">' +
        '<div class="m-segmented' +
        (holds ? ' m-seg-three' : '') +
        '">' +
        (work
          ? _toGradeSegHtml(cid, _segmentMode === 'tograde', holds)
          : '<button class="m-seg-btn' +
            (_segmentMode === 'recent' ? ' m-seg-active' : '') +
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
        (_segmentMode === 'all' ? ' m-seg-active' : '') +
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
      var onToReturn = _segmentMode === 'toreturn';
      if (onToReturn) refreshToReturn(cid);
      // See All Assessments is in the box it hides: the chosen segment takes
      // the focus it had.
      var hiding = onToReturn ? main : panel;
      var held = !!document.activeElement && hiding.contains(document.activeElement);
      _setHidden(main, onToReturn);
      _setHidden(panel, !onToReturn);
      if (!held) return;
      var seg = document.querySelector('.m-seg-btn[data-action="m-grade-seg"][data-val="' + _segmentMode + '"]');
      if (seg) (seg as HTMLElement).focus({ preventScroll: true });
    }

    function _setHidden(el: HTMLElement, hidden: boolean) {
      if (hidden) el.setAttribute('hidden', '');
      else el.removeAttribute('hidden');
    }

    /* ── Filter evaluation ──────────────────────────────────────── */

    function _gradedCountFor(a: FvAssessment, students: FvStudent[], allScores: PhoneScoreMap) {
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
    function _matchesAllFilters(a: FvAssessment, ctx: PhoneListContext) {
      // Segment: 'recent' narrows to last 30 days regardless of sheet state.
      // An undated assessment is in no date range, as in no term.
      if (_segmentMode === 'recent') {
        if (ctx.recentCutoff && (!a.date || parseLocalDate(a.date) < ctx.recentCutoff)) return false;
      }
      // To Grade: only the pieces with work waiting (S7-F1).
      if (_segmentMode === 'tograde' && !MGradeQuiz.anyWaiting(ctx.cid, a)) return false;
      // Category: '__none' sentinel matches assessments with no categoryId.
      if (_filters.category.length > 0) {
        var cat = a.categoryId || '__none';
        if (_filters.category.indexOf(cat) === -1) return false;
      }
      // Module: same sentinel pattern.
      if (_filters.module.length > 0) {
        var mod = a.moduleId || '__none';
        if (_filters.module.indexOf(mod) === -1) return false;
      }
      // Date range: segment === 'recent' already applied above, don't double-cut.
      if (_segmentMode !== 'recent' && _filters.dateRange !== 'all') {
        if (ctx.term) {
          // A reporting term keeps the assessments dated inside it. An
          // undated assessment is in no term (docs/DECISIONS.md, "Reporting
          // periods" item 2).
          if (!a.date) return false;
          var day = parseLocalDate(a.date);
          if (day < parseLocalDate(ctx.term.starts_on) || day > parseLocalDate(ctx.term.ends_on)) return false;
        } else {
          var cutoff = ctx.dateCutoffs[_filters.dateRange];
          if (cutoff && (!a.date || parseLocalDate(a.date) < cutoff)) return false;
        }
      }
      // Graded status.
      if (_filters.gradedStatus !== 'all') {
        var graded = _gradedCountFor(a, ctx.students, ctx.allScores);
        var total = ctx.students.length;
        if (_filters.gradedStatus === 'has-ungraded' && graded >= total) return false;
        if (_filters.gradedStatus === 'fully-graded' && graded < total) return false;
      }
      return true;
    }

    /* ── Filter assessment list ─────────────────────────────────── */
    function _filterCtx(cid: string) {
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
        term: _termForValue(cid, _filters.dateRange),
      };
    }

    function filterAssessments(cid: string, mode?: string | null) {
      // To Return is a segment only in a class that holds grades (S1-F3).
      if (mode === 'toreturn' && !_holdsGrades(cid)) mode = null;
      // To Grade is a segment only in a class whose students send work (S7-F1).
      if (mode === 'tograde' && !MGradeQuiz.lists(cid)) mode = 'recent';
      if (mode) _segmentMode = mode;
      // Recent is itself a date range, so it replaces the sheet's.
      if (mode === 'recent' && _filters.dateRange !== 'all') {
        _filters.dateRange = 'all';
        _saveFilters(cid);
      }

      var assessments = getAssignedAssessments(cid);
      var ctx = _filterCtx(cid);

      // Update segmented control active state
      document.querySelectorAll('.m-seg-btn[data-action="m-grade-seg"]').forEach(function (btn) {
        btn.classList.toggle('m-seg-active', btn.getAttribute('data-val') === _segmentMode);
        if (btn.hasAttribute('aria-pressed'))
          btn.setAttribute('aria-pressed', btn.getAttribute('data-val') === _segmentMode ? 'true' : 'false');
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
      if (caught) _setHidden(caught, !(_segmentMode === 'tograde' && !shown));
    }

    /* ── Filter sheet ───────────────────────────────────────────── */

    /* The filter that applies as it is tapped (S7-F1): Status, Date,
       Category and Module as short lists, a check on each row picked (not
       outlined capsules: Colin, 2026-11-25), Clear All
       and Done. Each tap changes the list under the sheet at once. */

    // html-safe: labels go through MC.esc; values are ours or category ids through MC.esc
    function _renderLiveFilterSheet(cid: string) {
      var categories = typeof getCategories === 'function' ? getCategories(cid) : [];
      var modules = typeof getModules === 'function' ? getModules(cid) : [];
      var chip = function (action: string, kind: PhoneFilterKind, value: string, label: string, on: boolean) {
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
      var one = function (kind: PhoneFilterKind, value: string, label: string) {
        return chip('m-grade-filter-seg', kind, value, label, _filters[kind] === value);
      };
      // Category and Module: any number of chips, and their None.
      var many = function (kind: PhoneFilterKind, list: PhoneFilterOption[], none: string) {
        return (
          list
            .map(function (x: PhoneFilterOption) {
              return chip('m-grade-filter-toggle', kind, x.id, x.name, _filters[kind].indexOf(x.id) >= 0);
            })
            .join('') + chip('m-grade-filter-toggle', kind, '__none', none, _filters[kind].indexOf('__none') >= 0)
        );
      };
      var section = function (title: string, chips: string) {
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
            _terms(cid)
              .map(function (t: PhoneReportingTerm) {
                return one('dateRange', _termValue(t), t.label);
              })
              .join(''),
        ) +
        ((categories || []).length ? section('Category', many('category', categories, 'No Category')) : '') +
        ((modules || []).length ? section('Module', many('module', modules, 'No Module')) : '') +
        '</div>'
      );
    }

    function _syncLiveChips() {
      document.querySelectorAll('#m-sheet-container .m-live-filter .m-filter-row').forEach(function (btn) {
        var kind = btn.getAttribute('data-kind') as PhoneFilterKind;
        var val = btn.getAttribute('data-val') as string;
        var on = Array.isArray(_filters[kind]) ? _filters[kind].indexOf(val) >= 0 : _filters[kind] === val;
        btn.classList.toggle('m-filter-active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }

    // The filters apply to the whole list: Recent would otherwise keep
    // hiding older work under them without a word.
    function _liveChanged() {
      _saveFilters(_pickerCid as string);
      _syncLiveChips();
      filterAssessments(_pickerCid as string, _segmentMode === 'recent' && _activeFilterCount() > 0 ? 'all' : null);
    }

    function doneFilterSheet() {
      MC.dismissSheet();
    }

    function openFilterSheet(cid: string) {
      MC.presentSheet(_renderLiveFilterSheet(cid));
    }

    /* ── Action dispatch from shell.js ──────────────────────────── */

    function onFilterTogglePill(kind: PhoneFilterKind, value: string) {
      var list = _filters[kind];
      if (!Array.isArray(list)) return;
      var at = list.indexOf(value);
      if (at >= 0) list.splice(at, 1);
      else list.push(value);
      _liveChanged();
    }

    // A chip tapped again lets go of it.
    function onFilterSegChange(kind: PhoneFilterKind, value: string) {
      (_filters as Record<string, string | string[]>)[kind] = _filters[kind] === value ? 'all' : value;
      _liveChanged();
    }

    function clearFilterSheet(cid: string) {
      _filters = _cloneFilters(_FILTER_DEFAULTS);
      _saveFilters(cid);
      _liveChanged();
    }

    return {
      renderPicker: renderPicker,
      filterAssessments: filterAssessments,
      openFilterSheet: openFilterSheet,
      onFilterTogglePill: onFilterTogglePill,
      onFilterSegChange: onFilterSegChange,
      clearFilterSheet: clearFilterSheet,
      refreshToReturn: refreshToReturn,
      askReturnAll: askReturnAll,
      studentDrafts: studentDrafts,
      returnFromCard: returnFromCard,
      openRowMenu: openRowMenu,
      doneFilterSheet: doneFilterSheet,
      segment: function () {
        return _segmentMode;
      },
    };
  })();

  /* ══ The grader ══════════════════════════════════════════════ */
  var Speed = (function () {
    var _currentIdx = 0;
    var _undoStack = [] as PhoneUndoEntry[];
    var _scrollRAF: number | null = null;
    // The card a jump is sliding to: the cards it passes on the way never
    // become the one on screen. A second after the jump the cards rule again,
    // so a finger that stops the slide is followed.
    var _jumpTo: number | null = null;
    var _jumpTimer: number | null = null;
    // Rubric view per assessment (true unless Tags is chosen) and the
    // Advanced Rubric checklists open, keyed sid:aid:critId.
    var _rubricView = {} as Record<string, boolean>;
    var _openChecks = {} as Record<string, boolean>;

    /* ── Student Card Swiper Screen ─────────────────────────────── */
    /* ── Group work (Group grading, shared/data.js) ─────────────────
       Pair and Group work is graded one group at a time, as on the desktop.
       The strip shows a circle per group (G1, G2 …); a group's card lists its
       members, each with their own M | EXC | LATE and a ⋯ button whose sheet
       has Grade Separately; its levels are those of the member the group's
       grade is copied from, and saving them fills every member. A member
       graded separately gets a card of their own after their group, with
       Graded Separately From and Back to Group Grade (which asks first). */

    // The swiper's cards in order: on group work a card per group (drawn from
    // the member its grade comes from), each followed by its members graded
    // separately, then the students in no group (groupGradingUnits, shared
    // with the desktop); on other work a card per student.
    /* Grading only the work waiting (S7-F2: the row menu's Grade the N
       Waiting, a To Grade row): the students are fixed when the screen
       opens, so a card graded on the way stays in the strip and Return and
       Next goes to the next student in it. */
    var _onlyAid: string | null = null;
    var _onlyIds: string[] | null = null;
    var _onlyOrdered = false; // _onlyIds is an order to keep (the Work Wall's), not a filter
    /* The grader on one student's work (S7-F4: Grade on a To Grade row):
       { cid, sid, aids, kinds } with the student's pieces fixed when it
       opens, a tab for each, one card at a time. Null otherwise. */
    var _student: GradeSwiperStudent | null = null;

    // Is this the last card: in one student's work, the last piece.
    function _lastCard(units: PhoneGradeUnit[], idx: number) {
      if (_student) return (_swiperAid == null ? -1 : _student.aids.indexOf(_swiperAid)) >= _student.aids.length - 1;
      return idx >= units.length - 1;
    }

    // html-safe: titles go through MC.esc; ids are ours
    function _studentTabsHtml(cid: string, st: FvStudent) {
      var first = displayNameFirst(st) || displayName(st);
      return (
        '<div class="m-work-tabs" role="tablist" aria-label="' +
        MC.esc(first + '\u2019s work to grade') +
        '">' +
        (_student as GradeSwiperStudent).aids
          .map(function (aid, i) {
            var a = _assessmentById(cid, aid);
            if (!a) return '';
            var on = aid === _swiperAid;
            var tail = '';
            if ((_student as GradeSwiperStudent).kinds[i] === 'notin')
              tail = ' \u00b7 ' + (getAssignmentStatus(cid, st.id, aid) === 'NS' ? 'Missing' : 'Not In');
            return (
              '<button type="button" role="tab" class="m-work-tab' +
              (on ? ' m-work-tab-on' : '') +
              '" aria-selected="' +
              on +
              '" data-action="m-grade-student-piece" data-aid="' +
              aid +
              '">' +
              MC.esc(a.title + tail) +
              '</button>'
            );
          })
          .join('') +
        '</div>'
      );
    }

    function _swiperUnits(cid: string, a: FvAssessment | null) {
      var all = _allUnits(cid, a);
      if (!_onlyIds || !a || a.id !== _onlyAid) return all;
      // Where a unit (a group shows once) falls in the list: its first member's place.
      var at = function (u: PhoneGradeUnit) {
        var ids = u.view ? u.view.members : [u.st.id];
        var best = -1;
        ids.forEach(function (m: string) {
          var i = (_onlyIds as string[]).indexOf(m);
          if (i !== -1 && (best === -1 || i < best)) best = i;
        });
        return best;
      };
      var kept = all.filter(function (u: PhoneGradeUnit) {
        return at(u) !== -1;
      });
      if (_onlyOrdered)
        kept.sort(function (x: PhoneGradeUnit, y: PhoneGradeUnit) {
          return at(x) - at(y);
        });
      return kept;
    }

    function _allUnits(cid: string, a: FvAssessment | null): PhoneGradeUnit[] {
      var students = sortStudents(getStudents(cid).slice(), 'alpha');
      var byId = {} as Record<string, FvStudent>;
      students.forEach(function (st: FvStudent) {
        byId[st.id] = st;
      });
      var units = groupGradingUnits(
        cid,
        a,
        students.map(function (st: FvStudent) {
          return st.id;
        }),
      );
      if (!units)
        return students.map(function (st: FvStudent) {
          return { st: st, label: displayName(st) };
        });
      return units.map(function (u) {
        if (u.linked)
          return {
            st: byId[u.source],
            label: collabGroupLabel(u.group),
            thumb: (u.group.kind === 'pair' ? 'P' : 'G') + (u.group.index + 1),
            view: { group: u.group, members: u.members, linked: u.linked },
          };
        return { st: byId[u.sid], label: displayNameWithLast(byId[u.sid]), separateFrom: u.separateFrom || null };
      });
    }

    // Which card a student is graded on: their own, or their group's.
    function studentCardIndex(cid: string, aid: string, sid: string) {
      var a = (getAssignedAssessments(cid) || []).find(function (x: FvAssessment) {
        return x.id === aid;
      });
      if (!a) return -1;
      return _swiperUnits(cid, a).findIndex(function (u: PhoneGradeUnit) {
        if (u.view) return u.view.members.indexOf(sid) !== -1 && !isGradedSeparately(a, sid);
        return u.st.id === sid;
      });
    }

    /* What is out of the ordinary on a card, as chips above the paper: IEP, MOD or ELL; a
       status (Late, Missing, Excused; set from ⋯, a tap on its chip takes it off) and, on a
       pair's or group's card, whose it is; Graded Separately. Nothing when there is nothing to say. */
    // html-safe: names go through MC.esc; classes and labels are fixed words
    function _chipsHtml(
      cid: string,
      assessment: FvAssessment,
      unit: PhoneGradeUnit,
      allStatuses: Record<string, string>,
    ) {
      var members = unit.view ? unit.view.members : [unit.st.id];
      var students = getStudents(cid);
      var seen = {} as Record<string, boolean>;
      var html = '';
      var add = function (cls: string, text: string) {
        html += '<span class="' + cls + '">' + MC.esc(text) + '</span>';
      };
      members.forEach(function (m: string) {
        var st = students.find(function (x: FvStudent) {
          return x.id === m;
        });
        if (!st) return;
        (st.designations || []).forEach(function (code: string) {
          var des = (BC_DESIGNATIONS as Record<string, { iep?: boolean; modified?: boolean }>)[code];
          var kind = des && des.iep ? 'iep' : des && des.modified ? 'mod' : code === 'ELL' ? 'ell' : '';
          if (!kind || seen[kind]) return;
          seen[kind] = true;
          add('m-badge m-badge-' + kind, kind.toUpperCase());
        });
      });
      members.forEach(function (m: string) {
        var st = students.find(function (x: FvStudent) {
          return x.id === m;
        });
        // A pair's or group's chip says whose it is.
        var who = unit.view && st ? (displayNameFirst(st) || displayName(st)) + ': ' : '';
        if (unit.view && isGradedSeparately(assessment, m)) return add('m-grade-chip', who + 'Graded Separately');
        var status = allStatuses[m + ':' + assessment.id] || null;
        if (status)
          html += MGradeLook.statusChip(
            m,
            assessment.id,
            status,
            who + (_STATUS_WORDS as Record<string, string>)[status],
          );
      });
      if (unit.separateFrom) add('m-grade-chip', 'Graded Separately');
      return html ? '<div class="m-grade-chips">' + html + '</div>' : '';
    }
    var _STATUS_WORDS = { NS: 'Missing', EXC: 'Excused', LATE: 'Late' };

    // Draw the swiper's cards and the progress line again in place, on the same card.
    function _redrawSwiper(cid: string, aid: string) {
      var swiper = document.getElementById('m-swiper');
      var strip = document.getElementById('m-grade-progress');
      if (!swiper || !strip) return;
      var idx = _currentIdx;
      var tmp = document.createElement('div');
      // html-safe: renderSwiper escapes its text (see _renderStudentCard)
      tmp.innerHTML = renderSwiper(cid, aid, { keep: true });
      // html-safe: copied from the checked renderSwiper markup above
      swiper.innerHTML = (tmp.querySelector('#m-swiper') as HTMLElement).innerHTML;
      // html-safe: copied from the checked renderSwiper markup above
      strip.innerHTML = (tmp.querySelector('#m-grade-progress') as HTMLElement).innerHTML;
      _fitCritComments(swiper);
      var total = strip.querySelectorAll('.m-prog-seg').length;
      jumpToStudent(Math.min(idx, total - 1), true);
      MGradePhotos.hydrate(swiper, cid); // after the jump: the cards round the one on screen
    }

    // opts.only 'tograde': the students whose work waits, as it is now (S7-F2).
    function renderSwiper(cid: string, aid: string, opts?: PhoneSwiperOpts | null) {
      _swiperCid = cid;
      _swiperAid = aid;
      var assessments = getAssignedAssessments(cid);
      var assessment = assessments.find(function (a: FvAssessment) {
        return a.id === aid;
      });
      if (!assessment) return '<div class="m-screen"><div class="m-empty">Assessment not found</div></div>';
      // A redraw in place (opts.keep) keeps the students it had.
      if (!(opts && opts.keep && _onlyAid === aid)) {
        _onlyAid = null;
        _onlyIds = null;
        _onlyOrdered = false;
        _student = null;
      }
      // A grading screen opened afresh shows each not-in card's criteria collapsed.
      if (!(opts && (opts.keep || opts.pinned))) _paperOpen = {};
      if (opts && opts.student) {
        // The student's pieces: the list given (a piece shown after another),
        // or their To Grade list now. A piece no longer on it opens as usual.
        var stuSid = opts.student;
        var aids = opts.aids;
        var kinds = opts.kinds;
        if (!Array.isArray(aids) || !Array.isArray(kinds) || aids.length !== kinds.length) {
          var rows = MGradePhotos.studentList(cid, stuSid) as { a: FvAssessment; kind: string }[];
          aids = rows.map(function (r: { a: FvAssessment; kind: string }) {
            return r.a.id;
          });
          kinds = rows.map(function (r: { a: FvAssessment; kind: string }) {
            return r.kind;
          });
        }
        var known = getStudents(cid).some(function (x: FvStudent) {
          return x.id === stuSid;
        });
        if (known && aids.indexOf(aid) !== -1) {
          _student = { cid: cid, sid: stuSid, aids: aids.slice(), kinds: kinds.slice() };
          _onlyAid = aid;
          _onlyIds = [stuSid];
        }
      }
      if (opts && opts.only === 'tograde') {
        // Drawn again (opts.pinned): the students it had, though one graded since no longer waits.
        var waiting = opts.pinned || MGradePhotos.toGrade(cid, assessment);
        if (waiting.length) {
          _onlyAid = aid;
          _onlyIds = waiting as string[];
        }
      }
      // The Work Wall's Grade in This Order (S14): these students, in this order.
      if (opts && Array.isArray(opts.ids) && !opts.student && opts.only !== 'tograde') {
        var inClass = {} as Record<string, boolean>;
        getStudents(cid).forEach(function (x: FvStudent) {
          inClass[x.id] = true;
        });
        var ordered = opts.ids.filter(function (id: string, i: number) {
          return inClass[id] && (opts.ids as string[]).indexOf(id) === i;
        });
        if (ordered.length) {
          _onlyAid = aid;
          _onlyIds = ordered;
          _onlyOrdered = true;
        }
      }

      var units = _swiperUnits(cid, assessment);
      _drawn = { cid: cid, aid: aid, units: units };
      var students = units.map(function (u: PhoneGradeUnit) {
        return u.st;
      });
      var allScores = getScores(cid);
      _currentIdx = 0;
      _caughtUp = false;

      var stuSt = _student ? students[0] : null;
      // The top bar names the card on screen, its name opens the class list,
      // and ⋯ holds what a card rarely needs (teacher-mobile/grade-look.js).
      var bar = MGradeLook.bar(cid, aid, units, !!stuSt);
      var nav = MC.navBar({
        id: 'grade-swiper',
        title: stuSt ? displayName(stuSt) : bar.title || assessment.title,
        titleAction: bar.titleAction,
        backLabel: stuSt ? displayNameFirst(stuSt) || displayName(stuSt) : 'Grade',
        backIconOnly: true,
        // The sync dot is the only place sync problems show, so the grading
        // screen carries it too.
        rightHTML: MC.syncDot() + bar.more,
      });

      // The progress line: a segment for each card, dark once graded, blue for
      // the one on screen. Nothing in it is a control; the class list (the
      // name in the bar) is how a teacher goes to a student. One student's
      // work has a tab for each piece instead, and keeps the line hidden for
      // the card count.
      var progress =
        '<div class="m-grade-progress" id="m-grade-progress" aria-hidden="true"' + (stuSt ? ' hidden' : '') + '>';
      students.forEach(function (st: FvStudent, idx: number) {
        var isGraded = (allScores[st.id] || []).some(function (s: FvScoreEntry) {
          return s.assessmentId === aid && isScoreEntered(assessment, s);
        });
        progress +=
          '<span class="m-prog-seg' +
          (idx === 0 ? ' is-current' : '') +
          (isGraded ? ' is-graded' : '') +
          '" data-sid="' +
          st.id +
          '"></span>';
      });
      progress += '</div>';
      if (stuSt) progress += _studentTabsHtml(cid, stuSt);

      var allStatuses = getAssignmentStatuses(cid);
      var swiper = '<div class="m-swiper" id="m-swiper">';
      students.forEach(function (st: FvStudent, idx: number) {
        swiper += _renderStudentCard(cid, st, assessment, allScores, allStatuses, units[idx]);
      });
      swiper += '</div>';

      return (
        '<div class="m-screen m-screen-hidden" id="m-screen-grade-swiper">' +
        nav +
        progress +
        swiper +
        _returnBarHtml(cid, assessment, units, 0) +
        '</div>'
      );
    }

    /* ── The grading screen's bottom bar ────────────────────────────
       Under the cards, above the tab bar, for the card on screen: For
       Revision beside Return and Next (Return and Finish on the last card)
       while its grade waits; "Returned Nov 3" once it is given; the button
       greyed out with nothing in. In a class that returns as soon as it
       saves (or has no student page) there is nothing to return, so the
       button is Next Student. It is the desktop grader's row
       (_graderReturnHtml, teacher/page-assignments.js) and follows its
       rules: a change to a returned grade adds what the student still sees;
       a status alone is not a grade, so a piece with a status and nothing
       in shows no Return; a DIBELS benchmark is not returned; a group's
       card returns every member still graded with the group. It is drawn
       again only when it changes. */
    var _swiperAid = null as string | null;
    // Set while the next card slides in after Return and Next.
    var _returnSliding: number | null = null;
    var RETURN_SLIDE_MS = 500;

    // The students a card's Return returns: the group's linked members, or the one student.
    function _cardReturnIds(unit: PhoneGradeUnit) {
      return unit.view ? (unit.view.linked || []).slice() : [unit.st.id];
    }

    // { state, act }: the line that says where the grade stands, and the buttons.
    // html-safe: fixed labels; the name and the date go through MC.esc
    function _returnBarParts(cid: string, a: FvAssessment, unit: PhoneGradeUnit, last: boolean) {
      var parts = _returnBarOwn(cid, a, unit, last);
      // For Revision or Take Back, then the blue button.
      return { state: parts.state, act: (parts.lead || '') + parts.act };
    }

    // The blue button of a class that returns as it saves: on to the next card.
    function _nextStudentBtn(last: boolean) {
      return (
        '<button type="button" class="m-grade-return-btn" data-action="m-grade-next-student">' +
        (last ? 'Finish' : 'Next Student') +
        '</button>'
      );
    }

    function _returnBarOwn(cid: string, a: FvAssessment, unit: PhoneGradeUnit, last: boolean): PhoneBarParts {
      var none = { state: '', act: '' };
      if (!unit) return none;
      // A return held for Undo already reads as returned.
      if (MGradeLook.held(cid, a.id, unit.st.id))
        return { state: '<span class="m-returned-mark">Returned</span>', act: '' };
      // What the bar says is worked out once for both layouts (S11-T1),
      // revisions with it (S11-F1, the board "Phone: Return for Revision").
      var area = GraderWork.returnArea(cid, a, unit.st.id, _cardReturnIds(unit), { revisions: true });
      var holds = _holdsGrades(cid);
      var base = holds
        ? area
          ? _returnBarArea(cid, a, unit, last, area)
          : none
        : { state: '', act: _nextStudentBtn(last) };
      return area ? _revisionBarParts(cid, a, unit, area, base) : base;
    }

    // html-safe: fixed labels; the name and the date go through MC.esc
    function _returnBarArea(cid: string, a: FvAssessment, unit: PhoneGradeUnit, last: boolean, area: PhoneReturnArea) {
      var label = last ? 'Return and Finish' : 'Return and Next';
      // Out for revision: no Return until the revision is in.
      if (area.kind === 'none' || area.kind === 'revising') return { state: '', act: '' };
      if (area.kind === 'empty' || area.kind === 'revised') {
        return {
          state: '',
          act:
            '<button type="button" class="m-grade-return-btn" data-action="m-grade-return-next" disabled>' +
            label +
            '</button>',
        };
      }
      if (area.kind === 'returned') {
        var on = area.returnedAt ? formatShortDate(area.returnedAt) : '';
        return {
          state: '<span class="m-returned-mark">' + MC.esc(on ? 'Returned ' + on : 'Returned') + '</span>',
          act: phoneTakeBackHtml(cid, a, unit, area),
        };
      }
      var given = area.given;
      var still = '';
      if (given) {
        var who = unit.view ? collabGroupLabel(unit.view.group) : displayNameFirst(unit.st) || 'The student';
        var when = given.returnedAt ? ' ' + formatShortDate(given.returnedAt) : '';
        still =
          '<span class="m-grade-return-still">' +
          MC.esc(who + ' still sees the grade you returned' + when + '.') +
          '</span>';
      }
      return {
        state: still,
        act:
          '<button type="button" class="m-grade-return-btn" data-action="m-grade-return-next">' + label + '</button>',
      };
    }

    /* ── Revisions on the phone (S11-F1, the board "Phone: Return for
       Revision") ──────────────────────────────────────────────────────
       In a class whose revisions are on (Demo Mode, the build switch and
       Send Work), on one student's own card: For Revision beside Return and
       Next opens the Return for Revision sheet (What to Fix, Revise By,
       which criterion, and the grade kept until the new version replaces
       it; the board's Hide is left out, Colin, Nov 11). While the revision
       is out the bar says so, with Take Back. Each answer acts only while
       the grading screen still shows the same class, piece and student, and
       the sheet's only while that sheet is still up. */
    var _revisionBusy = false;
    var _revisionMsg: string | null = null;

    // "Tue, Nov 10" for a 'YYYY-MM-DD'.
    function _reviseByText(day: string | null | undefined) {
      var d = parseLocalDate(String(day || ''));
      if (isNaN(d.getTime())) return '';
      return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    }

    // html-safe: fixed labels; dates through MC.esc; ids are ours or escaped
    function _revisionBarParts(
      cid: string,
      a: FvAssessment,
      unit: PhoneGradeUnit,
      area: PhoneReturnArea,
      parts: PhoneBarParts,
    ) {
      var ids = ' data-sid="' + unit.st.id + '" data-aid="' + a.id + '"';
      if (area.revise) {
        return {
          state: parts.state,
          lead:
            '<button type="button" class="m-grade-revise-btn" data-action="m-grade-revision"' +
            ids +
            (_revisionBusy ? ' disabled' : '') +
            '>For Revision</button>',
          act: parts.act,
        };
      }
      var r = area.revision;
      if (!r) return parts;
      var state = parts.state;
      if (area.kind === 'revising') {
        state =
          '<span class="m-revising-mark">Revising</span><span class="m-grade-return-text">' +
          MC.esc('Returned for Revision' + (r.revise_by ? ' · Revise by ' + _reviseByText(r.revise_by) : '')) +
          '</span>';
      }
      if (_revisionMsg) state += '<span class="m-grade-return-still">' + MC.esc(_revisionMsg) + '</span>';
      return {
        state: state,
        lead:
          '<button type="button" class="m-grade-revise-btn" data-action="m-grade-revision-takeback"' +
          ids +
          ' data-id="' +
          MC.esc(r.id) +
          '"' +
          (_revisionBusy ? ' disabled' : '') +
          '>' +
          (_revisionBusy ? 'Taking Back…' : 'Take Back') +
          '</button>',
        act: parts.act,
      };
    }

    // The grading screen still shows `sid`'s card on `aid` in `cid`.
    function _stillOn(cid: string, aid: string, sid: string) {
      if (_swiperCid !== cid || _swiperAid !== aid || !document.getElementById('m-screen-grade-swiper')) return false;
      var a = _assessmentById(cid, aid);
      var unit = a ? _swiperUnits(cid, a)[_currentIdx] : null;
      return !!unit && unit.st.id === sid;
    }

    function _revisionKey(prefix: string) {
      return window.crypto && crypto.randomUUID
        ? crypto.randomUUID()
        : prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
    }

    function openRevisionSheet(cid: string, aid: string, sid: string) {
      var a = _assessmentById(cid, aid);
      var st = (getStudents(cid) || []).find(function (x: FvStudent) {
        return x.id === sid;
      });
      if (!a || !st || _revisionBusy || !_stillOn(cid, aid, sid)) return;
      _saveTyped(cid, sid);
      MC.presentSheet(MRevisionSheet.html(cid, a, st));
      MRevisionSheet.wire();
      var fix = document.getElementById('m-revision-fix');
      if (fix) fix.focus();
    }

    function sendRevision(cid: string, aid: string, sid: string, btn: HTMLButtonElement | HTMLInputElement) {
      var sheet = (btn && btn.closest('.m-revision-sheet')) as HTMLElement & { _fvBusy?: boolean };
      if (!sheet || sheet._fvBusy) return;
      var say = function (text: string) {
        (sheet.querySelector('.m-revision-msg') as HTMLElement).textContent = text;
      };
      var fix = sheet.querySelector('.m-revision-fix') as HTMLTextAreaElement; // may be empty: the feedback can be in the work itself
      var crit = sheet.querySelector('.m-revision-crit') as HTMLSelectElement | null;
      var request = {
        what_to_fix: fix.value.slice(0, 2000),
        revise_by: (sheet.querySelector('.m-revision-by') as HTMLInputElement).value || null,
        criterion_ids: crit && crit.value ? [crit.value] : [],
      };
      sheet._fvBusy = true;
      btn.disabled = true;
      btn.textContent = 'Returning…';
      Grader.returnForRevision(cid, sid, aid, request, _revisionKey('rv')).then(function (
        res: PhoneRevisionReply | null | undefined,
      ) {
        sheet._fvBusy = false;
        // The sheet went, or the screen moved on: nothing more happens here.
        if (!sheet.isConnected || !_stillOn(cid, aid, sid)) return;
        var result = res && res.result;
        if (result === 'made' || result === 'already_open') {
          MC.dismissSheet();
          MC.haptic();
          _revisionMsg = null;
          _redrawSwiper(cid, aid);
          return;
        }
        btn.disabled = false;
        btn.textContent = 'Return for Revision';
        say(
          result === 'invalid'
            ? 'Check What to Fix and the date, then try again.'
            : 'This couldn’t be returned for revision. Try again.',
        );
      });
    }

    function takeBackRevision(cid: string, aid: string, sid: string, requestId: string) {
      if (_revisionBusy || !_stillOn(cid, aid, sid)) return;
      var r = getRevisionRequest(cid, sid, aid);
      if (!r || r.id !== requestId) return;
      _revisionBusy = true;
      _revisionMsg = null;
      _syncReturnBar();
      Grader.cancelRevision(cid, sid, aid, r.id, _revisionKey('rc')).then(function (
        res: PhoneRevisionReply | null | undefined,
      ) {
        _revisionBusy = false;
        var ok = res && (res.result === 'cancelled' || res.result === 'not_open');
        if (!_stillOn(cid, aid, sid)) return;
        _revisionMsg = ok ? null : 'This couldn’t be taken back. Try again.';
        _redrawSwiper(cid, aid);
      });
    }

    // The cards' units as renderSwiper drew them: a save does not sort the class again.
    var _drawn: { cid: string; aid: string; units: ReturnType<typeof _swiperUnits> } | null = null;
    function _drawnUnits(cid: string, a: FvAssessment) {
      return _drawn && _drawn.cid === cid && _drawn.aid === a.id ? _drawn.units : _swiperUnits(cid, a);
    }

    // The card on screen's parts.
    function _returnBarNow(cid: string, a: FvAssessment) {
      var units = _drawnUnits(cid, a);
      return _returnBarParts(cid, a, units[_currentIdx], _lastCard(units, _currentIdx));
    }

    // html-safe: built by _returnBarParts
    function _returnBarHtml(cid: string, a: FvAssessment, units: PhoneGradeUnit[], idx: number) {
      var parts = _returnBarParts(cid, a, units[idx], _lastCard(units, idx));
      return (
        '<div class="m-grade-return' +
        (parts.state || parts.act ? '' : ' is-empty') +
        (parts.act ? '' : ' is-alone') +
        '" id="m-grade-return" tabindex="-1">' +
        '<div class="m-grade-return-state" id="m-grade-return-state" role="status">' +
        parts.state +
        '</div>' +
        '<div class="m-grade-return-act" id="m-grade-return-act">' +
        parts.act +
        '</div></div>'
      );
    }

    /* The bar, for the card on screen now: after a save, and when the card
       changes. When the
       button under the focus goes or changes, the focus stays on the bar.
       `scrolled` says the cards moved under a finger or a slide: while
       Return and Next's own slide runs, the bar already shows the card it is
       going to and stays on it. */
    function _syncReturnBar(scrolled?: boolean) {
      MGroupRows.paint(); // each member's grade on a group's split card
      var cid = _swiperCid as string;
      var a = _assessmentById(cid, _swiperAid);
      if (!a) return;
      if (scrolled && _returnSliding) return;
      var bar = document.getElementById('m-grade-return') as
        (HTMLElement & { _fvShown?: { state?: unknown; act?: unknown } }) | null;
      if (!bar) return;
      var parts = _returnBarNow(cid, a);
      var shown = bar._fvShown || {};
      if (shown.state === parts.state && shown.act === parts.act) return;
      bar._fvShown = parts;
      var state = document.getElementById('m-grade-return-state') as HTMLElement;
      var act = document.getElementById('m-grade-return-act') as HTMLElement;
      // Each part is drawn again only when it changes: the line is read out
      // when it does, and a button swapped out under a finger loses its tap.
      if (shown.state !== parts.state) {
        // html-safe: built by _returnBarParts
        state.innerHTML = parts.state;
      }
      if (shown.act !== parts.act) {
        var held = !!document.activeElement && act.contains(document.activeElement);
        // html-safe: built by _returnBarParts
        act.innerHTML = parts.act;
        // Never to Take Back: an Enter meant for Return and Next must not take a grade back.
        var to = act.querySelector('button:not([disabled]):not([data-m-take-back])') || bar;
        if (held) (to as HTMLElement).focus({ preventScroll: true });
      }
      bar.classList.toggle('is-empty', !parts.state && !parts.act);
      // "Returned Nov 3" stands alone, with no button under it.
      bar.classList.toggle('is-alone', !parts.act);
    }

    /* A grading screen just drawn (renderSwiper) shows its first card's bar:
       the bar is told so, and is not drawn a second time. */
    function _noteReturnBar(cid: string, aid: string) {
      var a = _assessmentById(cid, aid);
      if (!a) return;
      var bar = document.getElementById('m-grade-return') as
        (HTMLElement & { _fvShown?: { state?: unknown; act?: unknown } }) | null;
      if (bar) bar._fvShown = _returnBarNow(cid, a);
    }

    /* What is typed on the card but not saved yet: a comment saves a moment
       after the last key, and points when the field is left. A phone's button
       does not take the focus from a field, so Return saves them first:
       nothing typed is left behind as a new draft on a grade just returned. */
    function _saveTyped(cid: string, sid: string) {
      var card = document.querySelector('.m-swiper-card[data-sid="' + sid + '"]');
      if (!card) return;
      (card.querySelectorAll('.m-pts-input') as NodeListOf<HTMLInputElement>).forEach(function (inp) {
        commitPointsInput(cid, inp);
      });
      (card.querySelectorAll('.m-crit-comment') as NodeListOf<HTMLTextAreaElement>).forEach(function (el) {
        _saveCritComment(cid, el);
      });
      (card.querySelectorAll('.m-crit-own-input') as NodeListOf<HTMLTextAreaElement>).forEach(function (el) {
        MCritOwn.save(cid, el);
      });
      (card.querySelectorAll('.m-overall-comment') as NodeListOf<HTMLTextAreaElement>).forEach(function (el) {
        _saveOverallComment(cid, el);
      });
    }

    /* Return and Next: the grade on screen is returned (a group's, to every
       member still graded with it, held seven seconds for Undo,
       grade-look.js) and the next card comes up. One tap: the card names who
       it is and shows the grade. On the last card, Return and Finish, and
       All Caught Up. */
    function returnAndNext() {
      var cid = _swiperCid as string;
      if (!cid || !_holdsGrades(cid)) return;
      // A second tap while the next card slides in returns nothing: a grade
      // is returned only once its card is on screen.
      if (_returnSliding) return;
      var a = _assessmentById(cid, _swiperAid);
      if (!a) return;
      var units = _swiperUnits(cid, a);
      var unit = units[_currentIdx];
      if (!unit) return;
      _saveTyped(cid, unit.st.id);
      var ids = _cardReturnIds(unit);
      if (!GraderWork.draftsIn(cid, a.id, ids).length) return _syncReturnBar();
      MGradeLook.hold(cid, a.id, unit, function (late: boolean) {
        Grader.returnGrades(cid, a.id, ids);
        if (late) _syncReturnBar();
      });
      MC.haptic();
      _moveOn(cid, a, units);
    }

    /* Next Student: in a class that returns as it saves there is nothing to
       return, so the button only moves on. */
    function nextStudent() {
      var cid = _swiperCid as string;
      if (_returnSliding) return;
      var a = _assessmentById(cid, _swiperAid);
      var units = a ? _swiperUnits(cid, a) : [];
      if (!units[_currentIdx]) return;
      _saveTyped(cid, units[_currentIdx].st.id);
      _moveOn(cid, a, units);
    }

    // On to the next card, or the student's next piece; after the last, All Caught Up.
    function _moveOn(cid: string, a: FvAssessment, units: PhoneGradeUnit[]) {
      if (_student) {
        var at = _student.aids.indexOf(a.id);
        if (at >= 0 && at < _student.aids.length - 1) return showStudentPiece(cid, _student.aids[at + 1]);
        return _showCaughtUp(cid, a);
      }
      if (_currentIdx >= units.length - 1) return _showCaughtUp(cid, a);
      jumpToStudent(_currentIdx + 1);
      _returnSliding = setTimeout(function () {
        _returnSliding = null;
        _syncReturnBar();
      }, RETURN_SLIDE_MS);
    }

    /* All Caught Up: the last card is done. What was returned (or graded, in a
       class that returns nothing), what is not handed in, and the next piece
       with work waiting. Undo on the held return takes the grader back. */
    var _caughtUp = false;
    function _showCaughtUp(cid: string, a: FvAssessment) {
      var screen = document.getElementById('m-screen-grade-swiper');
      if (!screen || _caughtUp) return _syncReturnBar();
      var students = getStudents(cid);
      var scores = getScores(cid);
      var holds = _holdsGrades(cid);
      var done = students.filter(function (st: FvStudent) {
        return holds
          ? GradeState.stateOf(cid, st.id, a.id) === GradeState.RETURNED
          : (scores[st.id] || []).some(function (s: FvScoreEntry) {
              return s.assessmentId === a.id && isScoreEntered(a, s);
            });
      }).length;
      var next = getAssignedAssessments(cid)
        .slice()
        .sort(function (x: FvAssessment, y: FvAssessment) {
          return (y.date || '').localeCompare(x.date || '');
        })
        .find(function (b: FvAssessment) {
          return b.id !== a.id && MGradePhotos.toGradeCount(cid, b) > 0;
        });
      _caughtUp = true;
      var tmp = document.createElement('div');
      // html-safe: MGradeLook.caughtUp escapes the titles; counts are numbers
      tmp.innerHTML = MGradeLook.caughtUp({
        done: done,
        verb: holds ? 'returned' : 'graded',
        notIn: MGradePhotos.notIn(cid, a).length,
        next: next ? { id: next.id, title: next.title } : null,
      });
      screen.appendChild(tmp.firstElementChild as Node);
      var btn = screen.querySelector('.m-grade-done button') as HTMLElement | null;
      if (btn) btn.focus({ preventScroll: true });
    }

    // Undo takes the grader back from All Caught Up.
    function hideCaughtUp() {
      var el = document.getElementById('m-grade-done');
      if (el) el.remove();
      _caughtUp = false;
    }

    // All Caught Up's next piece: the grading screen in place, on the work waiting.
    function gradeNextPiece(aid: string) {
      var cid = _swiperCid as string;
      var screen = document.getElementById('m-screen-grade-swiper');
      if (!screen || !_assessmentById(cid, aid)) return;
      var tmp = document.createElement('div');
      // html-safe: renderSwiper escapes its text (see _renderStudentCard)
      tmp.innerHTML = renderSwiper(cid, aid, { only: 'tograde' });
      var next = tmp.firstElementChild as HTMLElement;
      next.classList.remove('m-screen-hidden');
      if (screen.hasAttribute('data-restore'))
        next.setAttribute('data-restore', JSON.stringify({ kind: 'swiper', aid: aid, only: 'tograde' }));
      (screen.parentNode as Node).replaceChild(next, screen);
      MGradePhotos.releaseUnused();
      setupSwiper(cid, aid);
    }

    /* One student's work: show another of their pieces in place (a tab, or
       Return and Next). What was typed is saved first; the screen keeps its
       place in the stack, and its restore entry names the new piece. */
    function showStudentPiece(cid: string, aid: string) {
      if (!_student || _student.cid !== cid || _student.aids.indexOf(aid) === -1) return false;
      var screen = document.getElementById('m-screen-grade-swiper');
      if (!screen) return false;
      if (aid === _swiperAid) return true;
      var sid = _student.sid;
      _saveTyped(cid, sid);
      var desc = { kind: 'swiper', aid: aid, student: sid, aids: _student.aids, kinds: _student.kinds };
      var tmp = document.createElement('div');
      // html-safe: renderSwiper escapes its text (see _renderStudentCard)
      tmp.innerHTML = renderSwiper(cid, aid, { student: sid, aids: _student.aids, kinds: _student.kinds });
      var next = tmp.firstElementChild as HTMLElement;
      next.classList.remove('m-screen-hidden');
      if (screen.hasAttribute('data-restore')) next.setAttribute('data-restore', JSON.stringify(desc));
      (screen.parentNode as Node).replaceChild(next, screen);
      MGradePhotos.releaseUnused();
      var navBar = next.querySelector('.m-nav-bar');
      if (navBar && MC.setupScrollTitle) MC.setupScrollTitle(next, navBar.id);
      setupSwiper(cid, aid);
      var tab = next.querySelector('.m-work-tab-on') as HTMLElement | null;
      if (tab) tab.focus({ preventScroll: true });
      return true;
    }

    /* The card to open a To Return row on: the first with a draft. */
    function jumpToFirstDraft(cid: string, aid: string) {
      if (!_holdsGrades(cid)) return;
      var a = _assessmentById(cid, aid);
      if (!a) return;
      var idx = _swiperUnits(cid, a).findIndex(function (unit: PhoneGradeUnit) {
        return GraderWork.draftsIn(cid, aid, _cardReturnIds(unit)).length > 0;
      });
      if (idx > 0) jumpToStudent(idx, true);
    }

    /* A competency row's level and ±: its own entry, or on rubric work the
       level of the criteria that feed it. Levels 1-4 only: 'No Evidence'
       (stored as 0) is reached by tapping the chosen level off, and reads as
       no level chosen, as a fresh card does (every layer treats `score > 0`
       alike). */
    function _tagState(
      cid: string,
      sid: string,
      assessment: FvAssessment,
      tid: string,
      stScores?: FvScoreEntry[] | null,
    ) {
      var rowState = _rubricRowState(cid, sid, assessment, tid);
      if (rowState)
        return { level: rowState.level ? roundLevel(rowState.level) : 0, mod: rowState.mod, mixed: !!rowState.mixed };
      var existing = (stScores || getScores(cid)[sid] || []).filter(function (s: FvScoreEntry) {
        return s.assessmentId === assessment.id && s.tagId === tid;
      });
      if (!existing.length) return { level: 0, mod: 0, mixed: false };
      var last = existing[existing.length - 1];
      return {
        level: last.score ? roundLevel(last.score) : 0,
        mod: normalizeScoreMod(last.score, last.mod),
        mixed: false,
      };
    }

    /* Missing and Excused, as one track on a card with nothing handed in
       (the board "Add Work for a Student"); Late waits for ⋯, where a status
       is set on work that is in. */
    // html-safe: fixed labels; ids are ours
    function _statusTrackHtml(cid: string, st: FvStudent, assessment: FvAssessment, status: string | null) {
      return (
        '<div class="m-status-row" role="group" aria-label="Status">' +
        [
          ['NS', 'Missing'],
          ['EXC', 'Excused'],
        ]
          .map(function (pair) {
            return (
              '<button type="button" class="m-status-pill' +
              (status === pair[0] ? ' m-status-active' : '') +
              '" data-action="m-grade-status" data-val="' +
              pair[0] +
              '" data-sid="' +
              st.id +
              '" data-aid="' +
              assessment.id +
              '"' +
              (canSetAssignmentStatus(cid, st.id, assessment.id, pair[0]) ? '' : ' disabled') +
              ' aria-pressed="' +
              (status === pair[0]) +
              '">' +
              pair[1] +
              '</button>'
            );
          })
          .join('') +
        '</div>'
      );
    }

    // A competency's name and its section's colour, as its row shows them.
    function _tagInfo(cid: string, assessment: FvAssessment, tid: string) {
      var tag = getTagById(cid, tid);
      var sec = getSectionForTag(cid, tid);
      var key = tag ? null : scoreKeyInfo(cid, assessment, tid);
      var label = tag
        ? tag.label || tag.name || tag.shortName || tag.code || ''
        : key
          ? key.label
          : 'No longer in the learning map';
      return { label: label, color: sec ? sec.color : '#888' };
    }

    /* A competency's row (work scored by competency, not by rubric
       criterion): its name over a track, with − and + beside the name once a
       level is chosen, and `more` (a ⋯ on a group's split card) after them. */
    // html-safe: labels go through MC.esc; colours through cssColor; ids and levels are ours or numbers
    function _tagGroupHtml(
      cid: string,
      st: FvStudent,
      assessment: FvAssessment,
      tid: string,
      stScores: FvScoreEntry[] | null,
      more?: string,
    ) {
      var rowIds = ' data-sid="' + st.id + '" data-aid="' + assessment.id + '" data-tid="' + tid + '"';
      var info = _tagInfo(cid, assessment, tid);
      var now = _tagState(cid, st.id, assessment, tid, stScores);
      return (
        '<div class="m-score-group" data-level="' +
        (now.mixed ? 0 : now.level) +
        '"><div class="m-crit-head"><span class="m-crit-name"><span class="m-score-tag-dot" style="background:' +
        cssColor(info.color) +
        '"></span>' +
        MC.esc(info.label) +
        '</span><div class="m-crit-tools">' +
        _fineTuneHtml(rowIds, now.mixed ? 0 : now.level, now.mod, info.label!) +
        (more || '') +
        '</div></div>' +
        '<div class="m-score-btns" role="radiogroup" aria-label="Level for ' +
        MC.esc(info.label) +
        '">' +
        MC.levelButtonsHTML({
          order: levelOrderFor(cid),
          level: now.level,
          mod: now.mod,
          mixed: now.mixed,
          action: 'm-grade-score',
          attrs: rowIds,
        }) +
        '</div></div>'
      );
    }

    // The points control: − 17.5 / 24 +, and the percent under it.
    // html-safe: names go through MC.esc; ids and numbers are ours
    function _pointsHtml(
      cid: string,
      st: FvStudent,
      assessment: FvAssessment,
      unit: PhoneGradeUnit,
      tagLines: string,
      tid: string,
    ) {
      var max = pointsPossibleFor(cid, st.id, assessment);
      var ids = ' data-sid="' + st.id + '" data-aid="' + assessment.id + '" data-max="' + max + '"';
      var rawScore = getPointsScore(cid, st.id, assessment.id);
      return (
        '<div class="m-score-group m-pts-group" data-sid="' +
        st.id +
        '" data-aid="' +
        assessment.id +
        '" data-tid="' +
        tid +
        '">' +
        tagLines +
        '<div class="m-pts-row"><button type="button" class="m-pts-step" data-action="m-grade-points-dec"' +
        ids +
        ' aria-label="Minus 1">\u2212</button>' +
        '<input class="m-pts-input" type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off" placeholder="\u2014" aria-label="Points for ' +
        MC.esc(unit && unit.view ? unit.label : displayNameWithLast(st)) +
        ', out of ' +
        max +
        '" id="m-pts-' +
        st.id +
        '-' +
        assessment.id +
        '"' +
        ids +
        ' value="' +
        (rawScore != null ? formatPoints(rawScore) : '') +
        '"><span class="m-pts-of">/ ' +
        max +
        '</span><button type="button" class="m-pts-step" data-action="m-grade-points-inc"' +
        ids +
        ' aria-label="Plus 1">+</button></div>' +
        '<div class="m-pts-result"><span class="m-pts-pct" id="m-pts-pct-' +
        st.id +
        '-' +
        assessment.id +
        '">' +
        pointsPctHtml(rawScore, max, 0) +
        '</span>' +
        _factoredHtml(assessment, rawScore, max, 'm-pts-fac-' + st.id + '-' + assessment.id) +
        '</div></div>'
      );
    }

    // html-safe: names, labels and criterion text go through MC.esc; colours through cssColor; ids, levels and points are ours or numbers; _criterionGroupHtml, _completionBtnsHtml, _tagGroupHtml, _pointsHtml, _chipsHtml, MC.levelButtonsHTML and pointsPctHtml are checked.
    function _renderStudentCard(
      cid: string,
      st: FvStudent,
      assessment: FvAssessment,
      allScores: PhoneScoreMap,
      allStatuses: Record<string, string>,
      unit: PhoneGradeUnit,
    ) {
      var stScores = allScores[st.id] || [];
      var status = allStatuses[st.id + ':' + assessment.id] || null;
      // Points and Complete/Incomplete are one value per assessment, so they get
      // one control rather than one per competency.
      var isPoints = assessment.scoreMode === 'points';
      // A card with nothing in has Add Work, its own status track and Grade
      // From Paper (the board "Add Work for a Student").
      var notInCard = MGradePhotos.notInCard(cid, assessment, st, unit);
      var chips = _chipsHtml(cid, assessment, unit, allStatuses);

      var tagGroups = '';
      if (isCompletionScored(assessment)) {
        tagGroups =
          '<div class="m-score-group m-cmp-group" data-sid="' +
          st.id +
          '" data-aid="' +
          assessment.id +
          '">' +
          _completionBtnsHtml(getCompletionMark(cid, st.id, assessment.id)) +
          '</div>';
      }
      // A rubric of the assessment's own is scored by criterion (Competencies | Rubric, under ⋯).
      var rubric = _rubricViewOn(cid, assessment) ? _ownRubric(cid, assessment) : null;
      if (rubric) {
        tagGroups = (rubric.criteria || [])
          .map(function (crit: PhoneCriterion) {
            return _criterionGroupHtml(cid, st, assessment, rubric!, crit);
          })
          .join('');
      }
      // Nothing in: the criteria under Grade From Paper, each "Not scored ›"
      // (or its level), until one is tapped (the board "Add Work for a Student").
      if (notInCard && rubric && !_paperOpen[st.id + ':' + assessment.id])
        tagGroups = _notScoredHtml(cid, st, assessment, rubric);
      var ptsTagLines = '';
      var ptsTid = null as string | null;
      // Rubric work lists the competencies its criteria feed, as the desktop's
      // Competencies view does (rubricCompetencyRowKeys).
      (isCompletionScored(assessment) || rubric ? [] : rubricCompetencyRowKeys(cid, assessment)).forEach(function (
        tid: string,
      ) {
        if (!(isPoints && assessment.maxPoints))
          return (tagGroups += _tagGroupHtml(cid, st, assessment, tid, stScores));
        // Points mode: one score for the assessment, drawn after the loop
        // under every competency it assesses.
        var info = _tagInfo(cid, assessment, tid);
        ptsTagLines +=
          '<div class="m-score-tag-label"><span class="m-score-tag-dot" style="background:' +
          cssColor(info.color) +
          '"></span>' +
          MC.esc(info.label) +
          '</div>';
        if (ptsTid === null) ptsTid = tid;
      });
      if (ptsTid !== null) tagGroups += _pointsHtml(cid, st, assessment, unit, ptsTagLines, ptsTid);
      // A group's card whose piece has rows graded for each student: its parts (grade-group-rows.js).
      tagGroups = MGroupRows.marks(cid, st, assessment, unit, tagGroups);

      // The Overall Comment: the one feedback box on the work, as on the
      // desktop (score.comment; it prints on the rubric handout).
      var commentText = getScoreComment(cid, st.id, assessment.id);
      var commentId = 'm-overall-' + st.id + '-' + assessment.id;
      var commentRow =
        '<div class="m-overall">' +
        '<label class="m-overall-label" for="' +
        commentId +
        '">' +
        MC.esc(MGradeLook.commentLabel(cid, st, unit)) +
        '</label>' +
        '<textarea class="m-overall-comment" id="' +
        commentId +
        '" rows="2" data-sid="' +
        st.id +
        '" data-aid="' +
        assessment.id +
        '">' +
        MC.esc(commentText) +
        '</textarea></div>';

      // The paper, then the marks, each a card; chips ride on the first.
      var work = MGradePhotos.cardHtml(cid, assessment, st, unit, {
        status: notInCard ? _statusTrackHtml(cid, st, assessment, status) : '',
        chips: chips,
      });
      return (
        '<div class="m-swiper-card" data-sid="' +
        st.id +
        '">' +
        '<div class="m-grade-card-surface' +
        (status === 'NS' || status === 'EXC' ? ' m-card-status-disabled' : '') +
        '">' +
        MGradePhotos.pinHtml(cid, assessment, st, unit) +
        work +
        '<div class="m-grade-marks">' +
        (work ? '' : chips) +
        tagGroups +
        commentRow +
        '</div></div></div>'
      );
    }

    /* ── Rubric view (Rubric Bank plan §5, PR 10) ──────────────────
       An assessment with a rubric of its own is scored by criterion, as the
       desktop's Rubric view does: one row per criterion whose level is saved
       under each of its competencies (rubricCriterionScoreKeys). Tags | Rubric
       switches back to one row per competency. An Advanced Rubric's criterion
       also has a Checks button that opens its checkboxes under the row;
       ticking writes the level they suggest unless the teacher picked one by
       hand (RubricChecks.levelAfterTick). */
    function _ownRubric(cid: string, assessment: FvAssessment | null) {
      if (!assessment || !assessment.rubricId) return null;
      if (isPointsScored(assessment) || isCompletionScored(assessment)) return null;
      return getRubricById(cid, assessment.rubricId) || null;
    }

    function _rubricViewOn(cid: string, assessment: FvAssessment | null) {
      return !!_ownRubric(cid, assessment) && _rubricView[(assessment as FvAssessment).id] !== false;
    }

    function _isAdvanced(rubric: FvRubric | null | undefined) {
      return !!rubric && typeof rubricStyle === 'function' && rubricStyle(rubric) === 'advanced';
    }

    /* A Six-Point rubric (shared/rubric-scale.js): six scores and no ±, each
       stored as the level and ± it counts as, so these read and write the
       stored pair. Its checklist works as an Advanced Rubric's. */
    // The rubric when it has level columns of its own, else null.
    function _isSix(rubric: FvRubric | null | undefined) {
      return !!window.RubricScale && RubricScale.has(rubric) ? rubric : null;
    }
    function _sixOf(cid: string, aid: string) {
      return _isSix(_ownRubric(cid, _assessmentById(cid, aid)));
    }
    // A criterion's six-point score from its _critState, 0 for none.
    function _sixNow(rubric: FvRubric, state: PhoneLevelState) {
      return state.level ? RubricScale.fromStored(rubric, state.level, state.mod) : 0;
    }
    // Write a six-point score (0 clears) under every key of the criterion.
    function _writeSix(cid: string, sid: string, found: PhoneFoundCriterion, key: number | null) {
      var s = key ? RubricScale.toStored(found.rubric, key) : null;
      _writeCriterion(cid, sid, found, s ? s.level : 0, s ? s.mod : 0);
    }
    // The six score buttons, number over word, in the class's order.
    // html-safe: score names are fixed words; ids are ours; scores are numbers
    function _sixBtnsHtml(cid: string, st: FvStudent, assessment: FvAssessment, crit: PhoneCriterion, current: number) {
      var rubric = _ownRubric(cid, assessment);
      return RubricScale.keys(rubric, levelOrderFor(cid))
        .map(function (k: number) {
          var on = current === k;
          var s = RubricScale.toStored(rubric, k) as RsStored;
          return (
            '<button class="m-score-btn m-level-btn m-six-btn' +
            (on ? ' m-score-active' : '') +
            '" data-action="m-grade-crit" data-score="' +
            k +
            '" data-tone="' +
            RubricScale.tone(rubric, k) +
            '" data-sid="' +
            st.id +
            '" data-aid="' +
            assessment.id +
            '" data-critid="' +
            crit.id +
            '" aria-pressed="' +
            on +
            '" aria-label="' +
            MC.esc(RubricScale.label(rubric, k) + ', counts as ' + scoreLevelText(s.level, s.mod)) +
            '"><span class="m-level-fig">' +
            k +
            '</span></button>'
          );
        })
        .join('');
    }
    function _paintSix(group: HTMLElement, current: number, rubric: FvRubric) {
      group.setAttribute(
        'data-level',
        (current ? (RubricScale.toStored(rubric, current) as RsStored).level : 0) as unknown as string,
      );
      (group.querySelectorAll('.m-six-btn') as NodeListOf<HTMLElement>).forEach(function (btn: HTMLElement) {
        var on = Number(btn.getAttribute('data-score')) === current;
        btn.classList.toggle('m-score-active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      var now = group.querySelector('.m-six-now');
      if (now) now.textContent = current ? RubricScale.label(rubric, current) : '';
    }

    function _findCriterion(cid: string, aid: string, critId: string) {
      var a = _assessmentById(cid, aid);
      var rubric = _ownRubric(cid, a);
      var crit = rubric
        ? (rubric.criteria || []).find(function (c: PhoneCriterion) {
            return c.id === critId;
          })
        : null;
      return crit ? { assessment: a, rubric: rubric!, crit: crit } : null;
    }

    /* A criterion's level and ±. It is saved under one key
       (rubricCriterionScoreKeys), so it is never mixed. */
    function _critState(cid: string, sid: string, aid: string, crit: PhoneCriterion) {
      var entries = getScores(cid)[sid] || [];
      var tid = rubricCriterionScoreKeys(crit)[0];
      var e =
        tid &&
        entries.find(function (s: FvScoreEntry) {
          return s.assessmentId === aid && s.tagId === tid;
        });
      if (!e || !(e.score > 0)) return { level: 0, mod: 0, mixed: false };
      return { level: e.score, mod: normalizeScoreMod(e.score, e.mod), mixed: false };
    }

    function _checklistHtml(cid: string, sid: string, aid: string, crit: PhoneCriterion, state: PhoneLevelState) {
      var ticked = getRubricCheckIds(cid, sid, aid);
      var suggested = RubricChecks.suggestedLevel(crit, ticked);
      // On a Six-Point rubric the levels are its six scores, in their words.
      var six = _sixOf(cid, aid);
      var cur = six ? _sixNow(six, state) : state.level;
      var word = 'level';
      var name = function (lv: number) {
        return six ? RubricScale.label(six, lv) : (PROF_LABELS as Record<number, string>)[lv];
      };
      var head = suggested ? 'Suggested: ' + name(suggested) : 'No Level Suggested Yet';
      var hint = !suggested
        ? 'Tick what you saw. A ' + word + ' is suggested when all of its boxes are ticked.'
        : cur && cur !== suggested
          ? 'You picked ' + name(cur) + '. Ticks keep your choice until you clear the ' + word + '.'
          : // The level already matches the ticks: nothing to explain.
            '';
      var html =
        '<div class="m-checklist"><div class="m-checklist-head">' +
        MC.esc(head) +
        '</div>' +
        (hint ? '<div class="m-checklist-hint">' + MC.esc(hint) + '</div>' : '');
      (six ? RubricScale.keys(six, levelOrderFor(cid)) : levelOrderFor(cid)).forEach(function (lv: number) {
        var boxes = RubricChecks.checksAt(crit, lv);
        if (!boxes.length) return;
        html +=
          '<div class="m-checklist-level"><div class="m-checklist-level-name l' +
          (six ? RubricScale.tone(six, lv) : lv) +
          '">' +
          name(lv) +
          '</div>';
        boxes.forEach(function (check) {
          html +=
            '<label class="m-check"><input type="checkbox" data-action="m-grade-tick" data-sid="' +
            sid +
            '" data-aid="' +
            aid +
            '" data-critid="' +
            crit.id +
            '" data-checkid="' +
            check.id +
            '"' +
            (ticked.indexOf(check.id) >= 0 ? ' checked' : '') +
            '><span>' +
            MC.esc(check.label) +
            '</span></label>';
        });
        html += '</div>';
      });
      return html + '</div>';
    }

    // Not-in cards whose criteria were opened from Grade From Paper, by "sid:aid".
    var _paperOpen = {} as Record<string, boolean>;

    // html-safe: criterion names go through MC.esc; level words are constants; ids are ours; indexes are numbers
    function _notScoredHtml(cid: string, st: FvStudent, assessment: FvAssessment, rubric: FvRubric) {
      return (
        '<div class="m-paper-crits">' +
        (rubric.criteria || [])
          .map(function (crit: PhoneCriterion, i: number) {
            var state = _critState(cid, st.id, assessment.id, crit);
            var now = !state.level
              ? 'Not scored'
              : _isSix(rubric)
                ? RubricScale.label(rubric, _sixNow(rubric, state))
                : scoreLevelText(state.level);
            return (
              '<button type="button" class="m-paper-crit" data-action="m-paper-crit" data-sid="' +
              st.id +
              '" data-aid="' +
              assessment.id +
              '" data-idx="' +
              i +
              '"><span class="m-paper-crit-name">' +
              MC.esc(crit.name || 'Criterion') +
              '</span><span class="m-paper-crit-now">' +
              MC.esc(now) +
              '</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg></button>'
            );
          })
          .join('') +
        '</div>'
      );
    }

    // A "Not scored ›" row tapped: the card's criteria open, that one in view.
    function openPaperCriterion(cid: string, sid: string, aid: string, idx: number) {
      _paperOpen[sid + ':' + aid] = true;
      _refreshCard(cid, sid, aid);
      var card = document.querySelector('.m-swiper-card[data-sid="' + sid + '"]');
      var group = card && card.querySelectorAll('.m-crit-group')[idx];
      if (group && group.scrollIntoView) group.scrollIntoView({ block: 'nearest' });
    }

    // A level's name, for a group of boxes and the ± row: a word, not a grade.
    function _levelName(lv: number) {
      return (PROF_LABELS as Record<number, string>)[lv] || '';
    }

    // A criterion's four level buttons (MC.levelButtonsHTML).
    function _critLevelBtnsHtml(
      cid: string,
      st: FvStudent,
      assessment: FvAssessment,
      crit: PhoneCriterion,
      state: PhoneLevelState,
    ) {
      return MC.levelButtonsHTML({
        order: levelOrderFor(cid),
        level: state.level || 0,
        mod: state.mod,
        mixed: state.mixed,
        action: 'm-grade-crit',
        attrs: ' data-sid="' + st.id + '" data-aid="' + assessment.id + '" data-critid="' + crit.id + '"',
      });
    }

    // A criterion's Fine-tune row.
    function _critFineTuneHtml(st: FvStudent, assessment: FvAssessment, crit: PhoneCriterion, state: PhoneLevelState) {
      return _fineTuneHtml(
        ' data-sid="' + st.id + '" data-aid="' + assessment.id + '" data-critid="' + crit.id + '"',
        state.mixed ? 0 : state.level,
        state.mod,
        crit.name || 'Criterion',
      );
    }

    /* The words behind a Standard rubric's chevron: what each level looks
       like for this criterion, in the order of the track. */
    // html-safe: titles and descriptors go through MC.esc; tones and levels are numbers
    function _levelWordsHtml(cid: string, rubric: FvRubric, crit: PhoneCriterion) {
      var six = _isSix(rubric);
      var keys = six ? RubricScale.keys(six, levelOrderFor(cid)) : levelOrderFor(cid);
      var items = keys
        .map(function (k: number) {
          var text = String((crit.levels && (crit.levels as Record<string, string>)[k]) || '').trim();
          if (!text) return '';
          return (
            '<div class="m-level-words-item l' +
            (six ? RubricScale.tone(six, k) : k) +
            '"><div class="m-level-words-name">' +
            MC.esc(six ? RubricScale.label(six, k) : _levelName(k)) +
            '</div><div class="m-level-words-text">' +
            MC.esc(text) +
            '</div></div>'
          );
        })
        .join('');
      return items ? '<div class="m-level-words">' + items + '</div>' : '';
    }

    function _hasLevelWords(crit: PhoneCriterion) {
      return Object.keys(crit.levels || {}).some(function (k) {
        return !!String((crit.levels as Record<string, string>)[k] || '').trim();
      });
    }

    /* One criterion: its name (a button with a chevron when there is more
       behind it: an Advanced Rubric's checklist, a Standard rubric's level
       words), − and + and the comment beside it, then the track. */
    /* The board's "Suggested: Proficient" over the levels, from the ticks
       (`show`: an Advanced criterion whose checklist is closed; an open one
       says it in its own head). */
    // html-safe: the words go through MC.esc; the tone is a number
    // html-safe: names and descriptors go through MC.esc; ids and levels are ours or numbers; _checklistHtml, _levelWordsHtml, MCritOwn.html and MC.levelButtonsHTML are checked
    function _suggestedHtml(
      cid: string,
      st: FvStudent,
      assessment: FvAssessment,
      crit: PhoneCriterion,
      six: FvRubric | null | undefined,
      show: boolean,
    ) {
      var suggested = show ? RubricChecks.suggestedLevel(crit, getRubricCheckIds(cid, st.id, assessment.id)) : 0;
      return suggested
        ? '<div class="m-crit-suggested l' +
            (six ? RubricScale.tone(six, suggested) : suggested) +
            '">' +
            MC.esc('Suggested: ' + (six ? RubricScale.label(six, suggested) : scoreLevelText(suggested))) +
            '</div>'
        : '';
    }

    // `more`: a ⋯ after the comment button (a row of a group's split card, teacher-mobile/grade-group-rows.js).
    function _criterionGroupHtml(
      cid: string,
      st: FvStudent,
      assessment: FvAssessment,
      rubric: FvRubric,
      crit: PhoneCriterion,
      more?: string,
    ) {
      var state = _critState(cid, st.id, assessment.id, crit);
      // A Six-Point criterion: six scores, no ±, an Advanced checklist.
      var six = _isSix(rubric);
      var btns = six
        ? _sixBtnsHtml(cid, st, assessment, crit, _sixNow(six, state))
        : _critLevelBtnsHtml(cid, st, assessment, crit, state);
      var advanced = _isAdvanced(rubric) && RubricChecks.hasChecks(crit);
      var detail = advanced || _hasLevelWords(crit);
      var open = detail && !!_openChecks[st.id + ':' + assessment.id + ':' + crit.id];
      var name = MC.esc(crit.name || 'Criterion');
      var nameEl = '<span class="m-crit-name">' + name + '</span>';
      if (detail) {
        var count = (
          advanced ? RubricChecks.tickedCount(crit, getRubricCheckIds(cid, st.id, assessment.id)) : null
        ) as { ticked: number; total: number };
        nameEl =
          '<button type="button" class="m-crit-name m-crit-toggle" data-action="m-grade-checks" data-sid="' +
          st.id +
          '" data-aid="' +
          assessment.id +
          '" data-critid="' +
          crit.id +
          '" aria-expanded="' +
          open +
          '" aria-label="' +
          name +
          (advanced ? ', checklist, ' + count.ticked + ' ticked' : ', what each level looks like') +
          '"><span>' +
          name +
          '</span><svg class="m-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>';
      }
      var sixNow = six ? _sixNow(six, state) : 0;
      return (
        '<div class="m-score-group m-crit-group" data-sid="' +
        st.id +
        '" data-critid="' +
        crit.id +
        '" data-level="' +
        (six
          ? sixNow
            ? (RubricScale.toStored(six, sixNow) as RsStored).level
            : 0
          : state.mixed
            ? 0
            : state.level || 0) +
        '"><div class="m-crit-head">' +
        nameEl +
        '<div class="m-crit-tools">' +
        (six ? '' : _critFineTuneHtml(st, assessment, crit, state)) +
        _critCommentBtnHtml(cid, st.id, assessment.id, crit) +
        (more || '') +
        '</div></div>' +
        _suggestedHtml(cid, st, assessment, crit, six, advanced && !open) +
        '<div class="m-score-btns' +
        (six ? ' m-six-btns' : '') +
        '" role="radiogroup" aria-label="' +
        (six ? 'Score' : 'Level') +
        ' for ' +
        name +
        '">' +
        btns +
        '</div>' +
        (six ? '<div class="m-six-now">' + (sixNow ? MC.esc(RubricScale.label(six, sixNow)) : '') + '</div>' : '') +
        (open
          ? advanced
            ? _checklistHtml(cid, st.id, assessment.id, crit, state)
            : _levelWordsHtml(cid, rubric, crit)
          : '') +
        _critCommentHtml(cid, st.id, assessment.id, crit) +
        MCritOwn.html(cid, st.id, assessment, crit) +
        '</div>'
      );
    }

    /* The criterion's comment (rubric_score.comment), as the desktop's speech
       bubble: it prints under the criterion on the rubric handout. Hidden
       behind the Comment button until there is one, so a rubric with many
       criteria doesn't fill with empty boxes. One line that grows as the
       teacher types; it saves like the Overall Comment. Under an empty box
       that is open, the last comment the teacher wrote on this criterion
       waits as a suggestion (MGradeLook.suggestion); a tap fills it in. */
    function _critCommentHtml(cid: string, sid: string, aid: string, crit: PhoneCriterion) {
      var text = getRubricCriterionComment(cid, sid, aid, crit);
      return (
        '<textarea class="m-crit-comment" rows="1" maxlength="500" placeholder="Comment" aria-label="Comment on ' +
        MC.esc(crit.name || 'criterion') +
        '" data-sid="' +
        sid +
        '" data-aid="' +
        aid +
        '" data-critid="' +
        crit.id +
        '"' +
        (text ? '' : ' hidden') +
        '>' +
        MC.esc(text) +
        '</textarea>' +
        // Filled from what was last written when the box opens (openCritComment).
        '<button type="button" class="m-crit-suggest" data-action="m-grade-suggest" data-sid="' +
        sid +
        '" data-aid="' +
        aid +
        '" data-critid="' +
        crit.id +
        '" hidden><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.5-5.8M20 4v5h-5"/></svg><span></span></button>'
      );
    }

    /* The criterion's Comment button (the board): a round icon beside its
       name. Filled once there is a comment, which then reads as a note under
       the levels. */
    // html-safe: the name goes through MC.esc; sid, aid and critId are ids; the rest is fixed markup.
    function _critCommentBtnHtml(cid: string, sid: string, aid: string, crit: PhoneCriterion) {
      var has = !!getRubricCriterionComment(cid, sid, aid, crit) || MCritOwn.lines(cid, sid, aid, crit).length > 0;
      var name = crit.name || 'criterion';
      return (
        '<button type="button" class="m-crit-comment-btn' +
        (has ? ' is-on' : '') +
        '" data-action="m-grade-crit-comment" data-sid="' +
        sid +
        '" data-aid="' +
        aid +
        '" data-critid="' +
        crit.id +
        '" aria-label="' +
        MC.esc((has ? 'Edit the comment on ' : 'Comment on ') + name) +
        '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg></button>'
      );
    }

    // Comment tapped: show the criterion's box and put the cursor in it.
    function openCritComment(btn: HTMLElement) {
      if (MCritOwn.openOwnRow(btn)) return; // a member's own row: their line alone
      var group = btn.closest('.m-crit-group');
      var box = (group && group.querySelector('.m-crit-comment')) as HTMLTextAreaElement | null;
      if (!box) return;
      box.hidden = false;
      var own = (group as Element).querySelector('.m-crit-own-wrap') as HTMLElement | null;
      if (own) own.hidden = false;
      // The last comment written on this criterion waits under an empty box.
      var suggest = (group as Element).querySelector('.m-crit-suggest') as HTMLElement | null;
      if (suggest) {
        var last = MGradeLook.suggestion(_swiperCid as string, _swiperAid as string, suggest.dataset.critid as string);
        (suggest.querySelector('span') as HTMLElement).textContent = last;
        suggest.hidden = !!box.value || !last;
      }
      box.focus();
    }

    // The suggestion tapped: it becomes this student's comment.
    function useSuggestion(btn: HTMLElement) {
      var group = btn.closest('.m-crit-group');
      var box = (group && group.querySelector('.m-crit-comment')) as HTMLTextAreaElement | null;
      if (!box) return;
      box.hidden = false;
      box.value = ((btn.querySelector('span') as HTMLElement).textContent as string).trim();
      btn.hidden = true;
      _fitCritComment(box);
      _saveCritComment(_swiperCid as string, box);
      box.focus();
    }

    // Left empty: back behind its button. On a group's card it stays while
    // the names under it show: hiding it would move them as one is tapped,
    // and the tap would land on what moved into its place.
    function _closeEmptyCritComment(el: HTMLTextAreaElement) {
      if (el.value.trim()) return;
      var group = el.closest && el.closest('.m-crit-group');
      var own = (group && group.querySelector('.m-crit-own-wrap')) as HTMLElement | null;
      if (own && !own.hidden) return;
      // A tap on the suggestion is not leaving: it ends the box's focus first.
      var suggest = (group && group.querySelector('.m-crit-suggest')) as HTMLElement | null;
      if (suggest && !suggest.hidden) return;
      el.hidden = true;
    }

    function _fitCritComment(el: HTMLElement) {
      el.style.height = 'auto';
      el.style.height = el.scrollHeight + 'px';
    }

    function _fitCritComments(root: HTMLElement) {
      if (!root || !root.querySelectorAll) return;
      (root.querySelectorAll('.m-crit-comment, .m-crit-own-input') as NodeListOf<HTMLTextAreaElement>).forEach(
        function (el: HTMLTextAreaElement) {
          if (el.value) _fitCritComment(el);
        },
      );
    }

    function _saveCritComment(cid: string, el: HTMLTextAreaElement) {
      var key = el.dataset.sid + ':' + el.dataset.aid + ':' + el.dataset.critid;
      clearTimeout(_commentTimers[key]);
      delete _commentTimers[key];
      var found = _findCriterion(cid, el.dataset.aid as string, el.dataset.critid as string);
      if (!found) return;
      var text = el.value.trim();
      if (text === getRubricCriterionComment(cid, el.dataset.sid as string, el.dataset.aid as string, found.crit))
        return;
      Grader.setCriterionComment(
        cid,
        el.dataset.sid as string,
        el.dataset.aid as string,
        el.dataset.critid as string,
        text,
      );
      if (text) MGradeLook.rememberComment(cid, el.dataset.aid as string, el.dataset.critid as string, text);
      _markCritCommentBtn(el, found.crit, !!text);
      _syncReturnBar();
    }

    // The Comment button filled, or not, as the comment now is.
    function _markCritCommentBtn(el: HTMLElement, crit: PhoneCriterion, has: boolean) {
      var group = el.closest && el.closest('.m-crit-group');
      var btn = group && group.querySelector('.m-crit-comment-btn');
      if (!btn) return;
      btn.classList.toggle('is-on', has);
      btn.setAttribute('aria-label', (has ? 'Edit the comment on ' : 'Comment on ') + (crit.name || 'criterion'));
    }

    /* Redraw one student's card in place after a criterion change. */
    /* The card a student's marks are on: their own, or their group's (on a
       split card a member's rows carry their id, grade-group-rows.js). */
    function _cardOf(sid: string) {
      var mark = document.querySelector('#m-swiper [data-sid="' + sid + '"]');
      return (
        document.querySelector('.m-swiper-card[data-sid="' + sid + '"]') || (mark && mark.closest('.m-swiper-card'))
      );
    }

    function _refreshCard(cid: string, sid: string, aid: string) {
      var card = _cardOf(sid);
      var assessment = _assessmentById(cid, aid);
      var on = card && card.getAttribute('data-sid');
      var st = getStudents(cid).find(function (s: FvStudent) {
        return s.id === on;
      });
      if (!card || !assessment || !st) return;
      var unit = _drawnUnits(cid, assessment).find(function (u: PhoneGradeUnit) {
        return u.st.id === on;
      });
      if (!unit) return;
      // The card is its own vertical scroller: keep its place, or every tap on
      // a lower criterion jumps back to the top.
      var top = card.scrollTop;
      card.outerHTML = _renderStudentCard(cid, st, assessment, getScores(cid), getAssignmentStatuses(cid), unit);
      var fresh = document.querySelector('.m-swiper-card[data-sid="' + on + '"]') as HTMLElement | null;
      if (!fresh) return;
      _fitCritComments(fresh);
      MGradePhotos.hydrate(fresh, cid);
      fresh.scrollTop = top;
    }

    /* A card's levels after a level or ± on it, without drawing the card
       again (as _syncModBtns does for one row): each criterion's buttons, ±
       and open checklist, and each competency row on rubric work, whose
       level comes from its criteria. The button tapped keeps the focus. */
    function _paintCard(cid: string, sid: string, a: FvAssessment) {
      var card = _cardOf(sid) as HTMLElement;
      if (card && card.querySelector('.m-paper-crits')) return _refreshCard(cid, sid, a.id);
      var crits = (card && (_ownRubric(cid, a) || {}).criteria) || [];
      crits.forEach(function (crit: PhoneCriterion) {
        var group = card.querySelector(
          '.m-crit-group[data-critid="' + crit.id + '"][data-sid="' + sid + '"]',
        ) as HTMLElement | null;
        if (!group) return;
        var state = _critState(cid, sid, a.id, crit);
        var own = _isSix(_ownRubric(cid, a));
        if (own) _paintSix(group, _sixNow(own, state), own);
        else _paintRow(group, state.level || 0, state);
        var list = group.querySelector('.m-checklist');
        // html-safe: _checklistHtml escapes its labels; ids are ours
        if (list) list.outerHTML = _checklistHtml(cid, sid, a.id, crit, state);
      });
      (
        (card
          ? card.querySelectorAll('.m-score-mods[data-tid][data-sid="' + sid + '"]')
          : []) as NodeListOf<HTMLElement>
      ).forEach(function (box) {
        var state = _rubricRowState(cid, sid, a, box.getAttribute('data-tid') as string);
        if (state)
          _paintRow(box.closest('.m-score-group') as HTMLElement, state.level ? roundLevel(state.level) : 0, state);
      });
    }

    function _paintRow(row: HTMLElement, level: number, state: PhoneLevelState) {
      // − and + show once a level is chosen, in that level's colour.
      row.setAttribute('data-level', (state.mixed ? 0 : level) as unknown as string);
      MC.paintLevelButtons(row.querySelectorAll('.m-score-btns .m-score-btn'), level, state.mod, state.mixed);
      var box = row.querySelector('.m-score-mods');
      if (!box) return;
      var tune = state.mixed ? 0 : level;
      var held = box.contains(document.activeElement)
        ? (document.activeElement as Element).getAttribute('data-mod')
        : null;
      box.setAttribute('aria-label', MC.fineTuneLabel(tune, box.getAttribute('data-name') as string));
      // html-safe: MC.fineTuneButtonsHTML is fixed markup
      box.innerHTML = MC.fineTuneButtonsHTML(tune, state.mod);
      var again = (held && box.querySelector('[data-mod="' + held + '"]')) as HTMLElement | null;
      if (again) again.focus({ preventScroll: true });
    }

    /* ── Grade From Paper: Set Logan To (S7-F3 follow-up) ──────────
       The not-in card's Set Logan To opens a sheet of the four levels, in
       the class's order. A level sets every criterion (or competency) the
       student has no level for and records the work as handed in on paper:
       GraderWork.setToFromPaper in shared/grader.js, the desktop's rule.
       The toast's Undo puts the levels back, as on the desktop. */
    function _onScreen(cid: string, aid: string, sid: string) {
      return (
        _swiperCid === cid &&
        _swiperAid === aid &&
        !!document.getElementById('m-screen-grade-swiper') &&
        !!document.querySelector('#m-swiper .m-swiper-card[data-sid="' + sid + '"]')
      );
    }

    // html-safe: the name and title go through MC.esc; ids are ours; levels are numbers
    function openSetTo(cid: string, aid: string, sid: string) {
      var a = getAssignedAssessments(cid).find(function (x: FvAssessment) {
        return x.id === aid;
      });
      var st = getStudents(cid).find(function (s: FvStudent) {
        return s.id === sid;
      });
      if (!a || !st || !MGradePhotos.takes(cid, a) || !MGradePhotos.paperLevels(cid, a)) return;
      if (isScoreLocked(cid, sid, aid) || !_onScreen(cid, aid, sid)) return;
      var title = 'Set ' + (displayNameFirst(st) || displayName(st)) + ' To';
      MC.presentSheet(
        '<div class="m-tg-menu m-setto-menu" role="dialog" aria-label="' +
          MC.esc(title) +
          '"><div class="m-tg-menu-head"><div class="m-tg-menu-name">' +
          MC.esc(title) +
          '</div><div class="m-tg-menu-sub">' +
          MC.esc(a.title) +
          '</div></div>' +
          levelOrderFor(cid)
            .map(function (lv) {
              return (
                '<button type="button" class="m-tg-menu-item m-setto-item" data-action="m-work-setto" data-level="' +
                lv +
                '" data-sid="' +
                sid +
                '" data-aid="' +
                aid +
                '"><span class="m-setto-dot" data-score="' +
                lv +
                '" aria-hidden="true">' +
                lv +
                '</span><span class="m-tg-menu-title">' +
                MC.esc(_levelName(lv)) +
                '</span></button>'
              );
            })
            .join('') +
          '<button type="button" class="m-tg-menu-cancel" data-action="m-sheet-cancel">Cancel</button>' +
          '</div>',
        { half: true },
      );
    }

    function setToFromPaper(cid: string, aid: string, sid: string, level: number) {
      MC.dismissSheet();
      // The grader moved on (another piece, another screen) while the sheet was up.
      if (!_onScreen(cid, aid, sid)) return null;
      var before = structuredClone(getScores(cid));
      var done = GraderWork.setToFromPaper(cid, aid, sid, level);
      var after = structuredClone(getScores(cid));
      _refreshCard(cid, sid, aid);
      _updateGraded(cid, aid, sid);
      _syncReturnBar();
      // Once the paper mark is kept, the card says Handed in on paper.
      done.paper.then(function () {
        if (_onScreen(cid, aid, sid)) _redrawSwiper(cid, aid);
      });
      if (done.set) {
        var st = getStudents(cid).find(function (s: FvStudent) {
          return s.id === sid;
        });
        MC.showToast((st ? displayNameFirst(st) || displayName(st) : 'Student') + ' set to ' + _levelName(level), {
          onUndo: function () {
            Grader.undo(cid, before, after);
            if (_onScreen(cid, aid, sid)) {
              _refreshCard(cid, sid, aid);
              _updateGraded(cid, aid, sid);
              _syncReturnBar();
            }
          },
        });
      }
      return done;
    }

    /* Write one level (and ±) under every key of a criterion, undoable as one. */
    function _writeCriterion(
      cid: string,
      sid: string,
      found: PhoneFoundCriterion,
      level: number,
      mod: number,
      plusMinus?: boolean,
    ) {
      _writeKeys(
        cid,
        sid,
        found.assessment as FvAssessment,
        rubricCriterionScoreKeys(found.crit),
        level,
        mod,
        plusMinus,
      );
    }

    /* Write one level (and ±) under several score keys, undoable as one.
       `plusMinus` says the tap was a + or −, not a level. */
    function _writeKeys(
      cid: string,
      sid: string,
      assessment: FvAssessment,
      keys: string[],
      level: number,
      mod: number,
      plusMinus?: boolean,
    ) {
      var aid = assessment.id;
      var prev = keys.map(function (tid: string) {
        var e = _currentEntry(cid, sid, aid, tid);
        return { tid: tid, prev: e ? [JSON.parse(JSON.stringify(e))] : [] };
      });
      _undoStack.push({ cid: cid, sid: sid, aid: aid, multi: prev });
      if (_undoStack.length > 20) _undoStack.shift();
      keys.forEach(function (tid: string) {
        if (plusMinus) Grader.setPlusMinusOnPhone(cid, sid, aid, tid, level, mod || 0, '');
        else Grader.setLevelOnPhone(cid, sid, aid, tid, level, mod || 0);
      });
    }

    /* A competency row on rubric work is scored through the criteria that
       feed it, as on the desktop: it shows their level (one level, or the
       lowest marked mixed, with no ±), and a level set on it goes to each of
       them. Null for any other row, which is scored on its own. */
    function _rubricRowState(cid: string, sid: string, assessment: FvAssessment, tid: string) {
      if (!_ownRubric(cid, assessment)) return null;
      var crits = rubricCriteriaForTag(cid, assessment, tid);
      if (!crits.length) return null;
      var lv = competencyLevelFromCriteria(cid, sid, assessment, tid, crits);
      if (!lv) return { level: 0, mod: 0, mixed: false };
      return { level: lv.score, mod: lv.mixed ? 0 : lv.mod, mixed: !!lv.mixed };
    }

    function _setRubricRowScore(
      cid: string,
      sid: string,
      assessment: FvAssessment,
      tid: string,
      state: PhoneLevelState,
      level: number,
    ) {
      var cleared = state.level === level && !state.mixed;
      _writeKeys(cid, sid, assessment, rubricRowScoreKeys(cid, assessment, tid), cleared ? 0 : level, 0);
      MC.haptic();
      _paintCard(cid, sid, assessment);
      _updateGraded(cid, assessment.id, sid);
      _syncReturnBar();
    }

    // Tapping the active + or − again clears it.
    function _setRubricRowMod(
      cid: string,
      sid: string,
      assessment: FvAssessment,
      tid: string,
      state: PhoneLevelState,
      mod: number,
    ) {
      if (!(state.level > 0) || state.mixed) return;
      var next = state.mod === mod ? 0 : mod;
      if (normalizeScoreMod(state.level, next) !== next) return;
      _writeKeys(cid, sid, assessment, rubricRowScoreKeys(cid, assessment, tid), state.level, next, true);
      MC.haptic();
      _paintCard(cid, sid, assessment);
      _syncReturnBar();
    }

    /* A level tapped on a criterion; tapping the active one clears it. */
    function setCriterionScore(cid: string, sid: string, aid: string, critId: string, level: number) {
      var found = _findCriterion(cid, aid, critId);
      if (!found) return;
      var state = _critState(cid, sid, aid, found.crit);
      // On a Six-Point rubric `level` is the score, 1 to 6.
      if (_isSix(found.rubric)) {
        if (!RubricScale.isKey(found.rubric, level)) return;
        _writeSix(cid, sid, found, _sixNow(found.rubric, state) === level ? 0 : level);
        MC.haptic();
        _paintCard(cid, sid, found.assessment);
        _updateGraded(cid, aid, sid);
        _syncReturnBar();
        return;
      }
      var cleared = state.level === level && !state.mixed;
      _writeCriterion(cid, sid, found, cleared ? 0 : level, 0);
      MC.haptic();
      _paintCard(cid, sid, found.assessment);
      _updateGraded(cid, aid, sid);
      _syncReturnBar();
    }

    // Tapping the active + or − again clears it.
    function setCriterionMod(cid: string, sid: string, aid: string, critId: string, mod: number) {
      var found = _findCriterion(cid, aid, critId);
      if (!found || _isSix(found.rubric)) return;
      var state = _critState(cid, sid, aid, found.crit);
      if (!(state.level > 0) || state.mixed) return;
      var next = state.mod === mod ? 0 : mod;
      if (normalizeScoreMod(state.level, next) !== next) return;
      _writeCriterion(cid, sid, found, state.level, next, true);
      MC.haptic();
      _paintCard(cid, sid, found.assessment);
      _syncReturnBar();
    }

    function setGradeView(cid: string, aid: string, view: string) {
      _rubricView[aid] = view !== 'tags';
      var assessment = getAssignedAssessments(cid).find(function (a: FvAssessment) {
        return a.id === aid;
      });
      var swiper = document.getElementById('m-swiper');
      if (!swiper || !assessment) return;
      var left = swiper.scrollLeft;
      var scores = getScores(cid);
      var statuses = getAssignmentStatuses(cid);
      swiper.innerHTML = _swiperUnits(cid, assessment)
        .map(function (u: PhoneGradeUnit) {
          return _renderStudentCard(cid, u.st, assessment, scores, statuses, u);
        })
        .join('');
      _fitCritComments(swiper);
      swiper.scrollLeft = left;
      MGradePhotos.hydrate(swiper, cid);
    }

    function toggleChecklist(cid: string, sid: string, aid: string, critId: string) {
      var key = sid + ':' + aid + ':' + critId;
      if (_openChecks[key]) delete _openChecks[key];
      else _openChecks[key] = true;
      _refreshCard(cid, sid, aid);
    }

    /* A box ticked or cleared: save it, then write the level the boxes suggest
       unless the teacher picked a different one by hand. */
    function tickCheck(cid: string, sid: string, aid: string, critId: string, checkId: string, on: boolean) {
      var found = _findCriterion(cid, aid, critId);
      if (!found) return;
      var before = getRubricCheckIds(cid, sid, aid);
      var after = Grader.setTick(cid, sid, aid, checkId, on);
      var state = _critState(cid, sid, aid, found.crit);
      if (_isSix(found.rubric)) {
        var nowSix = _sixNow(found.rubric, state);
        var nextSix = RubricChecks.levelAfterTick(found.crit, nowSix, before, after);
        if (nextSix !== nowSix) _writeSix(cid, sid, found, nextSix);
      } else {
        var next = RubricChecks.levelAfterTick(found.crit, state.level, before, after);
        if (next !== state.level) _writeCriterion(cid, sid, found, next, 0);
      }
      MC.haptic();
      _refreshCard(cid, sid, aid);
      _updateGraded(cid, aid, sid);
      _syncReturnBar();
    }

    /* ── + / − on a level: Fine-tune <level>, − Minus and + Plus ── */
    // html-safe: attrs are our ids; the label goes through MC.esc; the buttons are MC.fineTuneButtonsHTML's fixed markup
    function _fineTuneHtml(attrs: string, level: number, mod: number, name: string) {
      return (
        '<div class="m-score-mods"' +
        attrs +
        ' data-name="' +
        MC.esc(name) +
        '" role="group" aria-label="' +
        MC.esc(MC.fineTuneLabel(level, name)) +
        '">' +
        MC.fineTuneButtonsHTML(level, mod) +
        '</div>'
      );
    }

    function _currentEntry(cid: string, sid: string, aid: string, tid: string) {
      var matches = (getScores(cid)[sid] || []).filter(function (s: FvScoreEntry) {
        return s.assessmentId === aid && s.tagId === tid;
      });
      return matches.length ? matches[matches.length - 1] : null;
    }

    // A competency row after a save or an undo: its levels and Fine-tune.
    function _syncModBtns(cid: string, sid: string, aid: string, tid: string) {
      var card = _cardOf(sid);
      if (!card) return;
      var e = _currentEntry(cid, sid, aid, tid);
      var level = e && e.score > 0 ? roundLevel(e.score) : 0;
      var mod = level ? normalizeScoreMod(level, e.mod) : 0;
      var row = '[data-sid="' + sid + '"][data-aid="' + aid + '"][data-tid="' + tid + '"]';
      MC.paintLevelButtons(card.querySelectorAll('.m-score-btn' + row), level, mod);
      var box = card.querySelector('.m-score-mods' + row);
      if (!box) return;
      (box.closest('.m-score-group') as HTMLElement).setAttribute('data-level', String(level));
      box.setAttribute('aria-label', MC.fineTuneLabel(level, box.getAttribute('data-name') as string));
      // html-safe: MC.fineTuneButtonsHTML is fixed markup
      box.innerHTML = MC.fineTuneButtonsHTML(level, mod);
    }

    // Tapping the active + or − again clears it.
    function setScoreMod(cid: string, sid: string, aid: string, tid: string, mod: number) {
      var rowAssessment = _assessmentById(cid, aid);
      var rowState = rowAssessment ? _rubricRowState(cid, sid, rowAssessment, tid) : null;
      if (rowState) return _setRubricRowMod(cid, sid, rowAssessment, tid, rowState, mod);
      var e = _currentEntry(cid, sid, aid, tid);
      if (!e || !(e.score > 0)) return;
      var next = normalizeScoreMod(e.score, e.mod) === mod ? 0 : mod;
      if (normalizeScoreMod(e.score, next) !== next) return;
      _undoStack.push({ cid: cid, sid: sid, aid: aid, tid: tid, prev: [JSON.parse(JSON.stringify(e))] });
      if (_undoStack.length > 20) _undoStack.shift();
      Grader.setPlusMinusOnPhone(cid, sid, aid, tid, e.score, next, e.note || '');
      MC.haptic();
      _syncModBtns(cid, sid, aid, tid);
      _syncReturnBar();
    }

    /* ── Score a student (auto-save) ────────────────────────────── */
    function setScore(cid: string, sid: string, aid: string, tid: string, score: number) {
      var rowAssessment = _assessmentById(cid, aid);
      var rowState = rowAssessment ? _rubricRowState(cid, sid, rowAssessment, tid) : null;
      if (rowState) return _setRubricRowScore(cid, sid, rowAssessment, tid, rowState, score);
      var allScores = getScores(cid);
      var stScores = allScores[sid] || [];

      // Save previous state for undo
      var prevEntries = stScores.filter(function (s: FvScoreEntry) {
        return s.assessmentId === aid && s.tagId === tid;
      });
      _undoStack.push({ cid: cid, sid: sid, aid: aid, tid: tid, prev: JSON.parse(JSON.stringify(prevEntries)) });
      if (_undoStack.length > 20) _undoStack.shift();

      // Toggle off: tapping the already-active level clears the score.
      // Score stored as 0 ('no score' to calculators; all level buttons become
      // inactive because none of them has data-score="0"). Tapping the level
      // again puts it back.
      var existing = prevEntries[prevEntries.length - 1];
      var cleared = existing && existing.score === score;
      if (cleared) score = 0;

      Grader.setLevelOnPhone(cid, sid, aid, tid, score);
      MC.haptic();

      // The row's buttons; when cleared (score=0) none is chosen.
      _syncModBtns(cid, sid, aid, tid);

      // Update thumbnail graded state
      _updateGraded(cid, aid, sid);
      _syncReturnBar();

      // Saves are silent, clearing included: the buttons show the result and
      // a toast over the card got in the way (Colin, 2026-11-05).
    }

    function setStatus(cid: string, sid: string, aid: string, status: string) {
      var current = getAssignmentStatus(cid, sid, aid);
      var newStatus = current === status ? null : status;
      // Any status can go on any work (Colin, 2026-12-16); a score already there stays.
      if (!canSetAssignmentStatus(cid, sid, aid, newStatus)) return;
      // The desktop's rule (data-scoring.js applyAssignmentStatus): NS on unscored
      // proficiency work writes a 0 for each competency; clearing NS restores nothing.
      var clearsScores = Grader.setStatus(cid, sid, aid, newStatus);
      MC.haptic();

      // The card draws again: its chip, and the levels dimmed (or cleared, as
      // the desktop's rule does on Missing). Late does not disable grading.
      _refreshCard(cid, sid, aid);
      if (newStatus === 'NS' && clearsScores) _updateGraded(cid, aid);
      // Group work: a member's status can change whose grade the card shows.
      var a = getAssignedAssessments(cid).find(function (x: FvAssessment) {
        return x.id === aid;
      });
      if (groupGradingUnits(cid, a, [])) _redrawSwiper(cid, aid);
      _syncReturnBar();
      // Undo is the same tap again: it sets back the status that was, or takes this one off.
      MGradeLook.statusUndo(cid, sid, aid, current, newStatus, () => setStatus(cid, sid, aid, current || newStatus));
    }

    /* The entries an undo puts back. Missing or Excused work takes no score
       (isScoreLocked), so none with a level or points goes back under it. */
    function _undoEntries(entry: PhoneUndoEntry, prev: FvScoreEntry[]) {
      if (!isScoreLocked(entry.cid, entry.sid, entry.aid)) return prev;
      var a = getAssignedAssessments(entry.cid).find(function (x: FvAssessment) {
        return x.id === entry.aid;
      });
      return prev.filter(function (p: FvScoreEntry) {
        return !isScoreEntered(a, p);
      });
    }

    function undoLastScore() {
      var entry = _undoStack.pop() as PhoneUndoEntry;
      if (!entry) return;
      if (entry.multi) return _undoCriterion(entry);
      var prev = _undoEntries(entry, entry.prev as FvScoreEntry[]);
      var allScores = getScores(entry.cid);
      var beforeScores = structuredClone(allScores);
      var stScores = (allScores[entry.sid] || []).filter(function (s: FvScoreEntry) {
        return !(s.assessmentId === entry.aid && s.tagId === entry.tid);
      });
      // Restore previous entries
      prev.forEach(function (p: FvScoreEntry) {
        stScores.push(p);
      });
      allScores[entry.sid] = stScores;
      Grader.undoOnPhone(entry.cid, entry.sid, entry.aid, beforeScores, allScores);

      _syncModBtns(entry.cid, entry.sid, entry.aid, entry.tid as string);
      _updateGraded(entry.cid, entry.aid, entry.sid);
      MC.showToast('Score reverted');
    }

    /* A criterion's change, put back on every key it wrote. */
    function _undoCriterion(entry: PhoneUndoEntry) {
      var allScores = getScores(entry.cid);
      var beforeScores = structuredClone(allScores);
      var tids = (entry.multi as PhoneUndoStep[]).map(function (m: { tid: string; prev: FvScoreEntry[] }) {
        return m.tid;
      });
      var stScores = (allScores[entry.sid] || []).filter(function (s: FvScoreEntry) {
        return !(s.assessmentId === entry.aid && tids.indexOf(s.tagId as string) >= 0);
      });
      (entry.multi as PhoneUndoStep[]).forEach(function (m: { tid: string; prev: FvScoreEntry[] }) {
        _undoEntries(entry, m.prev).forEach(function (p: FvScoreEntry) {
          stScores.push(p);
        });
      });
      allScores[entry.sid] = stScores;
      Grader.undoOnPhone(entry.cid, entry.sid, entry.aid, beforeScores, allScores);
      _refreshCard(entry.cid, entry.sid, entry.aid);
      _updateGraded(entry.cid, entry.aid, entry.sid);
      MC.showToast('Score reverted');
    }

    /* ── Swiper scroll tracking ─────────────────────────────────── */
    function setupSwiper(cid: string, aid: string) {
      var swiper = document.getElementById('m-swiper');
      if (!swiper) return;
      // A bank competency's wording, ready for the level sheet.
      var assess = (getAssignedAssessments(cid) || []).find(function (a: FvAssessment) {
        return a.id === aid;
      });
      var hasBank = ((assess && assess.tagIds) || []).some(function (t: string) {
        var tag = getTagById(cid, t);
        return tag && tag.bank_id;
      });
      if (hasBank && window.CompetencyWording) CompetencyWording.loadBank();
      _fitCritComments(swiper);
      _noteReturnBar(cid, aid);
      // The work's pages, the pinned strip and the page dots (S7-F2).
      MGradePhotos.wire(swiper, cid);

      // Points field: tapping selects the number so typing replaces it; Done
      // or tapping away saves. The tap's mouseup would put the caret back, so
      // that one mouseup is cancelled.
      var selectOnUp: EventTarget | null = null;
      swiper.addEventListener('focusin', function (e) {
        if (!(e.target as HTMLInputElement).classList.contains('m-pts-input')) return;
        (e.target as HTMLInputElement).setSelectionRange(0, (e.target as HTMLInputElement).value.length);
        selectOnUp = e.target;
      });
      swiper.addEventListener('mouseup', function (e) {
        if (e.target === selectOnUp) e.preventDefault();
        selectOnUp = null;
      });
      _installArrowKeys();
      var lastCard =
        typeof swiper.querySelector === 'function'
          ? swiper.querySelector('.m-swiper-card:last-child .m-pts-input')
          : null;
      if (lastCard) lastCard.setAttribute('enterkeyhint', 'done');
      // Enter saves and moves to the next student's points, as Enter does in
      // the desktop grader; on the last student it just saves. Escape puts
      // the score back.
      swiper.addEventListener('keydown', function (e) {
        if (!(e.target as HTMLInputElement).classList.contains('m-pts-input')) return;
        if (e.key === 'Escape') {
          (e.target as HTMLInputElement).dataset.revert = '1';
          (e.target as HTMLInputElement).blur();
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          var inp = e.target as HTMLInputElement;
          inp.blur();
          _nextStudentPoints(swiper as HTMLElement, inp);
        }
      });
      // The % follows the typing, as on the desktop.
      swiper.addEventListener('input', function (e) {
        var inp = e.target as HTMLInputElement;
        if (!inp.classList.contains('m-pts-input')) return;
        var max = parseFloat(inp.dataset.max as string) || 100;
        _updatePointsPct(inp.dataset.sid as string, inp.dataset.aid as string, parsePointsInput(inp.value, max), max);
      });
      swiper.addEventListener('focusout', function (e) {
        if ((e.target as HTMLInputElement).classList.contains('m-overall-comment'))
          return _saveOverallComment(cid, e.target as HTMLTextAreaElement);
        if ((e.target as HTMLInputElement).classList.contains('m-crit-comment')) {
          _saveCritComment(cid, e.target as HTMLTextAreaElement);
          return _closeEmptyCritComment(e.target as HTMLTextAreaElement);
        }
        if ((e.target as HTMLInputElement).classList.contains('m-crit-own-input')) {
          MCritOwn.save(cid, e.target as HTMLTextAreaElement);
          return MCritOwn.closeEmpty(e.target as HTMLTextAreaElement);
        }
        if (!(e.target as HTMLInputElement).classList.contains('m-pts-input')) return;
        selectOnUp = null;
        commitPointsInput(cid, e.target as HTMLInputElement);
      });
      // The Overall Comment saves as the teacher types and when they leave it.
      swiper.addEventListener('input', function (e) {
        if ((e.target as HTMLInputElement).classList.contains('m-crit-own-input'))
          return MCritOwn.input(cid, e.target as HTMLTextAreaElement);
        if ((e.target as HTMLInputElement).classList.contains('m-crit-comment')) {
          var box = e.target as HTMLTextAreaElement;
          _fitCritComment(box);
          var ckey = box.dataset.sid + ':' + box.dataset.aid + ':' + box.dataset.critid;
          clearTimeout(_commentTimers[ckey]);
          _commentTimers[ckey] = setTimeout(function () {
            _saveCritComment(cid, box);
          }, 800);
          return;
        }
        if (!(e.target as HTMLInputElement).classList.contains('m-overall-comment')) return;
        var el = e.target as HTMLTextAreaElement;
        var key = el.dataset.sid + ':' + el.dataset.aid;
        clearTimeout(_commentTimers[key]);
        _commentTimers[key] = setTimeout(function () {
          _saveOverallComment(cid, el);
        }, 800);
      });

      swiper.addEventListener(
        'scroll',
        function () {
          if (_scrollRAF) return;
          _scrollRAF = requestAnimationFrame(function () {
            _scrollRAF = null;
            _noteScroll(swiper as HTMLElement);
          });
        },
        { passive: true },
      );
    }

    // The card the cards have scrolled to becomes the one on screen.
    function _noteScroll(swiper: HTMLElement) {
      var idx = Math.round(swiper.scrollLeft / swiper.clientWidth);
      if (_jumpTo !== null) {
        if (idx === _jumpTo) _jumpTo = null;
        return;
      }
      var total = document.querySelectorAll('#m-grade-progress .m-prog-seg').length;
      if (idx !== _currentIdx && idx >= 0 && idx < total) {
        _currentIdx = idx;
        _updateCurrentSeg(idx);
        _noteCard(idx);
        _syncReturnBar(true);
      }
    }

    // ← and → move between students on the grading screen, unless the
    // cursor is in a text field. Installed once; it acts only while the
    // grading screen is the open one and no sheet is up.
    var _arrowKeysOn = false;
    function _installArrowKeys() {
      if (_arrowKeysOn) return;
      _arrowKeysOn = true;
      document.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var screen = document.getElementById('m-screen-grade-swiper');
        if (!screen || screen.offsetParent === null || screen.nextElementSibling) return;
        var backdrop = document.getElementById('m-sheet-backdrop');
        if (backdrop && !backdrop.classList.contains('u-hidden')) return;
        if (
          (e.target as HTMLInputElement).closest &&
          (e.target as HTMLInputElement).closest('input, textarea, select, [contenteditable]')
        )
          return;
        var total = document.querySelectorAll('#m-grade-progress .m-prog-seg').length;
        var next = _currentIdx + (e.key === 'ArrowRight' ? 1 : -1);
        if (next < 0 || next >= total) return;
        e.preventDefault();
        jumpToStudent(next);
      });
    }

    function _nextStudentPoints(swiper: HTMLElement, inp: HTMLInputElement) {
      var cards = Array.prototype.slice.call(swiper.querySelectorAll('.m-swiper-card'));
      var idx = cards.indexOf(inp.closest('.m-swiper-card'));
      if (idx < 0 || idx >= cards.length - 1) return;
      jumpToStudent(idx + 1);
      var next = cards[idx + 1].querySelector('.m-pts-input');
      if (next) next.focus({ preventScroll: true });
    }

    var _commentTimers = {} as Record<string, number>;
    // The Line for One Student (teacher-mobile/crit-own.js) borrows these.
    // A group's split card draws its rows here (teacher-mobile/grade-group-rows.js).
    MGroupRows.configure({ critRow: _criterionGroupHtml, tagRow: _tagGroupHtml });
    MCritOwn.configure({
      findCriterion: _findCriterion,
      assessmentById: _assessmentById,
      syncReturnBar: _syncReturnBar,
      fit: _fitCritComment,
      timers: _commentTimers,
    });
    function _saveOverallComment(cid: string, el: HTMLTextAreaElement) {
      var key = el.dataset.sid + ':' + el.dataset.aid;
      clearTimeout(_commentTimers[key]);
      delete _commentTimers[key];
      var text = el.value.trim();
      if (text === getScoreComment(cid, el.dataset.sid as string, el.dataset.aid as string)) return;
      Grader.setOverallComment(cid, el.dataset.sid as string, el.dataset.aid as string, text);
      _syncReturnBar();
    }

    // `instant` lands on the student with no scroll animation.
    function jumpToStudent(idx: number, instant?: boolean) {
      var swiper = document.getElementById('m-swiper');
      if (!swiper) return;
      clearTimeout(_jumpTimer as number);
      _jumpTo = instant ? null : idx;
      if (!instant)
        _jumpTimer = setTimeout(function () {
          _jumpTo = null;
          _noteScroll(swiper as HTMLElement);
        }, 1000);
      swiper.scrollTo({ left: idx * swiper.clientWidth, behavior: instant ? 'auto' : 'smooth' });
      _currentIdx = idx;
      _updateCurrentSeg(idx);
      _noteCard(idx);
      _syncReturnBar();
    }

    function _updateCurrentSeg(idx: number) {
      document.querySelectorAll('#m-grade-progress .m-prog-seg').forEach(function (seg, i) {
        seg.classList.toggle('is-current', i === idx);
      });
    }

    function _noteCard(idx: number) {
      MGradeLook.show(idx);
    }

    // `sid`: only that student's segment of the progress line, after a score of theirs changed.
    function _updateGraded(cid: string, aid: string, sid?: string) {
      var allScores = getScores(cid);
      var assessment = _assessmentById(cid, aid);
      var segs = document.querySelectorAll('#m-grade-progress .m-prog-seg' + (sid ? '[data-sid="' + sid + '"]' : ''));
      (segs as NodeListOf<HTMLElement>).forEach(function (seg: HTMLElement) {
        var stScores = allScores[seg.dataset.sid as string] || [];
        seg.classList.toggle(
          'is-graded',
          stScores.some(function (s: FvScoreEntry) {
            return s.assessmentId === aid && isScoreEntered(assessment, s);
          }),
        );
      });
    }

    /* ── Complete / Incomplete ──────────────────────────────── */
    // html-safe: fixed markup; m is 'complete' or 'incomplete'.
    function _completionBtnsHtml(mark: string | null | undefined) {
      return (
        '<div class="m-cmp-btns">' +
        ['complete', 'incomplete']
          .map(function (m) {
            return (
              '<button class="m-cmp-btn m-cmp-' +
              m +
              (mark === m ? ' m-cmp-active' : '') +
              '" data-action="m-grade-completion" data-mark="' +
              m +
              '">' +
              (m === 'complete' ? '\u2713 Complete' : '\u2717 Incomplete') +
              '</button>'
            );
          })
          .join('') +
        '</div>'
      );
    }

    // Tapping the active mark again clears it.
    function setCompletion(cid: string, sid: string, aid: string, mark: string | null | undefined) {
      var next = getCompletionMark(cid, sid, aid) === mark ? null : mark;
      Grader.setMark(cid, sid, aid, next);
      MC.haptic();
      var group = document.querySelector('.m-cmp-group[data-sid="' + sid + '"][data-aid="' + aid + '"]');
      if (group) group.innerHTML = _completionBtnsHtml(next);
      _updateGraded(cid, aid, sid);
      _syncReturnBar();
    }

    // + and − step within the same limit as typing: 0 up to the bonus cap.
    function adjustPointsScore(cid: string, sid: string, aid: string, delta: number, maxPts: number) {
      var current = getPointsScore(cid, sid, aid) || 0;
      var next = Math.max(0, Math.min(maxPts * POINTS_EXTRA_CREDIT_FACTOR, current + delta));
      Grader.setPoints(cid, sid, aid, next);
      MC.haptic();
      // Update display
      var el = document.getElementById('m-pts-' + sid + '-' + aid) as HTMLInputElement | null;
      if (el) el.value = formatPoints(next);
      _updatePointsPct(sid, aid, next, maxPts);
      _updateGraded(cid, aid, sid);
      _syncReturnBar();
    }

    /* The % beside the points field, as the desktop shows it: "bonus" under
       it above the maximum, nothing with no score. */
    function _updatePointsPct(sid: string, aid: string, value: number | null, max: number) {
      var el = document.getElementById('m-pts-pct-' + sid + '-' + aid);
      if (el) el.innerHTML = pointsPctHtml(value, max, 0);
      var fac = document.getElementById('m-pts-fac-' + sid + '-' + aid);
      if (fac && fac.dataset)
        fac.textContent = _factoredText({ scoreMode: 'points', weight: fac.dataset.factor }, value, max);
    }

    /* Under the %, the score times its Factor, as the desktop grader shows it: "= 20 / 24"
       for 5 / 6 at 4× (constants.js's factoredPoints). Read-only; points work not at 1× only. */
    function _factoredText(a: PhoneFactorSource, value: number | null, max: number) {
      var fp = factoredPoints(a, value, max);
      return fp ? '= ' + formatPoints(fp.points) + ' / ' + formatPoints(fp.outOf) : '';
    }
    // html-safe: the id is ours, the factor a number and the text esc'd
    function _factoredHtml(a: PhoneFactorSource, value: number | null, max: number, id: string) {
      if (!factoredPoints(a, 0)) return '';
      var attrs = ' id="' + id + '" data-factor="' + MC.esc(String(a.weight)) + '"';
      return '<span class="m-pts-factored"' + attrs + '>' + MC.esc(_factoredText(a, value, max)) + '</span>';
    }

    /* Typed points save like the desktop points box (parsePointsInput): blank
       clears, a typed 0 is a score, a typo ("abc", or 155 for 15.5) puts back
       the saved score, and leaving the field unchanged saves nothing. */
    function commitPointsInput(cid: string, inp: HTMLInputElement) {
      var sid = inp.dataset.sid as string;
      var aid = inp.dataset.aid as string;
      var max = parseFloat(inp.dataset.max as string) || 100;
      var prev = getPointsScore(cid, sid, aid);
      if (!inp.dataset.revert) tellRefusedPoints(cid, sid, inp.value, max, prev);
      var raw = inp.dataset.revert ? prev : parsePointsInput(inp.value, max, prev); // Escape puts the saved score back
      delete inp.dataset.revert;
      inp.value = raw != null ? formatPoints(raw) : '';
      _updatePointsPct(sid, aid, raw, max);
      if (raw === prev) return;
      Grader.setPoints(cid, sid, aid, raw);
      _updateGraded(cid, aid, sid);
      _syncReturnBar();
    }

    var _swiperCid = null as string | null;

    /* What Full Screen scores while the paper is read (grade-reader.js): the
       card's marks as a list, one for each criterion (or competency), with
       the buttons of the track. Points and Complete or Incomplete have none:
       the paper alone is shown. */
    function readerModel(cid: string, sid: string, aid: string) {
      var a = _assessmentById(cid, aid);
      if (!a) return null;
      var rubric = _rubricViewOn(cid, a) ? _ownRubric(cid, a) : null;
      var six = rubric ? _isSix(rubric) : null;
      var keys = six ? RubricScale.keys(six, levelOrderFor(cid)) : levelOrderFor(cid);
      var items: PhoneReaderItem[] = [];
      if (rubric) {
        items = (rubric.criteria || []).map(function (crit: PhoneCriterion) {
          var st = _critState(cid, sid, aid, crit);
          var value = six ? _sixNow(six, st) : st.level ? roundLevel(st.level) : 0;
          return {
            kind: 'crit',
            id: crit.id,
            name: crit.name || 'Criterion',
            value: value,
            mod: six ? 0 : st.mod,
            level: st.level ? roundLevel(st.level) : 0,
          };
        });
      } else if (!isPointsScored(a) && !isCompletionScored(a)) {
        items = rubricCompetencyRowKeys(cid, a).map(function (tid: string) {
          var tag = getTagById(cid, tid);
          var key = tag ? null : scoreKeyInfo(cid, a, tid);
          var now = _tagState(cid, sid, a, tid);
          return {
            kind: 'tag',
            id: tid,
            name: tag
              ? tag.label || tag.name || tag.shortName || tag.code || ''
              : key
                ? key.label
                : 'No longer in the learning map',
            value: now.level,
            mod: now.mixed ? 0 : now.mod,
            level: now.level,
          };
        });
      }
      var unit = _drawnUnits(cid, a).find(function (u: PhoneGradeUnit) {
        return u.st.id === sid;
      });
      return {
        name: unit ? MGradeLook.unitName(cid, unit) : '',
        items: items,
        buttons: keys.map(function (k: number) {
          return {
            value: k,
            code: six ? String(k) : levelCode(k),
            tone: six ? RubricScale.tone(six, k) : k,
            six: !!six,
          };
        }),
        // The bar's buttons for the card on screen (For Revision, Return and Next).
        act: function () {
          var units = _drawnUnits(cid, a);
          return _returnBarParts(cid, a, units[_currentIdx], _lastCard(units, _currentIdx)).act;
        },
      };
    }

    // A tap on Full Screen's track or its − and +: the card's own writes.
    function readerScore(cid: string, sid: string, aid: string, item: PhoneReaderItem, value: number) {
      if (item.kind === 'crit') setCriterionScore(cid, sid, aid, item.id, value);
      else setScore(cid, sid, aid, item.id, value);
    }
    function readerMod(cid: string, sid: string, aid: string, item: PhoneReaderItem, mod: number) {
      if (item.kind === 'crit') setCriterionMod(cid, sid, aid, item.id, mod);
      else setScoreMod(cid, sid, aid, item.id, mod);
    }

    /* What ⋯ draws its sheet from (grade-look.js): the card on screen's
       piece and unit, and how the piece is scored. Null when no card is up. */
    function moreContext() {
      var cid = _swiperCid as string;
      var a = _assessmentById(cid, _swiperAid);
      var unit = a ? _drawnUnits(cid, a)[_currentIdx] : null;
      if (!a || !unit || !document.getElementById('m-screen-grade-swiper')) return null;
      return {
        cid: cid,
        a: a,
        unit: unit,
        // 'rubric' or 'tags' on work with a rubric of its own, else null.
        // A group's split card is always graded by its rows (grade-group-rows.js).
        scoredBy:
          _ownRubric(cid, a) && !MGroupRows.on(cid, a, unit) ? (_rubricViewOn(cid, a) ? 'rubric' : 'tags') : null,
        canUnsubmit: MGradePhotos.canUnsubmit(cid, a, unit.st, unit),
      };
    }

    return {
      readerModel: readerModel,
      readerScore: readerScore,
      readerMod: readerMod,
      moreContext: moreContext,
      nextStudent: nextStudent,
      hideCaughtUp: hideCaughtUp,
      gradeNextPiece: gradeNextPiece,
      useSuggestion: useSuggestion,
      renderSwiper: renderSwiper,
      setScore: setScore,
      setScoreMod: setScoreMod,
      setCriterionScore: setCriterionScore,
      setCriterionMod: setCriterionMod,
      setGradeView: setGradeView,
      toggleChecklist: toggleChecklist,
      openCritComment: openCritComment,
      openCritOwn: MCritOwn.open,
      tickCheck: tickCheck,
      setStatus: setStatus,
      adjustPointsScore: adjustPointsScore,
      setCompletion: setCompletion,
      undoLastScore: undoLastScore,
      setupSwiper: setupSwiper,
      jumpToStudent: jumpToStudent,
      studentCardIndex: studentCardIndex,
      gradeSeparately: MGroupMoves.gradeSeparately,
      confirmBackToGroup: MGroupMoves.confirmBackToGroup,
      backToGroup: MGroupMoves.backToGroup,
      returnAndNext: returnAndNext,
      openRevisionSheet: openRevisionSheet,
      sendRevision: sendRevision,
      takeBackRevision: takeBackRevision,
      showStudentPiece: showStudentPiece,
      openPaperCriterion: openPaperCriterion,
      openSetTo: openSetTo,
      setToFromPaper: setToFromPaper,
      studentWork: function () {
        return _student ? { sid: _student.sid, aids: _student.aids.slice(), kinds: _student.kinds.slice() } : null;
      },
      jumpToFirstDraft: jumpToFirstDraft,
      // Draw the grading screen again in place, if it shows this piece (Add Work, S7-F3).
      refreshSwiper: function (cid: string, aid: string) {
        if (_swiperCid === cid && _swiperAid === aid && document.getElementById('m-screen-grade-swiper')) {
          _redrawSwiper(cid, aid);
        }
      },
      getCurrentIndex: function () {
        return _currentIdx;
      },
      // 'tograde' while the screen grades only the work waiting.
      gradingOnly: function () {
        return _onlyIds && !_onlyOrdered ? 'tograde' : null;
      },
      // Each student card scrolls on its own; a redraw puts them back.
      getCardScrolls: function () {
        var tops = {} as Record<string, number>;
        document.querySelectorAll('#m-swiper .m-swiper-card').forEach(function (c) {
          if (c.scrollTop) tops[c.getAttribute('data-sid') as string] = c.scrollTop;
        });
        return tops;
      },
      setCardScrolls: function (tops: Record<string, number> | null | undefined) {
        document.querySelectorAll('#m-swiper .m-swiper-card').forEach(function (c) {
          var top = tops && tops[c.getAttribute('data-sid') as string];
          if (top) c.scrollTop = top;
        });
      },
    };
  })();

  return {
    renderPicker: List.renderPicker,
    filterAssessments: List.filterAssessments,
    openFilterSheet: List.openFilterSheet,
    onFilterTogglePill: List.onFilterTogglePill,
    onFilterSegChange: List.onFilterSegChange,
    clearFilterSheet: List.clearFilterSheet,
    renderSwiper: Speed.renderSwiper,
    setScore: Speed.setScore,
    setScoreMod: Speed.setScoreMod,
    setCriterionScore: Speed.setCriterionScore,
    setCriterionMod: Speed.setCriterionMod,
    setGradeView: Speed.setGradeView,
    toggleChecklist: Speed.toggleChecklist,
    openCritComment: Speed.openCritComment,
    openCritOwn: Speed.openCritOwn,
    tickCheck: Speed.tickCheck,
    setStatus: Speed.setStatus,
    adjustPointsScore: Speed.adjustPointsScore,
    setCompletion: Speed.setCompletion,
    undoLastScore: Speed.undoLastScore,
    setupSwiper: Speed.setupSwiper,
    jumpToStudent: Speed.jumpToStudent,
    studentCardIndex: Speed.studentCardIndex,
    gradeSeparately: Speed.gradeSeparately,
    confirmBackToGroup: Speed.confirmBackToGroup,
    backToGroup: Speed.backToGroup,
    // Draft and Returned (S1-F3)
    holdsGrades: _holdsGrades,
    draftsSentence: function (cid: string, sids: string[]) {
      return GradeState.draftsSentence(cid, sids);
    },
    refreshToReturn: List.refreshToReturn,
    askReturnAll: List.askReturnAll,
    returnAndNext: Speed.returnAndNext,
    nextStudent: Speed.nextStudent,
    hideCaughtUp: Speed.hideCaughtUp,
    gradeNextPiece: Speed.gradeNextPiece,
    useSuggestion: Speed.useSuggestion,
    moreContext: Speed.moreContext,
    readerModel: Speed.readerModel,
    readerScore: Speed.readerScore,
    readerMod: Speed.readerMod,
    // Revisions (S11-F1)
    openRevisionSheet: Speed.openRevisionSheet,
    sendRevision: Speed.sendRevision,
    takeBackRevision: Speed.takeBackRevision,
    showStudentPiece: Speed.showStudentPiece,
    openPaperCriterion: Speed.openPaperCriterion,
    openSetTo: Speed.openSetTo,
    setToFromPaper: Speed.setToFromPaper,
    studentWork: Speed.studentWork,
    jumpToFirstDraft: Speed.jumpToFirstDraft,
    studentDrafts: List.studentDrafts,
    returnFromCard: List.returnFromCard,
    // Student work (S7)
    segment: List.segment,
    openRowMenu: List.openRowMenu,
    doneFilterSheet: List.doneFilterSheet,
    getCurrentIndex: Speed.getCurrentIndex,
    getCardScrolls: Speed.getCardScrolls,
    gradingOnly: Speed.gradingOnly,
    setCardScrolls: Speed.setCardScrolls,
    refreshSwiper: Speed.refreshSwiper,
  };
})();

window.MGrade = MGrade; // bridge until the classic files that read it import it
