// @ts-check
/* rec-edit-view.ts — Edit a Part (artboard 31; measurements from 15 and 16):
   the nav with Cancel, ⋯ and Done, the playhead's time and what the part keeps,
   the tall waveform with its two end handles and the trimmed ends greyed, the
   play row, Start Here, End Here, Cut Selection and Undo; Split and the two
   ends of a selection sit behind ⋯ (every drag has a tap way).

   `html(E)` draws the screen once. After that nothing is drawn again: `sync`
   puts the numbers, the grey, the handles and the buttons where the state is
   now, so the waveform never redraws while playing or while an end is dragged.
   The state `E` is s/rec-edit.ts's. */
import { esc } from '../shared/html.ts';
import type { RecEditState } from './rec-edit.ts';

export const RecEditView = (function () {
  'use strict';
  const I = window.RecIcons;
  const HEIGHT = 150;
  const BARS = 72; // the artboard draws 70 bars 3 px wide; more would shrink to nothing between their 2 px gaps
  const fmt = window.RecUi.fmt;

  /** A handle on one end of what is kept: a slider a pointer or the arrow keys move.*/
  function handle(edge: string) {
    return (
      '<div class="sp-rec-ed-handle sp-rec-ed-h-' +
      edge +
      '" data-edge="' +
      edge +
      '" role="slider" tabindex="0" aria-orientation="horizontal" aria-label="' +
      (edge === 'start' ? 'Start handle' : 'End handle') +
      '"><i></i></div>'
    );
  }

  /** The two round buttons beside Play, and Play. */
  function transport() {
    return (
      '<div class="sp-rec-ed-transport"><button type="button" class="sp-rec-ed-skip" data-act="rec-ed-back5" aria-label="Back 5 seconds">' +
      I.icon('back5', 22, 2) +
      '</button><button type="button" class="sp-rec-ed-playbtn" data-act="rec-ed-play" data-ed="play" aria-label="Play"><span class="on">' +
      window.RecUi.play(28) +
      '</span><span class="off">' +
      I.icon('pause', 28, 2.6) +
      '</span></button><button type="button" class="sp-rec-ed-skip" data-act="rec-ed-fwd5" aria-label="Forward 5 seconds">' +
      I.icon('fwd5', 22, 2) +
      '</button></div>'
    );
  }

  /** The three edits that need the playhead or a selection. */
  function buttons() {
    return (
      '<div class="sp-rec-ed-grid">' +
      I.btn('sp-btn-tint sp-rec-ed-b', 'rec-ed-start', 'startHere', 'Start Here') +
      I.btn('sp-btn-tint sp-rec-ed-b', 'rec-ed-end', 'endHere', 'End Here') +
      I.btn('sp-btn-line sp-rec-ed-b sp-rec-ed-wide2', 'rec-ed-cut', 'scissors', 'Cut Selection', ' data-ed="cut"') +
      '</div>'
    );
  }

  /** What ⋯ opens. */
  function menu() {
    const item = function (act: string, ic: string, label: string) {
      return (
        '<button type="button" role="menuitem" class="sp-rec-menu-item" data-act="' +
        act +
        '">' +
        I.icon(ic, 20, 2) +
        esc(label) +
        '</button>'
      );
    };
    return (
      '<div class="sp-rec-ed-scrim" data-act="rec-ed-menu-close" data-ed="scrim" hidden></div>' +
      '<div class="sp-rec-menu sp-rec-ed-menu" role="menu" aria-label="More edits" data-ed="menu" hidden>' +
      item('rec-ed-split', 'split', 'Split') +
      item('rec-ed-selfrom', 'startHere', 'Select From Here') +
      item('rec-ed-selto', 'endHere', 'Select Up to Here') +
      '</div>'
    );
  }

  /** The whole screen.*/
  function html(E: RecEditState) {
    const M = window.RecordingModel;
    const name = M.label(E.part as RecPart, E.n);
    return (
      '<header class="sp-rec-nav sp-rec-ed-nav"><button type="button" class="sp-rec-cancel" data-act="rec-ed-cancel">Cancel</button>' +
      '<h1 class="sp-rec-nav-title sp-rec-ed-title" id="sp-rec-title" tabindex="-1">' +
      esc('Edit ' + name) +
      '</h1><button type="button" class="sp-rec-ed-more" data-act="rec-ed-menu" aria-label="More edits" aria-haspopup="menu" aria-expanded="false">' +
      I.DOTS +
      '</button><button type="button" class="sp-rec-ed-done" data-act="rec-ed-done" data-ed="done">Done</button>' +
      menu() +
      '</header>' +
      '<div class="sp-rec-body sp-rec-ed"><div class="sp-rec-ed-top"><span class="sp-rec-ed-time" data-ed="time" role="timer" aria-live="off">0:00</span>' +
      '<span class="sp-rec-ed-keeps" data-ed="keeps"></span></div>' +
      '<div class="sp-rec-ed-card"><div class="sp-rec-ed-wave" data-ed="wave" tabindex="0" role="slider" aria-label="Playhead" aria-orientation="horizontal">' +
      window.AudioWave.html(window.RecEditMath.bars(E.part.peaks, BARS), { height: HEIGHT }) +
      handle('start') +
      handle('end') +
      '</div><div class="sp-rec-ed-axis" aria-hidden="true"><span>' +
      fmt(0) +
      '</span><span>' +
      fmt(E.part.ms / 2) +
      '</span><span>' +
      fmt(E.part.ms) +
      '</span></div></div>' +
      transport() +
      buttons() +
      '<p class="sp-rec-ed-note" data-ed="note" role="status" hidden></p>' +
      '<p class="sp-send-msg sp-msg sp-rec-ed-msg" data-ed="msg" role="alert" hidden></p>' +
      I.btn('sp-btn-quiet sp-rec-ed-undo', 'rec-ed-undo', 'undo2', 'Undo', ' data-ed="undo"') +
      '</div>'
    );
  }

  function part(root: Element, key: string): HTMLElement | null {
    return root.querySelector('[data-ed="' + key + '"]') as HTMLElement | null;
  }

  function say(el: HTMLElement | null, text: string) {
    if (!el) return;
    el.textContent = text;
    el.hidden = !text;
  }

  /**
   * The fraction (0-1) a file time is along the part.
   **/
  function frac(E: RecEditState, t: number) {
    return E.part.ms ? Math.min(1, Math.max(0, t / E.part.ms)) : 0;
  }

  /**
   * The playhead, and what depends on it only (cheap enough for every frame of playing).
   **/
  function syncTime(root: Element, E: RecEditState) {
    const time = part(root, 'time');
    if (time) time.textContent = fmt(E.at);
    const wave = part(root, 'wave');
    if (wave) {
      window.AudioWave.paint(wave, { played: frac(E, E.at) });
      wave.setAttribute('aria-valuetext', fmt(E.at));
    }
  }

  /**
   * Everything else: the ends, the grey, the selection, the buttons.
   **/
  function syncAll(root: Element, E: RecEditState) {
    const Math2 = window.RecEditMath;
    const wave = part(root, 'wave');
    const sp = Math2.span(E.keep);
    if (wave) {
      const grey = Math2.trimmed(E.keep, E.part.ms).map(r => [frac(E, r[0]), frac(E, r[1])]);
      const sel = E.sel ? [frac(E, E.sel[0]), frac(E, E.sel[1])] : null;
      window.AudioWave.paint(wave, {
        trimmed: grey,
        loop: sel,
        boundaries: E.split == null ? [] : [frac(E, E.split)],
      });
      wave.querySelectorAll<HTMLElement>('[data-edge]').forEach(function (h) {
        const start = h.dataset.edge === 'start';
        h.style.left = frac(E, sp[start ? 0 : 1]) * 100 + '%';
        h.setAttribute('aria-valuetext', fmt(sp[start ? 0 : 1]));
      });
    }
    say(part(root, 'keeps'), 'Keeps ' + fmt(sp[0]) + ' – ' + fmt(sp[1]));
    say(part(root, 'note'), E.split == null ? '' : 'Splits Into Two Parts at ' + fmt(E.split));
    say(part(root, 'msg'), E.msg || '');
    const cut = part(root, 'cut') as HTMLButtonElement | null;
    if (cut) cut.disabled = !E.sel;
    const undo = part(root, 'undo') as HTMLButtonElement | null;
    if (undo) undo.disabled = !E.hist.length;
    const done = part(root, 'done') as HTMLButtonElement | null;
    if (done) done.disabled = !!E.busy;
    const play = part(root, 'play');
    if (play) {
      play.classList.toggle('is-playing', !!E.playing);
      play.setAttribute('aria-label', E.playing ? 'Pause' : 'Play');
    }
    syncTime(root, E);
  }

  return { html: html, syncAll: syncAll, syncTime: syncTime, part: part, frac: frac };
})();

window.RecEditView = RecEditView; // bridge until the classic files that read it import it
