// @ts-check
/* grader-divider.js — The rubric's edge in the grader (Colin, Nov 30 2026:
   "it would be good to have it drag and cover the work over top of the
   work so I can keep it full wide OR drag and resize the work in the left.
   That would also really help on iPads").

   - The handle on the rubric's edge drags it to any width from 400 px to 70%
     of the grader, with a mouse, a pen or a finger; a click without a drag
     still swaps the large and small sizes (and lets a dragged width go).
   - Beside | Over in the rubric's head: Beside, the rubric sits beside the
     work, which is resized and refits; Over, it floats over the right of
     the work, which keeps its whole width underneath.
   - The width and the choice are kept on this device. An iPad held on its
     side opens Over; held upright the work stays above the scoring
     (teacher/tablet.css), where neither applies. */
/** @type {any} */ (window).GraderDivider = (function () {
  'use strict';

  var WIDTH_KEY = 'fv-grader-rubric-w';
  var PLACE_KEY = 'fv-grader-rubric-place';
  var MIN = 400;
  var MAX_SHARE = 0.7;
  var SLOP = 4; // px a press may move and still be a click

  function _read(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }
  function _write(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, String(value));
    } catch (e) {
      /* kept for this dialog only */
    }
  }

  /* The width dragged to, or null for the large or small size. */
  function widthSaved() {
    var n = Math.round(Number(_read(WIDTH_KEY)));
    return n >= MIN ? n : null;
  }
  /* Beside or Over: the kept choice; else Over on an iPad on its side. */
  function placeSaved() {
    var p = _read(PLACE_KEY);
    if (p === 'beside' || p === 'over') return p;
    var tablet = document.documentElement.classList.contains('fv-tablet');
    return tablet && window.innerWidth >= 1100 ? 'over' : 'beside';
  }

  /* The dialog drawn as the work state says: the place, the width, and the
     segmented control's pressed choice. */
  function apply(dialog, w) {
    if (!dialog || !w) return;
    dialog._graderWork = w;
    dialog.classList.toggle('is-over', w.place === 'over');
    if (w.rubricW) dialog.style.setProperty('--rubric-w', 'min(' + w.rubricW + 'px, 70%)');
    else dialog.style.removeProperty('--rubric-w');
    dialog.querySelectorAll('[data-place]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-place') === w.place));
    });
    _bind(dialog, w);
  }

  function _bind(dialog, w0) {
    var handle = dialog.querySelector('.grader-handle');
    if (!handle || handle._divider) return;
    handle._divider = true;
    var work = function () {
      return _work(dialog) || w0;
    };
    _bindDrag(dialog, handle, work);
    _bindClick(handle, work);
    _bindKeys(dialog, handle, work);
    _bindPlace(dialog, work);
  }

  function _max(dialog) {
    return Math.max(MIN, dialog.getBoundingClientRect().width * MAX_SHARE);
  }
  function _now(dialog) {
    var col = dialog.querySelector('.grader-panel-col');
    return col ? col.getBoundingClientRect().width : MIN;
  }
  // A width kept: on the work state, on this device, and drawn.
  function _keep(dialog, w, px) {
    w.rubricW = Math.round(Math.min(_max(dialog), Math.max(MIN, px)));
    _write(WIDTH_KEY, w.rubricW);
    apply(dialog, w);
  }

  /* Pointer on the handle: a drag follows it one to one, with nothing
     eased; let go, the rubric stays where it was let go (or at the nearest
     limit). A press that hardly moves is the handle's click. */
  function _bindDrag(dialog, handle, work) {
    /** @type {any} */ var drag = null;
    handle.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      drag = { x: e.clientX, from: _now(dialog), moved: false, w: 0 };
      try {
        handle.setPointerCapture(e.pointerId);
      } catch (err) {
        /* the drag still works without it */
      }
    });
    handle.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < SLOP) return;
      drag.moved = true;
      dialog.classList.add('is-dragging');
      drag.w = Math.round(Math.min(_max(dialog), Math.max(MIN, drag.from - dx)));
      dialog.style.setProperty('--rubric-w', drag.w + 'px');
    });
    var end = function () {
      var d = drag;
      drag = null;
      dialog.classList.remove('is-dragging');
      if (!d || !d.moved) return;
      handle._dragged = true;
      _keep(dialog, work(), d.w);
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  // A drag is not a click; a click lets a dragged width go before the sizes swap.
  function _bindClick(handle, work) {
    handle.addEventListener(
      'click',
      function (e) {
        if (handle._dragged) {
          handle._dragged = false;
          e.stopPropagation();
          e.preventDefault();
          return;
        }
        work().rubricW = null;
        _write(WIDTH_KEY, null);
      },
      true,
    );
  }

  // ← → on the handle widen and narrow the rubric by 16 px.
  function _bindKeys(dialog, handle, work) {
    handle.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      e.stopPropagation();
      _keep(dialog, work(), _now(dialog) + (e.key === 'ArrowLeft' ? 16 : -16));
    });
  }

  // Beside | Over.
  function _bindPlace(dialog, work) {
    dialog.addEventListener('click', function (e) {
      var t = /** @type {any} */ (e.target);
      var b = t && t.closest ? t.closest('[data-place]') : null;
      if (!b || !dialog.contains(b)) return;
      var w = work();
      w.place = b.getAttribute('data-place') === 'over' ? 'over' : 'beside';
      _write(PLACE_KEY, w.place);
      apply(dialog, w);
    });
  }

  // The work state the grader holds for this dialog (set by the grader as it draws).
  function _work(dialog) {
    return dialog._graderWork || null;
  }

  return {
    widthSaved: widthSaved,
    placeSaved: placeSaved,
    apply: apply,
    MIN: MIN,
  };
})();
