// @ts-check
/* rec-play.js — playing on the student's Your Recording screens: one part,
   the whole recording (Play All), a take on Listen Back, or the saved bit of
   a stopped recording. One player at a time (shared/audio-player.js, which
   plays the kept ranges of several files as one timeline); starting another
   stops the first.

   A screen asks for a source by key, 'all', 'part:<id>', 'take' or 'saved'.
   Its play button, bars and time are marked data-play, data-pbars and
   data-ptime with that key; the screen is drawn again for many reasons, so
   RecPlay.apply(root) puts the playing state back on what was drawn. The bars
   and times are changed in place on every frame, never by drawing again
   (artboard 15: the waveform never redraws while playing). */
export const RecPlay = (function () {
  'use strict';

  /** @type {{ key: string, player: any, total: number, off: Function, root: Element | null } | null} */
  var cur = null;
  /** @type {Element | null} */
  var host = null;
  var rate = 1;

  /** @param {number} ms */
  function fmt(ms) {
    return window.RecordingModel.fmt(Math.max(0, ms));
  }

  /** Shows what is playing on the screen. @param {string} key @param {number} ms @param {boolean} playing */
  function show(key, ms, playing) {
    if (!host) return;
    var total = cur ? cur.total : 0;
    var q =
      '[data-play="' + key + '"],[data-ptime="' + key + '"],[data-pbars="' + key + '"],[data-pwords="' + key + '"]';
    host.querySelectorAll(q).forEach(function (/** @type {any} */ el) {
      if (el.dataset.play) el.classList.toggle('is-playing', playing);
      if (el.dataset.play) el.setAttribute('aria-label', (playing ? 'Pause ' : 'Play ') + (el.dataset.name || ''));
      if (el.dataset.ptime) el.textContent = fmt(ms) + ' / ' + fmt(total);
      if (el.dataset.pwords) el.textContent = playing ? 'Pause · ' + fmt(ms) : el.dataset.idle || '';
      if (el.dataset.pbars) {
        var on = Math.floor((total ? ms / total : 0) * el.children.length);
        for (var i = 0; i < el.children.length; i++)
          el.children[i].classList.toggle('on', i < on && (playing || ms > 0));
      }
    });
  }

  function stop() {
    if (!cur) return;
    var c = cur;
    cur = null;
    c.off();
    try {
      c.player.destroy();
    } catch (e) {
      /* already gone */
    }
    show(c.key, 0, false);
  }

  /** @param {any} part @param {Record<string,string>} urls */
  function oneSource(part, urls) {
    return {
      segments: window.RecordingModel.segments([part]),
      urlOf: function (/** @type {any} */ p) {
        return urls[p.id];
      },
    };
  }

  /** Starts or pauses the source with this key. `source()` gives { segments, urlOf }, and is called only to start. `from` (ms) is where a new start begins. @param {string} key @param {() => { segments: any[], urlOf: (p: any) => string }} source @param {number} [from] */
  function toggle(key, source, from) {
    if (cur && cur.key === key) {
      cur.player.toggle();
      show(key, cur.player.time(), cur.player.playing());
      return;
    }
    stop();
    var src = source();
    var player = /** @type {any} */ (window).AudioPlayer.create(src);
    var total = player.duration();
    var offs = [
      player.on('time', function (/** @type {number} */ ms) {
        if (cur && cur.player === player) show(key, ms, player.playing());
      }),
      player.on('end', function () {
        if (cur && cur.player === player) {
          player.seek(0);
          show(key, 0, false);
        }
      }),
      player.on('error', function () {
        if (cur && cur.player === player) show(key, 0, false);
      }),
    ];
    cur = {
      key: key,
      player: player,
      total: total,
      root: host,
      off: function () {
        offs.forEach(function (f) {
          f();
        });
      },
    };
    player.rate(rate);
    if (from) player.seek(from);
    Promise.resolve(player.play()).then(null, function () {
      if (cur && cur.player === player) show(key, 0, false);
    });
    show(key, 0, true);
  }

  /** Plays the source with this key from `ms` (the transcript's line pressed): started, or moved and kept playing. @param {string} key @param {() => { segments: any[], urlOf: (p: any) => string }} source @param {number} ms */
  function playFrom(key, source, ms) {
    if (!cur || cur.key !== key) return toggle(key, source, ms);
    cur.player.seek(ms);
    if (!cur.player.playing()) Promise.resolve(cur.player.play()).then(null, function () {});
    show(key, cur.player.time(), true);
  }

  /** The speed of what is playing and of the next thing: 1 or 1.5. @param {number} r */
  function setRate(r) {
    rate = r === 1.5 ? 1.5 : 1;
    if (cur) cur.player.rate(rate);
    return rate;
  }

  /** Called after every draw of a recording screen. @param {Element | null} root */
  function apply(root) {
    host = root;
    if (cur && root) show(cur.key, cur.player.time(), cur.player.playing());
  }

  return {
    toggle: toggle,
    playFrom: playFrom,
    time: function () {
      return cur ? cur.player.time() : 0;
    },
    stop: stop,
    apply: apply,
    oneSource: oneSource,
    setRate: setRate,
    rate: function () {
      return rate;
    },
    playingKey: function () {
      return cur && cur.player.playing() ? cur.key : '';
    },
  };
})();

window.RecPlay = RecPlay; // bridge until the classic files that read it import it
