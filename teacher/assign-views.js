// @ts-check
/* ── assign-views.js — the Assignments page's three views ──────────────
   Assess | Calendar | Bulk Edit, at the left of the toolbar after the class
   picker (Colin, Dec 2 2026: "Assess - Calendar - Bulk Edit"; "Keep it in";
   docs/decisions/2026-12-02-assignments-views-switch.md). Assess is the
   cards; Calendar is assign-calendar.js; Bulk Edit is assign-list.js. This
   control is the only way between them.

   "Switch, then button": a segmented switch where it fits; where it does
   not, one button naming the view ("Assess ▾") that opens a menu of the
   three, and + New Assessment reads "+ New" (its name stays New
   Assessment); where that still does not fit, the button's icon and ▾
   alone ("Try a narrower button"). Which one shows follows Assess, the
   tightest view (it alone has Show): fit() lays out, out of sight, the
   toolbar as Assess draws it with each in turn, at the width Assess has and
   with Show's counts at two digits ("Plan for two digits"), and the first
   that keeps it to one row shows. So on one window and font all three views show the
   same control, and it never changes as the teacher moves between them.
   It is worked out when the toolbar is drawn, before the page is painted,
   and again when the page's width or its fonts change.

   Moving between views keeps what each view keeps: the view per device
   (AssignList's fv-assign-view, AssignCalendar's fv-assign-calendar), the
   student list hidden in Calendar and Bulk Edit and back as it was in
   Assess (student-list-keep.js), the calendar's Undo for one visit, what
   Show had pressed. Focus goes to the switch's chosen view, or the button.
   Keys: Tab reaches the chosen view; ← → Home End move along the three;
   Return or Space opens one. The button's menu is CardMenu's.

   PageAssignments' render() draws the toolbar through draw(); the toolbar
   (assign-toolbar.js) asks html() and newHtml(); AssignShow.syncReturn,
   which adds or takes away To Return without a draw, tells returned();
   AssignList.listen adds listen()'s listeners. */
