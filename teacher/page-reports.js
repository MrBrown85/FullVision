// @ts-check
/* == page-reports.js -- Reports page module ================ */
import { ReportIssues } from './report-issues.js';
import { ReportOneHead } from './report-one-head.js';
import { ReportOneUndo } from './report-one-undo.js';
import { ReportOneZoom } from './report-one-zoom.js';
import { ReportPreview } from './report-preview.js';
import { ReportPrintBox } from './report-print-box.js';
import { ReportPrintPaper } from './report-print-paper.js';
import { ReportToolbar } from './report-toolbar.js';
import { ReportWc } from './report-wc.js';
import { esc } from '../shared/html.js';

export const PageReports = (function () {
  'use strict';

  /* What this file holds while its page is open: every variable that is
     assigned again as the teacher works. One object, so a part of this
     file that moves to its own file can be handed it once. */
  /**
   * @typedef {object} PageReportsState
   * @property {Array<{ type: string, handler: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions }>} _listeners
   * @property {string} activeCourse
   * @property {string} activeTab
   * @property {any} reportConfig
   * @property {string} reportPaper
   * @property {string[] | null} selectedStudentIds
   * @property {boolean} _waitingForReturns
   * @property {boolean} _bankAsked
   * @property {boolean} _sidebarAnnotated
   * @property {any} _lastSummary
   * @property {string} _lastSummarySet
   * @property {any} viewingIssue
   * @property {{ ids: string[] | null } | null} _selectionAfterPrint
   * @property {any} _issueState
   * @property {boolean} _restoreOneAfterPrint
   * @property {string} studioView
   * @property {string | null} previewSid
   * @property {boolean} previewAuto
   * @property {boolean} _oneForStudent
   * @property {{ rc: any, read: any }} _savedCache
   * @property {{ rc: any, one: any, model: any }} _oneCache
   * @property {any} _classFit
   * @property {string | undefined} _classFitKey
   * @property {number | null | undefined} _resizeTimer
   * @property {boolean | undefined} _mounted
   */
  var pageState = /** @type {PageReportsState} */ (/** @type {unknown} */ ({})); // each field is set below, at load, before any use (_classFitKey, _resizeTimer and _mounted start unset)

  /* ── The report's set of scores ──────────────────────────────────
     Which grades a report is drawn from is chosen in one place,
     teacher/report-scores.js (student page build plan, S2-T1). This page
     never decides it and never reads a score. Each function below that
     draws or measures a Progress Report runs inside
     ReportScores.withReportScores every time it is called: from a click,
     the resize timer, the class-fit timer or a promise alike, because the
     function itself is wrapped, not the code that schedules it. The
     blocks, One Report, the questionnaire and the phone copies wrap
     themselves the same way in their own files. What this page keeps to
     draw faster (the class fit, the last render's summary) is keyed by the
     set, _reportSet(). */
  var _inReportScores = function (/** @type {(...args: any[]) => any} */ fn) {
    return ReportScores.scoped('progress', fn);
  };
  var renderReportPreview = _inReportScores(renderReportPreviewBare);
  var renderStudioPanels = _inReportScores(renderStudioPanelsBare);
  var _classSummary = _inReportScores(_classSummaryBare);
  var _draftsInPrint = _inReportScores(_draftsInPrintBare);
  function _reportSet() {
    return ReportScores.reportScoreSet('progress');
  }

  /* -- Listener tracking for cleanup ---------------------- */
  pageState._listeners = [];
  /**
   * @param {string} type
   * @param {(e: any) => void} handler
   * @param {boolean | AddEventListenerOptions} [options]
   */
  function _addDocListener(type, handler, options) {
    document.addEventListener(type, handler, options);
    pageState._listeners.push({ type: type, handler: handler, options: options });
  }

  /** @type {(() => void) | null} */
  var _beforeUnloadHandler = null;
  var Preview = ReportPreview;

  /* ══════════════════════════════════════════════════════════════
   REPORTS PAGE — Logic
   ══════════════════════════════════════════════════════════════ */

  /* ── The tabs ────────────────────────────────────────────────────
     Reports hosts the tabs in this list, in the order the bar shows them.
     A new tab is one more entry; nothing else on the page names a tab to
     decide what to draw.
       id, label, title   its name in the address (?tab=) and on its button,
                          the button's words and its tooltip
       hidden             true keeps an unfinished tab off the bar and out
                          of the address: no button, and ?tab= can't open it
       show(on)           shows its own toolbar controls when it opens;
                          hides them and puts back what it changed when
                          another tab opens
       render(cid, output)  draws it into #report-output
       teardown()         clears what it left behind when the page closes
     and, only where a tab needs one: address() (what it adds to the
     address), longForm() (its comment box, for a sign-in that expires
     mid-sentence), printButton (true shows the toolbar's Print Reports)
     with print() for what it does, key(e), resize() and pickStudent(sid)
     (a click on the roster). The first tab that isn't hidden is the one Reports
     opens on, and the one a hidden tab's id opens. */
  /** @type {ReportsTab[]} */
  var TABS = [
    {
      id: 'questionnaire',
      label: 'Write Comments',
      title: 'Write and approve each student’s report comment.',
      hidden: false,
      show: _showQuestionnaireTab,
      render: _renderQuestionnaireTab,
      teardown: _teardownQuestionnaireTab,
      address: function () {
        var st = RQ.getTqStudents()[RQ.tqStudentIndex];
        return st ? '&student=' + encodeURIComponent(st.id) : '';
      },
      longForm: function () {
        return {
          kind: 'term-rating',
          getDraftText: function () {
            var box = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('tq-narrative'));
            return box ? box.value || '' : '';
          },
        };
      },
      /* ⌘ Return and the arrow keys on the questionnaire. */
      key: function (e) {
        RQ.handleKey(e);
      },
      // The questionnaire's comment box refits its height to the new width.
      resize: function () {
        RQ.fitBox();
      },
      pickStudent: function (sid) {
        tqSelectStudent(sid);
      },
    },
    {
      id: 'progress',
      label: 'Print Reports',
      title: 'Build and print the class’s report cards.',
      hidden: false,
      show: _showProgressTab,
      render: _renderProgressTab,
      teardown: _teardownProgressTab,
      printButton: true,
      print: function () {
        openIssueDialog();
      },
      key: function (e) {
        if (e.key === 'Escape' && _closeRailOnEscape(e)) e.preventDefault();
        else if (typeof ReportOneUndo !== 'undefined' && ReportOneUndo.isKey(e) && _undoOne()) e.preventDefault();
      },
      resize: function () {
        clearTimeout(/** @type {number | undefined} */ (pageState._resizeTimer)); // clearTimeout takes null: no timer is running
        pageState._resizeTimer = setTimeout(function () {
          if (pageState._mounted) /** @type {any} */ (renderReportPreview)(true);
        }, 150);
      },
      pickStudent: function (sid) {
        pageState.selectedStudentIds = [sid];
        populateStudentSelect();
        renderReports();
      },
    },
  ];

  function _shownTabs(/** @type {ReportsTab[]} */ tabs) {
    return tabs.filter(function (t) {
      return !t.hidden;
    });
  }

  /* An address that names a tab the list doesn't have (?tab=bogus). This
     is what the page has always done with one, kept as it is and not
     endorsed: Progress Reports' canvas is drawn with the first tab's button
     still lit, Print Reports is the only tab control showing and prints
     without the dialog, a roster click opens that student's questionnaire,
     and the address keeps the stray name. It is not in TABS, so it has no
     button. Fixing it (open the first tab instead) is its own change. */
  /** @type {ReportsTab} */
  var UNKNOWN_TAB = {
    printButton: true,
    render: _renderProgressTab,
    pickStudent: function (sid) {
      tqSelectStudent(sid);
    },
  };

  /* The tab an id opens. A tab on the bar opens itself. A hidden tab's id,
     or no id, opens the first tab on the bar: a hidden tab can't be opened.
     An id the list doesn't have at all gets UNKNOWN_TAB. */
  /**
   * @param {ReportsTab[]} tabs
   * @param {string | null} [id]
   */
  function _tabFor(tabs, id) {
    var shown = _shownTabs(tabs);
    var named = tabs.find(function (t) {
      return t.id === id;
    });
    if (named) return named.hidden ? shown[0] : named;
    return id ? UNKNOWN_TAB : shown[0];
  }

  /* The name kept for the open tab, in activeTab and the address: the
     tab's own id, or the stray name as it came for UNKNOWN_TAB. */
  /**
   * @param {ReportsTab[]} tabs
   * @param {string | null} [id]
   */
  function _tabIdFor(tabs, id) {
    var t = _tabFor(tabs, id);
    return t === UNKNOWN_TAB ? id : t.id;
  }

  /* The bar's buttons, one for each tab that isn't hidden. The first is
     drawn selected; switchTab moves the selection when the page opens. */
  // html-safe: fixed markup around each tab's id, tooltip and label from the TABS list, all through esc
  function _tabBarHtml(/** @type {ReportsTab[]} */ tabs) {
    return _shownTabs(tabs)
      .map(function (t, i) {
        return (
          '<button class="seg-btn report-seg-btn' +
          (i === 0 ? ' active' : '') +
          '" data-action="switchTab" data-tab="' +
          esc(t.id) +
          '" role="tab" aria-selected="' +
          (i === 0 ? 'true' : 'false') +
          '" title="' +
          esc(t.title) +
          '">' +
          esc(t.label) +
          '</button>'
        );
      })
      .join('\n        ');
  }

  pageState.activeCourse = /** @type {string} */ (/** @type {unknown} */ (undefined)); // set by mount() before any use
  pageState.activeTab = /** @type {string} */ (_tabIdFor(TABS));

  // The open tab's entry.
  function _tab() {
    return _tabFor(TABS, pageState.activeTab);
  }

  /* The class's saved report settings (getReportConfig), as this page
     holds them: One Report's model is reportConfig.one. */
  pageState.reportConfig = null;

  /* ── Paper ───────────────────────────────────────────────────────
     Letter or Legal for the printed reports, remembered per class with the
     teacher's preferences (getViewPref), so it follows them to another
     computer; one chosen on this computer before that is read until it is
     next changed. The sheets set the page size themselves when they render
     (ReportSheets.setPageStyle). DECISIONS.md, "Report forms" 4. */
  var PAPERS = ['letter', 'legal'];
  pageState.reportPaper = 'letter';

  function _loadPaper(/** @type {string} */ cid) {
    var v = getViewPref('gb-report-paper-' + cid);
    return PAPERS.indexOf(v) >= 0 ? v : 'letter';
  }

  function _applyPaper() {
    /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('#report-paper .seg-btn')).forEach(function (b) {
      var on = b.dataset.paper === pageState.reportPaper;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }

  function setPaper(/** @type {string} */ paper) {
    if (PAPERS.indexOf(paper) < 0) return;
    pageState.reportPaper = paper;
    saveViewPref('gb-report-paper-' + pageState.activeCourse, paper === 'letter' ? null : paper);
    _applyPaper();
    if (pageState.activeTab === 'progress') /** @type {any} */ (renderReportPreview)(true);
  }

  /* ── Tab switching ───────────────────────────────────────────── */
  function switchTab(/** @type {string} */ tab) {
    // A comment typed in the last moment is saved before the page changes.
    RQ.tqSaveCurrentIfNeeded();
    pageState.activeTab = /** @type {string} */ (_tabIdFor(TABS, tab));
    pageState.viewingIssue = null;
    segSelect(document.querySelector('.report-seg-btn[data-tab="' + pageState.activeTab + '"]'));
    // Show/hide contextual toolbar elements
    var open = _tab();
    TABS.forEach(function (t) {
      if (t.show) t.show(t === open);
    });
    const tbPrint = document.getElementById('tb-print-btn');
    if (tbPrint) tbPrint.style.display = open.printButton ? '' : 'none';
    var layout = /** @type {HTMLElement | null} */ (document.getElementById('page-layout'));
    if (layout) layout.classList.toggle('sidebar-hidden', !_sidebarIsVisible());
    renderReports();
  }

  function _showQuestionnaireTab(/** @type {boolean} */ on) {
    /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.tq-only')).forEach(function (el) {
      el.style.display = on ? '' : 'none';
    });
    if (!on) RQ.restoreRoster();
    var out = document.getElementById('report-output');
    if (out) out.classList.toggle('qn-output', on);
  }

  function _showProgressTab(/** @type {boolean} */ on) {
    if (!on) ReportOneHead.reset();
    /** @type {HTMLElement} */ (document.getElementById('student-picker')).style.display = on ? '' : 'none';
    const copySel = document.getElementById('report-copy');
    if (copySel && !on) copySel.style.display = 'none';
    const tbRail = document.getElementById('tb-rail-btn');
    if (tbRail) tbRail.style.display = on ? '' : 'none';
    const stepper = document.getElementById('report-stepper');
    if (stepper) stepper.style.display = on ? '' : 'none';
    if (!on) _restoreSidebarBadges();
  }

  /* ── Multi-select student picker ─────────────────────────────── */
  pageState.selectedStudentIds = null; // null = all students

  function populateStudentSelect() {
    const students = sortStudents(getStudents(pageState.activeCourse), 'lastName');
    const dd = /** @type {HTMLElement} */ (document.getElementById('picker-dropdown'));
    let html = '';
    students.forEach((/** @type {FvStudent} */ s) => {
      const checked = pageState.selectedStudentIds === null || pageState.selectedStudentIds.includes(s.id);
      html += `<div class="student-picker-item${checked ? ' checked' : ''}" data-sid="${s.id}" data-action="toggleStudentSelection">
      <div class="student-picker-check">${checked ? '✓' : ''}</div>
      <span>${esc(fullName(s))}</span>
    </div>`;
    });
    html += `<div class="student-picker-actions">
    <button class="student-picker-action" data-action="selectAllStudents">Select All</button>
    <button class="student-picker-action" data-action="selectNoneStudents">Deselect All</button>
  </div>`;
    dd.innerHTML = html;
    updatePickerLabel();
  }

  /**
   * @param {Event} [e]
   */
  function toggleStudentPicker(e) {
    if (e) e.stopPropagation();
    const dd = /** @type {HTMLElement} */ (document.getElementById('picker-dropdown'));
    dd.classList.toggle('open');
  }

  function toggleStudentSelection(/** @type {string} */ sid) {
    const students = getStudents(pageState.activeCourse);
    const allIds = students.map((/** @type {FvStudent} */ s) => s.id);

    if (pageState.selectedStudentIds === null) {
      // Was "all" — deselect this one student
      pageState.selectedStudentIds = allIds.filter((/** @type {string} */ id) => id !== sid);
    } else if (pageState.selectedStudentIds.includes(sid)) {
      // Deselect this student
      pageState.selectedStudentIds = pageState.selectedStudentIds.filter(id => id !== sid);
    } else {
      // Select this student
      pageState.selectedStudentIds.push(sid);
    }

    // If all are now selected, go back to null (= all)
    if (pageState.selectedStudentIds && pageState.selectedStudentIds.length >= allIds.length) {
      pageState.selectedStudentIds = null;
    }

    // Update checkmarks without closing dropdown
    const dd = /** @type {HTMLElement} */ (document.getElementById('picker-dropdown'));
    /** @type {NodeListOf<HTMLElement>} */ (dd.querySelectorAll('.student-picker-item')).forEach(item => {
      const itemSid = /** @type {string} */ (item.dataset.sid);
      const isChecked = pageState.selectedStudentIds === null || pageState.selectedStudentIds.includes(itemSid);
      item.classList.toggle('checked', isChecked);
      /** @type {HTMLElement} */ (item.querySelector('.student-picker-check')).textContent = isChecked ? '✓' : '';
    });

    updatePickerLabel();
    renderReports();
  }

  function selectAllStudents() {
    pageState.selectedStudentIds = null;
    const dd = /** @type {HTMLElement} */ (document.getElementById('picker-dropdown'));
    /** @type {NodeListOf<HTMLElement>} */ (dd.querySelectorAll('.student-picker-item')).forEach(item => {
      item.classList.add('checked');
      /** @type {HTMLElement} */ (item.querySelector('.student-picker-check')).textContent = '✓';
    });
    updatePickerLabel();
    renderReports();
  }

  function selectNoneStudents() {
    pageState.selectedStudentIds = [];
    const dd = /** @type {HTMLElement} */ (document.getElementById('picker-dropdown'));
    /** @type {NodeListOf<HTMLElement>} */ (dd.querySelectorAll('.student-picker-item')).forEach(item => {
      item.classList.remove('checked');
      /** @type {HTMLElement} */ (item.querySelector('.student-picker-check')).textContent = '';
    });
    updatePickerLabel();
    renderReports();
  }

  function updatePickerLabel() {
    const students = getStudents(pageState.activeCourse);
    const total = students.length;
    const label = /** @type {HTMLElement} */ (document.getElementById('picker-label'));
    if (pageState.selectedStudentIds === null) {
      label.textContent = `All Students (${total})`;
    } else if (pageState.selectedStudentIds.length === 0) {
      label.textContent = 'No Students Selected';
    } else if (pageState.selectedStudentIds.length === 1) {
      const st = students.find(
        (/** @type {FvStudent} */ s) => s.id === /** @type {string[]} */ (pageState.selectedStudentIds)[0],
      );
      label.textContent = st ? fullName(st) : '1 Student';
    } else {
      label.textContent = `${pageState.selectedStudentIds.length} of ${total} Students`;
    }
  }

  function _syncLongFormAuthContext() {
    var longForm = _tab().longForm;
    if (longForm) {
      if (typeof setLongFormAuthContext === 'function') {
        setLongFormAuthContext(longForm());
      }
      return;
    }
    if (typeof clearLongFormAuthContext === 'function') {
      clearLongFormAuthContext('term-rating');
    }
  }

  /* ── Main render ─────────────────────────────────────────────── */
  /* A report for Report N shows the grades as of reporting term N's end,
     the year to date (docs/DECISIONS.md, "Reporting periods" 2), when the
     class has that term; otherwise all time. The other pages always show
     the year so far. When the report changes, the roster is drawn again so
     its grades and its "Grades to" note follow the report. */
  function _applyReportTerm() {
    if (typeof setActiveTerm !== 'function') return;
    const cid = pageState.activeCourse;
    const before = typeof getActiveTerm === 'function' ? getActiveTerm(cid) : null;
    // prettier-ignore
    const period = (/** @type {HTMLSelectElement | null} */ (document.getElementById('report-period'))?.value || '').match(/Report\s+(\d+)/i);
    const n = period ? Number(period[1]) : null;
    const has =
      n != null &&
      typeof getReportingTerms === 'function' &&
      getReportingTerms(cid).some(function (/** @type {ReportsTermRow} */ t) {
        return t.ordinal === n;
      });
    const after = setActiveTerm(cid, has ? n : null);
    const mount = /** @type {HTMLElement | null} */ (document.getElementById('sidebar-mount'));
    if ((before ? before.ordinal : null) !== (after ? after.ordinal : null) && mount && mount.innerHTML) {
      _restoreSidebarBadges();
      SidebarKeep.draw(renderSidebar(cid, null));
    }
  }

  /* The report picker lists the class's reporting terms. A class on a
     school's preset terms sees that school's report names ("Nov report
     card"); other classes see their own term names; a class with no terms
     keeps Report 1–6. Values stay "Report N" so saved questionnaire data
     (term-N) lines up. Keeps the current choice when it still exists,
     otherwise picks the term that contains today. */
  /**
   * @param {boolean} [keepChoice]
   */
  function populateReportPeriods(keepChoice) {
    const sel = /** @type {HTMLSelectElement | null} */ (document.getElementById('report-period'));
    if (!sel) return;
    const prev = keepChoice ? sel.value : '';
    const terms = typeof getReportingTerms === 'function' ? getReportingTerms(pageState.activeCourse) : [];
    const names =
      terms.length && typeof reportingTermReportNames === 'function' ? reportingTermReportNames(terms) : null;
    let opts;
    if (!terms.length) {
      opts = [1, 2, 3, 4, 5, 6].map(function (n) {
        return { n: n, label: 'Report ' + n };
      });
    } else {
      opts = terms.map(function (/** @type {ReportsTermRow} */ t, /** @type {number} */ i) {
        let label = t.label || 'Report ' + t.ordinal;
        if (names) label = names[i] || label + ' (no report published)';
        return { n: t.ordinal, label: label };
      });
    }
    sel.innerHTML = opts
      .map(function (/** @type {{ n: number, label: string }} */ o) {
        return '<option value="Report ' + o.n + '">' + esc(o.label) + '</option>';
      })
      .join('');
    const values = opts.map(function (/** @type {{ n: number, label: string }} */ o) {
      return 'Report ' + o.n;
    });
    if (prev && values.indexOf(prev) >= 0) {
      sel.value = prev;
      return;
    }
    const today = typeof courseToday === 'function' ? courseToday(pageState.activeCourse) : '';
    let pick = terms.find(function (/** @type {ReportsTermRow} */ t) {
      return today && t.starts_on <= today && today <= t.ends_on;
    });
    if (!pick && today)
      pick = terms
        .filter(function (/** @type {ReportsTermRow} */ t) {
          return t.starts_on <= today;
        })
        .pop();
    sel.value = pick ? 'Report ' + pick.ordinal : values[0];
  }

  /* The address follows the class, the tab and the open student, so a
     reload or a shared link reopens the same place (Nov 3 sweep: it kept
     the first student and class). */
  function _syncUrl() {
    if (!window.Router || typeof Router.setUrl !== 'function' || !pageState.activeCourse) return;
    var url =
      '/reports?course=' +
      encodeURIComponent(pageState.activeCourse) +
      '&tab=' +
      encodeURIComponent(pageState.activeTab);
    var t = _tab();
    if (t.address) url += t.address();
    Router.setUrl(url);
  }

  /* keep: a change of view only (One Student, Everyone, the Print dialog):
     the canvas uses the layouts it kept (renderReportPreview). */
  /**
   * @param {boolean} [keep]
   */
  function renderReports(keep) {
    const cid = pageState.activeCourse;
    const output = document.getElementById('report-output');
    _applyReportTerm();
    _syncUrl();

    // reports.css: only the pages view (One Report) clips #report-output.
    if (output) output.classList.remove('has-studio');
    var t = _tab();
    // A tab with no comment box of its own lets go of the last tab's.
    if (!t.longForm) _syncLongFormAuthContext();
    /* Every tab reads returned grades in a class that holds them. Until
       they can be read (ReportScores.ready) the page waits with the
       class's loading line and draws nothing else: Print Reports then has
       nothing to print, and the data layer's redraw once the rows load
       reaches this page through render(). */
    if (!ReportScores.ready(cid)) {
      pageState._waitingForReturns = true;
      pageState._lastSummary = null;
      pageState._lastSummarySet = '';
      // html-safe: ReportScores.WAITING_HTML is fixed markup
      if (output) output.innerHTML = ReportScores.WAITING_HTML;
      return;
    }
    pageState._waitingForReturns = false;
    t.render(cid, /** @type {HTMLElement} */ (output), keep);
  }
  pageState._waitingForReturns = false; // the page drew the waiting line, not the tab

  function _renderQuestionnaireTab(/** @type {string} */ cid, /** @type {HTMLElement} */ output) {
    // The sentence bank loads the first time Reports needs it.
    if (typeof COMMENT_BANK === 'undefined') {
      output.innerHTML =
        '<div class="empty-state"><div class="empty-state-text">Loading the sentence bank…</div></div>';
      CommentBank.loadBank().then(function (/** @type {boolean} */ ok) {
        // The teacher may have left Reports while the bank loaded.
        if (!pageState._mounted || pageState.activeTab !== 'questionnaire') return;
        if (ok) renderReports();
        else
          output.innerHTML =
            '<div class="empty-state"><div class="empty-state-text">The sentence bank didn’t load. Check your connection, then open Reporting again.</div></div>';
      });
      return;
    }
    output.innerHTML = renderTermQuestionnaire(cid);
    _syncLongFormAuthContext();
    RQ.afterRender();
    var st = RQ.getTqStudents()[RQ.tqStudentIndex];
    if (st) _tqRemember(cid, st.id);
  }

  /* The questionnaire's student, remembered per class on this computer, so
     leaving Reports and coming back opens them again. gb- keys go when the
     teacher signs out (supabase.js, _clearDeviceData). */
  /**
   * @param {string} cid
   * @param {string} [sid]
   */
  function _tqRemember(cid, sid) {
    try {
      if (sid) localStorage.setItem('gb-tq-student-' + cid, sid);
      else return localStorage.getItem('gb-tq-student-' + cid);
    } catch (e) {
      /* storage off: start at the top */
    }
  }
  // The student in the address, else the one remembered, else the first.
  /**
   * @param {string} cid
   * @param {string} [sid]
   */
  function _tqOpen(cid, sid) {
    var want = sid || _tqRemember(cid);
    var idx = getTqStudents().findIndex(function (/** @type {{ id: string }} */ s) {
      return s.id === want;
    });
    RQ.tqStudentIndex = Math.max(0, idx);
  }

  /* Feedback Pages print Tag Rubrics in the curriculum bank's wording (858 KB),
     which loads the first time a report that prints them (Rubrics on) needs
     it, once: drawn now and again once it is here. */
  pageState._bankAsked = false;
  function _bankLevels(/** @type {string} */ cid) {
    if (pageState._bankAsked || !_oneModel().feedback.rubrics || !RubricPrint.classUsesBankLevels(cid)) return;
    pageState._bankAsked = true;
    RubricPrint.loadBankLevels().then(function (/** @type {boolean} */ ok) {
      pageState._bankAsked = false;
      if (!ok || !pageState._mounted || pageState.activeTab === 'questionnaire' || pageState.activeCourse !== cid)
        return;
      pageState._classFitKey = ''; // the fit counts again in the bank's wording, even one already in
      renderReports();
    });
  }

  /**
   * @param {string} cid
   * @param {HTMLElement} output
   * @param {boolean} [keep]
   */
  function _renderProgressTab(cid, output, keep) {
    // Progress Reports: One Report's panel beside the pages.
    output.innerHTML = _layoutHtml();
    output.classList.add('has-studio');
    // The panel and the page listen on these two, made new each time.
    ReportOnePanel.mount(document.getElementById('studio-palette'), /** @type {any} */ (_oneApi));
    ReportOnePage.mount(document.getElementById('rb-preview'), /** @type {any} */ (_oneApi));
    renderStudioPanels();
    /** @type {any} */ (renderReportPreview)(keep);

    // Highlight selected students in sidebar for progress tab
    if (pageState.selectedStudentIds && pageState.selectedStudentIds.length > 0) {
      document.querySelectorAll('#gb-sidebar .student-row').forEach(row => {
        const href = row.getAttribute('data-href') || '';
        const match = href.match(/id=([^&]+)/);
        row.classList.toggle(
          'selected',
          /** @type {boolean} */ (match && /** @type {string[]} */ (pageState.selectedStudentIds).includes(match[1])),
        );
      });
    } else {
      document.querySelectorAll('#gb-sidebar .student-row').forEach(row => row.classList.remove('selected'));
    }
  }

  /* ══════════════════════════════════════════════════════════════
   PROGRESS REPORTS — One Report's panel and pages
   ══════════════════════════════════════════════════════════════ */
  /* The two panes: One Report's panel (report-one-panel.js) on the left;
     on the right the fit line, Paper, One Student / Everyone and the
     pages, which the layout fills. The two report-one CSS files are scoped
     under .studio-one. */
  // html-safe: fixed markup; _printSettingsHtml, ReportOneHead's and ReportOneZoom's controls are literal buttons
  function _layoutHtml() {
    var all = pageState.studioView === 'all';
    return (
      '<div class="studio studio-one" id="studio">' +
      '<aside class="studio-palette no-print" id="studio-palette" aria-label="Report"></aside>' +
      '<div class="studio-canvas">' +
      '<div class="studio-head no-print">' +
      ReportOneHead.navHtml() +
      '<span class="studio-fit" id="studio-fit"></span>' +
      '<div class="studio-tools">' +
      ReportOneZoom.controlHtml(pageState.studioView) +
      _printSettingsHtml() +
      '<span class="seg seg-sm studio-view" role="radiogroup" aria-label="View">' +
      '<button type="button" class="seg-btn' +
      (all ? '' : ' active') +
      '" data-action="studioView" data-view="one" role="radio" aria-checked="' +
      !all +
      '">One Student</button>' +
      '<button type="button" class="seg-btn' +
      (all ? ' active' : '') +
      '" data-action="studioView" data-view="all" role="radio" aria-checked="' +
      all +
      '">Everyone</button>' +
      '</span>' +
      ReportOneHead.panelsHtml() +
      '</div></div>' +
      '<div class="rb-preview studio-pages' +
      (all ? ' studio-all' : '') +
      '" id="rb-preview"></div>' +
      '<div class="studio-live" id="studio-live" aria-live="polite"></div>' +
      '</div>' +
      '</div>'
    );
  }

  /* Everyone leads with the students who need more than one sheet, most
     first, then the rest in roster order. summary: the class fit (or
     null, which keeps the order given). */
  /**
   * @template {{ id: string | undefined }} T
   * @param {T[]} students
   * @param {ReportsFitSummary | null | undefined} summary
   */
  function _orderBySheets(students, summary) {
    if (!summary || !summary.perStudent) return students.slice();
    var sheetsOf = function (/** @type {T} */ st) {
      var p = summary.perStudent[/** @type {string} */ (st.id)];
      return p && p.sheets ? p.sheets : 1;
    };
    return students
      .map(function (st, i) {
        return { st: st, i: i, n: sheetsOf(st) };
      })
      .sort(function (/** @type {{ n: number, i: number }} */ a, /** @type {{ n: number, i: number }} */ b) {
        return b.n - a.n || a.i - b.i;
      })
      .map(function (x) {
        return x.st;
      });
  }

  /* The student whose report is longest (most measured px), for the
     default preview; null until the summary is in. */
  function _longestStudent(/** @type {ReportsFitSummary | null | undefined} */ summary) {
    if (!summary || !summary.perStudent) return null;
    /** @type {{ id: string, used: any } | null} */
    var best = null;
    Object.keys(summary.perStudent).forEach(function (sid) {
      var p = summary.perStudent[sid];
      if (!best || p.used > best.used) best = { id: sid, used: p.used };
    });
    return best ? /** @type {{ id: string }} */ (best).id : null;
  }

  /* The students the canvas shows: everyone selected in Everyone view, one
     of them in One Student view: the one the teacher picked, else the one
     whose report is longest when the class fit first comes in (the teacher
     works against the fullest report), else the first. The canvas moves
     to the longest once; a later edit never moves it under the teacher. */
  function _previewStudents() {
    var all = sortStudents(getStudents(pageState.activeCourse), 'lastName');
    var chosen =
      pageState.selectedStudentIds === null
        ? all
        : all.filter(function (/** @type {FvStudent} */ st) {
            return /** @type {string[]} */ (pageState.selectedStudentIds).includes(st.id);
          });
    // Everyone leads with the students on more than one sheet.
    if (pageState.studioView === 'all')
      return _orderBySheets(chosen, pageState._classFitKey === _classFitKeyNow() ? pageState._classFit : null);
    if (pageState.previewAuto) {
      var longest = _longestStudent(pageState._classFitKey === _classFitKeyNow() ? pageState._classFit : null);
      if (
        longest &&
        chosen.some(function (/** @type {FvStudent} */ st) {
          return st.id === longest;
        })
      ) {
        pageState.previewSid = longest;
        pageState.previewAuto = false;
      }
    }
    var one = chosen.find(function (/** @type {FvStudent} */ st) {
      return st.id === pageState.previewSid;
    });
    if (!one) one = chosen[0];
    pageState.previewSid = one ? one.id : null;
    return one ? [one] : [];
  }

  /* keep: the draw follows a change of the report only (a tick, a comment
     saved through redraw), so kept layouts are used; any other may follow new data. */
  /**
   * @param {boolean} [keep]
   */
  function renderReportPreviewBare(keep) {
    if (pageState._issueState) keep = false; // the Print dialog's pages are what prints: laid out from the data now
    if (!keep && _kept.changed()) pageState._classFitKey = '';
    if (pageState.viewingIssue) {
      _showIssue(pageState.viewingIssue.id);
      return;
    }
    // A render with nothing to print ("No report data yet", no students) leaves no summary behind:
    // Print Reports must not open on the last render's students.
    pageState._lastSummary = null;
    pageState._lastSummarySet = '';
    _bankLevels(pageState.activeCourse);
    var preview = document.getElementById('rb-preview');
    // The class fit's own layouts: since #2163 the canvas measures off the canvas too, on the page, as the
    // fit does, so a student laid out for the fit line is not laid out again for Everyone, nor the reverse.
    var lay = _kept.layout('fit', ReportOne.layoutWith(_oneModel()), '');
    Preview.renderReportPreview({
      cid: pageState.activeCourse,
      students: _previewStudents(),
      paper: pageState.reportPaper,
      layout: lay,
      onSheets: _rememberSummary,
    });
    _syncPrintButton();
    if (preview) {
      preview.classList.toggle('report-fitmap', pageState.studioView === 'all');
      preview.classList.toggle('studio-all', pageState.studioView === 'all');
      ReportOneHead.sync(pageState.studioView, _oneApi);
      ReportOneZoom.apply(preview, pageState.studioView);
      // The page's own controls (Hide, a row left off, a heading renamed,
      // the comment): never on a printed copy.
      if (!pageState.viewingIssue) ReportOnePage.decorate(preview, /** @type {any} */ (_oneApi()));
    }
  }

  /* ── The rail: sheets per student ──────────────────────────────
     On Progress Reports, each sidebar row shows how many sheets the
     student needs ("1 sheet", "2 sheets") or "No comment", with the reason
     as its title. The grade badges come back on any other tab. */
  pageState._sidebarAnnotated = false;
  function _annotateSidebar(/** @type {ReportsFitSummary | null | undefined} */ summary) {
    if (!summary || !summary.perStudent) return;
    /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('#gb-sidebar .student-row[data-sid]')).forEach(
      function (row) {
        var cell = /** @type {HTMLElement} */ (row.querySelector('.student-row-grades')); // null when the row has no grades cell: info is then falsy and the row is skipped
        var info = cell && summary.perStudent[/** @type {string} */ (row.getAttribute('data-sid'))];
        if (!info) return;
        if (cell.dataset.gradesHtml === undefined) cell.dataset.gradesHtml = cell.innerHTML;
        if (info.sheets <= 1 && !info.noComment) {
          // html-safe: the cell's own earlier innerHTML, saved in its dataset just above
          cell.innerHTML = cell.dataset.gradesHtml;
          return;
        }
        var cls = info.sheets > 1 ? 'over' : 'none';
        cell.innerHTML =
          '<span class="student-row-sheets ' +
          cls +
          '"' +
          (info.reason ? ' title="' + esc(info.reason) + '"' : '') +
          '>' +
          esc(info.badge) +
          '</span>';
      },
    );
    pageState._sidebarAnnotated = true;
  }
  function _restoreSidebarBadges() {
    if (!pageState._sidebarAnnotated) return;
    /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('#gb-sidebar .student-row-grades')).forEach(
      function (cell) {
        if (cell.dataset.gradesHtml !== undefined) {
          // html-safe: the cell's own earlier innerHTML, saved by _annotateSidebar
          cell.innerHTML = cell.dataset.gradesHtml;
          delete cell.dataset.gradesHtml;
        }
      },
    );
    pageState._sidebarAnnotated = false;
  }

  /* ── Issued copies ───────────────────────────────────────────────
     Issue saves a fixed copy of every report (report-issues.js), then
     prints. The toolbar's copy picker shows the term's issues; choosing
     one shows and prints that copy instead of the live reports. */
  pageState._lastSummary = null;
  pageState._lastSummarySet = ''; // the set of scores the summary was drawn from
  pageState.viewingIssue = null; // the loaded copy while one is shown

  function _rememberSummary(/** @type {ReportsFitSummary | null | undefined} */ summary) {
    pageState._lastSummary = summary;
    pageState._lastSummarySet = _reportSet();
    _annotateSidebar(summary);
    _populateCopies();
    if (pageState.studioView === 'all') {
      pageState._classFit = summary;
      pageState._classFitKey = _classFitKeyNow();
      _renderFitLine();
      _leadWithLongest(summary);
    } else {
      _scheduleClassFit();
    }
  }

  /* Everyone, once its own render has measured the class: the students
     on more than one sheet move to the front, in place, without a redraw. */
  function _leadWithLongest(/** @type {ReportsFitSummary | null | undefined} */ summary) {
    var preview = document.getElementById('rb-preview');
    if (!preview || !summary || !summary.perStudent) return;
    var nodes = Array.prototype.slice.call(preview.querySelectorAll(':scope > .sheet-student'));
    var wanted = _orderBySheets(
      nodes.map(function (el) {
        return { id: el.dataset.sid };
      }),
      summary,
    ).map(function (/** @type {{ id: string | undefined }} */ x) {
      return x.id;
    });
    var current = nodes.map(function (el) {
      return el.dataset.sid;
    });
    if (wanted.join() === current.join()) return;
    wanted.forEach(function (/** @type {string | undefined} */ sid) {
      var el = nodes.find(function (n) {
        return n.dataset.sid === sid;
      });
      if (el) /** @type {HTMLElement} */ (preview).appendChild(el);
    });
  }

  function _populateCopies() {
    var sel = /** @type {HTMLSelectElement | null} */ (document.getElementById('report-copy'));
    if (!sel) return;
    var sheets = pageState.activeTab === 'progress';
    var ctx = ReportBlocks.reportContext();
    var issues =
      sheets && typeof ReportIssues !== 'undefined' ? ReportIssues.list(pageState.activeCourse, ctx.termId) : [];
    if (!issues.length) {
      sel.style.display = 'none';
      sel.innerHTML = '';
      return;
    }
    var current = pageState.viewingIssue ? pageState.viewingIssue.id : '';
    sel.innerHTML =
      '<option value="">Live</option>' +
      issues
        .map(function (/** @type {import('../types/strict/L2-23').RiEntry} */ e) {
          return '<option value="' + esc(e.id) + '">' + esc(ReportIssues.label(e)) + '</option>';
        })
        .join('');
    sel.value = current;
    sel.style.display = '';
  }

  function _showIssue(/** @type {string} */ id) {
    var preview = document.getElementById('rb-preview');
    if (!id || !preview) {
      pageState.viewingIssue = null;
      renderReports();
      return;
    }
    ReportIssues.load(id, pageState.activeCourse).then(
      function (/** @type {ReportsIssueRec | null | undefined} */ rec) {
        if (!pageState._mounted) return;
        if (!rec) {
          pageState.viewingIssue = null;
          renderReports();
          return;
        }
        pageState.viewingIssue = rec;
        _paintIssue(rec, /** @type {HTMLElement} */ (preview));
      },
    );
  }

  /* A loaded copy on the canvas: every student in it in Everyone view, one
     in One Student view. */
  function _paintIssue(/** @type {ReportsIssueRec} */ rec, /** @type {HTMLElement} */ preview) {
    var shown = rec.students;
    if (pageState.studioView !== 'all') {
      var one = rec.students.find(function (/** @type {{ sid: string }} */ st) {
        return st.sid === pageState.previewSid;
      });
      shown = one ? [one] : rec.students.slice(0, 1);
    }
    // html-safe: an issued copy's HTML, saved at Issue from the sheet engine's own render (ReportSheets/GradeReport layoutStudent over ReportBlocks)
    preview.innerHTML = shown
      .map(function (/** @type {{ html?: string }} */ st) {
        return st.html;
      })
      .join('');
    ReportSheets.ruleOldCopy(preview);
    preview.classList.add('report-sheets-on');
    preview.classList.toggle('report-fitmap', pageState.studioView === 'all');
    preview.classList.toggle('studio-all', pageState.studioView === 'all');
    ReportSheets.setPageStyle(rec.paper || 'letter');
    ReportOneHead.sync(pageState.studioView, _oneApi);
    ReportOneZoom.apply(preview, pageState.studioView);
    _syncPrintButton();
    _renderFitLine(); // the copy's paper, said where Print This Copy is pressed
  }

  /* The saved PDF's name: "Progress Reports – Science 8 Block B – Term 1",
     or one student's "Progress Report – Cece Ahn – Science 8 Block B –
     Term 1". `names` are the students printed. */
  function reportPrintTitle(/** @type {string} */ cid, /** @type {string[]} */ names, /** @type {string} */ termLabel) {
    var one = names.length === 1;
    return [one ? 'Progress Report' : 'Progress Reports', one ? names[0] : '', printClassName(COURSES[cid]), termLabel];
  }

  // The live reports' file name: the selected students, the term picked.
  function _liveReportTitle() {
    var all = getStudents(pageState.activeCourse);
    var chosen =
      pageState.selectedStudentIds === null
        ? all
        : all.filter(function (/** @type {FvStudent} */ st) {
            return /** @type {string[]} */ (pageState.selectedStudentIds).includes(st.id);
          });
    return reportPrintTitle(pageState.activeCourse, chosen.map(fullName), ReportBlocks.reportContext().termLabel);
  }

  /* After a print on Legal: did the pages come out small? Use Letter
     Instead switches the class to Letter and opens the Print box again
     (teacher/print-legal.js). */
  function _afterPrintPaper(/** @type {string} */ paper) {
    if (typeof PrintLegal === 'undefined') return;
    PrintLegal.after({
      paper: paper,
      useLetter: function () {
        if (!pageState._mounted) return;
        if (pageState.viewingIssue) {
          // A copy keeps the paper it was laid out for: back to the live reports.
          pageState.viewingIssue = null;
          var sel = /** @type {HTMLSelectElement | null} */ (document.getElementById('report-copy'));
          if (sel) sel.value = '';
        }
        setPaper('letter');
        renderReports();
        openIssueDialog();
      },
    });
  }

  /* Print This Copy prints the whole copy, every student in it, whatever
     the canvas shows: like _printNow, the canvas shows Everyone for the
     print and goes back afterwards. */
  function _printIssue() {
    var rec = pageState.viewingIssue;
    var preview = document.getElementById('rb-preview');
    if (!rec || !preview) return;
    var wasOne = pageState.studioView === 'one';
    if (wasOne) {
      pageState.studioView = 'all';
      _paintIssue(rec, preview);
    }
    var restoreTitle = setPrintTitle(
      reportPrintTitle(
        rec.cid || pageState.activeCourse,
        (rec.students || []).map(function (/** @type {{ sid: string, name?: string }} */ st) {
          // A copy read back from the server keeps no names: the roster's.
          var r = st.name
            ? null
            : getStudents(rec.cid || pageState.activeCourse).find(function (/** @type {FvStudent} */ x) {
                return x.id === st.sid;
              });
          return st.name || (r ? fullName(r) : '');
        }),
        rec.termLabel,
      ),
    );
    var asked = false;
    var restore = function () {
      window.removeEventListener('afterprint', restore);
      restoreTitle();
      if (!asked) {
        asked = true;
        _afterPrintPaper(rec.paper);
      }
      if (!wasOne) return;
      wasOne = false;
      pageState.studioView = 'one';
      if (pageState.viewingIssue === rec) _paintIssue(rec, /** @type {HTMLElement} */ (preview));
    };
    window.addEventListener('afterprint', restore);
    window.print();
    setTimeout(restore, 0);
  }

  function _syncPrintButton() {
    var btn = document.getElementById('tb-print-btn');
    if (!btn) return;
    btn.textContent = pageState.viewingIssue ? 'Print This Copy' : 'Print Reports';
  }

  /* This Student printed: the Students picker goes back to what it held. */
  pageState._selectionAfterPrint = null;
  function _putBackSelection() {
    if (!pageState._selectionAfterPrint) return false;
    pageState.selectedStudentIds = pageState._selectionAfterPrint.ids;
    pageState._selectionAfterPrint = null;
    populateStudentSelect();
    return true;
  }

  /* Printing takes every selected student, whatever the canvas shows: the
     canvas switches to Everyone for the print and back afterwards. */
  function _printNow() {
    ensureClassFresh(pageState.activeCourse).then(function (/** @type {boolean} */ fresh) {
      if (!pageState._mounted) return;
      if (!(fresh || window.confirm("Couldn't confirm this class is up to date. Print the saved copy anyway?"))) {
        if (_putBackSelection()) renderReports();
        return;
      }
      var wasOne = pageState.studioView === 'one' || pageState._restoreOneAfterPrint;
      pageState._restoreOneAfterPrint = false;
      if (pageState.studioView === 'one') {
        pageState.studioView = 'all';
        renderReports();
      }
      var restoreTitle = setPrintTitle(_liveReportTitle());
      var paper = pageState.reportPaper;
      var asked = false;
      var restore = function () {
        window.removeEventListener('afterprint', restore);
        restoreTitle();
        if (!asked) {
          asked = true;
          _afterPrintPaper(paper);
        }
        var putBack = _putBackSelection();
        if (wasOne) {
          pageState.studioView = 'one';
          renderReports();
        } else if (putBack) renderReports();
      };
      window.addEventListener('afterprint', restore);
      window.print();
      // print() blocks until the dialog closes; a browser that never fires
      // afterprint (headless WebKit) still gets One Student back.
      setTimeout(restore, 0);
    });
  }

  /* ── The Issue dialog ──────────────────────────────────────────── */
  var ISSUE_OVERLAY_ID = 'issue-overlay';
  pageState._issueState = null;

  function _issueCounts() {
    // A summary drawn from another set of scores is not what would print now.
    var s = (pageState._lastSummarySet === _reportSet() && pageState._lastSummary) || {
      perStudent: {},
      continued: [],
      noComment: [],
      noAttendance: [],
    };
    var ids = Object.keys(s.perStudent || {});
    var hashes = /** @type {Record<string, string>} */ ({});
    ids.forEach(function (sid) {
      hashes[sid] = ReportIssues.hash(s.perStudent[sid].html);
    });
    var ctx = ReportBlocks.reportContext();
    var last = ReportIssues.latest(pageState.activeCourse, ctx.termId);
    // Each student against their own last printed copy, not only the newest.
    var changed = last
      ? ReportIssues.changedSince({ hashes: ReportIssues.printedHashes(pageState.activeCourse, ctx.termId) }, hashes)
      : ids;
    return {
      ids: ids,
      paper: pageState.reportPaper,
      hashes: hashes,
      last: last,
      changed: changed,
      ctx: ctx,
      summary: s,
    };
  }

  // One Print Box (report-print-box.js). While it re-counts for a new paper (_issuePaper), that paper shows.
  function _printDialogHtml(/** @type {ReturnType<typeof _issueCounts>} */ c) {
    var course = COURSES[pageState.activeCourse] || {};
    var wait = pageState._issueState && pageState._issueState.counting;
    var paper = wait || pageState.reportPaper;
    var sub = [c.ctx.termLabel, course.name, typeof courseBlockLabel === 'function' ? courseBlockLabel(course) : ''];
    return ReportPrintBox.cardHtml(pageState._issueState, c, {
      sub: sub.filter(Boolean).join(' · '),
      setup: _oneSetupName(),
      paper: paper,
      nameStyle: (_oneModel().options.header || {}).name,
      warn: _issueWarnHtml(c),
      // The print box may open on Letter whatever the page asks (teacher/print-legal.js).
      legalStep: paper === 'legal' && typeof PrintLegal !== 'undefined' ? PrintLegal.stepHtml() : '',
    });
  }

  /* Before You Print: who has no Teacher Comment or attendance, and a
     block taller than a page. Attendance is optional: a student without
     totals prints without the block, and the box says so once. */
  // html-safe: student names esc()'d; the rest is fixed markup
  function _issueWarnHtml(/** @type {ReturnType<typeof _issueCounts>} */ c) {
    var warn = [];
    var no = c.summary.noComment;
    if (no.length) {
      warn.push(
        esc(no.join(', ')) +
          (no.length === 1 ? ' has' : ' have') +
          ' no Teacher Comment. The box prints with lines. <button type="button" data-issue="write">Write Them Now</button>',
      );
    }
    var noAtt = c.summary.noAttendance || [];
    if (noAtt.length) {
      warn.push(
        (noAtt.length === c.ids.length
          ? 'No attendance is entered for this report.'
          : esc(noAtt.join(', ')) + (noAtt.length === 1 ? ' has' : ' have') + ' no attendance entered.') +
          ' Their reports print without it. <button type="button" data-issue="attendance">Enter It Now</button>',
      );
    }
    if (c.summary.over && c.summary.over.length)
      warn.push(esc(c.summary.over.join(', ')) + ': a block is taller than a page.');
    if (!warn.length) return '';
    return '<div class="issue-warn"><b>Before You Print</b><div>' + warn.join('</div><div>') + '</div></div>';
  }

  /* The dialog and the copy take every selected student, so the canvas
     shows Everyone while it is open; Cancel puts One Student back. */
  pageState._restoreOneAfterPrint = false;
  function openIssueDialog() {
    closeIssueDialog();
    if (typeof PrintLegal !== 'undefined') PrintLegal.close();
    // The student on the canvas before it switches to Everyone: This Student (report-print-box.js).
    var shown = pageState.studioView === 'one' ? _previewStudent() : null;
    // Laid out from the data now, as on every print path: what prints and is saved.
    if (pageState.studioView === 'one') {
      pageState.studioView = 'all';
      pageState._restoreOneAfterPrint = true;
      renderReports();
    } else renderReportPreview();
    if (!pageState._lastSummary || !Object.keys(pageState._lastSummary.perStudent || {}).length) return;
    var c = _issueCounts();
    // The Name choice redraws the reports while the dialog is open; Cancel
    // and Escape put back what the class had (step 4 group 2 #6).
    pageState._issueState = {
      counts: c,
      oneSid: shown ? shown.id : null,
      who: shown ? 'one' : 'all',
      trigger: document.activeElement,
      nameChanged: false,
      oneBefore: pageState.reportConfig.one ? JSON.parse(JSON.stringify(pageState.reportConfig.one)) : null,
    };
    var overlay = document.createElement('div');
    overlay.id = ISSUE_OVERLAY_ID;
    overlay.className = 'confirm-overlay issue-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'issue-title');
    // html-safe: built by ReportPrintBox.cardHtml, which escapes its words; warn and legalStep are escaped markup
    overlay.innerHTML = _printDialogHtml(c);
    pageState._issueState.unbind = /** @type {any} */ (PrintBox).bind(overlay, _issueHandlers(overlay));
    document.body.appendChild(overlay);
    ReportPrintBox.refresh(overlay, pageState._issueState, pageState.reportPaper === 'legal');
    var first = /** @type {HTMLElement | null} */ (overlay.querySelector('#pb-who'));
    if (first && first.focus) first.focus();
  }

  /* Write Them Now and Enter It Now in Before You Print: the Term
     Questionnaire on the first student it names. */
  function _issueWriteNow(/** @type {FvDomEvent} */ e) {
    var a = /** @type {HTMLElement | null} */ (e.target.closest ? e.target.closest('[data-issue]') : null);
    if (!a) return false;
    var key = a.dataset.issue === 'write' ? 'noComment' : 'noAttendance';
    var c = pageState._issueState.counts;
    var first = Object.keys(c.summary.perStudent).find(function (sid) {
      return c.summary.perStudent[sid][key];
    });
    closeIssueDialog();
    if (first) {
      tqSelectStudent(first);
      switchTab('questionnaire');
    }
    return true;
  }

  /* What each choice in the box does (One Print Box, print-box-bind.js). */
  function _issueHandlers(/** @type {HTMLElement} */ overlay) {
    var redraw = function (/** @type {string} */ focusId) {
      if (!pageState._issueState) return;
      // html-safe: _printDialogHtml is escaped; the card's contents only, so it does not pop in again
      var fresh = document.createElement('div');
      fresh.innerHTML = _printDialogHtml(pageState._issueState.counts);
      /** @type {Element} */ (overlay.firstElementChild).replaceChildren.apply(
        overlay.firstElementChild,
        /** @type {Node[]} */ (/** @type {unknown} */ (/** @type {Element} */ (fresh.firstElementChild).childNodes)),
      );
      ReportPrintBox.refresh(
        overlay,
        pageState._issueState,
        (pageState._issueState.counting || pageState.reportPaper) === 'legal',
      );
      var el = /** @type {HTMLElement | null} */ (focusId && overlay.querySelector(focusId));
      if (el && el.focus) el.focus();
    };
    return {
      menu: function () {
        var c = pageState._issueState.counts;
        return {
          items: ReportPrintBox.items(pageState._issueState, c),
          value: ReportPrintBox.who(pageState._issueState, c),
        };
      },
      pick: function (/** @type {string} */ key, /** @type {string} */ value) {
        pageState._issueState.who = value;
        pageState._issueState.at = 0;
        redraw('#pb-who');
      },
      // Name changes the Letterhead option and redraws the reports: what prints is what is on screen.
      seg: function (/** @type {string} */ key, /** @type {string} */ value) {
        if (key === 'paper') return _issuePaper(overlay, value, redraw);
        _setOne(ReportOne.setOption(_oneModel(), 'header', 'name', value === 'first' ? 'first' : 'preferred'));
        pageState._issueState.nameChanged = true;
        pageState._issueState.counts = _issueCounts();
        redraw('#pb-name [aria-checked="true"]');
      },
      toggle: function () {},
      page: function (/** @type {number} */ dir) {
        pageState._issueState.at += dir;
        ReportPrintBox.refresh(overlay, pageState._issueState, pageState.reportPaper === 'legal');
        var back = /** @type {HTMLButtonElement | null} */ (
          overlay.querySelector('[data-pb="' + (dir < 0 ? 'prev' : 'next') + '"]')
        );
        if (back && !back.disabled) back.focus();
      },
      click: _issueWriteNow,
      cancel: function () {
        closeIssueDialog();
      },
      print: function () {
        _issueFromDialog(overlay);
      },
    };
  }

  /* Paper in the box: the toolbar's setPaper. Counting Sheets… with Print off until the pages
     are laid out for the new paper (a few hundred ms for a class), then the new counts. */
  function _issuePaper(
    /** @type {HTMLElement} */ overlay,
    /** @type {string} */ paper,
    /** @type {(focus: string) => void} */ redraw,
  ) {
    var state = pageState._issueState;
    if (!state || state.counting || paper === pageState.reportPaper) return;
    var focus = '#pb-paper [data-value="' + paper + '"]';
    state.counting = paper;
    redraw(focus);
    requestAnimationFrame(function () {
      setTimeout(function () {
        if (!pageState._mounted) return;
        setPaper(paper);
        if (pageState._issueState !== state) return;
        state.counts = _issueCounts();
        state.counting = false;
        redraw(focus);
      }, 0);
    });
  }

  /* keepEveryone: the dialog closes to print, so the canvas stays on
     Everyone and the Name chosen in it stays. Any other close is a cancel. */
  /**
   * @param {boolean} [keepEveryone]
   */
  function closeIssueDialog(keepEveryone) {
    DraftsBeforePrint.close();
    var overlay = document.getElementById(ISSUE_OVERLAY_ID);
    if (overlay && overlay.remove) overlay.remove();
    if (pageState._issueState && pageState._issueState.nameChanged && !keepEveryone) {
      pageState._issueState.nameChanged = false;
      if (pageState._issueState.oneBefore) pageState.reportConfig.one = pageState._issueState.oneBefore;
      else delete pageState.reportConfig.one;
      _saveReportConfig();
      pageState._classFitKey = '';
      _redrawStudio();
    }
    if (pageState._restoreOneAfterPrint && !keepEveryone) {
      pageState._restoreOneAfterPrint = false;
      pageState.studioView = 'one';
      renderReports(true);
    }
    if (pageState._issueState) {
      if (pageState._issueState.unbind) pageState._issueState.unbind();
      var trigger = pageState._issueState.trigger;
      pageState._issueState = null;
      try {
        if (trigger && typeof trigger.focus === 'function') trigger.focus();
      } catch (e) {
        /* the button may be gone */
      }
    }
  }

  /* The drafts a print of these students would leave out, on the work the
     report counts (the year to date as of the report's term), or null
     when the class does not hold grades or none is a draft
     (teacher/drafts-before-print.js). */
  function _draftsInPrintBare(/** @type {string[]} */ ids) {
    var cid = pageState.activeCourse;
    if (!DraftsBeforePrint.holds(cid)) return null;
    var aids = (getAssignedAssessments(cid) || [])
      .filter(function (/** @type {FvAssessment} */ a) {
        return assessmentInYearToDate(cid, a);
      })
      .map(function (/** @type {FvAssessment} */ a) {
        return a.id;
      });
    return DraftsBeforePrint.find(cid, aids, ids);
  }

  /* Print in the dialog. In a class that holds grades, when a student in
     the print has a draft the report would show, it asks first (S2-F1):
     Return Them, Then Print returns exactly those drafts and prints with
     them in; Print Without Them prints the returned grades; Cancel goes
     back to the dialog and does nothing. */
  function _issueFromDialog(/** @type {HTMLElement} */ overlay) {
    var c = pageState._issueState && pageState._issueState.counts;
    // Never counts or pages laid out for the other paper (_issuePaper).
    if (!c || pageState._issueState.counting || c.paper !== pageState.reportPaper) return;
    var who = ReportPrintBox.who(pageState._issueState, c);
    var found = /** @type {any} */ (_draftsInPrint)(ReportPrintBox.ids(pageState._issueState, c, who));
    if (!found) return _issueAndPrint(c, who);
    // The question belongs to this Print dialog, for this class and this report.
    var owner = {
      el: overlay,
      still: function () {
        return (
          pageState._issueState !== null && pageState._issueState.counts === c && pageState.activeCourse === found.cid
        );
      },
    };
    DraftsBeforePrint.ask(
      found,
      'reports',
      function (/** @type {string} */ choice) {
        if (choice === 'cancel') return;
        if (choice === 'return') {
          // Every draft it named is returned, or nothing prints and no copy is saved.
          if (!DraftsBeforePrint.returnAll(found).all) {
            // Some may have returned: what Print Without Them prints is drawn again from them.
            renderReportPreview();
            if (pageState._issueState) {
              var again = _issueCounts();
              if (who === 'changed') again.changed = c.changed;
              pageState._issueState.counts = again;
            }
            DraftsBeforePrint.showFailed(overlay);
            return;
          }
          // Drawn again from the grades now returned, so what prints and the copy kept hold them.
          renderReportPreview();
          var now = _issueCounts();
          if (who === 'changed') now.changed = c.changed;
          c = now;
        }
        _issueAndPrint(c, who);
      },
      owner,
    );
  }

  function _issueAndPrint(/** @type {ReturnType<typeof _issueCounts>} */ c, /** @type {string} */ who) {
    var doPrint = true;
    // Read before the dialog closes: This Student is the dialog's.
    var ids = ReportPrintBox.ids(pageState._issueState, c, who);
    closeIssueDialog(true);
    if (who !== 'all') {
      // Show and print only these; This Student puts the picker back after (_putBackSelection).
      if (who === 'one')
        pageState._selectionAfterPrint = { ids: pageState.selectedStudentIds && pageState.selectedStudentIds.slice() };
      pageState.selectedStudentIds = ids.slice();
      populateStudentSelect();
      renderReportPreview();
    }
    var students = ids.map(function (/** @type {string} */ sid) {
      var p = c.summary.perStudent[sid];
      return { sid: sid, name: p.name, sheets: p.sheets, html: p.html };
    });
    ReportIssues.issue({
      cid: pageState.activeCourse,
      termId: c.ctx.termId,
      termLabel: c.ctx.termLabel,
      paper: pageState.reportPaper,
      form: { one: _oneModel() },
      students: students,
    }).then(function (/** @type {{ entry?: { id: string } } | null | undefined} */ res) {
      if (!pageState._mounted) return;
      _populateCopies();
      if (res && res.entry) {
        var sel = /** @type {HTMLSelectElement | null} */ (document.getElementById('report-copy'));
        if (sel && sel.querySelector('option[value="' + res.entry.id + '"]')) sel.value = '';
      }
      if (doPrint) _printNow();
    });
  }

  /* ── The canvas ──────────────────────────────────────────────── */
  pageState.studioView = 'one'; // 'one' | 'all'
  pageState.previewSid = null; // the student on the canvas in One Student view
  pageState.previewAuto = true; // previewSid was chosen for the teacher (the longest report), not by them

  /* ── One Report (report-one.js) ───────────────────────────────
     One list of parts (Colin, 2026-11-12; docs/plans/one-report-build-plan.md).
     A class's report is reportConfig.one, saved the first time the teacher
     changes something. Until then it is read from what the class saved
     before One Report (its Quick Report choices or its built form), each
     time; those are read, never rewritten. */
  pageState._oneForStudent = false; // Changes Apply To: the student on the canvas, not the class

  pageState._savedCache = { rc: null, read: null };
  function _saved() {
    if (pageState._savedCache.rc !== pageState.reportConfig)
      pageState._savedCache = { rc: pageState.reportConfig, read: ReportOne.readSaved(pageState.reportConfig) };
    return pageState._savedCache.read;
  }
  pageState._oneCache = { rc: null, one: null, model: null };
  function _oneModel() {
    // Worked out again only when the class's settings or its saved model change.
    if (pageState._oneCache.rc !== pageState.reportConfig || pageState._oneCache.one !== pageState.reportConfig.one) {
      var input = Object.assign({}, _saved(), { one: pageState.reportConfig.one });
      pageState._oneCache = {
        rc: pageState.reportConfig,
        one: pageState.reportConfig.one,
        model: ReportOne.modelFor(input),
      };
    }
    return pageState._oneCache.model;
  }
  /* The Setup the class's report matches, by name; Your Setup once the
     teacher has changed its parts. */
  function _oneSetupName() {
    var id = _oneModel().setup;
    var s = ReportOne.SETUPS.filter(function (x) {
      return x.id === id;
    })[0];
    return s ? s.name : 'Your Setup';
  }
  /* Every change saves the model. `label` names the change on the Undo
     toast; without one there is no toast. A named change also goes on the
     Undo list ⌘Z steps back through (report-one-undo.js). */
  /**
   * @param {any} model
   * @param {string} [label]
   */
  function _setOne(model, label) {
    var before = pageState.reportConfig.one ? JSON.parse(JSON.stringify(pageState.reportConfig.one)) : null;
    pageState.reportConfig.one = ReportOne.normalize(model);
    _saveReportConfig();
    pageState._classFitKey = '';
    _redrawStudio();
    if (!label) return;
    var cid = pageState.activeCourse;
    var step = ReportOneUndo.push(cid, before, pageState.reportConfig.one, label);
    if (typeof showUndoToast === 'function')
      showUndoToast(label, function () {
        if (pageState.activeCourse !== cid) return;
        ReportOneUndo.drop(step);
        _putBackOne(before);
      });
  }
  function _putBackOne(/** @type {any} */ before) {
    if (before) pageState.reportConfig.one = before;
    else delete pageState.reportConfig.one;
    _saveReportConfig();
    pageState._classFitKey = '';
    _redrawStudio();
  }
  function _undoOne() {
    var step = ReportOneUndo.take(pageState.activeCourse, pageState.reportConfig.one);
    if (!step) return false;
    dismissUndoToast();
    _putBackOne(step.before);
    _announce('Undid: ' + step.label);
    return true;
  }
  /* What the panel (report-one-panel.js) and the page (report-one-page.js)
     are given to read and change the report with. */
  function _oneApi() {
    return {
      cid: pageState.activeCourse,
      model: _oneModel,
      set: _setOne,
      student: _previewStudent,
      students: function () {
        return sortStudents(getStudents(pageState.activeCourse), 'lastName');
      },
      // The student a change is kept for, or null when it is the class's.
      scope: function () {
        var st = pageState._oneForStudent && pageState.studioView === 'one' ? _previewStudent() : null;
        return st ? st.id : null;
      },
      setScope: function (/** @type {boolean} */ forStudent) {
        pageState._oneForStudent = !!forStudent;
        _redrawStudio();
      },
      goStudent: function (/** @type {string} */ sid) {
        pageState.previewSid = sid;
        pageState.previewAuto = false;
        // On One Student already: the panel and the sheet, not the whole tab.
        if (pageState.studioView === 'one' && document.getElementById('rb-preview')) return _redrawStudio();
        pageState.studioView = 'one';
        renderReports(true);
      },
      view: function () {
        return pageState.studioView;
      },
      ctx: function () {
        return ReportBlocks.reportContext();
      },
      paper: function () {
        return pageState.reportPaper;
      },
      // The whole class laid out (sheets per student), once it is measured.
      fit: function () {
        return pageState._classFitKey === _classFitKeyNow() ? pageState._classFit : null;
      },
      redraw: function (/** @type {string} */ sid) {
        _kept.dirty(sid); // a change of data: one student's (a saved comment), or the class's
        pageState._classFitKey = '';
        _redrawStudio();
      },
      announce: _announce,
    };
  }

  /* Paper, over the canvas beside One Student and Everyone. */
  // html-safe: literal labels, ids and option values only
  function _printSettingsHtml() {
    var options = [
      ['letter', 'Letter'],
      ['legal', 'Legal'],
    ];
    return (
      '<span class="tb-label">Paper</span><div class="seg seg-sm" id="report-paper" role="radiogroup" aria-label="Paper">' +
      options
        .map(function (o) {
          var on = o[0] === pageState.reportPaper;
          return (
            '<button type="button" class="seg-btn' +
            (on ? ' active' : '') +
            '" data-action="setPaper" data-paper="' +
            o[0] +
            '" role="radio" aria-checked="' +
            on +
            '">' +
            o[1] +
            '</button>'
          );
        })
        .join('') +
      '</div><span class="tb-divider" aria-hidden="true">│</span>'
    );
  }

  /* Saves this page's copy of the report settings, with the comment
     settings the Term Questionnaire saved since the page loaded it (its
     support lines and closing sentence), so a change here
     never puts back older ones. */
  function _saveReportConfig() {
    var saved = (typeof getReportConfig === 'function' && getReportConfig(pageState.activeCourse)) || {};
    if (saved.commentSettings) pageState.reportConfig.commentSettings = saved.commentSettings;
    else delete pageState.reportConfig.commentSettings;
    saveReportConfig(pageState.activeCourse, pageState.reportConfig);
  }

  /* The class's report settings as saved, every key kept as it is. */
  function _loadReportConfig(/** @type {string} */ cid) {
    // Changes Apply To a student ends with the class it was set in.
    pageState._oneForStudent = false;
    return Object.assign({}, (typeof getReportConfig === 'function' && getReportConfig(cid)) || {});
  }

  /* A control in the panel that has focus, as a selector that finds the
     same control after the panel is redrawn (the class fit redraws it a
     moment after an option changes). */
  function _focusedPaletteControl(/** @type {HTMLElement | null} */ palette) {
    var el = /** @type {HTMLElement | null} */ (document.activeElement);
    if (!palette || !el || !palette.contains(el) || !el.dataset || !el.dataset.action) return null;
    var sel = '[data-action="' + el.dataset.action + '"]';
    ['key', 'value', 'mode', 'tab', 'block', 'part', 'opt'].forEach(function (k) {
      if (/** @type {HTMLElement} */ (el).dataset[k] != null)
        sel += '[data-' + k + '="' + /** @type {HTMLElement} */ (el).dataset[k] + '"]';
    });
    return sel;
  }

  /* The panel and the canvas again after a change of the report only. */
  function _redrawStudio() {
    renderStudioPanels();
    /** @type {any} */ (renderReportPreview)(true);
  }
  function renderStudioPanelsBare() {
    var palette = document.getElementById('studio-palette');
    var refocus = _focusedPaletteControl(palette);
    if (palette) ReportOnePanel.render(palette, /** @type {any} */ (_oneApi()));
    var again = /** @type {HTMLElement | null} */ (refocus && palette && palette.querySelector(refocus));
    if (again && again.focus) again.focus();
    _renderFitLine();
  }

  function _renderFitLine() {
    var line = document.getElementById('studio-fit');
    if (!line) return;
    // A saved copy's line is what its paper needs.
    if (pageState.viewingIssue) line.textContent = ReportPrintPaper.sentence(pageState.viewingIssue.paper);
    // html-safe: ReportOnePanel.fitHtml escapes the names it prints
    else line.innerHTML = ReportOnePanel.fitHtml(/** @type {any} */ (_oneApi()));
    line.classList.toggle('ok', !line.querySelector('.one-fit-over'));
  }

  /* The whole class laid out, for the fit line, once per class, report, paper,
     model and set of scores, a piece at a time while the page is idle (the line
     keeps the last count until then), each student's layout kept by what it
     reads (ReportSheets.keptLayouts). In Everyone view the canvas is the summary. */
  pageState._classFit = null;
  pageState._classFitKey = '';
  var _kept = ReportSheets.keptLayouts(function () {
    var ctx = ReportBlocks.reportContext();
    return {
      cid: pageState.activeCourse,
      ctx: ctx,
      paper: pageState.reportPaper,
      set: _reportSet(),
      model: _oneModel(),
      day: _day(),
    };
  });
  function _classFitKeyNow() {
    var ctx = ReportBlocks.reportContext();
    var form = 'one:' + JSON.stringify(_oneModel());
    return [pageState.activeCourse, ctx.termId, pageState.reportPaper, form, _reportSet(), _day()].join('|');
  }
  // Missing Work says "As of" today: a page left open overnight lays out again.
  function _day() {
    return typeof courseToday === 'function' ? courseToday(pageState.activeCourse) : new Date().toDateString();
  }
  /* A piece of the class fit, run inside the report's set of scores. */
  function _classSummaryBare(/** @type {() => unknown} */ piece) {
    return piece();
  }
  function _scheduleClassFit() {
    if (pageState.activeTab !== 'progress') return;
    var key = _classFitKeyNow();
    if (key === pageState._classFitKey) {
      _renderFitLine();
      // The rail's sheet badges follow the whole class's fit, as the fit
      // line does (step 4 group 2 #9).
      if (pageState._classFit) _annotateSidebar(pageState._classFit);
      return;
    }
    pageState._classFitKey = key;
    var alive = function () {
      return pageState._mounted && key === pageState._classFitKey && pageState.activeTab === 'progress';
    };
    var students = sortStudents(getStudents(pageState.activeCourse), 'lastName');
    _kept.fit(
      students,
      ReportOne.layoutWith(_oneModel()),
      _classSummary,
      /** @type {any} */ (alive),
      /** @type {any} */ (_fitIn),
    );
  }
  function _fitIn(/** @type {ReportsFitSummary} */ summary) {
    pageState._classFit = summary;
    // The panel and the fit line are redrawn once the fit is in, and
    // every student's badge in the rail is redrawn from it: a render of
    // one student only redraws that student's (step 4 group 2 #9).
    renderStudioPanels();
    if (pageState._classFit) _annotateSidebar(pageState._classFit);
    // The summary names the longest report; the canvas moves to it.
    if (pageState.previewAuto && pageState.studioView === 'one') {
      var longest = _longestStudent(pageState._classFit);
      if (longest) {
        pageState.previewAuto = false;
        if (longest !== pageState.previewSid) {
          pageState.previewSid = longest;
          /** @type {any} */ (renderReportPreview)(true);
        }
      }
    }
  }

  function _announce(/** @type {string} */ text) {
    var live = document.getElementById('studio-live');
    if (live) live.textContent = text;
  }

  function _previewStudent() {
    return _previewStudents()[0] || null;
  }

  /* ── Course switching ────────────────────────────────────────── */
  async function switchCourse(/** @type {string} */ cid) {
    // The Print dialog and any question over it are this class's.
    closeIssueDialog();
    RQ.tqSaveCurrentIfNeeded();
    // A pending Undo belongs to the class being left.
    if (typeof dismissUndoToast === 'function') dismissUndoToast();
    pageState.activeCourse = cid;
    if (!(await switchActiveCourse(cid))) return;
    // The teacher may have left Reports while the class loaded.
    if (!pageState._mounted) return;
    pageState.selectedStudentIds = null; // reset to all
    pageState.viewingIssue = null;
    pageState.reportPaper = _loadPaper(cid);
    _applyPaper();
    pageState.reportConfig = _loadReportConfig(cid);
    _kept.dirty();
    pageState._classFitKey = '';
    pageState.previewSid = null;
    pageState.previewAuto = true;
    _configureQuestionnaire();
    _tqOpen(cid);
    populateStudentSelect();
    populateReportPeriods(false);
    renderReports();
    _syncFromServer(cid);
    SidebarKeep.draw(renderSidebar(cid, null));
  }

  /* ── Questionnaire delegation (now in report-questionnaire.js) ── */
  var RQ = /** @type {any} */ (ReportQuestionnaire); // its handlers are called with the dataset's strings as they are
  function getTqStudents() {
    return RQ.getTqStudents();
  }
  function tqPrevStudent() {
    RQ.tqPrevStudent();
  }
  function tqNextStudent() {
    RQ.tqNextStudent();
  }
  function tqSaveCurrentIfNeeded() {
    RQ.tqSaveCurrentIfNeeded();
  }
  function tqCopyNarrative() {
    RQ.tqCopyNarrative();
  }
  function tqSelectStudent(/** @type {string} */ sid) {
    RQ.tqSelectStudent(sid);
  }
  // html-safe: returns ReportQuestionnaire.renderTermQuestionnaire, which is checked
  function renderTermQuestionnaire(/** @type {string} */ cid) {
    return RQ.renderTermQuestionnaire(cid);
  }

  function _configureQuestionnaire() {
    RQ.configure({
      activeCourse: pageState.activeCourse,
      renderReports: renderReports,
      onLastStudent: function () {
        switchTab('progress');
      },
      // The Edit Student icon opens the Student Dashboard's dialog; a save
      // redraws this page with the new name or pronouns.
      openEditStudent: function (/** @type {string} */ cid, /** @type {string} */ sid) {
        if (typeof PageStudent !== 'undefined' && PageStudent.openEditStudent) {
          PageStudent.openEditStudent(cid, sid, function () {
            SidebarKeep.draw(renderSidebar(pageState.activeCourse, null));
            renderReports();
          });
        }
      },
    });
  }

  /* -- Delegated click handler ---------------------------- */
  function _handleClick(/** @type {FvDomEvent} */ e) {
    if (ReportToolbar.click(e)) return;
    if (!e.target.closest('.student-picker')) {
      var dd = /** @type {HTMLElement | null} */ (document.getElementById('picker-dropdown'));
      if (dd) dd.classList.remove('open');
    }

    // A click outside the IE deadline calendar closes it.
    if (RQ.deadlineOpen() && !e.target.closest('#tq-cal, #tq-deadline-btn')) RQ.tqCloseDeadline();
    // And outside the Support Line menu.
    if (RQ.linesOpen()) RQ.clickOutside(e.target);

    var el = /** @type {HTMLElement} */ (e.target.closest('[data-action]'));
    if (!el) return;
    var action = /** @type {string} */ (el.dataset.action);
    // One Report's own controls (data-action="one…") go to its panel and page.
    if (/^one[A-Z]/.test(action)) {
      if (/** @type {any} */ (ReportOnePanel).handle(action, el, _oneApi(), e)) return;
      if (ReportOnePage.handle(action, el, /** @type {any} */ (_oneApi()), e)) return;
    }
    var handlers = /** @type {Record<string, () => void>} */ ({
      switchTab: function () {
        switchTab(/** @type {string} */ (el.dataset.tab));
      },
      tqSetBasis: function () {
        RQ.tqSetBasis(el.dataset.basis);
      },
      tqOpenDeadline: function () {
        if (RQ.deadlineOpen()) RQ.tqCloseDeadline();
        else RQ.tqOpenDeadline();
      },
      tqDeadlineMonth: function () {
        RQ.tqDeadlineMonth(el.dataset.dir);
      },
      tqPickDeadline: function () {
        RQ.tqPickDeadline(el.dataset.date);
      },
      tqAddReportNote: function () {
        RQ.tqAddReportNote(el.dataset.aid);
      },
      // At a Glance: a piece's title or Open in Grader, and a row that
      // opens to list its pieces.
      tqOpenGrader: function () {
        RQ.tqOpenGrader(el.dataset.aid);
      },
      // At a Glance's View All Skills, and the drawer's ✕.
      tqOpenSkills: function () {
        RQ.tqOpenSkills(el);
      },
      tqCloseDrawer: function () {
        RQ.tqCloseDrawer();
      },
      // The Observations card's strip, View All and rows; the drawer's
      // strip, Show More and Show All.
      tqOpenObs: function () {
        RQ.tqOpenObs(el.dataset.filter, el);
      },
      tqOpenObsAt: function () {
        RQ.tqOpenObsAt(el.dataset.obid, el);
      },
      tqObsFilter: function () {
        RQ.tqObsFilter(el.dataset.filter);
      },
      tqObsMore: function () {
        RQ.tqObsMore(el.dataset.obid);
      },
      tqObsShowAll: function () {
        RQ.tqObsShowAll();
      },
      // The class's lines.
      tqLine: function () {
        RQ.tqLine(el.dataset.do, el);
      },
      // The Sentences card's rows, Other Wording and Browse Sentences.
      tqSentences: function () {
        RQ.tqSentences(el.dataset.do, el);
      },
      // Marks changed after approval: Keep as Approved or Use the New Sentence.
      tqStale: function () {
        RQ.tqStale(el.dataset.do, el.dataset.i);
      },
      tqClaim: function () {
        RQ.tqClaim(el.dataset.do, el.dataset.row);
      },
      toggleStudentPicker: function () {
        toggleStudentPicker(e);
      },
      tqPrevStudent: function () {
        tqPrevStudent();
      },
      tqNextStudent: function () {
        tqNextStudent();
      },
      printReports: function () {
        // A comment edited on the page is saved or discarded first.
        if (ReportOnePage.beforePrint(/** @type {any} */ (_oneApi())) === false) return;
        // A chosen copy prints as it is; the live reports save a copy, then print.
        var t = _tab();
        if (pageState.viewingIssue) _printIssue();
        else if (t.print) t.print();
        else _printNow();
      },
      setPaper: function () {
        setPaper(/** @type {string} */ (el.dataset.paper));
      },
      studioView: function () {
        pageState.studioView = el.dataset.view === 'all' ? 'all' : 'one';
        renderReports(true);
      },
      toggleRail: function () {
        // Narrow screens hide the palette; this opens it over the pages.
        var layout = document.getElementById('studio');
        if (!layout) return;
        var open = layout.classList.toggle('rail-open');
        el.classList.toggle('active', open);
        el.setAttribute('aria-pressed', open ? 'true' : 'false');
      },
      stepStudent: function () {
        // The narrow toolbar's arrows step as the preview head's do (ReportOneHead).
        ReportOneHead.go(Number(el.dataset.dir) || 1);
      },
      fitMapPick: function () {
        // In Everyone view a student's thumbnail opens that student.
        if (pageState.studioView !== 'all') return;
        pageState.previewSid = /** @type {string} */ (el.dataset.sid);
        pageState.previewAuto = false;
        pageState.studioView = 'one';
        renderReports(true);
      },
      toggleStudentSelection: function () {
        e.stopPropagation();
        toggleStudentSelection(/** @type {string} */ (el.dataset.sid));
      },
      selectAllStudents: function () {
        e.stopPropagation();
        selectAllStudents();
      },
      selectNoneStudents: function () {
        e.stopPropagation();
        selectNoneStudents();
      },
      tqCopyNarrative: function () {
        tqCopyNarrative();
      },
      tqApproveNext: function () {
        if (ReportToolbar.printing()) switchTab('progress');
        else RQ.tqApproveNext();
      },
      tqCommentTab: function () {
        RQ.tqCommentTab(el.dataset.tab);
      },
      tqRosterFilter: function () {
        RQ.tqRosterFilter(el.dataset.filter);
      },
      tqGenerate: function () {
        RQ.tqGenerate();
      },
      tqRate: function () {
        RQ.tqRate(el.dataset.habit, el.dataset.value);
      },
      tqInfo: function () {
        RQ.tqOpenInfo();
      },
      tqCloseInfo: function () {
        RQ.tqCloseInfo();
      },
      tqShowBoth: function () {
        RQ.tqShowBoth();
      },
      tqCloseBoth: function () {
        RQ.tqCloseBoth();
      },
      tqEditStudent: function () {
        RQ.tqEditStudent();
      },
    });
    if (handlers[action]) handlers[action]();
  }

  /** @param {FvDomEvent} e */
  function _handleStudioChange(e) {
    var el = e.target;
    if (!el || !el.dataset) return;
    // The questionnaire's attendance boxes save when they change.
    if (el.dataset.tqAtt) {
      RQ.tqSetAttendance(el.dataset.sid);
      return;
    }
    // A support or language goal line ticked.
    if (el.dataset.tqSupport || el.dataset.tqLang) {
      RQ.tqLineChange(el);
      return;
    }
    // "Belongs under" for a sentence of the teacher's own.
    if (el.dataset.tqOwn) {
      RQ.tqSentences('ownBind', el);
      return;
    }
    var a = el.dataset.action;
    // One Report's own controls (data-action="one…").
    if (a && /^one[A-Z]/.test(a)) {
      if (ReportOnePanel.change && ReportOnePanel.change(a, /** @type {any} */ (el), /** @type {any} */ (_oneApi())))
        return;
      if (/** @type {any} */ (ReportOnePage).change) /** @type {any} */ (ReportOnePage).change(a, el, _oneApi());
    }
  }

  // The CSP blocks inline on* attributes, so the comment box's typing is heard here.
  /** @param {FvDomEvent & { target: HTMLInputElement }} e */
  function _handleNarrativeInput(e) {
    if (e.target && e.target.id === 'tq-narrative') RQ.tqNarrativeInput();
    else if (e.target && e.target.id === 'tq-browse-search') RQ.tqSentences('search', e.target);
    else if (e.target && e.target.id === 'tq-own-input') RQ.tqSentences('ownInput', e.target);
    else if (e.target && e.target.id === 'tq-obs-search') RQ.tqObsSearch(e.target.value);
    else if (e.target && e.target.id === 'wc-search') ReportWc.search(e.target.value);
  }

  /* Escape on Progress Reports closes the Parts panel opened over the pages
     on a narrow screen, focus going back to the Parts button. A dialog, the
     comment editor and its save question, an inline rename and a drag keep
     Escape for themselves. Returns true when it closed the panel. */
  function _closeRailOnEscape(/** @type {KeyboardEvent} */ e) {
    var layout = document.getElementById('studio');
    if (!layout || !layout.classList.contains('rail-open')) return false;
    if (document.querySelector('.confirm-overlay, .one-dlg-overlay, .one-com-edit, .one-com-ask, .is-dragging'))
      return false;
    if (document.querySelector('[data-one-title][contenteditable]')) return false;
    // An Escape a dialog used to close itself (it is gone from the page) or
    // pressed inside one is the dialog's.
    var t = e && /** @type {HTMLElement | null} */ (e.target);
    if (t && t.nodeType === 1 && (!t.isConnected || (t.closest && t.closest('[role="dialog"]')))) return false;
    layout.classList.remove('rail-open');
    var rail = document.getElementById('tb-rail-btn');
    if (rail) {
      rail.classList.remove('active');
      rail.setAttribute('aria-pressed', 'false');
      rail.focus();
    }
    return true;
  }

  /* A key press goes to the open tab, when it listens for keys. */
  function _handleTabKey(/** @type {KeyboardEvent} */ e) {
    if (ReportToolbar.keydown(e)) return;
    var t = _tab();
    if (t.key) t.key(e);
  }

  function _handleReportPeriodChange() {
    // The box knows the report it was drawn for, so this saves there.
    RQ.tqSaveCurrentIfNeeded();
    pageState.viewingIssue = null;
    renderReports();
  }

  function _handleCopyChange(/** @type {Event} */ e) {
    _showIssue(/** @type {HTMLSelectElement} */ (e.target).value);
  }

  /* The issued copies are kept on the server; this device's copies show at
     once and are refreshed from it when the page opens or the class
     changes. Demo Mode and offline keep the device copies. */
  function _syncFromServer(/** @type {string} */ cid) {
    // Student Voice answers (Self-Assessment and Goal) arrive after the
    // class; the reports redraw once when they do.
    if (typeof StudentVoice !== 'undefined' && !StudentVoice.loaded(cid)) {
      StudentVoice.load(cid, function () {
        if (pageState._mounted && cid === pageState.activeCourse && pageState.activeTab === 'progress') renderReports();
      });
    }
    // Attendance totals are read here, not with the class, and redraw the
    // page only when they changed and the teacher isn't typing in a box.
    if (typeof loadTermAttendance === 'function') {
      loadTermAttendance(cid).then(function (changed) {
        // prettier-ignore
        var typing = document.activeElement && /** @type {HTMLElement} */ (document.activeElement).dataset && /** @type {HTMLElement} */ (document.activeElement).dataset.tqAtt;
        if (changed && pageState._mounted && cid === pageState.activeCourse && !typing) renderReports();
      });
    }
    if (typeof ReportIssues !== 'undefined' && typeof ReportIssues.sync === 'function') {
      ReportIssues.sync(cid).then(function (/** @type {boolean} */ changed) {
        if (changed && pageState._mounted && cid === pageState.activeCourse) _populateCopies();
      });
    }
  }

  pageState._resizeTimer = null;
  function _handleResize() {
    var t = _tab();
    if (t.resize) t.resize();
  }

  function _handleSidebarClick(/** @type {MouseEvent} */ e) {
    var row = /** @type {HTMLElement} */ (e.target).closest('.student-row');
    if (!row) return;
    e.preventDefault();
    var href = row.getAttribute('data-href') || '';
    var match = href.match(/id=([^&]+)/);
    if (!match) return;
    var sid = match[1];
    var t = _tab();
    if (t.pickStudent) t.pickStudent(sid);
  }

  /* -- Late policy contenteditable handlers (replaces inline onblur/onfocus) -- */
  function _handleLatePolicyFocus(/** @type {FvDomEvent} */ e) {
    var el = e.target;
    if (!el || el.dataset.action !== 'latePolicyEdit') return;
    var cid = pageState.activeCourse;
    if (!(COURSES[cid] && COURSES[cid].lateWorkPolicy)) {
      el.textContent = '';
      el.style.color = 'var(--text-2)';
      el.style.fontStyle = 'normal';
    }
  }
  function _handleLatePolicyBlur(/** @type {FvDomEvent} */ e) {
    var el = e.target;
    if (!el || el.dataset.action !== 'latePolicyEdit') return;
    var cid = pageState.activeCourse;
    var v = el.textContent.trim();
    var saved = (COURSES[cid] && COURSES[cid].lateWorkPolicy) || '';
    // The placeholder shown when nothing is set is not a policy.
    if (v === 'No late work policy set') v = '';
    if (v !== saved) updateCourse(cid, { lateWorkPolicy: v || null });
    el.style.color = v ? 'var(--text-2)' : 'var(--text-3)';
    el.style.fontStyle = v ? 'normal' : 'italic';
    if (!v) el.textContent = 'No late work policy set';
  }

  /* -- init / destroy ------------------------------------- */
  /* True from init to destroy: a load, save or timer that finishes after
     the teacher has left Reports draws nothing (as page-gradebook.js). */
  pageState._mounted = false;
  function init(/** @type {{ course?: string, tab?: string, student?: string }} */ params) {
    pageState._mounted = true;
    pageState.activeCourse = params.course || getActiveCourse();
    setActiveCourse(pageState.activeCourse);
    pageState.activeTab = /** @type {string} */ (_tabIdFor(TABS, params.tab));
    pageState.selectedStudentIds = null;

    pageState.reportConfig = _loadReportConfig(pageState.activeCourse);
    _kept.dirty();
    pageState._classFitKey = '';
    pageState._classFit = null;
    pageState.previewSid = null;
    _configureQuestionnaire();
    RQ.tqStudentIndex = 0;
    RQ.tqNarrativeDirty = false;

    // For reports.css (the page's scroll and print rules).
    /** @type {HTMLElement} */ (document.getElementById('main')).classList.add('page-reports');
    // Show sidebar
    /** @type {HTMLElement} */ (document.getElementById('sidebar-mount')).style.display = '';
    /** @type {HTMLElement} */ (document.getElementById('page-layout')).classList.remove('sidebar-hidden');
    SidebarKeep.draw(renderSidebar(pageState.activeCourse, null));
    initSidebarToggle();

    // Render the toolbar + output container into main
    // html-safe: TOOLBAR_HTML is ReportToolbar.html's fixed markup around _tabBarHtml, which is checked
    /** @type {HTMLElement} */ (document.getElementById('main')).innerHTML = TOOLBAR_HTML;

    pageState.reportPaper = _loadPaper(pageState.activeCourse);
    _applyPaper();

    // Wire report-period change
    populateReportPeriods(false);
    var reportPeriodEl = document.getElementById('report-period');
    if (reportPeriodEl) reportPeriodEl.addEventListener('change', _handleReportPeriodChange);
    var copyEl = document.getElementById('report-copy');
    if (copyEl) copyEl.addEventListener('change', _handleCopyChange);
    _syncFromServer(pageState.activeCourse);

    // Wire sidebar clicks
    var sidebarEl = /** @type {HTMLElement | null} */ (document.getElementById('sidebar-mount'));
    if (sidebarEl) sidebarEl.addEventListener('click', _handleSidebarClick);

    populateStudentSelect();

    _tqOpen(pageState.activeCourse, params.student);

    switchTab(pageState.activeTab);

    // beforeunload handler — save unsaved narrative on browser close/refresh
    _beforeUnloadHandler = function () {
      if (RQ.tqNarrativeDirty) tqSaveCurrentIfNeeded();
    };
    window.addEventListener('beforeunload', _beforeUnloadHandler);

    window._pageSwitchCourse = switchCourse;

    _addDocListener('click', _handleClick);
    _addDocListener('change', _handleStudioChange);
    window.addEventListener('resize', _handleResize);
    _addDocListener('keydown', _handleTabKey);
    _addDocListener('input', _handleNarrativeInput);
    _addDocListener('focusin', _handleLatePolicyFocus);
    _addDocListener('focusout', _handleLatePolicyBlur);
  }

  function _teardownQuestionnaireTab() {
    // Save any unsaved narrative
    if (RQ.tqNarrativeDirty) tqSaveCurrentIfNeeded();
    RQ.restoreRoster();
    if (typeof clearLongFormAuthContext === 'function') clearLongFormAuthContext('term-rating');
  }

  function _teardownProgressTab() {
    ReportOneHead.reset();
    if (typeof ReportSheets !== 'undefined') ReportSheets.clearPageStyle();
    _restoreSidebarBadges();
    closeIssueDialog();
    pageState.viewingIssue = null;
  }

  function destroy() {
    pageState._mounted = false;
    /** @type {HTMLElement} */ (document.getElementById('main')).classList.remove('page-reports');
    clearTimeout(/** @type {number | undefined} */ (pageState._resizeTimer)); // null: no timer is running
    TABS.forEach(function (t) {
      if (t.teardown) t.teardown();
    });

    pageState._listeners.forEach(function (l) {
      document.removeEventListener(l.type, l.handler, l.options);
    });
    pageState._listeners = [];

    window.removeEventListener('resize', _handleResize);
    if (_beforeUnloadHandler) {
      window.removeEventListener('beforeunload', _beforeUnloadHandler);
      _beforeUnloadHandler = null;
    }

    // Clean up report-period and sidebar click listeners
    var reportPeriodEl = document.getElementById('report-period');
    if (reportPeriodEl) reportPeriodEl.removeEventListener('change', _handleReportPeriodChange);
    var copyEl = document.getElementById('report-copy');
    if (copyEl) copyEl.removeEventListener('change', _handleCopyChange);
    var sidebarEl = /** @type {HTMLElement | null} */ (document.getElementById('sidebar-mount'));
    if (sidebarEl) sidebarEl.removeEventListener('click', _handleSidebarClick);

    delete window._pageSwitchCourse;
  }

  /* -- Toolbar HTML (rendered into main on init) ---------- */
  var TOOLBAR_HTML = ReportToolbar.html(_tabBarHtml(TABS));

  /* -- Public API ----------------------------------------- */
  return {
    init: init,
    destroy: destroy,
    /* The data layer's redraw (_invalidateAndRerender) after the class's
       returned grades load: the page draws what it was waiting for. While
       nothing was waiting it does nothing, as before this page had a
       render(), so no other change of data redraws Reports; but no layout
       kept from before it is used again, and a fit counting is restarted. */
    render: function () {
      if (_kept.changed() && pageState._mounted) {
        pageState._classFitKey = '';
        _scheduleClassFit();
      }
      if (pageState._waitingForReturns && document.getElementById('report-output')) renderReports();
    },
    // A redraw from elsewhere, only while the page is up.
    renderReports: function () {
      if (document.getElementById('report-output')) renderReports();
    },
    _helpers: {
      reportPrintTitle: reportPrintTitle,
      tabs: TABS,
      unknownTab: UNKNOWN_TAB,
      tabFor: _tabFor,
      tabIdFor: _tabIdFor,
      tabBarHtml: _tabBarHtml,
      readSaved: function (/** @type {any} */ rc) {
        return ReportOne.readSaved(rc);
      },
      orderBySheets: _orderBySheets,
      longestStudent: _longestStudent,
      tqOpen: _tqOpen,
      tqRemember: _tqRemember,
    },
  };
})();

window.PageReports = PageReports; // bridge until the classic files that read it import it
