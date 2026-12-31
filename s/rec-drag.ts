// @ts-check
/* rec-drag.ts — moving a part by its handle (artboards 29 and 16): the row
   follows the finger one to one, the rows it passes step aside under it, and
   on release it glides from where it was let go to its place (s/rec-glide.ts;
   a gliding row takes no taps). Every drag has a tap way: the handle moves a part with the
   Up and Down arrow keys, and the part's sheet has Move Up and Move Down.
   `onMove(partId, beforeId)` is called once on release; beforeId null is the
   end of the list. */
export const RecDrag = (function () {
  'use strict';

  function lift(li: HTMLElement, dy: number) {
    li.style.transform = dy ? 'translateY(' + dy + 'px)' : '';
  }

  /**
   * Where a row dragged by `dy` would land, as an index.
   **/
  function targetOf(mids: number[], from: number, dy: number) {
    const at = mids[from] + dy;
    let t = 0;
    mids.forEach(function (m, i) {
      // Rows above are passed once the middle is above them; rows below once it is level with them (the end of the list).
      if (i !== from && (i > from ? m <= at : m < at)) t += 1;
    });
    return t;
  }

  function shift(rows: HTMLElement[], from: number, to: number, h: number) {
    rows.forEach(function (r, i) {
      if (i === from) return;
      const by = i > from && i <= to ? -h : i < from && i >= to ? h : 0;
      lift(r, by);
    });
  }

  function down(handle: HTMLElement, e: PointerEvent, onMove: (id: string, before: string | null) => void) {
    const li = handle.closest('li') as HTMLElement;
    const ul = li && li.parentElement;
    if (!li || !ul || (e.button && e.button > 0)) return;
    const rows = Array.prototype.slice.call(ul.querySelectorAll('li[data-part]')) as HTMLElement[];
    const from = rows.indexOf(li);
    const rects = rows.map(r => r.getBoundingClientRect());
    const mids = rects.map(r => r.top + r.height / 2);
    const h = rects[from].height;
    const y0 = e.clientY;
    let to = from;
    const span = [mids[0] - mids[from], mids[rows.length - 1] - mids[from]]; // the middle may reach the first and the last row's
    try {
      handle.setPointerCapture(e.pointerId);
    } catch (err) {
      /* a synthetic pointer */
    }
    li.classList.add('is-drag');
    function move(m: PointerEvent) {
      const dy = Math.max(span[0], Math.min(span[1], m.clientY - y0));
      lift(li, dy);
      to = targetOf(mids, from, dy);
      shift(rows, from, to, h);
    }
    function up(u: PointerEvent) {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      li.classList.remove('is-drag');
      if (u.type === 'pointercancel' || to === from) return rows.forEach(r => lift(r, 0));
      const order = rows.map(r => r.dataset.part || '');
      const id = order.splice(from, 1)[0];
      order.splice(to, 0, id);
      // Moved while still where it was let go: the row glides from there to its place (s/rec-glide.ts).
      onMove(id, order[to + 1] || null);
      rows.forEach(r => lift(r, 0));
    }
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  }

  function wire(
    root: Element,
    onMove: (id: string, before: string | null) => void,
    onStep: (id: string, dir: number) => void,
  ) {
    root.querySelectorAll('.sp-rec-handle').forEach(function (node) {
      const handle = node as HTMLElement;
      handle.addEventListener('pointerdown', function (e) {
        down(handle, e as PointerEvent, onMove);
      });
      handle.addEventListener('keydown', function (e) {
        const k = (e as KeyboardEvent).key;
        if (k !== 'ArrowUp' && k !== 'ArrowDown') return;
        e.preventDefault();
        onStep(handle.dataset.handle || '', k === 'ArrowUp' ? -1 : 1);
      });
    });
  }

  return { wire: wire, targetOf: targetOf };
})();

window.RecDrag = RecDrag; // bridge until the classic files that read it import it
