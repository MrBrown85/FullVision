// @ts-check
/* grade-audio-wave.js — the recording's wave on the phone's card (slice A8; artboard 61). The bars, the playhead and
   the pins are AudioWave's (shared/audio-wave.js): drawn once from the parts' peaks laid end to end, then only the
   playhead and the pins change, so nothing redraws while a recording plays. A pin is a button; a tap on the bars
   seeks to where it fell. This file only fits AudioWave to the card. */
import type { GaBox, GaSession } from './grade-audio.ts';

export const MGradeAudioWave = (function () {
  'use strict';

  const M = window.MGradeAudioModel;
  const BARS = 64;
  const HEIGHT = 64;

  /**
   * The wave in its place on the card.
   *@param s the card's session
   */
  function mount(box: GaBox, s: GaSession, comments: RecComment[]) {
    const el = box.querySelector('.m-ra-wave');
    if (!el || !window.AudioWave) return;
    el.innerHTML = window.AudioWave.html(M.peaksOf(s.rec.parts, BARS), { height: HEIGHT }); // html-safe: AudioWave's bars, numbers only
    pins(box, s, comments);
  }

  /**
   * The pins drawn again from the recording's comments.
   **/
  function pins(box: GaBox, s: GaSession, comments: RecComment[]) {
    const el = box.querySelector('.m-ra-wave');
    if (el && window.AudioWave) {
      window.AudioWave.paint(el, { pins: window.MGradeAudioMoments.pinList(comments, s.total, s.names) });
    }
  }

  /**
   * The playhead at `ms`.
   **/
  function head(box: GaBox, s: GaSession, ms: number) {
    const el = box.querySelector('.m-ra-wave');
    if (el && window.AudioWave) window.AudioWave.paint(el, { played: s.total > 0 ? ms / s.total : 0 });
  }

  /**
   * Where a tap fell, as ms into the recording.
   **/
  function msAt(box: GaBox, s: GaSession, clientX: number) {
    const el = box.querySelector('.m-ra-wave');
    return el && window.AudioWave ? window.AudioWave.at(el, clientX) * s.total : 0;
  }

  return { mount: mount, pins: pins, head: head, msAt: msAt };
})();

window.MGradeAudioWave = MGradeAudioWave; // bridge until the classic files that read it import it
