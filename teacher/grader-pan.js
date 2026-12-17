// @ts-check
/* grader-pan.js — The Hand in the grader (Colin, Nov 30 2026: "can i have
   the little hand icon for me to move the 'artboard' of student work
   around? that way i can keep more control of what i'm marking up or
   reading if the rubric covers it, but i want to keep that setting on with
   the ipad").

   - Mark Up's tools start with the Hand. Chosen, a mouse, a pen or a finger
     moves the work instead of marking it. H chooses it while the tools are
     down; holding Space is the Hand for as long as it is held.
   - With Mark Up put away, a mouse drag on the work moves it too (a click
     on a Side by Side page still opens it). A finger or an Apple Pencil
     scrolls as it always has.
   - On an iPad, as in GoodNotes, Notability and Procreate: once an Apple
     Pencil has touched the work, the Pencil marks and a finger is the Hand,
     whatever tool is chosen. Without a Pencil a finger marks, as before.
   - Two fingers, while the tools are down, move the work together and pinch
     it larger or smaller, a step of − or + at a time about the point between
     them; a stroke the first finger began is dropped (MarkUp's pointercancel).
   - On a computer (Colin, Nov 30: "Yes, build it"), as in One Report: a trackpad pinch, or
     Ctrl or ⌘ with the scroll wheel, zooms the work a step of − or + about the pointer, not the
     whole page; Safari sends a trackpad pinch as gesture events.
   - The work follows the pointer one to one and stops where it is let go:
     nothing glides on after (no bounce). A pinch's step glides as − and + do.
   - Over, the pages have room to move out from under the rubric
     (--work-covered, GraderTools.fitBars; teacher/grader.css).
   - Zoomed in past 100%, the work moves every way, "as if it's on a table and
     you're over top of it" (Colin, Dec 2 2026): half a pane of empty room on
     every side (--pan-x, --pan-y, GraderView), so any corner comes to the middle of the
     pane and no further, and part of the work is always in view. A drag on
     the empty room moves it too. At 100% or less there is no room: choosing
     Fit Width, Whole Page or Side by Side puts the work back in its place.
     ↑ and ↓, Shift with ← and → (alone they change student), the wheel and
     the scroll bars move it as a drag does.
     Each student's work opens at its home: the top, centred (GraderView.putPane).

   It listens on the document before Mark Up does, so a press it takes never
   reaches the pen. window.GraderPan: held(), pencil(). */
