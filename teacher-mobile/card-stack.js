// @ts-check
/* card-stack.js — Swipeable card deck with touch gestures
   Renders a stack of 3 visible cards with depth. Swipe left/right to advance.
   Used by Students tab (browse) and reusable elsewhere. */

export const MCardStack = (function () {
  'use strict';

  /**
   * Create a card stack inside a container element.
   * @param {HTMLElement} containerEl - Mount point (should have .m-card-stack class)
   * @param {unknown[]} cards - Array of data objects, one per card
   * @param {{ renderCard: Function, onSwipe?: Function, onTap?: Function, counter?: boolean, counterEl?: HTMLElement }} opts
   * opts.renderCard(data, idx) - Returns HTML string for a card
   * opts.onSwipe(dir, data, idx) - Called after swipe completes ('left'|'right')
   * opts.onTap(data, idx) - Called on tap (no drag)
   * @returns {{ goTo: Function, destroy: Function, refresh: Function, getCurrentIndex: Function } | null}
   */
  function create(containerEl, cards, opts) {
    if (!containerEl || !cards || cards.length === 0) return null;

    var _cards = cards;
    var _idx = 0;
    var _renderCard = opts.renderCard;
    var _onSwipe = opts.onSwipe || function () {};
    var _onTap = opts.onTap || function () {};
    var _destroyed = false;
    var _animating = false;

    // Touch state
    var _startX = 0,
      _startY = 0,
      _startTime = 0;
    var _deltaX = 0,
      _isDragging = false,
      _committed = false;
    /** @type {string | null} */ var _dragDir = null; // 'left' | 'right' — direction locked once per gesture
    var DEAD_ZONE = 10;
    var SWIPE_THRESHOLD = 100;
    var VELOCITY_THRESHOLD = 0.4; // px/ms

    // DOM
    /** @type {HTMLElement[]} */
    var _els = []; // currently rendered card elements (up to 3)

    /** @param {number} n */
    function _mod(n) {
      return ((n % _cards.length) + _cards.length) % _cards.length;
    }

    /** @param {number} idx @param {number} depth */
    function _buildCard(idx, depth) {
      var el = document.createElement('div');
      el.className = 'm-card-stack-item';
      el.setAttribute('data-depth', String(depth));
      el.setAttribute('data-idx', String(idx));
      // html-safe: the one caller (tab-students.js) passes renderCard = MStudentCard.render, checked to escape its text.
      el.innerHTML = _renderCard(_cards[idx], idx);
      return el;
    }

    function _render() {
      containerEl.innerHTML = '';
      _els = [];
      var depth = Math.min(3, _cards.length);
      for (var d = depth - 1; d >= 0; d--) {
        var el = _buildCard(_mod(_idx + d), d);
        containerEl.appendChild(el);
        _els[d] = el;
      }
      _updateCounter();
    }

    // Swap depth-1 card to show the destination for the given drag direction.
    // Called once per gesture when direction is first locked in.
    /** @param {string} dir */
    function _updateBehindCard(dir) {
      var behindEl = _els[1];
      if (!behindEl) return;
      var behindIdx = dir === 'right' ? _mod(_idx - 1) : _mod(_idx + 1);
      // html-safe: renderCard is MStudentCard.render (see _buildCard).
      behindEl.innerHTML = _renderCard(_cards[behindIdx], behindIdx);
      behindEl.setAttribute('data-idx', String(behindIdx));
    }

    function _updateCounter() {
      if (opts.counter === false) return; // the Students cards show no count
      // opts.counterEl puts "N of M" in the caller's own element.
      if (opts.counterEl) {
        opts.counterEl.textContent = _idx + 1 + ' of ' + _cards.length;
        return;
      }
      var counter = containerEl.querySelector('.m-card-counter');
      if (!counter) {
        counter = document.createElement('div');
        counter.className = 'm-card-counter';
        containerEl.appendChild(counter);
      }
      counter.textContent = _idx + 1 + ' of ' + _cards.length;
    }

    // --- Touch handlers ---
    // A mouse drags the cards the same way (Step 4 sweep): mouse events are
    // read as a single touch.
    /** @param {TouchEvent | MouseEvent} e @returns {Touch | MouseEvent} */
    function _touchOf(e) {
      return /** @type {TouchEvent} */ (e).touches
        ? /** @type {TouchEvent} */ (e).touches[0]
        : /** @type {MouseEvent} */ (e);
    }

    /** @param {TouchEvent | MouseEvent} e */
    function _onTouchStart(e) {
      if (_destroyed || _animating) return;
      var touch = _touchOf(e);
      _startX = touch.clientX;
      _startY = touch.clientY;
      _startTime = Date.now();
      _deltaX = 0;
      _isDragging = false;
      _committed = false;
      _dragDir = null;
    }

    /** @param {TouchEvent | MouseEvent} e */
    function _onTouchMove(e) {
      if (_destroyed || _committed) return;
      var touch = _touchOf(e);
      var dx = touch.clientX - _startX;
      var dy = touch.clientY - _startY;

      if (!_isDragging) {
        // Clearly sideways, so reading down a card never starts a swipe.
        if (Math.abs(dx) > DEAD_ZONE && Math.abs(dx) > Math.abs(dy) * 1.5) {
          _isDragging = true;
          var active = _els[0];
          if (active) active.classList.add('m-card-dragging');
          e.preventDefault();
        } else if (Math.abs(dy) > DEAD_ZONE) {
          _committed = true;
          return;
        }
        return;
      }

      e.preventDefault();
      _deltaX = dx;

      // Lock drag direction on first significant movement and update peek card.
      var dir = dx < 0 ? 'left' : 'right';
      if (dir !== _dragDir) {
        _dragDir = dir;
        _updateBehindCard(dir);
      }

      var active = _els[0];
      if (active) {
        var rotate = dx * 0.04;
        active.style.transform = 'translateX(' + dx + 'px) rotate(' + rotate + 'deg)';
      }
    }

    /** @param {TouchEvent | MouseEvent} e */
    function _onTouchEnd(e) {
      if (_destroyed) return;
      var active = _els[0];
      if (active) active.classList.remove('m-card-dragging');

      if (!_isDragging) {
        // It was a tap, not a drag (a mouse click reaches its button itself).
        if (Math.abs(_deltaX) < 5 && e.type === 'touchend') {
          _onTap(_cards[_idx], _idx);
        }
        return;
      }

      var elapsed = Date.now() - _startTime;
      var velocity = Math.abs(_deltaX) / Math.max(elapsed, 1);
      var shouldSwipe = Math.abs(_deltaX) > SWIPE_THRESHOLD || velocity > VELOCITY_THRESHOLD;

      if (shouldSwipe && _deltaX < 0 && _cards.length > 1) {
        _animateExit('left');
      } else if (shouldSwipe && _deltaX > 0 && _cards.length > 1) {
        _animateExit('right');
      } else {
        // Spring back
        _springBack();
      }
    }

    function _springBack() {
      var active = _els[0];
      if (!active) return;
      active.classList.remove('m-card-dragging');
      active.classList.add('m-card-spring');
      active.style.transform = '';
      setTimeout(function () {
        if (active) active.classList.remove('m-card-spring');
      }, 240);
    }

    /** @param {string} dir */
    function _animateExit(dir) {
      var active = _els[0];
      if (!active) return;
      _animating = true;

      active.classList.remove('m-card-dragging');
      active.classList.add(dir === 'left' ? 'm-card-exit-left' : 'm-card-exit-right');
      active.setAttribute('data-depth', 'exit');

      var swipedIdx = _idx;
      var swipedData = _cards[_idx];

      // Advance index with wrap
      _idx = dir === 'left' ? _mod(_idx + 1) : _mod(_idx - 1);

      // Haptic
      if (typeof MComponents !== 'undefined' && MComponents.haptic) MComponents.haptic();

      // Move the cards behind up one place while the top card leaves, so the
      // next card eases to full size instead of snapping there after a rebuild.
      _els.shift();
      if (_els[0]) _setDepth(_els[0], 0);
      if (_els[1]) {
        var nextIdx = _mod(_idx + 1);
        if (_els[1].getAttribute('data-idx') !== String(nextIdx)) {
          // html-safe: renderCard is MStudentCard.render (see _buildCard).
          _els[1].innerHTML = _renderCard(_cards[nextIdx], nextIdx);
          _els[1].setAttribute('data-idx', String(nextIdx));
        }
        _setDepth(_els[1], 1);
      }
      _updateCounter();

      setTimeout(function () {
        if (_destroyed) return;
        _animating = false;
        if (active.parentNode) active.parentNode.removeChild(active);
        _fillBehind();
        _onSwipe(dir, swipedData, swipedIdx);
      }, 300);
    }

    /** @param {HTMLElement} el @param {number} depth */
    function _setDepth(el, depth) {
      el.setAttribute('data-depth', String(depth));
    }

    // Add the cards still missing at the back of the stack, faded in.
    function _fillBehind() {
      var depth = Math.min(3, _cards.length);
      for (var d = _els.length; d < depth; d++) {
        var el = _buildCard(_mod(_idx + d), d);
        el.classList.add('m-card-enter');
        containerEl.insertBefore(el, containerEl.firstChild);
        _els[d] = el;
      }
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          containerEl.querySelectorAll('.m-card-enter').forEach(function (el) {
            el.classList.remove('m-card-enter');
          });
        });
      });
    }

    // --- Public methods ---

    // The arrow keys move between cards, as a swipe does: → the next
    // student, ← the one before.
    /** @param {KeyboardEvent} e */
    function _onKey(e) {
      if (_destroyed || _animating || _cards.length < 2) return;
      if (
        /** @type {Element} */ (e.target).closest &&
        /** @type {Element} */ (e.target).closest('input, textarea, select, [contenteditable]')
      )
        return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        _animateExit('left');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        // The card behind holds the next student until a drag says which way:
        // without this, ← brought the next student up, not the one before.
        _updateBehindCard('right');
        _animateExit('right');
      }
    }

    var _mouseDown = false;
    var _mouseDragged = false;
    /** @param {MouseEvent} e */
    function _onMouseDown(e) {
      // prettier-ignore
      if (e.button !== 0 || (/** @type {Element} */ (e.target).closest && /** @type {Element} */ (e.target).closest('button, input, textarea, select, a'))) return;
      _mouseDown = true;
      _mouseDragged = false;
      e.preventDefault(); // no text selection while dragging
      _onTouchStart(e);
      document.addEventListener('mousemove', _onMouseMove);
      document.addEventListener('mouseup', _onMouseUp);
    }
    /** @param {TouchEvent | MouseEvent} e */
    function _onMouseMove(e) {
      if (!_mouseDown) return;
      _onTouchMove(e);
      if (_isDragging) _mouseDragged = true;
    }
    /** @param {TouchEvent | MouseEvent} e */
    function _onMouseUp(e) {
      _mouseDown = false;
      document.removeEventListener('mousemove', _onMouseMove);
      document.removeEventListener('mouseup', _onMouseUp);
      _onTouchEnd(e);
    }
    // A drag doesn't also click what it started on.
    /** @param {Event} e */
    function _onClickCapture(e) {
      if (!_mouseDragged) return;
      _mouseDragged = false;
      e.stopPropagation();
      e.preventDefault();
    }

    /** @param {number} idx */
    function goTo(idx) {
      if (idx < 0 || idx >= _cards.length) return;
      _idx = idx;
      _render();
    }

    /** @param {unknown[]} newCards */
    function refresh(newCards) {
      _cards = newCards;
      if (_idx >= _cards.length) _idx = Math.max(0, _cards.length - 1);
      _render();
    }

    function getCurrentIndex() {
      return _idx;
    }

    function destroy() {
      _destroyed = true;
      containerEl.removeEventListener('touchstart', _onTouchStart);
      containerEl.removeEventListener('touchmove', _onTouchMove);
      containerEl.removeEventListener('touchend', _onTouchEnd);
      containerEl.removeEventListener('keydown', _onKey);
      containerEl.removeEventListener('mousedown', _onMouseDown);
      containerEl.removeEventListener('click', _onClickCapture, true);
      document.removeEventListener('mousemove', _onMouseMove);
      document.removeEventListener('mouseup', _onMouseUp);
      containerEl.innerHTML = '';
      _els = [];
    }

    // --- Init ---
    containerEl.addEventListener('touchstart', _onTouchStart, { passive: true });
    containerEl.addEventListener('touchmove', _onTouchMove, { passive: false });
    containerEl.addEventListener('touchend', _onTouchEnd, { passive: true });
    containerEl.addEventListener('keydown', _onKey);
    containerEl.addEventListener('mousedown', _onMouseDown);
    containerEl.addEventListener('click', _onClickCapture, true);
    // Reachable with Tab, and says how to move.
    if (!containerEl.hasAttribute('tabindex')) containerEl.setAttribute('tabindex', '0');
    containerEl.setAttribute('role', 'group');
    containerEl.setAttribute('aria-roledescription', 'student cards');
    containerEl.setAttribute('aria-label', 'Student cards. The left and right arrow keys move between students.');
    _render();

    return {
      goTo: goTo,
      destroy: destroy,
      refresh: refresh,
      getCurrentIndex: getCurrentIndex,
    };
  }

  return { create: create };
})();

window.MCardStack = MCardStack; // bridge until the classic files that read it import it
