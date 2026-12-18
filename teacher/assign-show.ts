// @ts-check
/* ── assign-show.js — the Assignments page's Show bar ─────────────────
   All | Submitted | To Grade 6 | To Return 2 | Not In on the toolbar. Submitted,
   To Grade and Not In show in a class whose student page and Send Work are
   on; To Return shows in a class that holds grades while a draft waits (or
   while it is pressed). Every number is GraderWork's. Only To Grade and
   To Return carry one (Colin, Nov 25: "Three Things").

   The bar is Assess's alone (the cards; assign-views.js). Bulk Edit and
   the Calendar draw no bar and
   nothing it filters applies there (Colin, Dec 2 2026: "it doesn't really
   serve a purpose on those two views. keep it on only for list view"); what
   was pressed is still pressed when Assess comes back
   (docs/decisions/2026-12-02-assignments-views-switch.md).

   Each of the three lists only the assessments it counts, and inside each
   card only the students it counts (Colin, Nov 16):
   - Submitted: work is in, graded or not (GraderWork.workInIds);
   - To Grade: work is in and grading has not started (S6-F4);
   - Not In: the piece takes work and nothing is in; Excused is left out.
   It only filters: it never opens or closes a card or a folder. Each keeps
   what the teacher gave it, through every change and back to All, and the
   teacher opens and closes them freely while one is on (Colin, Nov 17).
   One click turns one on; a second click, or All, lets go and puts back
   the scroll the bar found, even after going from one to another.

   To Return is the page's own filter (the assessments with a draft to
   return), not one of MODES: the page keeps it, and it shows pressed only
   while the bar is on All. Choosing another option lets it go; it cannot be
   combined with another (PageAssignments.setToGradeShow).

   While one is on, what it listed stays listed until it is let go: grading
   a student does not pull their row, or the card, out from under the
   pointer. The counts on the bar move as they change.

   PageAssignments calls listed() and students() as it draws, and choose()
   and afterDraw() around a click on the bar. */
