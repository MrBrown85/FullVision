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
     on a Side by Side page still opens it). A finger scrolls as it always has.
   - The work follows the pointer one to one and stops where it is let go:
     nothing glides on after (no bounce).
   - Over, the pages have room to move out from under the rubric
     (--work-covered, GraderTools.fitBars; teacher/grader.css).

   It listens on the document before Mark Up does, so a drag it takes never
   reaches the pen. window.GraderPan: held(). */
/** @type {any} */ (window).GraderPan = (function () {
  'use strict';

  var SLOP = 4; // px a press moves before it is a drag, not a click
  var _space = false;
  /** @type {any} */ var _drag = null;

  function _scrollOf(t) {
    return t && t.closest ? t.closest('#grader-overlay .grader-dialog.has-work .grader-work-scroll') : null;
  }

  // The Hand is the tool for this press: chosen, held on Space, or Mark Up away with a mouse or pen.
  function _hands(scroll, e) {
    var tool = scroll.dataset.tool || '';
    if (_space || tool === 'hand') return true;
    return !tool && e.pointerType !== 'touch';
  }

  function _onDown(e) {
    var t = e.target;
    var scroll = _scrollOf(t);
    if (!scroll || (e.button != null && e.button !== 0) || !t.closest('.grader-work-pages')) return;
    if (t.closest('button, a, input, textarea, select, .markup-note-edit') || !_hands(scroll, e)) return;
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

  function _onMove(e) {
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

  function _onUp(e) {
    var d = _drag;
    if (!d || (e.pointerId != null && e.pointerId !== d.id)) return;
    _drag = null;
    d.scroll.classList.remove('is-panning');
    // A drag is not a click: Side by Side's page does not open as the work is let go.
    if (!d.moved) return;
    document.addEventListener('click', _swallow, true);
    setTimeout(function () {
      document.removeEventListener('click', _swallow, true);
    }, 0);
  }

  function _swallow(e) {
    document.removeEventListener('click', _swallow, true);
    e.stopPropagation();
    e.preventDefault();
  }

  function _typing(t) {
    return (
      !!t &&
      !!t.closest &&
      !!t.closest(
        'button, a, input, textarea, select, label, [contenteditable], [role="separator"], [role="menuitem"], [role="menuitemcheckbox"], [role="option"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"], [role="slider"]',
      )
    );
  }

  function _setSpace(on) {
    _space = on;
    document.querySelectorAll('#grader-overlay .grader-work-scroll').forEach(function (s) {
      s.classList.toggle('is-hand', on);
    });
  }

  function _onKeyDown(e) {
    var scroll = /** @type {HTMLElement | null} */ (
      document.querySelector('#grader-overlay .grader-dialog.has-work .grader-work-scroll')
    );
    if (!scroll || e.metaKey || e.ctrlKey || e.altKey || _typing(e.target)) return;
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      if (!_space) _setSpace(true);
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

  function _onKeyUp(e) {
    if ((e.key === ' ' || e.code === 'Space') && _space) _setSpace(false);
  }

  document.addEventListener('pointerdown', _onDown, true);
  document.addEventListener('pointermove', _onMove, true);
  document.addEventListener('pointerup', _onUp, true);
  document.addEventListener('pointercancel', _onUp, true);
  // A finger is held by the element it pressed until the pane takes it; only the pane losing it ends the drag.
  document.addEventListener(
    'lostpointercapture',
    function (e) {
      if (_drag && e.target === _drag.scroll) _onUp(e);
    },
    true,
  );
  document.addEventListener('keydown', _onKeyDown, true);
  document.addEventListener('keyup', _onKeyUp, true);
  window.addEventListener('blur', function () {
    if (_space) _setSpace(false);
  });

  return {
    held: function () {
      return _space;
    },
  };
})();
