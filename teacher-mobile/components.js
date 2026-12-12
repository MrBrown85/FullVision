// @ts-check
/* m-components.js — Shared iOS-style mobile UI components */

export const MComponents = (function () {
  'use strict';

  /* ── SVG Icons (SF Symbols style) ──────────────────────────── */
  var ICONS = {
    chevronLeft:
      '<svg width="13" height="20" viewBox="0 0 13 20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 2L3 10l8 8"/></svg>',
    chevronRight:
      '<svg class="m-cell-chevron" width="8" height="13" viewBox="0 0 8 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 1l5.5 5.5L1 12"/></svg>',
    plus: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    settings:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>',
    sort: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="15" y2="12"/><line x1="3" y1="18" x2="9" y2="18"/></svg>',
    more: '<svg width="16" height="4" viewBox="0 0 16 4" aria-hidden="true"><circle cx="2" cy="2" r="1.8" fill="currentColor"/><circle cx="8" cy="2" r="1.8" fill="currentColor"/><circle cx="14" cy="2" r="1.8" fill="currentColor"/></svg>',
  };

  /* ── Avatar helper ─────────────────────────────────────────── */
  /**
   * @param {string} id
   * @returns {string}
   */
  function avatarColor(id) {
    var hash = 0;
    for (var i = 0; i < id.length; i++) hash = (hash << 5) - hash + id.charCodeAt(i);
    return _AVATAR_COLORS[Math.abs(hash) % _AVATAR_COLORS.length];
  }

  /**
   * @param {FvStudent} st
   * @returns {string}
   */
  function avatarInitials(st) {
    var first = (st.preferred || st.firstName || '').charAt(0);
    var last = (st.lastName || '').charAt(0);
    return (first + last).toUpperCase();
  }

  /* ── Navigation Bar ────────────────────────────────────────── */
  /**
   * @param {McNavOpts} opts
   * @returns {string}
   */
  function navBar(opts) {
    var back = '';
    if (opts.backLabel) {
      // `backIconOnly`: the chevron alone; the label is what a screen reader says.
      back = opts.backIconOnly
        ? '<button class="m-nav-bar-back" data-action="m-back" aria-label="' +
          _esc(opts.backLabel) +
          '">' +
          ICONS.chevronLeft +
          '</button>'
        : '<button class="m-nav-bar-back" data-action="m-back">' +
          ICONS.chevronLeft +
          '<span>' +
          _esc(opts.backLabel) +
          '</span></button>';
    }
    var actions = '';
    if (opts.rightHTML) {
      actions = '<div class="m-nav-bar-actions">' + opts.rightHTML + '</div>';
    }
    var subtitle = opts.subtitle
      ? '<div style="font-size:12px;color:var(--text-3);font-weight:400">' + _esc(opts.subtitle) + '</div>'
      : '';
    var title = _esc(opts.title);
    // `titleAction`: the title is a button (the grader's name opens the class list).
    if (opts.titleAction)
      title =
        '<button type="button" class="m-nav-title-btn" data-action="' +
        opts.titleAction +
        '"><span class="m-nav-title-text">' +
        title +
        '</span><svg width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg></button>';
    // `compact`: the title shows in the bar at rest (no large title below).
    return (
      '<div class="m-nav-bar' +
      (opts.compact ? ' m-nav-bar-compact' : '') +
      '" id="m-nav-bar-' +
      (opts.id || 'main') +
      '">' +
      '<div class="m-nav-bar-inner">' +
      back +
      '<h1 class="m-nav-bar-title-inline">' +
      title +
      subtitle +
      '</h1>' +
      actions +
      '</div></div>'
    );
  }

  /* The top bar of each tab's first screen, as the student page's header: the
     open class's name at the left with a chevron (a tap opens the class list),
     the Demo pill after it (Demo Mode only), the sync dot and ⋯ at the right.
     ⋯ opens Settings. The sync dot is the only place a sync problem shows.
     opts.id names the bar; opts.rightHTML adds a button before the dot. */
  /**
   * @param {string} cid
   * @param {McTabOpts} [opts]
   * @returns {string}
   */
  function tabBar(cid, opts) {
    opts = opts || {};
    var course = (typeof COURSES !== 'undefined' && cid && COURSES[cid]) || null;
    var name = course && course.name ? course.name : 'FullVision';
    var several = typeof getPickerCourses === 'function' && getPickerCourses(cid).length > 1;
    var demo = typeof isDemoMode === 'function' && isDemoMode();
    var chevron =
      '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    var title = several
      ? '<button type="button" class="m-tabbar-class" data-action="m-class-switch" aria-label="' +
        _esc(name) +
        ', choose a class"><span class="m-tabbar-name">' +
        _esc(name) +
        '</span>' +
        chevron +
        '</button>'
      : '<h1 class="m-tabbar-class"><span class="m-tabbar-name">' + _esc(name) + '</span></h1>';
    return (
      '<div class="m-nav-bar m-tabbar" id="m-nav-bar-' +
      (opts.id || 'main') +
      '"><div class="m-tabbar-inner">' +
      title +
      (demo
        ? '<button type="button" class="m-tabbar-demo" data-action="m-demo-menu" aria-haspopup="dialog" aria-label="Demo Mode">Demo</button>'
        : '') +
      '<div class="m-tabbar-right">' +
      (opts.rightHTML || '') +
      syncDot() +
      '<button type="button" class="m-tabbar-more" data-action="m-settings" aria-label="More">' +
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>' +
      '</button></div></div></div>'
    );
  }

  /* The sync dot, as every phone bar carries it. data.js sets its colour
     and words; a tap says them (a phone has no hover) and, when red, tries
     again (showSyncTip). */
  /**
   * @returns {string}
   */
  function syncDot() {
    return (
      '<button type="button" class="m-sync" data-action="m-sync-dot" aria-label="Sync Status">' +
      '<span class="tb-sync-dot idle" id="sync-indicator-dot" role="status" title="All changes saved" aria-label="All changes saved"></span>' +
      '</button>'
    );
  }

  /* The sync dot's words under it for four seconds, as the desktop's
     hover title shows them; a red dot also tries again (data.js). Plain
     text, and only on the dot: sync problems show nowhere else. */
  var _syncTipTimer = /** @type {number | null} */ (null);
  /**
   * @param {HTMLElement} btn
   */
  function showSyncTip(btn) {
    var dot = /** @type {HTMLElement | null} */ (btn.querySelector('.tb-sync-dot'));
    if (!dot) return;
    if (/\berror\b/.test(dot.className) && typeof window.retryFromSyncDot === 'function') window.retryFromSyncDot();
    var tip = /** @type {Element} */ (btn.querySelector('.m-sync-tip'));
    if (!tip) {
      tip = document.createElement('span');
      tip.className = 'm-sync-tip';
      btn.appendChild(tip);
    }
    tip.textContent = dot.title || 'All changes saved';
    if (_syncTipTimer) clearTimeout(_syncTipTimer);
    _syncTipTimer = setTimeout(function () {
      if (tip.parentNode) tip.parentNode.removeChild(tip);
    }, 4000);
  }

  /* ── Sheet (present / dismiss) ─────────────────────────────── */
  /** @type {(() => void) | null} */
  var _sheetCloseCallback = null;

  /**
   * @param {string} html
   * @param {McSheetOpts} [opts]
   */
  function presentSheet(html, opts) {
    opts = opts || {};
    var backdrop = /** @type {HTMLElement} */ (document.getElementById('m-sheet-backdrop'));
    var container = /** @type {HTMLElement} */ (document.getElementById('m-sheet-container'));
    // opts.action: an action sheet, its cards floating over the screen (the
    // board "Grade Tab, Row Menu"); the content draws its own cards.
    var halfClass = (opts.half ? ' m-sheet-half' : '') + (opts.action ? ' m-sheet-action' : '');
    // html-safe: every presentSheet caller (tab-observe, tab-grade, tab-students, card-widget-editor, card-widgets commentSheetHtml, shell settings) builds html with MC.esc on its text.
    container.innerHTML =
      '<div class="m-sheet' +
      halfClass +
      '">' +
      '<div class="m-sheet-handle" role="button" tabindex="0" aria-label="Dismiss sheet"></div>' +
      '<div class="m-sheet-content">' +
      html +
      '</div></div>';
    backdrop.classList.remove('u-hidden');
    _sheetCloseCallback = opts.onClose || null;
    requestAnimationFrame(function () {
      backdrop.classList.add('m-sheet-visible');
      /** @type {HTMLElement} */ (container.querySelector('.m-sheet')).classList.add('m-sheet-visible');
    });
    backdrop.onclick = dismissSheet;
    var handle = /** @type {HTMLElement | null} */ (container.querySelector('.m-sheet-handle'));
    if (handle) {
      handle.onclick = dismissSheet;
      handle.onkeydown = function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          dismissSheet();
        }
      };
    }
    _bindSheetSwipe(/** @type {HTMLElement | null} */ (container.querySelector('.m-sheet')));
  }

  /**
   * @param {HTMLElement | null} sheet
   */
  function _bindSheetSwipe(sheet) {
    if (!sheet) return;
    var startY = 0,
      dy = 0,
      dragging = false,
      startT = 0;
    var DISMISS_THRESHOLD = 80;
    var FLICK = 0.5; // px/ms
    var backdrop = document.getElementById('m-sheet-backdrop');

    sheet.addEventListener(
      'touchstart',
      function (e) {
        // Only allow swipe from handle area or when content is scrolled to top
        var content = sheet.querySelector('.m-sheet-content');
        var isHandle = /** @type {HTMLElement} */ (e.target).closest('.m-sheet-handle');
        if (!isHandle && content && content.scrollTop > 0) return;
        startY = e.touches[0].clientY;
        startT = Date.now();
        dy = 0;
        dragging = false;
      },
      { passive: true },
    );

    sheet.addEventListener(
      'touchmove',
      function (e) {
        if (startY === 0) return;
        dy = e.touches[0].clientY - startY;
        if (!dragging && dy > 10) {
          dragging = true;
          sheet.style.transition = 'none';
          if (backdrop) backdrop.style.transition = 'none';
        }
        if (!dragging) return;
        e.preventDefault();
        if (dy > 0) {
          sheet.style.transform = 'translateY(' + dy + 'px)';
          if (backdrop) backdrop.style.opacity = String(Math.max(0, 1 - dy / sheet.offsetHeight));
        } else {
          // Pulling up gives a little, then holds.
          sheet.style.transform = 'translateY(' + dy * 0.15 + 'px)';
        }
      },
      { passive: false },
    );

    sheet.addEventListener(
      'touchend',
      function () {
        if (!dragging) {
          startY = 0;
          return;
        }
        sheet.style.transition = '';
        if (backdrop) {
          backdrop.style.transition = '';
          backdrop.style.opacity = '';
        }
        var velocity = dy / Math.max(Date.now() - startT, 1);
        if (dy > DISMISS_THRESHOLD || (dy > 20 && velocity > FLICK)) {
          sheet.style.transform = '';
          dismissSheet();
        } else {
          sheet.style.transform = 'translateY(0)';
        }
        startY = 0;
        dy = 0;
        dragging = false;
      },
      { passive: true },
    );
  }

  function dismissSheet() {
    var backdrop = /** @type {HTMLElement} */ (document.getElementById('m-sheet-backdrop'));
    var container = /** @type {HTMLElement} */ (document.getElementById('m-sheet-container'));
    var sheet = container.querySelector('.m-sheet');
    if (sheet) sheet.classList.remove('m-sheet-visible');
    backdrop.classList.remove('m-sheet-visible');
    setTimeout(function () {
      backdrop.classList.add('u-hidden');
      container.innerHTML = '';
      if (_sheetCloseCallback) {
        _sheetCloseCallback();
        _sheetCloseCallback = null;
      }
    }, 240);
  }

  /* ── Confirm sheet ─────────────────────────────────────────────
     A question in a sheet, as Back to Group Grade asks: a title, one line
     that says what will happen, the action and Cancel. It is a dialog to a
     screen reader, the focus starts on Cancel and Tab stays inside. Escape,
     the handle and a tap outside cancel (shell.js and presentSheet), and
     Cancel gives the focus back to `from`, the control that asked. `onOk`
     runs when the action is pressed. (S1-F3) `cancelLabel` names Cancel
     otherwise (Unsubmit's Keep It). */
  /**
   * @param {string} title
   * @param {string} message
   * @param {string} okLabel
   * @param {() => void} onOk
   * @param {HTMLElement | null} [from]
   * @param {string} [cancelLabel]
   */
  // html-safe: title, message, okLabel and cancelLabel go through _esc.
  function confirmSheet(title, message, okLabel, onOk, from, cancelLabel) {
    var done = false;
    presentSheet(
      '<div class="m-group-sheet m-confirm-sheet" role="dialog" aria-modal="true" aria-labelledby="m-confirm-title" aria-describedby="m-confirm-text">' +
        '<div class="m-group-sheet-title is-question" id="m-confirm-title">' +
        _esc(title) +
        '</div>' +
        '<p class="m-group-sheet-text" id="m-confirm-text">' +
        _esc(message) +
        '</p>' +
        '<button type="button" class="m-group-sheet-btn m-confirm-ok">' +
        _esc(okLabel) +
        '</button>' +
        '<button type="button" class="m-group-sheet-btn m-group-sheet-cancel" data-action="m-sheet-cancel">' +
        _esc(cancelLabel || 'Cancel') +
        '</button>' +
        '</div>',
      {
        half: true,
        onClose: function () {
          if (!done && from && from.isConnected && typeof from.focus === 'function')
            from.focus({ preventScroll: true });
        },
      },
    );
    var box = /** @type {HTMLElement | null} */ (document.querySelector('#m-sheet-container .m-confirm-sheet'));
    if (!box) return;
    var ok = /** @type {HTMLElement} */ (box.querySelector('.m-confirm-ok'));
    var cancel = /** @type {HTMLElement} */ (box.querySelector('.m-group-sheet-cancel'));
    ok.onclick = function () {
      if (done) return;
      done = true;
      dismissSheet();
      onOk();
    };
    // Tab and Shift+Tab go between the two buttons and nowhere else.
    box.onkeydown = function (e) {
      if (e.key !== 'Tab') return;
      e.preventDefault();
      (document.activeElement === cancel ? ok : cancel).focus();
    };
    cancel.focus({ preventScroll: true });
  }

  /* ── Toast ──────────────────────────────────────────────────── */
  var _toastTimer = /** @type {number | null} */ (null);

  /**
   * @param {string} message
   * @param {McToastOpts} [opts]
   */
  function showToast(message, opts) {
    opts = opts || {};
    var el = /** @type {HTMLElement} */ (document.getElementById('m-toast'));
    var undoBtn = opts.onUndo ? '<button class="m-toast-undo" data-action="m-toast-undo">Undo</button>' : '';
    if (_toastOutTimer) clearTimeout(_toastOutTimer);
    el.innerHTML = '<div class="m-toast-item"><span>' + _esc(message) + '</span>' + undoBtn + '</div>';
    _placeToast(el);
    // `low`: over the tab bar, so it covers nothing on the screen above it (grade.css).
    el.classList.toggle('m-toast-low', !!opts.low);
    if (opts.onUndo) {
      /** @type {HTMLElement} */ (el.querySelector('[data-action="m-toast-undo"]')).onclick = function () {
        /** @type {() => void} */ (opts.onUndo)();
        hideToast();
      };
    }
    if (_toastTimer) clearTimeout(_toastTimer);
    _toastTimer = setTimeout(hideToast, opts.duration || 5000);
  }

  /* On a screen with the + button the toast sits 12 px above the button and
     over it, so Undo is never under it. Elsewhere it stays above the tab bar. */
  /**
   * @param {HTMLElement} el
   */
  function _placeToast(el) {
    var fab = Array.prototype.find.call(document.querySelectorAll('.m-fab'), function (f) {
      return f.getBoundingClientRect().width > 0 && getComputedStyle(f).visibility !== 'hidden';
    });
    el.classList.toggle('m-toast-over-fab', !!fab);
    el.style.bottom = fab ? window.innerHeight - fab.getBoundingClientRect().top + 12 + 'px' : '';
  }

  var _toastOutTimer = /** @type {number | null} */ (null);
  function hideToast() {
    if (_toastTimer) clearTimeout(_toastTimer);
    var el = /** @type {HTMLElement} */ (document.getElementById('m-toast'));
    var item = /** @type {HTMLElement} */ (el.querySelector('.m-toast-item'));
    if (!item) return;
    item.classList.add('m-toast-out');
    if (_toastOutTimer) clearTimeout(_toastOutTimer);
    _toastOutTimer = setTimeout(function () {
      if (item.parentNode) item.parentNode.removeChild(item);
    }, 200);
  }

  /* ── Scroll → large title collapse ─────────────────────────── */
  /**
   * @param {HTMLElement} screenEl
   * @param {string} navBarId
   */
  function setupScrollTitle(screenEl, navBarId) {
    var content = /** @type {HTMLElement} */ (screenEl.querySelector('.m-screen-content'));
    var navBar = /** @type {HTMLElement} */ (document.getElementById(navBarId));
    if (!content || !navBar) return;
    content.addEventListener(
      'scroll',
      function () {
        if (content.scrollTop > 10) {
          navBar.classList.add('m-nav-bar-scrolled');
        } else {
          navBar.classList.remove('m-nav-bar-scrolled');
        }
      },
      { passive: true },
    );
  }

  /* ── Haptic feedback (best-effort) ─────────────────────────── */
  function haptic() {
    if (navigator.vibrate) navigator.vibrate(10);
  }

  /* ── Relative time ─────────────────────────────────────────── */
  /**
   * @param {string} isoStr
   * @returns {string}
   */
  function relativeTime(isoStr) {
    var d = new Date(isoStr);
    var now = new Date();
    var diff = now.getTime() - d.getTime();
    var mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return mins + 'm ago';
    var hrs = Math.floor(mins / 60);
    if (hrs < 24) return hrs + 'h ago';
    // Past a day, the day as every list words it (bulletins-model.js): Yesterday, the weekday, then "Fri, Dec 4".
    return /** @type {any} */ (window).MBulletinsModel.dayLabel(isoStr);
  }

  /**
   * @param {string} dateStr
   * @returns {string}
   */
  function dateGroupLabel(dateStr) {
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var d;
    // Parse YYYY-MM-DD as a local calendar date. new Date('YYYY-MM-DD')
    // is interpreted as UTC and shifts backward in western time zones.
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) {
      var parts = dateStr.split('-');
      d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    } else {
      d = new Date(dateStr);
    }
    d.setHours(0, 0, 0, 0);
    var diff = Math.round((today.getTime() - d.getTime()) / 86400000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    if (diff < 7) return 'This week';
    return 'Earlier';
  }

  /* ── HTML escape ───────────────────────────────────────────── */
  /* shared/html.js's esc, under the name the phone code has always used. */
  /**
   * @param {unknown} str
   * @returns {string}
   */
  function _esc(str) {
    return esc(str);
  }

  /* ── Proficiency color (CSS var resolved) ──────────────────── */
  /**
   * @param {number} level
   * @returns {string}
   */
  function profBg(level) {
    return PROF_COLORS[/** @type {ProfLevel} */ (roundLevel(level))] || PROF_COLORS[0];
  }

  /* ── Offline detection ─────────────────────────────────────── */
  function setupOfflineDetection() {
    function update() {
      var banner = document.getElementById('m-offline-banner');
      if (banner) banner.style.display = navigator.onLine ? 'none' : '';
    }
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    update();
  }

  /* ── Public API ─────────────────────────────────────────────── */
  /* How many of a student's assessments in the class's chosen term have a
     score (points, a level or Complete/Incomplete): the student screen's
     "N Scored" and the card's growth line read this one count. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @returns {number}
   */
  function scoredAssessmentCount(cid, sid) {
    return /** @type {FvAssessment[]} */ (getAssignedAssessments(cid)).filter(function (a) {
      if (typeof assessmentInYearToDate === 'function' && !assessmentInYearToDate(cid, a)) return false;
      var kind = assessmentCellValue(cid, sid, a).kind;
      return kind === 'points' || kind === 'level' || kind === 'complete';
    }).length;
  }

  /* ── The level buttons and Fine-tune (the board "Phone Speed Grader With
     Photos") ──────────────────────────────────────────────────────────
     A criterion's or competency's four levels, each its figure over its
     word (1 Emerging … 4 Extending; in a Letter class too), in the class's
     level order; the chosen one carries its + or − ("2+"). Under them,
     Fine-tune <level>: − Minus and + Plus, greyed out with no level. Every
     level row of the phone grader is drawn here, the classic grader's and
     the grader with photos', so they look the same. A level's word is
     scoreLevelText's and its figure formatScoreLevel's (shared/constants.js).
     opts: order (levelOrderFor), level (whole, 0 for none), mod, mixed
     (competencies that disagree: the lowest, outlined, no + or −), action,
     attrs (the data attributes every button carries; ids are ours). */
  // html-safe: levels are numbers, words constants, attrs ours
  // "PRF", and "PRF +" on the chosen level: what the grader's track reads.
  /**
   * @param {number} lv
   * @param {number} mod
   * @returns {string}
   */
  function _levelCode(lv, mod) {
    return levelCode(lv) + (mod ? ' ' + scoreModSuffix(mod) : '');
  }

  /**
   * @param {McLevelOpts} opts
   * @returns {string}
   */
  function levelButtonsHTML(opts) {
    var mod = opts.mixed ? 0 : opts.mod;
    return opts.order
      .map(function (lv) {
        var on = opts.level === lv;
        var fig = on ? formatScoreLevel(lv, mod) : String(lv);
        return (
          '<button class="m-score-btn m-level-btn' +
          (on ? ' m-score-active' : '') +
          (on && opts.mixed ? ' m-score-mixed' : '') +
          '" data-action="' +
          opts.action +
          '" data-score="' +
          lv +
          '"' +
          opts.attrs +
          ' aria-label="' +
          fig +
          ', ' +
          scoreLevelText(lv) +
          '"><span class="m-level-code">' +
          _levelCode(lv, on ? mod : 0) +
          '</span></button>'
        );
      })
      .join('');
  }

  // A row's buttons after a save, without drawing the row again; `mixed` as levelButtonsHTML draws it.
  /**
   * @param {NodeListOf<Element>} btns
   * @param {number} level
   * @param {number} mod
   * @param {boolean} [mixed]
   */
  function paintLevelButtons(btns, level, mod, mixed) {
    if (mixed) mod = 0;
    btns.forEach(function (btn) {
      var lv = parseInt(/** @type {string} */ (btn.getAttribute('data-score')), 10);
      var on = level === lv;
      var fig = on ? formatScoreLevel(lv, mod) : String(lv);
      btn.classList.toggle('m-score-active', on);
      btn.classList.toggle('m-score-mixed', on && !!mixed);
      btn.setAttribute('aria-label', fig + ', ' + scoreLevelText(lv));
      var code = btn.querySelector('.m-level-code');
      if (code) code.textContent = _levelCode(lv, on ? mod : 0);
    });
  }

  // "Fine-tune Proficient"; with no level, "Fine-tune <the row's name>".
  /**
   * @param {number} level
   * @param {string} [name]
   * @returns {string}
   */
  function fineTuneLabel(level, name) {
    return 'Fine-tune ' + (scoreLevelText(level) || name || 'level');
  }

  // − Minus and + Plus. 1− and 4+ don't exist, so those are greyed out too.
  /**
   * @param {number} level
   * @param {number} mod
   * @returns {string}
   */
  // html-safe: fixed markup; m is -1 or 1 and scoreModSuffix returns '+' or '−'.
  function fineTuneButtonsHTML(level, mod) {
    return [-1, 1]
      .map(function (m) {
        var allowed = level > 0 && normalizeScoreMod(level, m) === m;
        var on = allowed && mod === m;
        return (
          '<button class="m-mod-btn' +
          (on ? ' m-mod-active' : '') +
          '" data-action="m-grade-mod" data-mod="' +
          m +
          '" aria-pressed="' +
          on +
          '"' +
          (allowed ? '' : ' disabled') +
          '><span class="m-mod-sign" aria-hidden="true">' +
          scoreModSuffix(m) +
          '</span>' +
          // The sign alone shows; the word is still read out.
          '<span class="m-sr">' +
          (m > 0 ? 'Plus' : 'Minus') +
          '</span>' +
          '</button>'
        );
      })
      .join('');
  }

  return {
    syncDot: syncDot,
    showSyncTip: showSyncTip,
    levelButtonsHTML: levelButtonsHTML,
    paintLevelButtons: paintLevelButtons,
    fineTuneLabel: fineTuneLabel,
    fineTuneButtonsHTML: fineTuneButtonsHTML,
    scoredAssessmentCount: scoredAssessmentCount,
    ICONS: ICONS,
    avatarColor: avatarColor,
    avatarInitials: avatarInitials,
    navBar: navBar,
    tabBar: tabBar,
    presentSheet: presentSheet,
    dismissSheet: dismissSheet,
    confirmSheet: confirmSheet,
    showToast: showToast,
    hideToast: hideToast,
    setupScrollTitle: setupScrollTitle,
    haptic: haptic,
    relativeTime: relativeTime,
    dateGroupLabel: dateGroupLabel,
    esc: _esc,
    profBg: profBg,
    setupOfflineDetection: setupOfflineDetection,
  };
})();

window.MComponents = MComponents; // bridge until the classic files that read it import it
