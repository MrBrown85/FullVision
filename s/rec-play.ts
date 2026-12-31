// @ts-check
/* rec-play.ts — playing on the student's Your Recording screens: one part,
   the whole recording (Play All), a take on Listen Back, or the saved bit of
   a stopped recording. One player at a time (shared/audio-player.ts, which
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

  let cur: { key: string; player: AudioPlayerApi; total: number; off: () => void; root: Element | null } | null = null;
  let host: Element | null = null;
  let rate = 1;

  function fmt(ms: number) {
    return window.RecordingModel.fmt(Math.max(0, ms));
  }

  /**
   * Shows what is playing on the screen.
   **/
  function show(key: string, ms: number, playing: boolean) {
    if (!host) return;
    const total = cur ? cur.total : 0;
    const q =
      '[data-play="' + key + '"],[data-ptime="' + key + '"],[data-pbars="' + key + '"],[data-pwords="' + key + '"]';
    host.querySelectorAll<HTMLElement>(q).forEach(function (el: HTMLElement) {
      if (el.dataset.play) el.classList.toggle('is-playing', playing);
      if (el.dataset.play) el.setAttribute('aria-label', (playing ? 'Pause ' : 'Play ') + (el.dataset.name || ''));
      if (el.dataset.ptime) el.textContent = fmt(ms) + ' / ' + fmt(total);
      if (el.dataset.pwords) el.textContent = playing ? 'Pause · ' + fmt(ms) : el.dataset.idle || '';
      if (el.dataset.pbars) {
        const on = Math.floor((total ? ms / total : 0) * el.children.length);
        for (let i = 0; i < el.children.length; i++)
          el.children[i].classList.toggle('on', i < on && (playing || ms > 0));
      }
    });
  }

  function stop() {
    if (!cur) return;
    const c = cur;
    cur = null;
    c.off();
    try {
      c.player.destroy();
    } catch (e) {
      /* already gone */
    }
    show(c.key, 0, false);
  }

  function oneSource(part: RecPart, urls: Record<string, string>) {
    return {
      segments: window.RecordingModel.segments([part]),
      urlOf: function (p: RecPart) {
        return urls[p.id];
      },
    };
  }

  /**
   * Starts or pauses the source with this key. `source()` gives { segments, urlOf }, and is called only to start. `from` (ms) is where a new start begins.
   *
   */
  function toggle(
    key: string,
    source: () => { segments: AudioSegment[]; urlOf: (p: RecPart) => string },
    from?: number,
  ) {
    if (cur && cur.key === key) {
      cur.player.toggle();
      show(key, cur.player.time(), cur.player.playing());
      return;
    }
    stop();
    const src = source();
    const player = window.AudioPlayer.create(src);
    const total = player.duration();
    const offs = [
      player.on('time', function (ms: number) {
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

  /**
   * Plays the source with this key from `ms` (the transcript's line pressed): started, or moved and kept playing.
   **/
  function playFrom(
    key: string,
    source: () => { segments: AudioSegment[]; urlOf: (p: RecPart) => string },
    ms: number,
  ) {
    if (!cur || cur.key !== key) return toggle(key, source, ms);
    cur.player.seek(ms);
    if (!cur.player.playing()) Promise.resolve(cur.player.play()).then(null, function () {});
    show(key, cur.player.time(), true);
  }

  /** The speed of what is playing and of the next thing: 1 or 1.5.*/
  function setRate(r: number) {
    rate = r === 1.5 ? 1.5 : 1;
    if (cur) cur.player.rate(rate);
    return rate;
  }

  /** Called after every draw of a recording screen.*/
  function apply(root: Element | null) {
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
