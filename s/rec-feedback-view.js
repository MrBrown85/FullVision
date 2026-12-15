// @ts-check
/* rec-feedback-view.js — Listen to Your Work (artboard 33), drawn: the parts named by person over the
   waveform, the player's controls, and the teacher's comments as a list with their time and criterion.
   Pure drawing (docs/plans/audio-submissions-plan.md, slice A4): `H` is s/rec-feedback-play.js's state
   { aid, title, rec, criteria, comments, marks, ... }. Everything from the data goes through esc. The
   waveform's bars, the playhead, the time and the lit comment change in place while it plays (the
   player's job), never by drawing again. */
import { esc } from '../shared/html.js';

export const RecHearView = (function () {
  'use strict';
  var BARS = 64;
  var U = window.RecUi;
  var CHAT =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>';
  const M = U.M;

  /** Bars of at most `n`, each the loudest of its slice. @param {number[]} peaks @param {number} n */
  function resample(peaks, n) {
    var src = peaks && peaks.length ? peaks : [20];
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = Math.floor((i * src.length) / n);
      var b = Math.max(a + 1, Math.floor(((i + 1) * src.length) / n));
      out.push(Math.max.apply(null, src.slice(a, b).concat([0])));
    }
    return out;
  }

  /** The whole recording's bars, a share for each part by its length: { peaks, spans:[{ n, by }] }. @param {any} rec */
  function peaksOf(rec) {
    var total = Math.max(1, M().total(rec.parts));
    /** @type {number[]} */
    var peaks = [];
    var spans = rec.parts.map(function (/** @type {any} */ p) {
      var n = Math.max(2, Math.round((BARS * M().partMs(p)) / total));
      peaks = peaks.concat(resample(p.peaks, n));
      return { n: n, by: p.by };
    });
    return { peaks: peaks, spans: spans };
  }

  /** Who a part is by, short: You, Partner, or a first name. @param {any} rec @param {string} id */
  function byWord(rec, id) {
    if (id === rec.me) return 'You';
    return rec.members.length === 2 ? 'Partner' : U.who(rec, id);
  }

  /** The parts, named by person, one coloured label each, as wide as the part is long. @param {any} rec */
  function strip(rec) {
    return (
      '<div class="sp-rcl-strip">' +
      rec.parts
        .map(function (/** @type {any} */ p, /** @type {number} */ i) {
          var c = M().colour(rec.members, p.by, rec.me);
          var name = M().label(p, i + 1) + ' · ' + byWord(rec, p.by);
          return (
            '<span class="sp-rcl-tag" style="flex:' +
            Math.max(1, M().partMs(p)) +
            ';background:' +
            c.soft +
            ';color:' +
            c.text +
            '" title="' +
            esc(name) +
            '">' +
            esc(M().partMs(p) < M().total(rec.parts) * 0.14 ? String(i + 1) : name) +
            '</span>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /** The play button, the time and the speed. @param {any} H */
  function controls(H) {
    return (
      '<div class="sp-rcl-controls"><button type="button" class="sp-rcl-play" data-act="rcl-toggle" data-rcl-play aria-label="Play">' +
      '<span class="sp-rec-play-on">' +
      U.play(20) +
      '</span><span class="sp-rec-play-off">' +
      U.icon('pause', 20, 3) +
      '</span></button><span class="sp-rcl-time" data-rcl-time>' +
      esc('0:00 / ' + M().fmt(M().total(H.rec.parts))) +
      '</span><button type="button" class="sp-rcl-speed" data-act="rcl-speed" data-rcl-speed aria-label="Playback speed">1×</button></div>'
    );
  }

  /** One comment: its time, its criterion, the teacher's words. @param {any} H @param {any} c */
  function comment(H, c) {
    var crit = H.criteria.filter((/** @type {any} */ x) => x.id === c.crit)[0];
    return (
      '<button type="button" class="sp-rcl-comment" data-act="rcl-comment" data-id="' +
      esc(c.id) +
      '" data-at="' +
      Math.round(c.at) +
      '"><span class="sp-rcl-head"><span class="sp-rcl-t">' +
      esc(M().fmt(c.at)) +
      '</span>' +
      (crit ? '<span class="sp-rcl-crit">' + esc(crit.name) + '</span>' : '') +
      '<span class="sp-rcl-now" data-rcl-now></span></span><span class="sp-rcl-text">' +
      esc(c.text) +
      '</span></button>'
    );
  }

  /** The screen. @param {any} H @param {boolean} reflect @returns {string} */
  function html(H, reflect) {
    return (
      '<main class="sp-main sp-rec sp-rcl"><button type="button" class="sp-rcl-back" data-act="rcl-back">' +
      U.icon('back', 20, 2.2) +
      'Your Feedback</button><h1 class="sp-rcl-h" id="sp-rcl-title" tabindex="-1">Listen to Your Work</h1>' +
      '<section class="sp-rcl-player" aria-label="Your recording">' +
      strip(H.rec) +
      '<div class="sp-rcl-wave" data-rcl-wave>' +
      window.AudioWave.html(H.wave.peaks, { height: 72 }) +
      '</div>' +
      controls(H) +
      '</section>' +
      (H.comments.length
        ? '<div class="sp-rcl-list" role="list">' +
          H.comments.map((/** @type {any} */ c) => comment(H, c)).join('') +
          '</div>'
        : '') +
      (reflect
        ? '<button type="button" class="sp-btn sp-btn-tint sp-rcl-reflect" data-act="rcl-reflect">' +
          CHAT +
          'Reflect on This Feedback</button>'
        : '') +
      '</main>'
    );
  }

  return { html: html, peaksOf: peaksOf };
})();

window.RecHearView = RecHearView; // bridge until the classic files that read it import it