export const GraderPan = (function () {
  'use strict';

  /** @typedef {import('../types/strict/L0-07').L007PanScroll} PanScroll */
  /** @typedef {import('../types/strict/L0-07').L007PanTwo} PanTwo */

  var SLOP = 4; // px a press moves before it is a drag, not a click
  var PINCH = 1.25; // the fingers' spread, grown or shrunk by this, is one step of + or −
  var STEP_WAIT = 260; // a step's glide (GraderView's 240) before the fingers move the work again
  var _space = false;
  var _pencil = false; // an Apple Pencil has marked here: a finger is then the Hand
  /** @type {any} */ var _drag = null;
  /** @type {any} */ var _two = null; // two fingers down: { scroll, mid, dist, left, top, wait }
  /** @type {any} */ var _touches = {}; // the fingers on the work while the tools are down: id → { x, y }

  /** @param {HTMLElement | null} t @returns {PanScroll | null} */
  function _scrollOf(t) {
    return t && t.closest ? t.closest('#grader-overlay .grader-dialog.has-work .grader-work-scroll') : null;
  }

  // The Hand is the tool for this press: chosen, held on Space, a finger once a Pencil has
  // marked, or Mark Up away with a mouse (a finger or a Pencil scrolls the pane itself then).
  /** @param {PanScroll} scroll @param {PointerEvent} e */
  function _hands(scroll, e) {
    var tool = scroll.dataset.tool || '';
    if (!tool) return e.pointerType === 'mouse';
    return _space || tool === 'hand' || (_pencil && e.pointerType === 'touch');
  }

  /** @param {PointerEvent} e */
  function _onDown(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    var scroll = _scrollOf(t);
    if (!scroll || (e.button != null && e.button !== 0)) return;
    // On the pages, or on the empty room around them while they are zoomed in.
    if (!t.closest('.grader-work-pages') && !(t === scroll && scroll.querySelector('.is-zoomed'))) return;
    if (t.closest('button, a, input, textarea, select, .markup-note-edit')) return;
    if (e.pointerType === 'pen' && scroll.dataset.tool) _pencil = true;
    if (e.pointerType === 'touch' && scroll.dataset.tool && _finger(scroll, e)) return;
    if (!_hands(scroll, e)) return;
    // With Mark Up's tools down the press is taken here, before Mark Up's own listener on the
    // pane, so the pen never starts. With them away a click still focuses the pane, and opens a page.
    if (scroll.dataset.tool || _space) {
      e.stopPropagation();
      e.preventDefault();
    }
    _drag = {
      scroll: scroll,
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: scroll.scrollLeft,
      top: scroll.scrollTop,
      moved: false,
    };
  }

  /* A finger on the work while the tools are down. The second one starts the two-finger move
     and pinch: the first finger's stroke, or its move, is dropped. True when it was taken. */
  /** @param {PanScroll} scroll @param {PointerEvent} e */
  function _finger(scroll, e) {
    _touches[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(_touches);
    if (ids.length < 2) return false;
    e.stopPropagation();
    e.preventDefault();
    if (ids.length > 2 || _two) return true;
    if (_drag) _endDrag();
    var first = Number(ids[0]);
    scroll.dispatchEvent(new PointerEvent('pointercancel', { pointerId: first, pointerType: 'touch', bubbles: true }));
    _two = { scroll: scroll, wait: 0 };
    _base(_two);
    return true;
  }

  // Where the two fingers are now: their middle and how far apart.
  function _spread() {
    var p = Object.keys(_touches)
      .slice(0, 2)
      .map(function (id) {
        return _touches[id];
      });
    return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) };
  }

  // The two-finger move starts again from here: the fingers' place and the pane's scroll.
  /** @param {PanTwo} two */
  function _base(two) {
    var s = _spread();
    two.mid = s;
    two.dist = s.d || 1;
    two.left = two.scroll.scrollLeft;
    two.top = two.scroll.scrollTop;
  }

  // Each finger's move is kept, and both are read once a frame: one finger's move landing before
  // the other's would otherwise look, for that moment, like a pinch.
  /** @param {PointerEvent} e */
  function _onTwoMove(e) {
    var two = _two;
    _touches[e.pointerId] = { x: e.clientX, y: e.clientY };
    e.stopPropagation();
    e.preventDefault();
    if (two.frame) return;
    two.frame = requestAnimationFrame(function () {
      two.frame = 0;
      if (_two === two && Object.keys(_touches).length >= 2) _twoFrame(two);
    });
  }

  /** @param {PanTwo} two */
  function _twoFrame(two) {
    if (Date.now() < two.wait) return _base(two);
    var s = _spread();
    two.scroll.scrollLeft = two.left - (s.x - two.mid.x);
    two.scroll.scrollTop = two.top - (s.y - two.mid.y);
    var r = s.d / two.dist;
    if (r < PINCH && r > 1 / PINCH) return;
    _step(two.scroll, r > 1 ? 1 : -1, s);
    two.wait = Date.now() + STEP_WAIT;
    _base(two);
  }

  // One step of + or −, held about the point between the fingers for its glide.
  /** @param {PanScroll} scroll @param {number} dir @param {{ x: number, y: number }} at */
  function _step(scroll, dir, at) {
    var dialog = scroll.closest('.grader-dialog');
    /** @type {HTMLButtonElement | null} */
    var btn = dialog && dialog.querySelector('[data-grader="work-zoom"][data-step="' + dir + '"]');
    if (!btn || btn.disabled) return;
    scroll._zoomAt = { x: at.x, y: at.y };
    btn.click();
    clearTimeout(scroll._zoomAtTimer);
    scroll._zoomAtTimer = setTimeout(function () {
      scroll._zoomAt = null;
    }, STEP_WAIT + 40);
  }

  /* ── Desktop: a trackpad pinch, or Ctrl or ⌘ with the wheel ── */

  var WHEEL_STEP = 50; // px of wheel, gathered, for a step: a mouse notch is about 100, a pinch comes in 2 to 10
  var _wheel = { sum: 0, at: 0 };
  /** @param {WheelEvent} e */
  function _onWheel(e) {
    if (!(e.ctrlKey || e.metaKey)) return;
    var scroll = _scrollOf(/** @type {HTMLElement} */ (e.target));
    if (!scroll) return;
    // The browser's own page zoom stays as it is.
    e.preventDefault();
    var now = Date.now();
    var dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    // A pause, a turn the other way, or a step's glide still under way starts the count again.
    if (now - _wheel.at > 300 || dy * _wheel.sum < 0 || now < (scroll._stepWait || 0)) _wheel.sum = 0;
    _wheel.at = now;
    if (now < (scroll._stepWait || 0)) return;
    _wheel.sum += dy;
    if (Math.abs(_wheel.sum) < WHEEL_STEP) return;
    _step(scroll, _wheel.sum < 0 ? 1 : -1, { x: e.clientX, y: e.clientY });
    _wheel.sum = 0;
    scroll._stepWait = now + STEP_WAIT;
  }

  // Safari on a Mac: a trackpad pinch is a gesture, its scale from where it began. (An iPad's
  // fingers are pointers, handled above; its pinch with Mark Up away is Safari's own.)
  /** @type {any} */ var _gesture = null;
  /** @param {Event & { scale?: number, clientX?: number, clientY?: number }} e */
  function _onGesture(e) {
    var scroll = _scrollOf(/** @type {HTMLElement} */ (e.target));
    if (!scroll || (navigator.maxTouchPoints || 0) > 0) return;
    e.preventDefault();
    var scale = typeof e.scale === 'number' && e.scale > 0 ? e.scale : 1;
    if (e.type === 'gesturestart' || !_gesture) _gesture = { base: scale };
    if (e.type === 'gestureend') return void (_gesture = null);
    var r = scale / _gesture.base;
    if (Date.now() < (scroll._stepWait || 0) || (r < PINCH && r > 1 / PINCH)) return;
    _step(scroll, r > 1 ? 1 : -1, { x: e.clientX || 0, y: e.clientY || 0 });
    _gesture.base = scale;
    scroll._stepWait = Date.now() + STEP_WAIT;
  }

  /** @param {PointerEvent} e */
  function _onMove(e) {
    if (_touches[e.pointerId] && _two) return _onTwoMove(e);
    if (_touches[e.pointerId]) _touches[e.pointerId] = { x: e.clientX, y: e.clientY };
    var d = _drag;
    if (!d || e.pointerId !== d.id) return;
    var dx = e.clientX - d.x;
    var dy = e.clientY - d.y;
    if (!d.moved) {
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
      d.moved = true;
      d.scroll.classList.add('is-panning');
      try {
        d.scroll.setPointerCapture(d.id);
      } catch (err) {
        // A pointer the browser no longer knows: the move still follows it here.
      }
    }
    e.preventDefault();
    d.scroll.scrollLeft = d.left - dx;
    d.scroll.scrollTop = d.top - dy;
  }

  function _endDrag() {
    var d = _drag;
    _drag = null;
    d.scroll.classList.remove('is-panning');
    return d;
  }

  /** @param {PointerEvent} e */
  function _onUp(e) {
    if (_touches[e.pointerId]) {
      // A finger lifting: the frame still waiting is taken first, while both are down.
      if (_two && _two.frame) {
        cancelAnimationFrame(_two.frame);
        _two.frame = 0;
        if (Object.keys(_touches).length >= 2) _twoFrame(_two);
      }
      delete _touches[e.pointerId];
      // The last finger up ends the two-finger move; one finger left meanwhile does nothing.
      if (_two && !Object.keys(_touches).length) _two = null;
      if (_two) return;
    }
    var d = _drag;
    if (!d || (e.pointerId != null && e.pointerId !== d.id)) return;
    _endDrag();
    // A drag is not a click: Side by Side's page does not open as the work is let go.
    if (!d.moved) return;
    document.addEventListener('click', _swallow, true);
    setTimeout(function () {
      document.removeEventListener('click', _swallow, true);
    }, 0);
  }

  /** @param {Event} e */
  function _swallow(e) {
    document.removeEventListener('click', _swallow, true);
    e.stopPropagation();
    e.preventDefault();
  }

  /** @param {HTMLElement | null} t */
  function _typing(t) {
    return (
      !!t &&
      !!t.closest &&
      !!t.closest(
        'button, a, input, textarea, select, label, [contenteditable], [role="separator"], [role="menuitem"], [role="menuitemcheckbox"], [role="option"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"], [role="slider"]',
      )
    );
  }

  /** @param {boolean} on */
  function _setSpace(on) {
    _space = on;
    document.querySelectorAll('#grader-overlay .grader-work-scroll').forEach(function (s) {
      s.classList.toggle('is-hand', on);
    });
  }

  /** @param {KeyboardEvent} e */
  function _onKeyDown(e) {
    var scroll = /** @type {HTMLElement | null} */ (
      document.querySelector('#grader-overlay .grader-dialog.has-work .grader-work-scroll')
    );
    if (!scroll || e.metaKey || e.ctrlKey || e.altKey || _typing(/** @type {HTMLElement} */ (e.target))) return;
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      if (!_space) _setSpace(true);
      return;
    }
    // ← and → are the previous and next student, so Shift with them moves the work sideways
    // (↑ and ↓ move it up and down by themselves), while the pane has the keyboard.
    if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && scroll.contains(document.activeElement)) {
      e.preventDefault();
      scroll.scrollLeft += e.key === 'ArrowRight' ? 40 : -40;
      return;
    }
    // H chooses the Hand while Mark Up's tools are down.
    var hand = (e.key === 'h' || e.key === 'H') && scroll.dataset.tool;
    var work = scroll.closest('.grader-work');
    var btn = hand && work ? /** @type {HTMLElement | null} */ (work.querySelector('[data-mk-tool="hand"]')) : null;
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    btn.click();
  }

  /** @param {KeyboardEvent} e */
  function _onKeyUp(e) {
    if ((e.key === ' ' || e.code === 'Space') && _space) _setSpace(false);
  }

  document.addEventListener('pointerdown', _onDown, true);
  document.addEventListener('pointermove', _onMove, true);
  document.addEventListener('pointerup', _onUp, true);
  document.addEventListener(
    'pointercancel',
    function (e) {
      // Our own cancel, sent to Mark Up for the first finger, is not the end of the gesture.
      if (!e.isTrusted) return;
      _onUp(e);
    },
    true,
  );
  // A finger is held by the element it pressed until the pane takes it; only the pane losing it ends the drag.
  document.addEventListener(
    'lostpointercapture',
    function (e) {
      if (_drag && e.target === _drag.scroll) _onUp(e);
    },
    true,
  );
  document.addEventListener('wheel', _onWheel, { capture: true, passive: false });
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (type) {
    document.addEventListener(type, _onGesture, true);
  });
  document.addEventListener('keydown', _onKeyDown, true);
  document.addEventListener('keyup', _onKeyUp, true);
  window.addEventListener('blur', function () {
    if (_space) _setSpace(false);
  });

  return {
    held: function () {
      return _space;
    },
    pencil: function () {
      return _pencil;
    },
  };
})();
