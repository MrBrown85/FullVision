// @ts-check
/* rec-drag.js — moving a part by its handle (artboards 29 and 16): the row
   follows the finger one to one, the rows it passes step aside under it, and
   on release it glides from where it was let go to its place (s/rec-glide.js;
   a gliding row takes no taps). Every drag has a tap way: the handle moves a part with the
   Up and Down arrow keys, and the part's sheet has Move Up and Move Down.
   `onMove(partId, beforeId)` is called once on release; beforeId null is the
   end of the list. */
export const RecDrag = (function () {
  'use strict';

  /** @param {HTMLElement} li @param {number} dy */
  function lift(li, dy) {
    li.style.transform = dy ? 'translateY(' + dy + 'px)' : '';
  }

  /** Where a row dragged by `dy` would land, as an index. @param {number[]} mids @param {number} from @param {number} dy */
  function targetOf(mids, from, dy) {
    var at = mids[from] + dy;
    var t = 0;
    mids.forEach(function (m, i) {
      // Rows above are passed once the middle is above them; rows below once it is level with them (the end of the list).
      if (i !== from && (i > from ? m <= at : m < at)) t += 1;
    });
    return t;
  }

  /** @param {HTMLElement[]} rows @param {number} from @param {number} to @param {number} h */
  function shift(rows, from, to, h) {
    rows.forEach(function (r, i) {
      if (i === from) return;
      var by = i > from && i <= to ? -h : i < from && i >= to ? h : 0;
      lift(r, by);
    });
  }

  /** @param {HTMLElement} handle @param {PointerEvent} e @param {(id: string, before: string | null) => void} onMove */
  function down(handle, e, onMove) {
    var li = /** @type {HTMLElement} */ (handle.closest('li'));
    var ul = li && li.parentElement;
    if (!li || !ul || (e.button && e.button > 0)) return;
    var rows = /** @type {HTMLElement[]} */ (Array.prototype.slice.call(ul.querySelectorAll('li[data-part]')));
    var from = rows.indexOf(li);
    var rects = rows.map(r => r.getBoundingClientRect());
    var mids = rects.map(r => r.top + r.height / 2);
    var h = rects[from].height;
    var y0 = e.clientY;
    var to = from;
    var span = [mids[0] - mids[from], mids[rows.length - 1] - mids[from]]; // the middle may reach the first and the last row's
    try {
      handle.setPointerCapture(e.pointerId);
    } catch (err) {
      /* a synthetic pointer */
    }
    li.classList.add('is-drag');
    /** @param {PointerEvent} m */
    function move(m) {
      var dy = Math.max(span[0], Math.min(span[1], m.clientY - y0));
      lift(li, dy);
      to = targetOf(mids, from, dy);
      shift(rows, from, to, h);
    }
    /** @param {PointerEvent} u */
    function up(u) {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      li.classList.remove('is-drag');
      if (u.type === 'pointercancel' || to === from) return rows.forEach(r => lift(r, 0));
      var order = rows.map(r => r.dataset.part || '');
      var id = order.splice(from, 1)[0];
      order.splice(to, 0, id);
      // Moved while still where it was let go: the row glides from there to its place (s/rec-glide.js).
      onMove(id, order[to + 1] || null);
      rows.forEach(r => lift(r, 0));
    }
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  }

  /** @param {Element} root @param {(id: string, before: string | null) => void} onMove @param {(id: string, dir: number) => void} onStep */
  function wire(root, onMove, onStep) {
    root.querySelectorAll('.sp-rec-handle').forEach(function (node) {
      var handle = /** @type {HTMLElement} */ (node);
      handle.addEventListener('pointerdown', function (e) {
        down(handle, /** @type {PointerEvent} */ (e), onMove);
      });
      handle.addEventListener('keydown', function (e) {
        var k = /** @type {KeyboardEvent} */ (e).key;
        if (k !== 'ArrowUp' && k !== 'ArrowDown') return;
        e.preventDefault();
        onStep(handle.dataset.handle || '', k === 'ArrowUp' ? -1 : 1);
      });
    });
  }

  return { wire: wire, targetOf: targetOf };
})();

window.RecDrag = RecDrag; // bridge until the classic files that read it import it
