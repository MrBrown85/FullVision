// @ts-check
/* report-print-box.js — Progress Reports' Print Reports in One Print Box
   (teacher/print-box.js; DECISIONS, One Print Box): its settings, which
   students each choice prints, its preview and its foot.

   Students: Which Students as a menu. Opened on One Student it starts on
   This Student, the student on the canvas, named; the class is the next
   choice, then Changed Since the Last Print when there is one. Opened on
   Everyone it starts on the class (Colin, 2026-11-29: on One Student,
   Print Reports "defaults to printing all students from that class. It
   shouldn't."). Name is a switch: Preferred Name | First Name.

   The preview is the chosen students' pages as they print, cloned from
   the canvas (which shows Everyone while the box is open), with Previous
   and Next Page. The foot says the students, their sheets and the copier
   setting; Print names the pages.

   `state` is the box's (page-reports.js _issueState): oneSid, the student
   on the canvas or null; who, 'one' | 'all' | 'changed'; counting, a paper
   being counted; at, the page shown. `c` is its counts (page-reports.js
   _issueCounts). */
export const ReportPrintBox = (function () {
  'use strict';

  /** @returns {any} */
  function _paperRows() {
    return /** @type {any} */ (window).ReportPrintPaper;
  }

  /** The student on the canvas, if their report is in the counts; else null.
      @param {any} state @param {any} c @returns {string | null} */
  function oneSid(state, c) {
    var sid = state && state.oneSid;
    return sid && c.summary.perStudent[sid] ? sid : null;
  }

  /** Which Students as chosen, falling back to the class when the choice
      is not on offer.
      @param {any} state @param {any} c @returns {string} */
  function who(state, c) {
    var w = (state && state.who) || 'all';
    if (w === 'one' && !oneSid(state, c)) return 'all';
    if (w === 'changed' && !(c.last && c.changed.length)) return 'all';
    return w;
  }

  /** The students a choice prints.
      @param {any} state @param {any} c @param {string} w @returns {string[]} */
  function ids(state, c, w) {
    if (w === 'one') return [/** @type {string} */ (oneSid(state, c))];
    return w === 'changed' ? c.changed : c.ids;
  }

  /** Which Students' choices.
      @param {any} state @param {any} c @returns {{ value: string, label: string, help?: string }[]} */
  function items(state, c) {
    var out = [];
    var one = oneSid(state, c);
    if (one) out.push({ value: 'one', label: 'This Student' + ' · ' + c.summary.perStudent[one].name });
    out.push({ value: 'all', label: 'All Students · ' + c.ids.length });
    if (c.last && c.changed.length && !(state && state.counting)) {
      out.push({
        value: 'changed',
        label: 'Changed Since the Last Print · ' + c.changed.length,
        help: /** @type {any} */ (window).ReportIssues.label(c.last).replace(/^Printed /, ''),
      });
    }
    return out;
  }

  var NAMES = [
    { value: 'preferred', label: 'Preferred Name' },
    { value: 'first', label: 'First Name' },
  ];
  var PAPERS = [
    { value: 'letter', label: 'Letter' },
    { value: 'legal', label: 'Legal' },
  ];

  /** The whole card.
      @param {any} state @param {any} c
      @param {{ sub: string, setup: string, paper: string, nameStyle: unknown, warn: string, legalStep: string }} o */
  // html-safe: PrintBox esc()s its words; o.warn and o.legalStep are the caller's escaped markup
  function cardHtml(state, c, o) {
    var w = who(state, c);
    var chosen = items(state, c).find(function (it) {
      return it.value === w;
    });
    var students =
      PrintBox.menuRow('who', 'Which Students', chosen ? chosen.label : '') +
      PrintBox.segRow('name', 'Name', NAMES, o.nameStyle === 'first' ? 'first' : 'preferred');
    var settings =
      o.warn +
      PrintBox.section('What to Print', PrintBox.textRow('Report Setup', o.setup)) +
      PrintBox.section('Students', students) +
      PrintBox.section('Page', PrintBox.segRow('paper', 'Paper', PAPERS, o.paper), o.legalStep);
    return PrintBox.cardHtml({
      titleId: 'issue-title',
      title: 'Print Reports',
      sub: o.sub,
      preview: '',
      settings: settings,
      summary: '',
      print: 'Print',
    });
  }

  /** The chosen students' pages on the canvas, in print order.
      @param {string[]} sids @returns {HTMLElement[]} */
  function _pages(sids) {
    /** @type {Record<string, boolean>} */
    var want = {};
    sids.forEach(function (sid) {
      want[sid] = true;
    });
    var out = /** @type {HTMLElement[]} */ ([]);
    document.querySelectorAll('#rb-preview .sheet-student').forEach(function (el) {
      var student = /** @type {HTMLElement} */ (el);
      if (!want[student.dataset.sid || '']) return;
      student.querySelectorAll('.report-sheet').forEach(function (p) {
        out.push(/** @type {HTMLElement} */ (p));
      });
    });
    return out;
  }

  /** The page shown, scaled to the preview, with Previous and Next Page.
      @param {HTMLElement} box @param {HTMLElement[]} pages @param {number} at */
  // html-safe: numbers and fixed markup (navHtml); the page is a clone of the canvas's markup
  function _drawPreview(box, pages, at) {
    box.innerHTML = '<div class="rpb-page" aria-hidden="true"></div>' + PrintBox.navHtml(at, pages.length);
    var page = pages[at];
    var w = page ? page.offsetWidth : 0;
    var h = page ? page.offsetHeight : 0;
    if (!page || !w || !h) return;
    var scale = Math.min((box.clientWidth - 48) / w, Math.max(160, box.clientHeight - 96) / h);
    var frame = document.createElement('div');
    frame.className = 'rpb-frame';
    frame.style.width = Math.round(w * scale) + 'px';
    frame.style.height = Math.round(h * scale) + 'px';
    var clone = /** @type {HTMLElement} */ (page.cloneNode(true));
    clone.removeAttribute('id');
    clone.style.width = w + 'px';
    clone.style.height = h + 'px';
    clone.style.transform = 'scale(' + scale + ')';
    clone.style.transformOrigin = '0 0';
    frame.appendChild(clone);
    var slot = box.querySelector('.rpb-page');
    if (slot) slot.appendChild(frame);
  }

  /** The foot, Print N Pages and the preview, for the choice made.
      @param {HTMLElement} overlay @param {any} state @param {boolean} legal */
  function refresh(overlay, state, legal) {
    var c = state.counts;
    var chosen = ids(state, c, who(state, c));
    var counting = !!state.counting;
    var summary = overlay.querySelector('#pb-summary');
    if (summary) {
      summary.textContent = counting
        ? _paperRows().COUNTING
        : _paperRows().sheetsLine(
            chosen.map(function (sid) {
              return c.summary.perStudent[sid].sheets;
            }),
          ) + ' · 2-sided, flip on long edge';
    }
    var pages = counting ? [] : _pages(chosen);
    state.at = Math.max(0, Math.min(state.at || 0, pages.length - 1));
    var box = /** @type {HTMLElement | null} */ (overlay.querySelector('#pb-preview'));
    if (box) _drawPreview(box, pages, state.at);
    var btn = /** @type {HTMLButtonElement | null} */ (overlay.querySelector('[data-pb="print"]'));
    if (btn) {
      btn.disabled = counting;
      btn.textContent = PrintBox.printLabel(pages.length, legal);
    }
  }

  return { oneSid: oneSid, who: who, ids: ids, items: items, cardHtml: cardHtml, refresh: refresh };
})();

window.ReportPrintBox = ReportPrintBox; // bridge until the classic files that read it import it
