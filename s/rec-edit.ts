// @ts-check
import type { RecScreen } from './rec.ts';
/* rec-edit.js — Edit a Part on the student page (docs/plans/audio-submissions-plan.md,
   slice A3; artboard 31). Opened from a part's sheet by the person who recorded
   the part, and only by them. An edit is only ever a change to the part's kept
   ranges (RecEditMath, RecordingModel.cut and .split): the sound is never
   re-encoded. Nothing is saved until Done; Cancel leaves the part as it was.

   The state is `R.edit` (s/rec.js's R is the screen's state). The screen is
   drawn once (s/rec-edit-view.js) and then changed in place, so a drag or the
   playing playhead never redraws the waveform. The pointers and keys are
   s/rec-edit-wave.js, playing is s/rec-edit-play.js, a split is saved by
   s/rec-edit-split.js. */
/** Edit a Part's working state: what the part keeps now, what it kept at first, and the undo steps. */
export interface RecEditState {
  id: string;
  n: number;
  part: { id: string; name: string; ms: number; peaks: number[]; mime: string };
  keep: number[][];
  orig: number[][];
  hist: { keep: number[][]; sel: number[] | null; split: number | null }[];
  /** The playhead, ms. */
  at: number;
  /** The selection to cut [from, to], or null. */
  sel: number[] | null;
  /** Where Split Here was pressed, or null. */
  split: number | null;
  busy: boolean;
  msg: string;
  playing: boolean;
  /** Once Done asked for the split: its key and place, so only the split is asked again (s/rec-edit-split.ts). */
  splitKey?: string;
  splitAt?: number;
}

