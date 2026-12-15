// @ts-check
/* dash-overview.js — Dashboard overview rendering helpers */
import { DashInboxQuestions } from './dash-inbox-questions.js';
import { DashRowFit } from './dash-row-fit.js';
import { DashRowSize } from './dash-row-size.js';
import { classGradeDistribution, classGradeSummary } from '../shared/calc.js';
import { segAttr } from './ui.js';

export const DashOverview = (function () {
  'use strict';

  /** @param {{ activeCourse: string }} opts */
  function renderDashToolbar(opts) {
    var activeCourse = opts.activeCourse;
    var courseOptions = /** @type {FvCourse[]} */ (getPickerCourses(activeCourse))
      .map(function (c) {
        return (
          '<option value="' + c.id + '"' + (c.id === activeCourse ? ' selected' : '') + '>' + esc(c.name) + '</option>'
        );
      })
      .join('');
    return (
      '<div class="page-toolbar dash-toolbar">' +
      '<select class="class-picker dash-course-select" data-action="dashSwitchCourse" aria-label="Select course">' +
      courseOptions +
      '</select>' +
      '<button class="tb-action-btn tb-action-secondary" data-action="openClassManager">Class Settings</button>' +
      '</div>'
    );
  }

  /* Search, Show (All, Flagged) and sort, in the Students heading beside
     Cards | Grid: the Assignments bar's grey search field and Show control
     (Colin, Nov 25). Flagged carries its count in a blue badge while any
     student is flagged; the sort menu is pushed to the right end. */
  /** @param {DashStudentControlsOpts} opts */
  function studentControlsHtml(opts) {
    var sortMode = opts.sortMode;
    var searchQuery = opts.searchQuery;
    var showFlaggedOnly = opts.showFlaggedOnly;
    var flagCount = opts.flagCount;
    /** @param {string} show @param {string} label @param {boolean} pressed @param {string} extra @param {string} badge */
    function option(show, label, pressed, extra, badge) {
      return (
        '<button type="button" class="seg-btn"' +
        /** @type {any} */ (segAttr)(pressed) +
        ' data-action="dashShow" data-show="' +
        show +
        '"' +
        extra +
        '><span class="atb-lab" data-t="' +
        label +
        '"><span>' +
        label +
        '</span></span>' +
        badge +
        '</button>'
      );
    }
    return (
      '<div class="atb-search"><div class="atb-field">' +
      '<span class="assess-search-icon atb-ico atb-ico-search" aria-hidden="true"></span>' +
      '<input class="dash-search-input" type="text" placeholder="Search students\u2026" value="' +
      esc(searchQuery) +
      '" data-action-input="dashSearch" aria-label="Search students">' +
      '</div></div>' +
      '<div class="seg atb-show dash-show" role="group" aria-label="Show">' +
      option('all', 'All', !showFlaggedOnly, '', '') +
      option(
        'flagged',
        'Flagged',
        showFlaggedOnly,
        ' aria-label="Show flagged students only' + (flagCount > 0 ? ', ' + flagCount + ' flagged' : '') + '"',
        flagCount > 0 ? '<span class="atb-badge atb-badge-blue" data-n="flagged">' + flagCount + '</span>' : '',
      ) +
      '</div>' +
      '<select class="term-select dash-sort-select" data-action="dashSort" aria-label="Sort students">' +
      (opts.extraSort
        ? '<option value="' + esc(opts.extraSort.value) + '" selected>' + esc(opts.extraSort.label) + '</option>'
        : '') +
      '<option value="last-asc"' +
      (sortMode === 'last-asc' ? ' selected' : '') +
      '>Last Name A\u2192Z</option>' +
      '<option value="last-desc"' +
      (sortMode === 'last-desc' ? ' selected' : '') +
      '>Last Name Z\u2192A</option>' +
      '<option value="first-asc"' +
      (sortMode === 'first-asc' ? ' selected' : '') +
      '>First Name A\u2192Z</option>' +
      '<option value="first-desc"' +
      (sortMode === 'first-desc' ? ' selected' : '') +
      '>First Name Z\u2192A</option>' +
      '<option value="overall-desc"' +
      (sortMode === 'overall-desc' ? ' selected' : '') +
      '>Overall High\u2192Low</option>' +
      '<option value="overall-asc"' +
      (sortMode === 'overall-asc' ? ' selected' : '') +
      '>Overall Low\u2192High</option>' +
      '<option value="flagged"' +
      (sortMode === 'flagged' ? ' selected' : '') +
      '>Flagged First</option>' +
      '</select>'
    );
  }

  /* The top bar: Class Average with its proficiency (or letter) mix, To
     Grade, Missing and Late, and Next Report (DashNextReport; it replaced
     Upcoming Birthdays, Nov 26 2026). Every card opens its page. */
  /** @param {DashOverviewOpts} opts */
  function glanceHtml(opts) {
    var cid = opts.cid;
    var allStudents = opts.allStudents;
    var studentIds = allStudents.map(function (s) {
      return s.id;
    });
    // The class average as this class shows grades (level, letter, or both).
    var classGrade = classGradeSummary(cid, studentIds);
    var word = levelWord(cid, opts.classAvg);
    // The To Grade cell (S6-F5) takes a column of its own.
    var toGrade = toGradeGlanceHtml(cid, studentIds);
    var html = '<section class="dash-glance' + (toGrade ? ' has-to-grade' : '') + '" aria-label="Class at a Glance">';

    html +=
      '<a class="dash-glance-cell dash-glance-avg" role="link" tabindex="0" data-href="' +
      esc('/gradebook?course=' + (cid || '')) +
      '">' +
      '<span class="dash-glance-label">Class Average</span>' +
      '<span class="dash-glance-value">' +
      esc(classGrade.text || '\u2014') +
      (word
        ? '<span class="dash-glance-word" style="color:var(--score-' +
          classGrade.level +
          '-text)">' +
          esc(word) +
          '</span>'
        : '') +
      '</span>';
    if (opts.classChange) {
      html +=
        '<span class="dash-glance-change' +
        (opts.classChange.dir > 0 ? ' is-up' : opts.classChange.dir < 0 ? ' is-down' : ' is-none') +
        '"' +
        (opts.classChange.dir ? '' : ' aria-hidden="true"') +
        '>' +
        esc(opts.classChange.text + ' Since ' + opts.classChange.since) +
        '</span>';
    }

    // By letter grade in a Letter class, by proficiency otherwise. Each part
    // lists its students on hover.
    /** @type {Record<string, string>} */ var nameById = {};
    allStudents.forEach(function (s) {
      nameById[s.id] = displayName(s);
    });
    var distribData = /** @type {DashDistribution[]} */ (classGradeDistribution(cid, studentIds)).filter(function (d) {
      return d.ids.length > 0;
    });
    if (distribData.length) {
      html += '<div class="dash-glance-dist">';
      distribData.forEach(function (d) {
        var names = d.ids
          .map(function (id) {
            return nameById[id];
          })
          .sort()
          .map(function (n) {
            return '<div class="dist-tip-name">' + esc(n) + '</div>';
          })
          .join('');
        html +=
          '<div class="dist-seg" style="flex:' +
          d.ids.length +
          ';background:var(--score-' +
          d.level +
          ')">' +
          '<div class="dist-tip"><div class="dist-tip-title">' +
          esc(d.label) +
          '</div>' +
          names +
          '</div></div>';
      });
      html += '</div><div class="dash-glance-key">';
      distribData.forEach(function (d) {
        html += '<span><b>' + d.ids.length + '</b> ' + esc(d.label) + '</span>';
      });
      html += '</div>';
    } else {
      html += '<span class="dash-glance-sub">No scores yet.</span>';
    }
    html += '</a>';

    html += toGrade;
    html += DashInsights.missingGlanceHtml(/** @type {any[]} */ (opts.missing || []), cid);

    html += window.DashNextReport ? DashNextReport.html(cid, allStudents) : '';
    return html + '</section>';
  }

  /* The To Grade cell (S6-F5, the board "Dashboard, To Grade Cell"): in a
     class whose student page and Send Work are on, a number and one line
     under it, like Missing and Late beside it. A click goes to the Inbox
     (the Inbox shows wherever this cell does); the link opens Assignments
     with the To Grade filter on in a new tab, or where the Inbox is not on
     the page. Its numbers are
     GraderWork.classWorkCounts', the same the gradebook's bar and the
     grader's Show bar give. '' (no cell, the row as it was) with Send Work
     off. The states on the board:
     - "9 / 4 Not Returned"; with work sitting a week or more,
       "· Oldest 11 Days" in amber;
     - "0 / All Caught Up · 27 Returned This Week" when nothing waits;
     - "0 / 3 Not Returned" when graded but not returned;
     - "4 / 4 Groups · 1 Not Returned" when what waits is group work.
     Counts only, never grades, so every grading style looks the same. */
  /**
   * @param {string} cid
   * @param {string[]} studentIds
   */
  // html-safe: numbers and fixed words; the link is our path and id
  function toGradeGlanceHtml(cid, studentIds) {
    if (!window.GraderWork || !GraderWork.workOnInClass(cid)) return '';
    var c = classWorkCounts(cid, studentIds);
    // A question waiting (S10-F4) rides in the same cell: "· 1 Question".
    var asked = DashInboxQuestions.questionsIn(cid).length;
    /** @type {string[]} */ var parts = [];
    if (!c.tograde && !c.toreturn && !asked) {
      parts.push('All Caught Up');
      parts.push('<b>' + GraderWork.returnedThisWeek(cid) + '</b> Returned This Week');
    } else {
      if (c.groups && c.groups === c.tograde)
        parts.push('<b>' + c.groups + '</b> ' + (c.groups === 1 ? 'Group' : 'Groups'));
      // Revisions sent in (S11): "1 Revised", work to grade again.
      if (c.revised) parts.push('<b>' + c.revised + '</b> Revised');
      parts.push('<b>' + c.toreturn + '</b> Not Returned');
      var days = c.oldest
        ? Math.floor((Date.parse(courseToday(cid)) - Date.parse(String(c.oldest).slice(0, 10))) / 86400000)
        : 0;
      if (c.tograde && days >= 7)
        parts.push('<span class="dash-glance-old dash-obs-when is-overdue">Oldest ' + days + ' Days</span>');
      if (asked) parts.push('<b>' + asked + '</b> ' + (asked === 1 ? 'Question' : 'Questions'));
    }
    // With the Inbox on the page a click starts the grading, or with nothing to grade goes to the
    // Inbox (DashInbox.click); the link stays for a new tab.
    var toInbox = !!window.DashInbox;
    return (
      '<a class="dash-glance-cell dash-glance-tograde" role="link" tabindex="0"' +
      (toInbox ? ' data-dash-inbox-jump="1"' : '') +
      ' data-href="' +
      esc('/assignments?course=' + (cid || '') + '&show=tograde') +
      '" aria-label="' +
      esc(
        c.tograde +
          ' to grade, ' +
          (c.revised ? c.revised + ' revised, ' : '') +
          c.toreturn +
          ' not returned' +
          (asked ? ', ' + asked + (asked === 1 ? ' question' : ' questions') : '') +
          (toInbox ? (c.tograde ? ': start grading' : ': go to the Inbox') : ': open Assignments'),
      ) +
      '">' +
      '<span class="dash-glance-label">To Grade</span>' +
      '<span class="dash-glance-value">' +
      c.tograde +
      '</span>' +
      '<span class="dash-glance-sub">' +
      parts.join(' · ') +
      '</span></a>'
    );
  }

  /* ── Questions From Students (S10-F4) ───────────────────────
     The board "Dashboard, Questions From Students": the questions students
     asked on Reflect on Feedback and not answered yet, across the teacher's
     classes, oldest first, each with Answer in the Grader. The list is
     getQuestionsWaiting (shared/data.js), the one the gradebook's dot and
     the Learner Profile's "1 question to answer" read, so one answer in the
     grader clears all three. A question is the student's own words, shown
     as theirs, exactly. '' (no card) when none is waiting, and in every
     class whose student page or Reflect on Feedback is off. */
  // The classes to look in: the one shown first, then the others not archived.
  /** @param {string} [activeCid] */
  function questionsCardHtml(activeCid) {
    var cids = Object.keys(typeof COURSES === 'object' && COURSES ? COURSES : {}).filter(function (c) {
      return c !== activeCid && !(typeof isCourseArchived === 'function' && isCourseArchived(c));
    });
    if (activeCid) cids.unshift(activeCid);
    /** @type {DashQuestionRow[]} */ var rows = [];
    cids.forEach(function (cid) {
      /** @type {Record<string, FvStudent>} */ var students = {};
      /** @type {FvStudent[]} */ (getStudents(cid) || []).forEach(function (s) {
        students[s.id] = s;
      });
      /** @type {Record<string, FvAssessment>} */ var pieces = {};
      /** @type {FvAssessment[]} */ (getAssignedAssessments(cid) || []).forEach(function (a) {
        if (a && a.id) pieces[a.id] = a;
      });
      /** @type {DashInboxQuestion[]} */ (DashInboxQuestions.questionsIn(cid)).forEach(function (r) {
        var st = students[r.enrollment_id];
        var a = pieces[r.assessment_id];
        var w = DashInboxQuestions.waitingWords(r);
        if (!st || !a || !w.text) return;
        rows.push({ cid: cid, st: st, a: a, text: w.text, at: String(w.at || '') });
      });
    });
    if (!rows.length) return '';
    rows.sort(function (x, y) {
      return x.at < y.at ? -1 : x.at > y.at ? 1 : 0;
    });
    var html =
      '<section class="dash-overview-section dash-questions" id="dash-questions" aria-labelledby="dash-questions-title">' +
      '<div class="dash-questions-head"><h2 class="dash-section-title" id="dash-questions-title">Questions From Students</h2>' +
      '<span class="dash-questions-count">' +
      rows.length +
      '</span></div>' +
      '<p class="dash-questions-hint">From Reflect on Feedback, across your classes. You answer in the grader, the same as from the Learner Profile.</p>' +
      '<ul class="dash-questions-list">';
    rows.forEach(function (row) {
      var course = /** @type {FvCourse} */ (COURSES[row.cid] || {});
      var day = row.at ? formatShortDate(row.at.slice(0, 10)) : '';
      var name = displayNameWithLast(row.st);
      html +=
        '<li class="dash-questions-row">' +
        '<span class="dash-questions-av" aria-hidden="true">' +
        esc(initials(row.st)) +
        '</span>' +
        '<div class="dash-questions-body">' +
        '<div class="dash-questions-who">' +
        '<span class="dash-questions-name">' +
        esc(name) +
        '</span>' +
        '<span class="dash-questions-meta">' +
        esc([row.a.title, course.name, day].filter(Boolean).join(' · ')) +
        '</span>' +
        '</div>' +
        '<blockquote class="dash-questions-text">' +
        esc(row.text) +
        '</blockquote>' +
        '<button type="button" class="btn dash-questions-answer" data-action="dashAnswerQuestion" data-cid="' +
        esc(row.cid) +
        '" data-aid="' +
        esc(row.a.id) +
        '" data-sid="' +
        esc(row.st.id) +
        '" aria-label="' +
        esc('Answer ' + name + ' in the grader') +
        '">Answer in the Grader</button>' +
        '</div>' +
        '</li>';
    });
    return html + '</ul></section>';
  }

  /* One count of the class's work for one draw, shared by the top bar's To
     Grade cell and the Inbox (D4 follow-up): classWorkCounts goes through
     every piece, and a busy class has dozens. Outside a draw, a plain call.
     The answer is kept by the student list it was asked about: another list
     in the same draw is counted on its own, never given the first's answer. */
  /** @type {{ cid: string, counts: Record<string, DashWorkCounts> } | null} */ var _draw = null;
  /** @param {string[] | string} studentIds */
  function _idsKey(studentIds) {
    return Array.isArray(studentIds) ? studentIds.map(String).join('\u0001') : String(studentIds);
  }
  /**
   * @param {string} cid
   * @param {string[] | string} studentIds
   * @returns {DashWorkCounts}
   */
  function classWorkCounts(cid, studentIds) {
    if (!_draw || _draw.cid !== cid) return GraderWork.classWorkCounts(cid, studentIds);
    var key = _idsKey(studentIds);
    if (!Object.prototype.hasOwnProperty.call(_draw.counts, key))
      _draw.counts[key] = GraderWork.classWorkCounts(cid, studentIds);
    return _draw.counts[key];
  }

  /** @param {DashOverviewOpts} opts */
  function renderOverviewPanel(opts) {
    _draw = { cid: opts.cid, counts: Object.create(null) };
    try {
      return _renderOverviewPanel(opts);
    } finally {
      _draw = null;
    }
  }

  /* The dashboard under the toolbar: the top bar, then the middle row
     (docs/plans/dashboard-inbox-plan.md, on since D9). The students follow
     (page-dashboard.js). */
  /** @param {DashOverviewOpts} opts */
  function _renderOverviewPanel(opts) {
    var cid = opts.cid;
    var allStudents = opts.allStudents;
    var missing = DashInsights.missingItems(cid, allStudents);
    var html = '<div class="dash-section dash-overview">';
    html += glanceHtml(Object.assign({}, opts, { missing: missing }));
    html += rowHtml(opts);
    html += '</div>';
    return html;
  }

  /* ── The middle row (docs/plans/dashboard-inbox-plan.md) ──
     One row: a left column and one Competencies tile. The row fills what the
     window leaves below where it starts, never under 420 px, so the
     Students bar is always below the fold; DashRowFit has the rules and DashRowSize
     writes them to the page. */
  /** The tallest the row may be: the window less where the row starts and one gap, never under 420.
   * @param {number} winH @param {number} rowTop */
  function rowHeight(winH, rowTop) {
    return DashRowFit.screenHeight(winH, rowTop);
  }

  /* Fits the row on screen (DashRowSize.apply) and keeps its height for the next draw. */
  function sizeRow() {
    return DashRowSize.apply();
  }

  /* The left column: the Inbox slot (the Inbox where the class takes work,
     else Recent Assessments), and under it Bulletins when that is on and
     built (docs/plans/bulletins-plan.md, not built yet). */
  /** @param {DashOverviewOpts} opts */
  function leftColumnHtml(opts) {
    var cid = opts.cid;
    var bulletins =
      window.BuildFlags && BuildFlags.on('bulletins') && window.DashBulletins ? DashBulletins.html(cid) : '';
    var inboxHome =
      window.DashInbox && window.GraderWork && GraderWork.workOnInClass && GraderWork.workOnInClass(cid)
        ? DashInbox.html(cid, { classCounts: classWorkCounts, bulletins: !!bulletins })
        : DashRecent.html(cid, opts.allStudents || []);
    // The redrawn Inbox with nothing waiting is one line and Bulletins takes the room.
    var quiet = !!(bulletins && window.DashInbox && DashInbox.quiet && DashInbox.quiet());
    return (
      '<div class="dash-row-left' +
      (bulletins ? ' has-bulletins' : '') +
      (quiet ? ' has-quiet-inbox' : '') +
      '"><div class="dash-row-slot dash-row-inbox">' +
      inboxHome +
      '</div>' +
      (bulletins ? '<div class="dash-row-slot dash-row-bulletins">' + bulletins + '</div>' : '') +
      '</div>'
    );
  }

  /** @param {DashOverviewOpts} opts */
  function rowHtml(opts) {
    var h = DashRowSize.last();
    return (
      '<div class="dash-row' +
      (DashRowSize.assessedThisTerm(opts.cid) ? '' : ' is-comp-narrow') +
      '"' +
      (h ? ' style="--dash-row-h:' + h + 'px"' : '') +
      '>' +
      leftColumnHtml(opts) +
      '<div class="dash-row-comp">' +
      DashCompetencies.html(opts) +
      '</div></div>'
    );
  }

  /* ── Observation overdue ────────────────────────────────────
     The student cards and the Observations page's roster use these. They
     are pure and take today's date as 'YYYY-MM-DD' so tests can pin it. */
  var OBS_OVERDUE_DAYS = 21;

  /**
   * The latest observation date in a list, or '' when there is none.
   * @param {{ date: string }[] | null} [obs]
   */
  function obsLastDate(obs) {
    return (obs || []).reduce(function (latest, o) {
      var d = o && _isDateStr(o.date) ? o.date.slice(0, 10) : '';
      return d > latest ? d : latest;
    }, '');
  }

  /**
   * True when a student has no observation in the last 3 weeks (or none at all).
   * @param {{ date: string }[] | null} obs
   * @param {string} todayStr
   */
  function obsIsOverdue(obs, todayStr) {
    var last = obsLastDate(obs);
    if (!last) return true;
    return _dayNum(todayStr) - _dayNum(last) >= OBS_OVERDUE_DAYS;
  }

  return {
    renderDashToolbar: renderDashToolbar,
    studentControlsHtml: studentControlsHtml,
    renderOverviewPanel: renderOverviewPanel,
    classWorkCounts: classWorkCounts,
    rowHeight: rowHeight,
    sizeRow: sizeRow,
    glanceHtml: glanceHtml,
    questionsCardHtml: questionsCardHtml,
    obsLastDate: obsLastDate,
    obsIsOverdue: obsIsOverdue,
  };
})();

window.DashOverview = DashOverview; // bridge until the classic files that read it import it
