// @ts-check
/* rec-edit-wave.js — the hands on Edit a Part's waveform (artboard 31): drag
   either end handle to trim, drag across the bars to select what to cut, tap
   the bars to move the playhead. Every one has a tap way: the handles are
   sliders (arrow keys move one by a second, with Shift by five), the waveform
   is a slider for the playhead, and Start Here, End Here and the ⋯ menu do
   the same by buttons. Pointer capture keeps a drag with the element when the
   finger leaves it. Nothing is drawn again; s/rec-edit.js's sync moves it. */
export type Api = { change: Function; seek: Function; sync: Function; remember: Function; snapshot: Function };
export type Drag = {
  id: number;
  x: number;
  edge: string;
  moved: boolean;
  before: { keep: number[][]; sel: number[] | null; split: number | null };
  from: number;
};
export type Hands = { box: HTMLElement; E: RecEditState; api: Api; drag: Drag | null };

import type { RecEditState } from './rec-edit.ts';
export const RecEditWave = (function () {
  'use strict';
  const TAP = 6; // px a pointer may move and still be a tap
  const KEY_MS = 1000;
  const KEY_BIG = 5000;

  /**
   * The place in the file under a pointer, in ms.
   **/
  function msAt(h: Hands, x: number) {
    return Math.round(window.AudioWave.at(h.box, x) * h.E.part.ms);
  }

  function down(h: Hands, e: PointerEvent) {
    if (e.button) return;
    const edge = (e.target as Element).closest('[data-edge]');
    if (h.E.playing) {
      window.RecEditPlay.stop(h.E);
      h.api.sync();
    }
    h.drag = {
      id: e.pointerId,
      x: e.clientX,
      edge: edge ? (edge as HTMLElement).dataset.edge || '' : '',
      moved: false,
      before: h.api.snapshot(h.E),
      from: msAt(h, e.clientX),
    };
    try {
      h.box.setPointerCapture(e.pointerId);
    } catch (err) {
      /* a pointer that is already gone */
    }
  }

  function move(h: Hands, e: PointerEvent) {
    const d = h.drag;
    if (!d || e.pointerId !== d.id) return;
    if (!d.moved && Math.abs(e.clientX - d.x) < TAP) return;
    d.moved = true;
    const t = msAt(h, e.clientX);
    const Mth = window.RecEditMath;
    const E = h.E;
    if (d.edge === 'start') E.keep = Mth.setStart(d.before.keep, E.part.ms, t);
    else if (d.edge === 'end') E.keep = Mth.setEnd(d.before.keep, E.part.ms, t);
    else E.sel = [Math.min(d.from, t), Math.max(d.from, t)];
    E.msg = '';
    h.api.sync();
  }

  function up(h: Hands, e: PointerEvent) {
    const d = h.drag;
    if (!d || e.pointerId !== d.id) return;
    h.drag = null;
    const E = h.E;
    if (d.edge && d.moved) {
      if (!window.RecEditMath.same(E.keep, d.before.keep)) h.api.remember(E, d.before);
      const sp = window.RecEditMath.span(E.keep);
      E.at = Math.max(sp[0], Math.min(sp[1], E.at));
      h.api.sync();
    } else if (!d.edge && !d.moved) {
      h.api.seek(E, msAt(h, e.clientX));
    } else if (!d.edge && E.sel && E.sel[1] - E.sel[0] < 100) {
      E.sel = null;
      h.api.sync();
    }
  }

  function cancel(h: Hands, e: PointerEvent) {
    const d = h.drag;
    if (!d || e.pointerId !== d.id) return;
    h.E.keep = d.before.keep;
    h.E.sel = d.before.sel;
    h.drag = null;
    h.api.sync();
  }

  /**
   * The arrow keys: the playhead, or an end handle by a second (five with Shift).
   **/
  function key(h: Hands, e: KeyboardEvent) {
    const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    const step = dir * (e.shiftKey ? KEY_BIG : KEY_MS);
    const E = h.E;
    const edge = (e.target as Element).closest('[data-edge]');
    if (!edge) return h.api.seek(E, E.at + step);
    const Mth = window.RecEditMath;
    const start = (edge as HTMLElement).dataset.edge === 'start';
    h.api.change(function () {
      const sp = Mth.span(E.keep);
      E.keep = start ? Mth.setStart(E.keep, E.part.ms, sp[0] + step) : Mth.setEnd(E.keep, E.part.ms, sp[1] + step);
    });
    const again = h.box.querySelector('[data-edge="' + (start ? 'start' : 'end') + '"]');
    if (again) (again as HTMLElement).focus();
  }

  function wire(root: Element, E: RecEditState, api: Api) {
    const wave = window.RecEditView.part(root, 'wave');
    if (!wave) return;
    const h: Hands = { box: wave, E: E, api: api, drag: null };
    wave.addEventListener('pointerdown', e => down(h, e));
    wave.addEventListener('pointermove', e => move(h, e));
    wave.addEventListener('pointerup', e => up(h, e));
    wave.addEventListener('pointercancel', e => cancel(h, e));
    wave.addEventListener('keydown', e => key(h, e));
  }

  return { wire: wire };
})();

window.RecEditWave = RecEditWave; // bridge until the classic files that read it import it
