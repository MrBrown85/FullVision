// @ts-check
/* The waveform every recording screen draws (artboard 15, "The Waveform";
   docs/plans/audio-submissions-plan.md). Styles: shared/audio-wave.css.

   AudioWave.html(peaks, { height }) draws the bars once. AudioWave.paint(el,
   { played, boundaries, pins, loop, trimmed }) changes only what it is
   given, so a screen calls paint(el, { played }) on every time event and
   the bars never redraw while playing. Every position is a fraction of the
   whole, 0–1:
   - played: where the playhead is; bars before it are the played colour.
   - boundaries: [0.42, …] part boundaries, a dashed line each.
   - pins: [{ id, at, label, name }] buttons above the bars; `label` is what
     the pin shows ("2:14 · Communicating"), `name` what a screen reader
     says. A click on one reaches the screen's own listener with
     data-pin-id on the button.
   - loop: [a, b] or null, the amber band.
   - trimmed: [[a, b], …] ranges cut off, grey (a student's edit only).
   AudioWave.at(el, clientX) gives the fraction under a pointer, for seeking. */
import { esc } from './html.ts';

export const AudioWave = (function () {
  function waveFrac(v: number) {
    return !isFinite(v) ? 0 : Math.min(1, Math.max(0, v));
  }

  function wavePct(x: number) {
    return Math.round(waveFrac(x) * 1e5) / 1e3 + '%';
  }

  /**
   * One row of bars.
   **/
  function waveBars(peaks: number[], cls: string) {
    let out = '<div class="aw-bars ' + cls + '" aria-hidden="true">';
    peaks.forEach(function (p, i) {
      // A silent slice still shows a dot, so the length of the recording reads.
      const h = Math.max(4, Math.min(100, Math.round(Number(p) || 0)));
      out += '<span class="aw-bar" data-i="' + i + '" style="height:' + h + '%"></span>';
    });
    return out + '</div>';
  }

  /**
   * The waveform's markup: bars ahead, the same bars played (shown up to the
   * playhead), and empty layers for the loop, boundaries, playhead and pins.
   * @param peaks 0–100 @param [opts] height in px (student 120–150, grader 120, voice note 30)
   */
  function waveHtml(peaks: number[], opts: { height?: number }) {
    const list = Array.isArray(peaks) && peaks.length ? peaks : [0];
    const height = Math.max(16, Math.round((opts && opts.height) || 120));
    return (
      '<div class="aw" data-aw style="height:' +
      height +
      'px;--aw-played:0%">' +
      waveBars(list, 'aw-ahead') +
      waveBars(list, 'aw-played') +
      '<div class="aw-loop" hidden></div>' +
      '<div class="aw-marks" aria-hidden="true"></div>' +
      '<div class="aw-head" aria-hidden="true"></div>' +
      '<div class="aw-pins"></div>' +
      '</div>'
    );
  }

  /**
   * The waveform element itself, from it or its container.
   **/
  function waveRoot(el: Element): HTMLElement | null {
    if (!el) return null;
    if (el.hasAttribute && el.hasAttribute('data-aw')) return el as HTMLElement;
    return el.querySelector('[data-aw]') as HTMLElement | null;
  }

  function waveLoop(w: HTMLElement, loop: number[] | null) {
    const band = w.querySelector('.aw-loop') as HTMLElement | null;
    if (!band) return;
    if (!loop || loop.length < 2) {
      band.hidden = true;
      return;
    }
    const a = waveFrac(Math.min(loop[0], loop[1]));
    const b = waveFrac(Math.max(loop[0], loop[1]));
    band.hidden = false;
    band.style.left = wavePct(a);
    band.style.width = wavePct(b - a);
  }

  function waveBoundaries(w: HTMLElement, list: number[]) {
    const marks = w.querySelector('.aw-marks');
    if (!marks) return;
    marks.innerHTML = (list || [])
      .map(function (at) {
        return '<span class="aw-boundary" style="left:' + wavePct(at) + '"></span>';
      })
      .join('');
  }

  function wavePins(w: HTMLElement, pins: { id: string; at: number; label: string; name?: string }[]) {
    const box = w.querySelector('.aw-pins');
    if (!box) return;
    box.innerHTML = (pins || [])
      .map(function (p) {
        return (
          '<button type="button" class="aw-pin" data-pin-id="' +
          esc(p.id) +
          '" style="left:' +
          wavePct(p.at) +
          '" aria-label="' +
          esc(p.name || p.label) +
          '">' +
          esc(p.label) +
          '</button>'
        );
      })
      .join('');
  }

  /**
   * Greys the bars inside the trimmed ranges.
   **/
  function waveTrimmed(w: HTMLElement, ranges: number[][]) {
    const layers = w.querySelectorAll('.aw-bars');
    layers.forEach(function (layer) {
      const spans = layer.children;
      const n = spans.length;
      for (let i = 0; i < n; i++) {
        const mid = (i + 0.5) / n;
        const cut = (ranges || []).some(function (r) {
          return mid >= Math.min(r[0], r[1]) && mid < Math.max(r[0], r[1]);
        });
        spans[i].classList.toggle('aw-cut', cut);
      }
    });
  }

  /**
   * Changes only the parts named in `state`.
   * @param el the waveform or a box holding it
   **/
  function wavePaint(
    el: Element,
    state: {
      played?: number;
      boundaries?: number[];
      pins?: { id: string; at: number; label: string; name?: string }[];
      loop?: number[] | null;
      trimmed?: number[][];
    },
  ) {
    const w = waveRoot(el);
    if (!w || !state) return;
    if (state.played !== undefined) w.style.setProperty('--aw-played', wavePct(state.played));
    if (state.loop !== undefined) waveLoop(w, state.loop);
    if (state.boundaries !== undefined) waveBoundaries(w, state.boundaries);
    if (state.pins !== undefined) wavePins(w, state.pins);
    if (state.trimmed !== undefined) waveTrimmed(w, state.trimmed);
  }

  /**
   * The fraction of the waveform under clientX.
   **/
  function waveAt(el: Element, clientX: number) {
    const w = waveRoot(el);
    if (!w) return 0;
    const box = w.getBoundingClientRect();
    return box.width > 0 ? waveFrac((clientX - box.left) / box.width) : 0;
  }

  return { html: waveHtml, paint: wavePaint, at: waveAt };
})();

window.AudioWave = AudioWave; // bridge until the classic files that read it import it
