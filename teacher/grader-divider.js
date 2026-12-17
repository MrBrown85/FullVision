// @ts-check
/* grader-divider.js — The rubric's edge in the grader (Colin, Nov 30 2026:
   "it would be good to have it drag and cover the work over top of the
   work so I can keep it full wide OR drag and resize the work in the left.
   That would also really help on iPads").

   - The handle on the rubric's edge drags it to any width from 400 px to 70%
     of the grader, with a mouse, a pen or a finger; a click without a drag
     still swaps the large and small sizes (and lets a dragged width go).
   - ⋯ › Rubric Over the Work: off, the rubric sits beside the work, which
     is resized and refits; on, it floats over the right of the work, which
     keeps its whole width underneath.
   - The width and the choice are kept on this device. An iPad held on its
     side opens Over; held upright the work stays above the scoring
     (teacher/tablet.css), where neither applies. */

export const GraderDivider = (function () {
  'use strict';

  var WIDTH_KEY = 'fv-grader-rubric-w-'; // + beside or over: a width for each
  var PLACE_KEY = 'fv-grader-rubric-place';
  var MIN = 400;
  var MAX_SHARE = 0.7;
  var WORK_BESIDE = 540; // the work never narrower than its bar needs, Beside
  var WORK_OVER = 360; // Over, at least this much of the work stays in view
  var SMALL = 464;

  /** @typedef {import('../types/strict/L0-07').L007DivWork} DivWork */
  /** @typedef {import('../types/strict/L0-07').L007DivDialog} DivDialog */
  /** @typedef {import('../types/strict/L0-07').L007DivHandle} DivHandle */
  /** @typedef {import('../types/strict/L0-07').L007DivCol} DivCol */
  /** @typedef {import('../types/strict/L0-07').L007DivDrag} DivDrag */

  /** @param {string} key @param {unknown} value */
  function _write(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, String(value));
    } catch (e) {
      /* kept for this dialog only */
    }
  }

  /* The widths dragged to, Beside and Over, or null for the large or small size. */
  function widthsSaved() {
    /** @type {Record<string, number | null>} */
    var out = {};
    ['beside', 'over'].forEach(function (/** @type {string} */ p) {
      var n = Math.round(Number(_read(WIDTH_KEY + p)));
      out[p] = n >= MIN ? n : null;
    });
    return out;
  }
  /* Beside or Over: the kept choice; else Over on an iPad on its side. */
  function placeSaved() {
    var p = _read(PLACE_KEY);
    if (p === 'beside' || p === 'over') return p;
    var tablet = document.documentElement.classList.contains('fv-tablet');
    return tablet && window.innerWidth >= 1100 ? 'over' : 'beside';
  }

  // The widest the rubric may be: Beside, 70% and the work's room; Over, the work's room in view.
  /** @param {DivDialog} dialog @param {string} place */
  function _max(dialog, place) {
    var d = dialog.getBoundingClientRect().width;
    return place === 'over' ? d - WORK_OVER - 16 : Math.min(d * MAX_SHARE, d - WORK_BESIDE);
  }
  /** @param {DivDialog} dialog @param {string} place @param {number} px */
  function _clamp(dialog, place, px) {
    var max = _max(dialog, place);
    return Math.round(Math.max(Math.min(MIN, max), Math.min(max, px)));
  }
  /** @param {DivDialog} dialog */
  function _now(dialog) {
    var col = dialog.querySelector('.grader-panel-col');
    return col ? Math.round(col.getBoundingClientRect().width) : MIN;
  }
  // The work laid out top to bottom (an iPad upright, a narrow window): no edge to drag.
  /** @param {DivDialog} dialog */
  function _stacked(dialog) {
    var split = dialog.querySelector('.grader-split');
    return !!split && getComputedStyle(split).gridTemplateRows.trim().split(/\s+/).length > 1;
  }
  /** @param {string} place @param {number} px */
  function _cssWidth(place, px) {
    return place === 'over'
      ? 'min(' + px + 'px, calc(100% - ' + (WORK_OVER + 16) + 'px))'
      : 'min(' + px + 'px, ' + MAX_SHARE * 100 + '%, calc(100% - ' + WORK_BESIDE + 'px))';
  }

  /* The dialog drawn as the work state says: the place, its width, the
     ⋯ menu's Rubric Over the Work and the handle's values. */
  /** @param {DivDialog | null} dialog @param {DivWork | null} w */
  function apply(dialog, w) {
    if (!dialog || !w) return;
    var before = dialog._placeDrawn;
    dialog._graderWork = w;
    if (!w.widths) w.widths = { beside: null, over: null };
    var px = w.widths[w.place];
    dialog.classList.toggle('is-over', w.place === 'over');
    if (px) dialog.style.setProperty('--rubric-w', _cssWidth(w.place, px));
    else dialog.style.removeProperty('--rubric-w');
    dialog.querySelectorAll('[data-place-toggle]').forEach(function (/** @type {Element} */ b) {
      b.setAttribute('aria-checked', String(w.place === 'over'));
    });
    _bind(dialog, w);
    _values(dialog, w);
    var work = /** @type {HTMLElement | null} */ (dialog.querySelector('.grader-work'));
    if (window.GraderTools && work) GraderTools.fitBars(work);
    _watchCol(dialog, work);
    // A new place or width: the pages fit the room they now have (Over with Whole Page or Side by Side).
    dialog._placeDrawn = w.place + '|' + px;
    if (before && before !== dialog._placeDrawn && window.GraderView) GraderView.layout(dialog, w, { hold: true });
  }

  /* Over, the rubric's own width (gliding to a size, or opening) is what
     the bars fit beside: they fit again as it changes. */
  /** @param {DivDialog} dialog @param {HTMLElement | null} work */
  function _watchCol(dialog, work) {
    var col = /** @type {DivCol | null} */ (dialog.querySelector('.grader-panel-col'));
    if (!col || !work || col._fitWatched || typeof ResizeObserver !== 'function') return;
    col._fitWatched = true;
    new ResizeObserver(function () {
      if (dialog.classList.contains('is-over') && work.isConnected) GraderTools.fitBars(work);
    }).observe(col);
  }

  // The handle is a separator with its width: the size it is, and its limits.
  /** @param {DivDialog} dialog @param {DivWork} w */
  function _values(dialog, w) {
    var h = /** @type {DivHandle | null} */ (dialog.querySelector('.grader-handle'));
    if (!h || !dialog.isConnected) return;
    var now = _now(dialog);
    h.setAttribute('aria-valuemin', String(MIN));
    h.setAttribute('aria-valuemax', String(Math.round(_max(dialog, w.place))));
    h.setAttribute('aria-valuenow', String(now));
    var size = w.widths[w.place] ? 'Dragged' : w.focus ? 'Small' : 'Large';
    h.setAttribute('aria-valuetext', size + ', ' + now + ' pixels');
    // Gliding to a new size: say the size it lands at.
    if (dialog.classList.contains('rubric-glide') && !h._again) {
      h._again = setTimeout(function () {
        /** @type {DivHandle} */ (h)._again = null;
        _values(dialog, w);
      }, 260);
    }
  }

  /** @param {DivDialog} dialog @param {DivWork} w0 */
  function _bind(dialog, w0) {
    var handle = /** @type {DivHandle | null} */ (dialog.querySelector('.grader-handle'));
    var work = function () {
      return _work(dialog) || w0;
    };
    if (!dialog._placeBound) {
      dialog._placeBound = true;
      _bindPlace(dialog, work);
    }
    if (!handle || handle._divider) return;
    handle._divider = true;
    _bindDrag(dialog, handle, work);
    _bindClick(dialog, handle, work);
    _bindKeys(dialog, handle, work);
  }

  // A width kept for the place: on the work state, on this device, and drawn.
  /** @param {DivDialog} dialog @param {DivWork} w @param {number} px */
  function _keep(dialog, w, px) {
    w.widths[w.place] = _clamp(dialog, w.place, px);
    _write(WIDTH_KEY + w.place, w.widths[w.place]);
    apply(dialog, w);
  }

  /* Pointer on the handle: a drag follows it one to one, with nothing
     eased; let go, the rubric stays where it was let go (or at the nearest
     limit). A press that hardly moves (8 px for a finger) is the handle's
     click. Escape puts the width back. */
  /** @param {DivDialog} dialog @param {DivHandle} handle @param {() => DivWork} work */
  function _bindDrag(dialog, handle, work) {
    /** @type {any} */ var drag = null;
    /** @param {boolean} keep */
    var stop = function (keep) {
      var d = drag;
      drag = null;
      document.removeEventListener('keydown', onKey, true);
      dialog.classList.remove('is-dragging');
      if (d && !d.moved && d.touch && keep) return _tap(handle);
      if (!d || !d.moved) return;
      handle._dragged = true;
      // A click that follows the release is the drag's, not the handle's; a touch may have none.
      setTimeout(function () {
        handle._dragged = false;
      }, 0);
      if (keep) _keep(dialog, work(), d.w);
      else apply(dialog, work());
    };
    /** @param {KeyboardEvent} e */
    var onKey = function (e) {
      if (e.key !== 'Escape' || !drag) return;
      e.preventDefault();
      e.stopPropagation();
      stop(false);
    };
    handle.addEventListener('pointerdown', function (e) {
      if ((e.button != null && e.button !== 0) || _stacked(dialog)) return;
      drag = { x: e.clientX, from: _now(dialog), moved: false, w: 0, touch: e.pointerType === 'touch' };
      document.addEventListener('keydown', onKey, true);
      try {
        handle.setPointerCapture(e.pointerId);
      } catch (err) {
        /* the drag still works without it */
      }
    });
    handle.addEventListener('pointermove', function (e) {
      if (!drag) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) return stop(true);
      _follow(dialog, drag, work(), e.clientX);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (type) {
      handle.addEventListener(type, function () {
        if (drag) stop(true);
      });
    });
  }

  // The edge where the pointer is, one to one, once it has moved past a click (a finger's tap may move 8 px).
  /** @param {DivDialog} dialog @param {DivDrag} drag @param {DivWork} w @param {number} x */
  function _follow(dialog, drag, w, x) {
    var dx = x - drag.x;
    if (!drag.moved && Math.abs(dx) < (drag.touch ? 8 : 4)) return;
    drag.moved = true;
    dialog.classList.add('is-dragging');
    drag.w = _clamp(dialog, w.place, drag.from - dx);
    dialog.style.setProperty('--rubric-w', drag.w + 'px');
    var work = /** @type {HTMLElement | null} */ (dialog.querySelector('.grader-work'));
    if (work) GraderTools.fitBars(work);
  }

  /* A finger's tap is the handle's click, made here: a browser may give none
     after a touch that moved a little, so the one it does give is let go. */
  /** @param {DivHandle} handle */
  function _tap(handle) {
    handle._tapped = true;
    handle.click();
    setTimeout(function () {
      handle._tapped = false;
    }, 500);
  }

  /* A drag is not a click. A click after a drag goes to the other size from
     the width it has (wider than small: small; else large) and lets the
     dragged width go; otherwise it swaps the sizes (the grader's work-focus). */
  /** @param {DivDialog} dialog @param {DivHandle} handle @param {() => DivWork} work */
  function _bindClick(dialog, handle, work) {
    handle.addEventListener(
      'click',
      function (e) {
        if (handle._dragged || (handle._tapped && e.isTrusted)) {
          handle._dragged = false;
          e.stopPropagation();
          e.preventDefault();
          return;
        }
        var w = work();
        if (w.widths[w.place]) {
          w.focus = !(_now(dialog) > SMALL);
          w.widths[w.place] = null;
          _write(WIDTH_KEY + w.place, null);
        }
      },
      true,
    );
  }

  // ← → widen and narrow the rubric by 16 px; Enter or Space swap the sizes.
  /** @param {DivDialog} dialog @param {DivHandle} handle @param {() => DivWork} work */
  function _bindKeys(dialog, handle, work) {
    handle.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        handle.click();
        return;
      }
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      e.stopPropagation();
      _keep(dialog, work(), _now(dialog) + (e.key === 'ArrowLeft' ? 16 : -16));
    });
  }

  // ⋯ › Rubric Over the Work: over, or beside again; each place keeps its own width, and the change glides.
  /** @param {DivDialog} dialog @param {() => DivWork} work */
  function _bindPlace(dialog, work) {
    dialog.addEventListener('click', function (e) {
      var t = /** @type {any} */ (e.target);
      var b = t && t.closest ? t.closest('[data-place-toggle]') : null;
      if (!b || !dialog.contains(b)) return;
      var w = work();
      w.place = w.place === 'over' ? 'beside' : 'over';
      _write(PLACE_KEY, w.place);
      if (window.GraderView) GraderView.glide(dialog, 'rubric-glide');
      apply(dialog, w);
    });
  }

  // The work state the grader holds for this dialog (set as it draws).
  /** @param {DivDialog} dialog */
  function _work(dialog) {
    return dialog._graderWork || null;
  }

  return {
    widthsSaved: widthsSaved,
    placeSaved: placeSaved,
    apply: apply,
    MIN: MIN,
  };
})();

window.GraderDivider = GraderDivider; // bridge until the classic files that read it import it
