// @ts-check
/* grader-top.js — The grader dialog's frame (Colin's approved board "The
   Grader With Mark Up Built In", Nov 29 2026).

   One 48 px bar over everything: ‹ the student's name ›, the chips for what
   came in, the piece's title in the middle, then the Show menu ("To Grade 3
   ▾", which decides what ‹ › step through), ⋯ for what is rarely wanted
   (Print Rubrics, Unsubmit) and Done; Return N Graded is the Show menu's
   last item while grades wait. Under it the work
   pane (when the piece takes work) and the rubric column, whose foot holds
   the Overall Comment, the grade and Return.

   The parts keep the names the grader's files find them by
   (AssignGraderParts._graderPart): the toolbar (.grader-toolbar), the
   scoring (.grader-body inside .grader-scroll) and the foot
   (.grader-foot). Everything here is fixed markup; the words go in with
   textContent or through esc where the files that fill them draw them.

   Menus: a button with data-grader-menu opens the menu beside it; a click
   on an item, outside, Escape or Tab closes it. */
import { RubricScale } from '../shared/rubric-scale.js';
import { esc } from '../shared/html.js';

export const GraderTop = (function () {
  'use strict';

  var CHEVRON_LEFT =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';
  var CHEVRON_RIGHT =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  var CARET =
    '<svg class="grader-caret" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  var DOTS =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
  var HANDLE =
    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="grader-handle-narrow" d="M9 6l6 6-6 6"/><path class="grader-handle-widen" d="M15 6l-6 6 6 6"/></svg>';

  /* The top bar: the student on the left, the title in the middle, the
     menus and Done on the right. */
  // html-safe: fixed markup and icons
  function _topHtml() {
    return (
      '<header class="grader-toolbar">' +
      '<div class="grader-student-row">' +
      '<button type="button" class="grader-step" data-grader="prev" aria-label="Previous Student">' +
      CHEVRON_LEFT +
      '</button>' +
      '<h1 class="grader-student"></h1>' +
      '<button type="button" class="grader-step" data-grader="next" aria-label="Next Student">' +
      CHEVRON_RIGHT +
      '</button>' +
      '<span class="grader-print-mark"></span>' +
      '<div class="grader-work-line"></div>' +
      '</div>' +
      '<div class="grader-title-wrap"><h2 class="grader-title" id="grader-title"></h2>' +
      '<span class="type-badge type-badge-needs grader-needs-category" hidden></span>' +
      '<p class="grader-counts-as"></p></div>' +
      '<div class="grader-toolbar-end">' +
      '<div class="grader-show-slot"></div>' +
      '<div class="grader-more" hidden>' +
      '<button type="button" class="grader-more-btn" data-grader-menu="more" aria-haspopup="menu" aria-expanded="false" aria-label="More" title="More">' +
      DOTS +
      '</button>' +
      '<div class="grader-menu grader-more-menu" role="menu" aria-label="More" hidden></div>' +
      '</div>' +
      '<button type="button" class="grader-done" data-grader="close">Done</button>' +
      '</div>' +
      '</header>'
    );
  }

  /* The work pane: the floating tool bar, Mark Up's tools under it, and the
     pages, which scroll beneath both. */
  // html-safe: fixed markup and icons
  function _workHtml() {
    return (
      '<section class="grader-work" aria-label="Student work">' +
      '<div class="grader-work-bar grader-work-view" role="toolbar" aria-label="Work"></div>' +
      '<div class="grader-markup-tray" role="toolbar" aria-label="Mark Up tools" hidden></div>' +
      '<div class="grader-work-scroll" tabindex="-1"></div>' +
      '</section>'
    );
  }

  /* The rubric column: its name and Missing | Excused | Late on the grey,
     the scoring, which scrolls, and the foot, which does not. */
  // html-safe: the panel's fixed markup (AssignGraderParts._graderPanelHtml) and fixed markup
  /** @param {string} panelHtml @param {boolean} work */
  function _columnHtml(panelHtml, work) {
    return (
      '<div class="grader-panel-col">' +
      (work
        ? // The rubric's edge: a separator to drag or step with ← →, and a click (Enter, Space) for large or small.
          '<div class="grader-handle" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Rubric Width" title="Rubric Width" data-grader="work-focus">' +
          HANDLE +
          '</div>'
        : '') +
      '<div class="grader-rubric-head"><h2 class="grader-rubric-name"></h2>' +
      '<div class="grader-status" role="group" aria-label="Status"></div></div>' +
      '<div class="grader-scroll">' +
      panelHtml +
      '</div>' +
      '<div class="grader-foot">' +
      '<div class="grader-foot-comment"></div>' +
      '<div class="grader-foot-line"><span class="grader-grade-label">Grade</span><span class="grader-grade"></span></div>' +
      '</div>' +
      '</div>'
    );
  }

  /* The whole dialog: with the work pane (`work`) or without. */
  // html-safe: built from the fixed parts above
  /** @param {boolean} work @param {string} panelHtml */
  function shellHtml(work, panelHtml) {
    return (
      _topHtml() + '<div class="grader-split">' + (work ? _workHtml() : '') + _columnHtml(panelHtml, work) + '</div>'
    );
  }

  /* ── The Show menu's button and the ⋯ menu ───────────────────────── */

  /* Show's button and its menu: the choice on screen and its count, then
     every choice with its count; a choice with none is greyed out. */
  /* …and last, under a line, Return N Graded while grades wait (`waiting`:
     the students with one), which asks first as it always has (Colin, Nov 29
     2026). */
  // html-safe: labels are fixed words, counts are numbers, keys are fixed; the names in the title go through esc
  /** @param {string[]} keys @param {Record<string, string>} labels @param {Record<string, number>} counts @param {string} cid @param {FvAssessment} a @param {string[]} waiting @param {GraderPageState} pageState */
  function showMenuHtml(keys, labels, counts, cid, a, waiting, pageState) {
    var g = pageState._grader;
    var show = g.show || 'all';
    var sid = pageState.focusStudentId;
    return (
      '<button type="button" class="grader-show-btn" data-grader-menu="show" aria-haspopup="menu" aria-expanded="false" aria-label="Show: ' +
      labels[show] +
      ', ' +
      (counts[show] || 0) +
      '">' +
      labels[show] +
      ' <span class="grader-show-n">' +
      (counts[show] || 0) +
      '</span>' +
      CARET +
      '</button>' +
      '<div class="grader-menu grader-show-menu" role="menu" aria-label="Show" hidden>' +
      keys
        .map(function (/** @type {string} */ key) {
          return (
            '<button type="button" class="grader-menu-item" role="menuitemradio" aria-checked="' +
            (show === key) +
            '" data-grader="show" data-show="' +
            key +
            '"' +
            (counts[key] ? '' : ' disabled') +
            '><span class="grader-menu-tick" aria-hidden="true"></span><span class="grader-menu-name">' +
            labels[key] +
            '</span> <span class="grader-show-n">' +
            (counts[key] || 0) +
            '</span></button>'
          );
        })
        .join('') +
      (a && keys.indexOf('tograde') >= 0 ? _waitingHtml(cid, a, sid, g) : '') +
      (waiting && waiting.length
        ? '<span class="grader-menu-sep" role="separator"></span>' + _returnAllHtml(cid, waiting)
        : '') +
      '</div>'
    );
  }

  /* Under the choices, the students (or groups) whose work waits, by name:
     a click opens one (the strip of initials this replaced did). */
  // html-safe: names go through esc; ids are ours
  /** @param {string} cid @param {FvAssessment} a @param {string} sid @param {GraderState} g */
  function _waitingHtml(cid, a, sid, g) {
    var waiting = GraderWork.workCounts(cid, a.id, g.studentIds).ids.tograde;
    if (!waiting.length) return '';
    var byId = /** @type {Record<string, FvStudent>} */ ({});
    getStudents(cid).forEach(function (/** @type {FvStudent} */ s) {
      byId[s.id] = s;
    });
    var order = sortStudents(getStudents(cid), 'lastName').map(function (/** @type {FvStudent} */ s) {
      return s.id;
    });
    var units = groupGradingUnits(cid, a, order);
    var items = units
      ? units
          .filter(function (u) {
            return (u.linked || [u.sid]).some(function (/** @type {string | undefined} */ id) {
              return waiting.indexOf(id) >= 0;
            });
          })
          .map(function (u) {
            var ids = u.linked || [u.sid];
            var name = u.linked ? collabGroupLabel(u.group) : displayNameWithLast(byId[u.sid] || {});
            return { to: u.source || u.sid, name: name, here: ids.indexOf(sid) >= 0 };
          })
      : waiting.map(function (/** @type {string} */ id) {
          return { to: id, name: displayNameWithLast(byId[id] || {}), here: id === sid };
        });
    return (
      '<span class="grader-menu-sep" role="separator"></span><span class="grader-menu-head" role="presentation">' +
      (units ? 'Groups to Grade' : 'Students to Grade') +
      '</span>' +
      items
        .map(function (/** @type {{ to: string, name: string, here: boolean }} */ it) {
          return (
            '<button type="button" class="grader-menu-item grader-work-who" role="menuitem" data-grader="work-open" data-sid="' +
            esc(it.to) +
            '"' +
            (it.here ? ' aria-current="true"' : '') +
            '><span class="grader-menu-tick" aria-hidden="true"></span><span class="grader-menu-name">' +
            esc(it.name) +
            '</span></button>'
          );
        })
        .join('')
    );
  }

  /* A menu item's icon, in the tick's 16 px slot so icons and ticks line up, as the
     Assignments page's menus show theirs (Colin, Nov 30 2026: "where are the little icons"). */
  // html-safe: a fixed icon from LINE_ICONS
  // The work with a panel over its right side, in the app's line-icon style.
  var PANEL_ICON =
    '<svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="2.5" width="13" height="11" rx="2"/><rect x="8.5" y="4.5" width="4" height="7" rx="1"/></svg>';
  /** @param {keyof typeof LINE_ICONS} name */
  function _ic(name) {
    return '<span class="grader-menu-tick grader-menu-ic" aria-hidden="true">' + LINE_ICONS[name] + '</span>';
  }

  // html-safe: the line of names and the label go through esc
  /** @param {string} cid @param {string[]} waiting */
  function _returnAllHtml(cid, waiting) {
    return (
      '<button type="button" class="grader-menu-item grader-return-all" role="menuitem" data-grader="returnAll" title="' +
      esc(GradeState.draftsSentence(cid, waiting)) +
      '">' +
      _ic('send') +
      '<span class="grader-menu-name">' +
      esc(GradeState.returnNGraded(waiting.length)) +
      '</span></button>'
    );
  }

  /* What ⋯ holds for this piece and student: Print Rubrics (or Print
     Scores), and Unsubmit on one student's own work. Return N Graded is the
     Show menu's last item (Colin, Nov 29 2026). */
  // html-safe: ids are ours; labels are fixed words or go through esc
  /** @param {string} cid @param {FvAssessment} a @param {GraderState} g */
  function _moreItemsHtml(cid, a, g) {
    var html = '';
    if (!isDibelsScored(a)) {
      var hasRubric = a.rubricId && getRubricById(cid, a.rubricId);
      html +=
        '<button type="button" class="grader-menu-item grader-print" role="menuitem" data-action="printRubrics" data-aid="' +
        a.id +
        '">' +
        _ic('print') +
        '<span class="grader-menu-name">' +
        (!hasRubric && isPointsScored(a) ? 'Print Scores' : 'Print Rubrics') +
        '</span></button>';
    }
    // Each level's words under its button (RubricWords): ticked while they show.
    if (hasRubric && rubricStyle(hasRubric) === 'standard' && !(window.RubricScale && RubricScale.has(hasRubric)))
      html +=
        '<button type="button" class="grader-menu-item grader-words-item" role="menuitemcheckbox" aria-checked="false" data-rw="grader">' +
        _ic('rubric') +
        '<span class="grader-menu-name">Level Words</span><span class="grader-menu-check" aria-hidden="true"></span></button>';
    // The rubric over the work, keeping its whole width, or beside it (GraderDivider): ticked while over.
    if (g.workShell) {
      var over = !!g.work && g.work.place === 'over';
      html +=
        '<button type="button" class="grader-menu-item grader-place-item" role="menuitemcheckbox" aria-checked="' +
        over +
        '" data-place-toggle>' +
        '<span class="grader-menu-tick grader-menu-ic" aria-hidden="true">' +
        PANEL_ICON +
        '</span><span class="grader-menu-name">Rubric Over the Work</span>' +
        '<span class="grader-menu-check" aria-hidden="true"></span></button>';
    }
    if (g.work && g.work.canUnsubmit)
      html +=
        '<button type="button" class="grader-menu-item grader-work-unsubmit" role="menuitem" data-grader="work-unsubmit">' +
        _ic('trash') +
        '<span class="grader-menu-name">Unsubmit</span></button>';
    return html;
  }

  /* ⋯ after each click, redrawn only when it changes. */
  /** @param {HTMLElement} dialog @param {string} cid @param {FvAssessment} a @param {GraderState} g */
  function refreshMore(dialog, cid, a, g) {
    var wrap = /** @type {HTMLElement | null} */ (dialog.querySelector('.grader-more'));
    if (!wrap) return;
    var html = _moreItemsHtml(cid, a, g);
    if (g.moreHtml !== html) {
      g.moreHtml = html;
      // html-safe: built by _moreItemsHtml
      /** @type {HTMLElement} */ (wrap.querySelector('.grader-menu')).innerHTML = html;
    }
    wrap.hidden = !html;
    GraderFoot.arrange(dialog);
    GraderFoot.shortLevels(dialog);
  }

  /* ── Menus ───────────────────────────────────────────────────────── */

  /** @type {HTMLElement | null} */
  var _open = null;

  /** @param {HTMLElement} menu @returns {HTMLElement[]} */
  function _items(menu) {
    return Array.prototype.slice.call(menu.querySelectorAll('[role^="menuitem"]:not(:disabled)'));
  }

  /* The open menu shut. `refocus` gives its button the keys back. True when one was open. */
  /** @param {boolean} [refocus] */
  function closeMenu(refocus) {
    var menu = _open;
    _open = null;
    if (!menu || !menu.isConnected) return !!menu;
    menu.hidden = true;
    var btn = menu.parentElement && menu.parentElement.querySelector('[data-grader-menu]');
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      if (refocus) /** @type {HTMLElement} */ (btn).focus({ preventScroll: true });
    }
    return true;
  }

  /** @param {HTMLElement} btn */
  function _openMenu(btn) {
    var menu = /** @type {HTMLElement | null} */ (btn.parentElement && btn.parentElement.querySelector('.grader-menu'));
    if (!menu) return;
    closeMenu(false);
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    _open = menu;
    var items = _items(menu);
    var on = items.filter(function (it) {
      return it.getAttribute('aria-checked') === 'true';
    })[0];
    if (on || items[0]) (on || items[0]).focus({ preventScroll: true });
  }

  /* A click in the dialog: a menu's button opens or shuts it; a click on
     an item shuts the menu and goes on to the dialog's own handling; a
     click anywhere else shuts it. True when the click was only a menu's. */
  /** @param {MouseEvent} e */
  function onClick(e) {
    var t = /** @type {any} */ (e.target);
    var btn = t && t.closest ? t.closest('[data-grader-menu]') : null;
    if (btn) {
      var mine = _open && btn.parentElement && btn.parentElement.contains(_open);
      if (mine) closeMenu(true);
      else _openMenu(btn);
      return true;
    }
    if (_open && !(t && t.closest && _open.contains(t))) closeMenu(false);
    else if (_open) closeMenu(false);
    return false;
  }

  /* Keys while a menu is open: ↑ ↓ Home End move, Escape shuts it and
     gives its button the keys, Tab shuts it. True when the key was used. */
  /** @param {KeyboardEvent} e */
  function onKey(e) {
    if (!_open) return GraderTools.toolbarKey(e);
    if (e.key === 'Escape') {
      e.preventDefault();
      closeMenu(true);
      return true;
    }
    if (e.key === 'Tab') {
      closeMenu(false);
      return false;
    }
    var items = _items(_open);
    var i = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    /** @type {any} */ var next = null;
    if (e.key === 'ArrowDown') next = items[i < 0 ? 0 : (i + 1) % items.length];
    else if (e.key === 'ArrowUp') next = items[i < 0 ? items.length - 1 : (i - 1 + items.length) % items.length];
    else if (e.key === 'Home') next = items[0];
    else if (e.key === 'End') next = items[items.length - 1];
    else return false;
    e.preventDefault();
    if (next) next.focus();
    return true;
  }

  /* The rubric's name over the column: the rubric's own, or what the
     piece is graded by. */
  /** @param {string} cid @param {FvAssessment} a */
  function rubricName(cid, a) {
    var rubric = a.rubricId && getRubricById(cid, a.rubricId);
    if (rubric) return rubric.name || 'Rubric';
    if (isDibelsScored(a) || isPointsScored(a)) return '';
    return 'Competencies';
  }

  return {
    shellHtml: shellHtml,
    showMenuHtml: showMenuHtml,
    refreshMore: refreshMore,
    rubricName: rubricName,
    closeMenu: closeMenu,
    onClick: onClick,
    onKey: onKey,
    CHEVRON_RIGHT: CHEVRON_RIGHT,
  };
})();

window.GraderTop = GraderTop; // bridge until the classic files that read it import it