export const AssignViews = (function () {
  'use strict';

  var G = /** @type {any} */ (window);
  var ICONS = /** @type {Record<string, string>} */ (LINE_ICONS);
  var VIEWS = [
    { key: 'assess', label: 'Assess', icon: 'assess' },
    { key: 'calendar', label: 'Calendar', icon: 'calendar' },
    { key: 'bulk', label: 'Bulk Edit', icon: 'checklist' },
  ];
  var CONTROL = '.atb-views, .atb-view-wrap';

  // The control as last worked out: 'switch', 'button' (the view's icon,
  // name and ▾) or 'icon' (its icon and ▾ alone).
  var _kind = 'switch';
  // The page's class and To Return, from the toolbar's last draw or AssignShow.syncReturn since
  // (Show's options in Assess, for the fit worked out in Calendar and Bulk Edit).
  /** @type {{ cid: string, toReturn: any } | null} */
  var _last = null;
  /** @type {ResizeObserver | null} */
  var _watch = null;
  // What it watches: the toolbar's column and the toolbar, with the sizes last seen.
  /** @type {Element | null} */
  var _col = null;
  /** @type {Element | null} */
  var _tb = null;
  var _colW = -1;
  var _tbSize = '';

  function current() {
    if (G.AssignCalendar && G.AssignCalendar.on()) return 'calendar';
    if (G.AssignList && G.AssignList.on()) return 'bulk';
    return 'assess';
  }
  function narrow() {
    return _kind !== 'switch';
  }
  function kind() {
    return _kind;
  }
  /** @param {string} key */
  function _view(key) {
    return (
      VIEWS.filter(function (v) {
        return v.key === key;
      })[0] || VIEWS[0]
    );
  }

  /* ── Drawing ─────────────────────────────────────────────── */
  /* The words alone, as on the approved board. Like Show's, each holds room
     for its bold, so changing view moves nothing beside the switch (Colin,
     Dec 2 2026: "Plan for two digits"). */
  // html-safe: fixed words
  /** @param {string} now */
  function switchHtml(now) {
    return (
      '<div class="seg atb-views" role="tablist" aria-label="View">' +
      VIEWS.map(function (v) {
        var on = v.key === now;
        return (
          '<button type="button" class="seg-btn"' +
          G.segAttr(on, 'tab') +
          ' tabindex="' +
          (on ? '0' : '-1') +
          '" data-aview="' +
          v.key +
          '"><span class="atb-lab" data-t="' +
          v.label +
          '"><span>' +
          v.label +
          '</span></span></button>'
        );
      }).join('') +
      '</div>'
    );
  }

  /* The button: the view's icon and name, then ▾. All three names sit in
     one place, two of them out of sight, so the button keeps one width.
     Where that still takes Assess to two rows, the icon and ▾ alone
     (atb-view-icon), the name kept in its accessible name and its title. */
  // html-safe: fixed words and icons
  /** @param {string} now @param {boolean} [icon] */
  function buttonHtml(now, icon) {
    var cur = _view(now);
    var names = VIEWS.map(function (v) {
      return v === cur ? '<span>' + v.label + '</span>' : '<span aria-hidden="true">' + v.label + '</span>';
    }).join('');
    var items = VIEWS.map(function (v) {
      var on = v === cur;
      return (
        '<button type="button" role="menuitemradio" class="assess-menu-item atb-view-item" aria-checked="' +
        on +
        '" data-aview="' +
        v.key +
        '">' +
        ICONS[v.icon] +
        '<span>' +
        v.label +
        '</span>' +
        (on ? '<span class="atb-view-tick">' + ICONS.check + '</span>' : '') +
        '</button>'
      );
    }).join('');
    return (
      '<div class="assess-menu-wrap atb-view-wrap"><button type="button" class="tb-action-btn tb-action-grey atb-view-btn' +
      (icon ? ' atb-view-icon" title="View: ' + cur.label : '') +
      '" data-action="toggleCardMenu" data-atb="view" aria-haspopup="menu" aria-expanded="false" aria-label="View: ' +
      cur.label +
      '">' +
      ICONS[cur.icon] +
      '<span class="atb-view-lab">' +
      names +
      '</span>' +
      ICONS.down +
      '</button><div class="assess-menu" role="menu" aria-label="View" hidden>' +
      items +
      '</div></div>'
    );
  }

  /** The control as it should be drawn now. @param {{ cid: string, toReturn: any }} s the toolbar's state */
  function html(s) {
    _last = { cid: s.cid, toReturn: s.toReturn };
    return _controlHtml(_kind, current());
  }
  /** @param {string} k @param {string} now */
  function _controlHtml(k, now) {
    return k === 'switch' ? switchHtml(now) : buttonHtml(now, k === 'icon');
  }

  /* + New Assessment: "+ New" beside the button, still named New Assessment. */
  // html-safe: fixed words
  function newHtml() {
    return (
      '<button type="button" class="tb-action-btn atb-new-main" data-action="showNewForm"' +
      (_kind !== 'switch' ? ' aria-label="New Assessment">+ New' : '>+ New Assessment') +
      '</button>'
    );
  }

  /* ── Which one fits ──────────────────────────────────────── */
  /* The rows a toolbar's parts take (Show's slot is not a box of its own). */
  /** @param {Element} tb */
  function _rows(tb) {
    /** @type {Element[]} */
    var parts = [];
    Array.prototype.forEach.call(tb.children, function (/** @type {Element} */ k) {
      if (getComputedStyle(k).display === 'contents') parts.push.apply(parts, Array.prototype.slice.call(k.children));
      else parts.push(k);
    });
    var mids = parts
      .map(function (el) {
        return el.getBoundingClientRect();
      })
      .filter(function (r) {
        return r.width > 0 && r.height > 0;
      })
      .map(function (r) {
        return r.top + r.height / 2;
      });
    if (!mids.length) return 1;
    return Math.max.apply(null, mids) - Math.min.apply(null, mids) > 16 ? 2 : 1;
  }

  /* Whether Assess's toolbar holds control `k` on one row. A copy of the
     toolbar, out of sight, made as Assess draws it: that control, + New's
     words beside it, Show, and no class picker while the student list is
     beside the page; as wide as Assess has it (in Calendar and Bulk Edit the
     list's room is the toolbar's, so it is taken off again). Show's counts
     are measured at two digits at least (Colin, Dec 2 2026: "Plan for two
     digits"), so a count crossing 9 never changes the control. */
  /** @param {HTMLElement} tb @param {string} k */
  function _assessFits(tb, k) {
    var w = tb.getBoundingClientRect().width;
    if (!w || !tb.parentNode) return true;
    var layout = document.getElementById('page-layout');
    var listShown = !!layout && !layout.classList.contains('sidebar-hidden');
    var side = document.getElementById('gb-sidebar');
    if (listShown && side && G.StudentListKeep && G.StudentListKeep.held()) w -= side.offsetWidth;
    var copy = /** @type {HTMLElement} */ (tb.cloneNode(true));
    var ctl = copy.querySelector(CONTROL);
    // html-safe: built by switchHtml or buttonHtml
    if (ctl) ctl.outerHTML = _controlHtml(k, 'assess');
    var add = copy.querySelector('.atb-new-main');
    if (add) add.textContent = k === 'switch' ? '+ New Assessment' : '+ New';
    // In Assess, Show is measured as it stands; elsewhere it is drawn as Assess would draw it.
    var slot = current() === 'assess' ? null : copy.querySelector('.atb-show-slot');
    // html-safe: built by AssignShow.assessBarHtml
    if (slot && _last) slot.innerHTML = G.AssignShow.assessBarHtml(_last.cid, _last.toReturn);
    copy.querySelectorAll('.atb-show .atb-badge').forEach(function (n) {
      if (n.textContent.length < 2) n.textContent = '88';
    });
    var pick = copy.querySelector('.assess-course-select');
    if (pick && listShown) pick.remove();
    copy.style.cssText =
      'position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;box-sizing:border-box;width:' + w + 'px';
    copy.setAttribute('aria-hidden', 'true');
    tb.parentNode.appendChild(copy);
    var rows = _rows(copy);
    copy.remove();
    return rows < 2;
  }

  /* Draws the control that fits, in place: the switch, else the button,
     else the button's icon alone; + New's words with it. Focus on the old
     control moves to the new one. */
  function fit() {
    var tb = /** @type {HTMLElement | null} */ (document.querySelector('#page-toolbar-mount .assess-toolbar'));
    if (!tb || typeof tb.getBoundingClientRect !== 'function') return;
    _watchPage(tb);
    _kind = _assessFits(tb, 'switch') ? 'switch' : _assessFits(tb, 'button') ? 'button' : 'icon';
    var ctl = tb.querySelector(CONTROL);
    var drawn = !ctl
      ? ''
      : ctl.matches('.atb-views')
        ? 'switch'
        : ctl.querySelector('.atb-view-icon')
          ? 'icon'
          : 'button';
    if (!ctl || drawn === _kind) return;
    var had = ctl.contains(document.activeElement);
    // html-safe: built by switchHtml or buttonHtml
    ctl.outerHTML = _controlHtml(_kind, current());
    var add = tb.querySelector('.atb-new-main');
    if (add) {
      var full = _kind === 'switch';
      add.textContent = full ? '+ New Assessment' : '+ New';
      if (full) add.removeAttribute('aria-label');
      else add.setAttribute('aria-label', 'New Assessment');
    }
    if (had) focusControl();
  }

  /* Watched: the column the toolbar sits in, whose width follows the window
     and the student list (its height never follows the toolbar's rows), and
     the toolbar, whose rows follow its words (another font). A new width is
     fitted at once, before it is painted; the toolbar's own change on the
     next frame, so drawing the other control never starts a second round in
     the same one. */
  /** @param {HTMLElement} tb */
  function _watchPage(tb) {
    if (typeof ResizeObserver !== 'function') return;
    if (!_watch) _watch = new ResizeObserver(_resized);
    var col = tb.parentElement && tb.parentElement.parentElement;
    if (col && col !== _col) {
      if (_col) _watch.unobserve(_col);
      _col = col;
      _watch.observe(col);
    }
    if (tb !== _tb) {
      if (_tb) _watch.unobserve(_tb);
      _tb = tb;
      _watch.observe(tb);
    }
  }
  /** @param {Element | null} el */
  function _size(el) {
    var r = el ? el.getBoundingClientRect() : null;
    return r ? r.width + 'x' + r.height : '';
  }
  function _resized() {
    var w = _col ? _col.getBoundingClientRect().width : -1;
    if (Math.abs(w - _colW) >= 0.5) {
      _colW = w;
      fit();
      _tbSize = _size(_tb);
      return;
    }
    var now = _size(_tb);
    if (now === _tbSize) return;
    _tbSize = now;
    requestAnimationFrame(fit);
  }

  /* To Return moved without a draw (AssignShow.syncReturn): kept for the
     fit, which is worked out again. Only Assess's count is kept: the page
     counts the drafts on its cards, and Calendar and Bulk Edit draw none
     (moving to one draws the toolbar, with the count worked out afresh). */
  /** @param {string} cid @param {{ holds: boolean, total: number, pressed: boolean }} ret */
  function returned(cid, ret) {
    if (_last && _last.cid === cid && current() === 'assess') _last.toReturn = ret;
    fit();
  }

  /** PageAssignments' toolbar draw: KeepDom's patch, then the control that fits. @param {Element} mount @param {string} markup */
  function draw(mount, markup) {
    G.KeepDom.patch(mount, markup);
    fit();
  }

  /* ── Moving between views ────────────────────────────────── */
  function focusControl() {
    var el = /** @type {HTMLElement | null} */ (
      document.querySelector('.atb-views [aria-selected="true"], .atb-view-btn')
    );
    if (el) el.focus({ preventScroll: true });
  }

  /** @param {string} view 'assess', 'calendar' or 'bulk' */
  function go(view) {
    var now = current();
    if (view === now || _view(view).key !== view) return;
    // The calendar's Undo is for one visit.
    if (now === 'calendar' || view === 'calendar') G.AssignCalendarEdit.reset();
    if (view === 'calendar') G.AssignCalendar.setOn(true);
    else {
      if (now === 'calendar') G.AssignCalendar.setOn(false);
      G.AssignList.setView(view === 'bulk');
    }
    if (G.CardMenu) G.CardMenu.close();
    if (G.PageAssignments) G.PageAssignments.render();
    focusControl();
  }

  /** @param {MouseEvent} e */
  function _onClick(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    var el = t && t.closest ? /** @type {HTMLElement | null} */ (t.closest('.assess-toolbar [data-aview]')) : null;
    if (el) go(el.dataset.aview || '');
  }

  /* ← → Home End along the switch: the keyboard moves; Return or Space opens. */
  /** @param {KeyboardEvent} e */
  function _onKeydown(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    var tab = t && t.closest ? t.closest('.atb-views [role="tab"]') : null;
    if (!tab || e.defaultPrevented || ['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(e.key) < 0) return;
    var tabs = Array.prototype.slice.call(/** @type {Element} */ (tab.parentElement).querySelectorAll('[role="tab"]'));
    var at = tabs.indexOf(tab);
    var to = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : at + (e.key === 'ArrowRight' ? 1 : -1);
    e.preventDefault();
    var next = tabs[Math.max(0, Math.min(tabs.length - 1, to))];
    if (next) next.focus();
  }

  /** @param {(type: string, handler: (e: any) => void, options?: boolean) => void} add */
  function listen(add) {
    add('click', _onClick);
    add('keydown', _onKeydown);
  }

  if (typeof document !== 'undefined' && document.fonts && document.fonts.addEventListener)
    document.fonts.addEventListener('loadingdone', fit);

  return {
    VIEWS: VIEWS,
    current: current,
    narrow: narrow,
    kind: kind,
    html: html,
    newHtml: newHtml,
    returned: returned,
    draw: draw,
    fit: fit,
    go: go,
    focusControl: focusControl,
    listen: listen,
  };
})();

window.AssignViews = AssignViews; // bridge until the classic files that read it import it