import type { StudentPageState } from './student.ts';
export const RecEdit = (function () {
  'use strict';
  let S: StudentPageState | null = null;
  let root: Element | null = null;
  const MAX_STEPS = 60;

  function cur(): (RecScreen & { edit: RecEditState }) | null {
    const R = S && S.screen === 'rec' && S.rec;
    return R && R.step === 'edit' && R.edit ? (R as RecScreen & { edit: RecEditState }) : null;
  }

  function snapshot(E: RecEditState) {
    return { keep: E.keep.map((r: number[]) => r.slice()), sel: E.sel && E.sel.slice(), split: E.split };
  }

  /**
   * Remembers how things were, so Undo can bring them back.
   *
   */
  function remember(E: RecEditState, snap?: RecEditState['hist'][number]) {
    E.hist.push(snap || snapshot(E));
    if (E.hist.length > MAX_STEPS) E.hist.shift();
  }

  /** Puts what is on the screen where the state is. */
  function sync() {
    const R = cur();
    if (R && root) window.RecEditView.syncAll(root, R.edit);
  }

  /** Only the playhead, for every frame of playing. */
  function tick() {
    const R = cur();
    if (R && root) window.RecEditView.syncTime(root, R.edit);
  }

  /** Opens Edit a Part on a part.*/
  function open(o: { aid: string; partId: string }) {
    const R = S && S.rec;
    if (!R || !R.rec || R.aid !== o.aid) return;
    const i = R.rec.parts.findIndex((p: RecPart) => p.id === o.partId);
    const p = R.rec.parts[i];
    if (!p || p.by !== R.rec.me) return;
    window.RecPlay.stop();
    const keep = window.RecEditMath.ranges(p);
    R.sheet = '';
    R.sheetAsk = '';
    R.msg = '';
    R.edit = {
      id: p.id,
      n: i + 1,
      part: { id: p.id, name: p.name, ms: p.ms, peaks: p.peaks, mime: p.mime },
      keep: keep,
      orig: keep.map((r: number[]) => r.slice()),
      hist: [],
      at: window.RecEditMath.span(keep)[0],
      sel: null,
      split: null,
      busy: false,
      msg: '',
      playing: false,
    };
    R.step = 'edit';
    window.RecStudent.paint('#sp-rec-title');
  }

  /** The screen.*/
  function html(R: RecScreen) {
    return window.RecEditView.html(R.edit!);
  }

  /** Leaves Edit a Part for Your Recording.*/
  function leave(R: RecScreen) {
    window.RecEditPlay.stop(R.edit);
    R.edit = null;
    R.step = 'home';
    window.RecStudent.paint('[data-act="rec-sheet"][data-part="' + (R.sheet || '') + '"]');
  }

  /** Does an edit: stops playing, remembers how it was, and says why when it cannot. @param fn gives a sentence when it refuses */
  function change(fn: () => string | void) {
    const R = cur();
    if (!R) return;
    const E = R.edit;
    window.RecEditPlay.stop(E);
    const before = snapshot(E);
    const why = fn();
    E.msg = why || '';
    if (!why && JSON.stringify([E.keep, E.split]) !== JSON.stringify([before.keep, before.split])) remember(E, before);
    sync();
  }

  const Mth = function () {
    return window.RecEditMath;
  };

  function placeEnd(E: RecEditState, start: boolean) {
    const sp = Mth().span(E.keep);
    if (start ? E.at > sp[1] - Mth().MIN : E.at < sp[0] + Mth().MIN)
      return start
        ? 'The start must come before the end. Move the playhead earlier.'
        : 'The end must come after the start. Move the playhead later.';
    E.keep = start ? Mth().setStart(E.keep, E.part.ms, E.at) : Mth().setEnd(E.keep, E.part.ms, E.at);
    if (E.split != null && !Mth().splittable(E.keep, E.split)) E.split = null;
  }

  function cutSelection(E: RecEditState) {
    if (!E.sel || E.sel[1] - E.sel[0] < 100)
      return 'Drag across the waveform to select what to cut, then choose Cut Selection.';
    const next = Mth().cutOut(E.keep, E.part.ms, E.sel[0], E.sel[1]);
    if (!next) return 'This selection is almost the whole part. Select less.';
    E.keep = next;
    E.sel = null;
    if (E.split != null && !Mth().splittable(E.keep, E.split)) E.split = null;
  }

  function splitHere(E: RecEditState) {
    if (!Mth().splittable(E.keep, E.at))
      return 'Move the playhead into the middle of the part, with some sound on each side, then choose Split.';
    E.split = E.at;
  }

  function select(E: RecEditState, from: boolean) {
    const s = E.sel;
    E.sel = from ? [E.at, s && s[1] > E.at ? s[1] : E.at] : [s && s[0] < E.at ? s[0] : E.at, E.at];
  }

  /** Undo: the last change comes back. */
  function undo() {
    const R = cur();
    if (!R || !R.edit.hist.length) return;
    const E = R.edit;
    window.RecEditPlay.stop(E);
    const was = E.hist.pop();
    E.keep = was!.keep;
    E.sel = was!.sel;
    E.split = was!.split;
    E.msg = '';
    sync();
  }

  /**
   * Moves the playhead, to `ms` in the file.
   **/
  function seek(E: RecEditState, ms: number) {
    E.at = Math.max(0, Math.min(E.part.ms, Math.round(ms)));
    window.RecEditPlay.seek(E);
    if (root) window.RecEditView.syncTime(root, E);
  }

  function menu(on: boolean) {
    if (!root) return;
    const V = window.RecEditView;
    const m = V.part(root, 'menu');
    const scrim = V.part(root, 'scrim');
    if (m) m.hidden = !on;
    if (scrim) scrim.hidden = !on;
    const b = root.querySelector('[data-act="rec-ed-menu"]');
    if (b) b.setAttribute('aria-expanded', String(on));
    const first = on && m ? m.querySelector('button') : null;
    if (first) first.focus();
    else if (b && !on) (b as HTMLElement).focus();
  }

  function done(R: RecScreen) {
    const E = R.edit!;
    if (E.busy) return;
    const changed = !Mth().same(E.keep, E.orig) || E.split != null;
    if (!changed) return leave(R);
    window.RecEditPlay.stop(E);
    E.busy = true;
    E.msg = '';
    sync();
    window.RecEditSplit.save(R, E).then(
      function () {
        R.edit = null;
        R.step = 'home';
        window.RecStudent.reload(R);
      },
      function (err: Error) {
        E.busy = false;
        E.msg = window.RecWords.say(
          err,
          'The change was not saved. Check the internet connection and choose Done again.',
        );
        sync();
      },
    );
  }

  const ACTS: Record<string, (R: RecScreen, E: RecEditState) => unknown> = {
    'rec-ed-cancel': R => leave(R),
    'rec-ed-done': R => done(R),
    'rec-ed-menu': () =>
      menu(
        !!(
          root &&
          window.RecEditView.part(root, 'menu') &&
          (window.RecEditView.part(root, 'menu') as HTMLElement).hidden
        ),
      ),
    'rec-ed-menu-close': () => menu(false),
    'rec-ed-play': (R, E) => window.RecEditPlay.toggle(R, E, sync, tick),
    'rec-ed-back5': (R, E) => seek(E, E.at - 5000),
    'rec-ed-fwd5': (R, E) => seek(E, E.at + 5000),
    'rec-ed-start': (R, E) => change(() => placeEnd(E, true)),
    'rec-ed-end': (R, E) => change(() => placeEnd(E, false)),
    'rec-ed-cut': (R, E) => change(() => cutSelection(E)),
    'rec-ed-undo': () => undo(),
    'rec-ed-split': (R, E) => {
      menu(false);
      change(() => splitHere(E));
    },
    'rec-ed-selfrom': (R, E) => {
      menu(false);
      change(() => select(E, true));
    },
    'rec-ed-selto': (R, E) => {
      menu(false);
      change(() => select(E, false));
    },
  };

  window.addEventListener('keydown', function (e) {
    const R = cur();
    if (!R || e.key !== 'Escape' || !root) return;
    const m = window.RecEditView.part(root, 'menu');
    if (m && !m.hidden) menu(false);
  });

  StudentPage.addScreens({
    file: 'rec-edit',
    click: function (act: string) {
      const R = cur();
      const fn = ACTS[act];
      if (R && fn) fn(R, R.edit);
    },
    drawn: function (el: Element) {
      const R = cur();
      if (!R) return window.RecEditPlay.stopAll();
      root = el;
      sync();
      window.RecEditWave.wire(el, R.edit, {
        change: change,
        seek: seek,
        sync: sync,
        remember: remember,
        snapshot: snapshot,
      });
    },
    share: function (state, el: Element) {
      if (S && state !== S) window.RecEditPlay.stopAll();
      S = state;
      root = el;
    },
  });

  return { open: open, html: html };
})();

window.RecEdit = RecEdit; // bridge until the classic files that read it import it