export const AssignShow = (function () {
  'use strict';

  // The other modules this reads, loaded before it in app.html.
  var G = window;

  var MODES = ['submitted', 'tograde', 'notin'];
  // 'all' or one of MODES.
  var _mode = 'all';
  // Over the assessments listed at the last draw: students for Submitted and
  // Not In, pieces of work for To Grade (a group counts once).
  var _totals = { submitted: 0, tograde: 0, notin: 0 };
  // The scroll when the bar left All, to put back when it lets go.
  var _before: number | null = null;
  // What this mode has listed: { aid: { sid: true } }.
  var _kept: Record<string, Record<string, boolean>> = {};
  var _scrollTo: number | null = null;

  // True in Assess: Bulk Edit and the Calendar have no Show bar.
  function here() {
    return !((G.AssignList && G.AssignList.on()) || (G.AssignCalendar && G.AssignCalendar.on()));
  }

  /* A fresh page or another class: All, or the mode `show` names (the
     dashboard's To Grade cell opens the page with ?show=tograde). A named
     mode opens Assess, whichever view the page was left in. */
  function reset(show?: string) {
    _mode = 'all';
    _before = null;
    _kept = {};
    _scrollTo = null;
    if (show && MODES.indexOf(show) >= 0) {
      if (G.AssignList && G.AssignList.on()) G.AssignList.setView(false);
      if (G.AssignCalendar && G.AssignCalendar.on()) G.AssignCalendar.setOn(false);
      _enter(show);
      _scrollTo = null;
    }
  }

  function on() {
    return _mode !== 'all';
  }
  function mode() {
    return _mode;
  }

  // The page scrolls in #main when it is a scroller, else the document.
  function _scroller() {
    var main = document.getElementById('main');
    if (main && /auto|scroll/.test(getComputedStyle(main).overflowY)) return main;
    return document.scrollingElement;
  }

  function _enter(next: string) {
    if (_mode === 'all') {
      var sc = _scroller();
      _before = sc ? sc.scrollTop : 0;
    }
    _mode = next;
    _kept = {};
    _scrollTo = 0;
  }

  /** @param scroll whether to put the scroll back too */
  function _leave(scroll: boolean) {
    var was = _before;
    reset();
    if (scroll && was != null) _scrollTo = was;
  }

  /* A click on the bar: 'all' or one of MODES. The pressed button clicked
     again lets go, to All. Returns what is pressed now. */
  function choose(show: string) {
    if (show === _mode || MODES.indexOf(show) < 0) show = 'all';
    if (show === 'all') {
      if (_mode !== 'all') _leave(true);
    } else _enter(show);
    return show;
  }

  // After the page is drawn again: the top of the list, or the scroll the bar found.
  function afterDraw() {
    if (_scrollTo == null) return;
    var sc = _scroller();
    if (sc) sc.scrollTop = _scrollTo;
    _scrollTo = null;
  }

  /* As the page draws: each listed assessment's counts (nums[aid].tograde,
     .notin, .submitted) and the bar's totals; with a mode on, only the
     assessments it counts or has listed. A class whose
     work is off has no bar, so the mode goes off with it. */
  function listed(
    cid: string,
    assessments: { id: string }[],
    nums: Record<string, AssignCardNums>,
    shownIds: string[],
  ) {
    if (!here()) return assessments;
    _totals = { submitted: 0, tograde: 0, notin: 0 };
    if (!G.GraderWork.workOnInClass(cid)) {
      if (_mode !== 'all') _leave(false);
      return assessments;
    }
    assessments.forEach(function (a) {
      var c = G.GraderWork.workCounts(cid, a.id, shownIds);
      var n = nums[a.id];
      n.tograde = c.tograde;
      n.notin = c.notin;
      n.submitted = G.GraderWork.workInIds(cid, a.id, shownIds).length;
      _totals.tograde += n.tograde;
      _totals.notin += n.notin;
      _totals.submitted += n.submitted;
    });
    if (_mode === 'all') return assessments;
    return assessments.filter(function (a) {
      if (!((nums[a.id][_mode as 'submitted' | 'tograde' | 'notin'] as number) > 0) && !_kept[a.id]) return false;
      if (!_kept[a.id]) _kept[a.id] = {};
      return true;
    });
  }

  function _idsNow(cid: string, aid: string, ids: string[]) {
    if (_mode === 'submitted') return G.GraderWork.workInIds(cid, aid, ids);
    var lists = G.GraderWork.workCounts(cid, aid, ids).ids;
    return _mode === 'tograde' ? lists.tograde : lists.notin;
  }

  // An open card's students: with a mode on, those it counts or has shown.
  function students(cid: string, a: { id: string }, students: { id: string }[]) {
    if (_mode === 'all') return students;
    var keep = _kept[a.id] || (_kept[a.id] = {});
    _idsNow(
      cid,
      a.id,
      students.map(function (st) {
        return st.id;
      }),
    ).forEach(function (sid: string) {
      keep[sid] = true;
    });
    return students.filter(function (st) {
      return keep[st.id];
    });
  }

  // Grading in place moved the To Grade count: the bar follows.
  function toGradeTotal(total: number) {
    if (total === _totals.tograde) return;
    _totals.tograde = total;
    var n = document.querySelector('.assess-tograde-n');
    if (!n) return;
    n.textContent = String(total);
    n.classList.toggle('atb-badge-off', !total);
  }

  /* The drafts to return moved (a return, a grade): the badge follows, and
     the option comes or goes, alone, when the count crosses 0.
     ret: { holds, total, pressed } from the page. */
  function syncReturn(cid: string, ret: { holds: boolean; total: number; pressed: boolean }) {
    var slot = document.querySelector('.atb-show-slot');
    if (!slot) return;
    var bar = slot.querySelector('.atb-show');
    var btn = slot.querySelector('[data-show="toreturn"]');
    var want = here() && ret.holds && (ret.total > 0 || ret.pressed);
    if (!bar) {
      // html-safe: built by barHtml
      if (want) slot.innerHTML = barHtml(cid, ret);
    } else if (want && !btn) {
      var notin = bar.querySelector('[data-show="notin"]');
      // html-safe: built by _btn
      (notin || bar).insertAdjacentHTML(notin ? 'beforebegin' : 'beforeend', _btn('toreturn', 'To Return', ret));
    } else if (!want && btn) {
      btn.remove();
      if (bar.children.length < 2) slot.textContent = '';
    } else if (btn) {
      var n = btn.querySelector('.assess-toreturn-n');
      if (n) n.textContent = String(ret.total);
    }
    // An option come or gone can change which view control fits (assign-views.js).
    if (G.AssignViews) G.AssignViews.returned(cid, ret);
  }

  var TIPS: Record<string, string> = {
    submitted: 'Show only the assessments with work sent in, and only the students who sent it.',
    tograde: 'Show only the work waiting to be graded, and only the students it is from.',
    notin: 'Show only the students who have not sent work yet. Excused students are left out.',
    toreturn: 'Show only the assessments with a draft to return.',
  };

  /* One option. ret ({ holds, total, pressed }) is the page's reading of
     To Return. */
  // html-safe: fixed words and numbers
  function _btn(show: string, label: string, ret: { holds: boolean; total: number; pressed: boolean }) {
    var returnOn = !!ret && ret.pressed && _mode === 'all';
    var pressed = show === 'all' ? _mode === 'all' && !returnOn : show === 'toreturn' ? returnOn : _mode === show;
    var tip = show === 'all' ? '' : pressed ? 'Click again to show everything.' : TIPS[show];
    var badge = '';
    if (show === 'tograde')
      badge =
        '<span class="atb-badge atb-badge-blue assess-tograde-n' +
        (_totals.tograde ? '' : ' atb-badge-off') +
        '">' +
        _totals.tograde +
        '</span>';
    else if (show === 'toreturn' && ret)
      badge = '<span class="atb-badge atb-badge-amber assess-toreturn-n">' + ret.total + '</span>';
    return (
      '<button type="button" class="seg-btn"' +
      G.segAttr(pressed) +
      ' data-action="setToGradeShow" data-show="' +
      show +
      '"' +
      (tip ? ' title="' + tip + '"' : '') +
      '><span class="atb-lab" data-t="' +
      label +
      '"><span>' +
      label +
      '</span></span>' +
      badge +
      '</button>'
    );
  }

  /* The bar: All and what the class has. Nothing is drawn when there is no
     option besides All, and nothing outside Assess. */
  // html-safe: built by assessBarHtml
  function barHtml(cid: string, ret: { holds: boolean; total: number; pressed: boolean }) {
    return here() ? assessBarHtml(cid, ret) : '';
  }
  /* The bar as Assess draws it, whichever view is shown (assign-views.js
     measures Assess's toolbar with it). */
  // html-safe: fixed words and numbers
  function assessBarHtml(cid: string, ret: { holds: boolean; total: number; pressed: boolean }) {
    var work = G.GraderWork.workOnInClass(cid);
    var back = !!ret && ret.holds && (ret.total > 0 || ret.pressed);
    if (!work && !back) return '';
    return (
      '<div class="seg atb-show" role="group" aria-label="Show">' +
      _btn('all', 'All', ret) +
      (work ? _btn('submitted', 'Submitted', ret) + _btn('tograde', 'To Grade', ret) : '') +
      (back ? _btn('toreturn', 'To Return', ret) : '') +
      (work ? _btn('notin', 'Not In', ret) : '') +
      '</div>'
    );
  }

  // A card's "6 to grade". Moved here from page-assignments.js.
  // `tograde`, when given, is the card's To Grade count as render() worked it out.
  // html-safe: a number and fixed words
  function toGradeChipHtml(cid: string, a: { id: string }, shownIds: string[], tograde: number | undefined) {
    if (!G.GraderWork.workOn(cid, a)) return '';
    var n = tograde != null ? tograde : G.GraderWork.workCounts(cid, a.id, shownIds).tograde;
    return n ? '<span class="assess-to-grade">' + n + ' to grade</span>' : '';
  }

  return {
    reset: reset,
    here: here,
    on: on,
    mode: mode,
    choose: choose,
    afterDraw: afterDraw,
    listed: listed,
    students: students,
    toGradeTotal: toGradeTotal,
    syncReturn: syncReturn,
    barHtml: barHtml,
    assessBarHtml: assessBarHtml,
    toGradeChipHtml: toGradeChipHtml,
  };
})();

window.AssignShow = AssignShow; // bridge until the classic files that read it import it
