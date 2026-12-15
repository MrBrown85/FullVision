// @ts-check
/* assign-audio-wave.js — a recording's waveform for the Assignments page and the Inbox (slice A6). The bars,
   the played layer and the playhead are the engine's (AudioWave, shared/audio-wave.js); this file only
   gives each bar the colour of the person who speaks it (the plan's eight colours, none of them a level
   colour), marks where each part begins, and says where the playhead stands. */
export const AssignAudioWave = (function () {
  'use strict';
  var W = /** @type {any} */ (window);

  /** The wave's markup, drawn on a loose element so only AudioWave's public calls shape it.
      @param {any} rec a Recording @param {{ height:number, bars:number, played?:number, marks?:boolean }} o */
  function html(rec, o) {
    var M = W.AssignAudioModel;
    var bars = M.barsOf(rec, o.bars);
    var box = document.createElement('div');
    // html-safe: AudioWave.html draws numbers only
    box.innerHTML = W.AudioWave.html(
      bars.map(function (/** @type {any} */ b) {
        return b.h;
      }),
      { height: o.height },
    );
    box.querySelectorAll('.aw-bar').forEach(function (/** @type {any} */ el, /** @type {number} */ i) {
      var c = W.RecordingModel.colour(rec.members, bars[i] && bars[i].who, null).solid;
      el.style.setProperty('--aw-played-c', c);
      el.style.setProperty('--aw-ahead-c', M.tint(c));
    });
    var paint = { played: o.played || 0 };
    if (o.marks) /** @type {any} */ (paint).boundaries = M.boundaries(rec);
    W.AudioWave.paint(box, paint);
    return box.innerHTML;
  }

  /** The playhead, as a fraction of the whole. @param {Element} wave the element holding the waveform @param {number} frac */
  function progress(wave, frac) {
    W.AudioWave.paint(wave, { played: frac });
  }

  return { html: html, progress: progress };
})();

window.AssignAudioWave = AssignAudioWave; // bridge until the classic files that read it import it
