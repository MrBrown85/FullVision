// @ts-check
/* grade-audio-wave.js — the recording's wave on the phone's card (slice A8; artboard 61). The bars, the playhead and
   the pins are AudioWave's (shared/audio-wave.js): drawn once from the parts' peaks laid end to end, then only the
   playhead and the pins change, so nothing redraws while a recording plays. A pin is a button; a tap on the bars
   seeks to where it fell. This file only fits AudioWave to the card. */
export const MGradeAudioWave = (function () {
  'use strict';

  var M = window.MGradeAudioModel;
  var BARS = 64;
  var HEIGHT = 64;

  /** The wave in its place on the card. @param {any} box @param {any} s the card's session */
  function mount(box, s) {
    var el = box.querySelector('.m-ra-wave');
    if (!el || !window.AudioWave) return;
    el.innerHTML = window.AudioWave.html(M.peaksOf(s.rec.parts, BARS), { height: HEIGHT }); // html-safe: AudioWave's bars, numbers only
    pins(box, s);
  }

  /** The pins drawn again from the card's comments. @param {any} box @param {any} s */
  function pins(box, s) {
    var el = box.querySelector('.m-ra-wave');
    if (el && window.AudioWave) {
      window.AudioWave.paint(el, { pins: window.MGradeAudioMoments.pinList(s.comments, s.total, s.names) });
    }
  }

  /** The playhead at `ms`. @param {any} box @param {any} s @param {number} ms */
  function head(box, s, ms) {
    var el = box.querySelector('.m-ra-wave');
    if (el && window.AudioWave) window.AudioWave.paint(el, { played: s.total > 0 ? ms / s.total : 0 });
  }

  /** Where a tap fell, as ms into the recording. @param {any} box @param {any} s @param {number} clientX */
  function msAt(box, s, clientX) {
    var el = box.querySelector('.m-ra-wave');
    return el && window.AudioWave ? window.AudioWave.at(el, clientX) * s.total : 0;
  }

  return { mount: mount, pins: pins, head: head, msAt: msAt };
})();

window.MGradeAudioWave = MGradeAudioWave; // bridge until the classic files that read it import it
