// @ts-check
/* assign-audio-play.js — playing recordings on the Assignments page (slice A6, artboard 49).
   One AudioPlayer per recording asked for, kept by "course|piece|student"; starting one pauses every
   other, and leaving the page stops them all (AssignAudioPlay.stop, called from the page's destroy).
   Listen to All walks the recordings still to grade in the page's order through the same players, in a
   small bar that names whose it is, with pause and next. The row's play button, time, parts and
   playhead are painted from an entry's state, so a redrawn row shows what is playing now. */
export type Entry = {
  key: string;
  cid: string;
  aid: string;
  sid: string;
  rec: Recording;
  p: AudioPlayerApi;
  total: number;
  at: number;
  playing: boolean;
  rels: (() => void)[];
  limit: number | null;
};

export const AssignAudioPlay = (function () {
  'use strict';
  var W = window;
  var M = W.AssignAudioModel;

  var entries: Record<string, Entry> = {};
  var all: { cid: string; aid: string; list: { sid: string; rec: Recording }[]; i: number } | null = null;
  var rate = 1;

  function keyOf(cid: string, aid: string, sid: string) {
    return cid + '|' + aid + '|' + sid;
  }

  /**
   * What a row draws.
   **/
  function stateOf(cid: string, aid: string, sid: string) {
    var e = entries[keyOf(cid, aid, sid)];
    return { playing: !!(e && e.playing), at: e ? e.at : 0, rate: rate };
  }

  function entryFor(cid: string, aid: string, sid: string, rec: Recording): Entry {
    var key = keyOf(cid, aid, sid);
    if (entries[key]) return entries[key];
    var rels: (() => void)[] = [];
    var p = W.AudioPlayer.create({
      segments: W.RecordingModel.segments(rec.parts),
      urlOf: function (part) {
        return W.RecordingData.openPart(cid, part).then(function (o: any) {
          rels.push(o.release);
          return o.url;
        });
      },
    });
    p.rate(rate);
    var e: Entry = {
      key: key,
      cid: cid,
      aid: aid,
      sid: sid,
      rec: rec,
      p: p,
      total: W.RecordingModel.total(rec.parts),
      at: 0,
      playing: false,
      rels: rels,
      // The piece's Maximum Length, for "8:57 (3:57 over)" (shared/recording-over.js).
      limit: W.RecordingOver ? W.RecordingOver.limit(cid, aid, rec) : null,
    };
    p.on('time', function (ms: number) {
      e.at = ms;
      paint(e);
    });
    p.on('end', function () {
      e.playing = false;
      e.at = 0;
      paint(e);
      if (all && entryOfAll() === e) step(1);
    });
    p.on('error', function () {
      e.playing = false;
      paint(e);
    });
    entries[key] = e;
    return e;
  }

  /** The recording Listen to All is on. */
  function entryOfAll() {
    var one = all && all.list[all.i];
    return one && all ? entries[keyOf(all.cid, all.aid, one.sid)] : null;
  }

  function pauseOthers(except: Entry | null) {
    Object.keys(entries).forEach(function (k) {
      var e = entries[k];
      if (e !== except && e.playing) {
        e.p.pause();
        e.playing = false;
        paint(e);
      }
    });
  }

  function play(e: Entry) {
    pauseOthers(e);
    e.playing = true;
    e.p.play();
    paint(e);
  }

  function pause(e: Entry) {
    e.p.pause();
    e.playing = false;
    paint(e);
  }

  /**
   * The row's play button.
   **/
  function toggle(cid: string, aid: string, sid: string) {
    var rec = W.AssignAudio.recFor(cid, aid, sid);
    if (!rec) return;
    var e = entryFor(cid, aid, sid, rec);
    if (e.playing) pause(e);
    else {
      closeAll();
      play(e);
    }
  }

  function seek(e: Entry, ms: number) {
    var at = Math.max(0, Math.min(e.total, ms));
    e.p.seek(at);
    e.at = at;
    paint(e);
  }

  /**
   * A click or key on the waveform.
   **/
  function seekTo(cid: string, aid: string, sid: string, ms: number) {
    var rec = W.AssignAudio.recFor(cid, aid, sid);
    if (rec) seek(entryFor(cid, aid, sid, rec), ms);
  }

  /** The next speed: 1, 1.5, 2, then 1 again; every recording takes it. */
  function nextRate() {
    var rates = W.AudioPlayer.RATES;
    rate = rates[(rates.indexOf(rate) + 1) % rates.length];
    Object.keys(entries).forEach(function (k) {
      entries[k].p.rate(rate);
      paint(entries[k]);
    });
  }

  /** @param e the row, the bar and the wave, from the entry's state */
  function paint(e: Entry) {
    document.querySelectorAll<HTMLElement>('[data-aa-row]').forEach(function (row: HTMLElement) {
      if (keyOf(row.dataset.cid as string, row.dataset.aid as string, row.dataset.sid as string) !== e.key) return;
      paintRow(row, e);
    });
    if (all && entryOfAll() === e) W.AssignAudioBar.paint(e, all);
  }

  function paintRow(row: HTMLElement, e: Entry) {
    var play = row.querySelector('.aa-play');
    var label = e.playing ? 'Pause' : 'Play';
    if (play && play.getAttribute('aria-label') !== label) {
      play.setAttribute('aria-label', label);
      // html-safe: a fixed icon
      play.innerHTML = e.playing ? W.AssignAudio.ICON.pause : W.AssignAudio.ICON.play;
    }
    var time = row.querySelector('.aa-time');
    var words = M.timeText(e.at, e.total, e.limit);
    if (time && time.textContent !== words) time.textContent = words;
    var rt = row.querySelector('.aa-rate');
    if (rt) rt.textContent = rate + '×';
    var wave = row.querySelector('.aa-wave');
    if (wave) {
      wave.setAttribute('aria-valuenow', String(Math.round(e.at / 1000)));
      W.AssignAudioWave.progress(wave, e.total ? e.at / e.total : 0);
    }
    var now = M.partIndexAt(e.rec, e.at);
    row.querySelectorAll<HTMLElement>('.aa-part').forEach(function (b: HTMLElement) {
      b.classList.toggle('is-now', e.playing && Number(b.dataset.part) === now);
    });
  }

  /**
   * Listen to All: the recordings still to grade, in the page's order.
   **/
  function listenAll(cid: string, aid: string) {
    var order = W.sortStudents(W.getStudents(cid), 'lastName').map(function (s) {
      return s.id;
    });
    var list = M.queue(
      order,
      function (sid: string) {
        return W.AssignAudio.recFor(cid, aid, sid);
      },
      function (sid: string) {
        return W.GraderWork.workStateOf(cid, aid, sid) === 'tograde';
      },
    );
    if (!list.length) return;
    all = { cid: cid, aid: aid, list: list, i: -1 };
    W.AssignAudioBar.open();
    step(1);
  }

  /** To the recording `by` places along; at the end the bar closes.*/
  function step(by: number) {
    if (!all) return;
    var was = entryOfAll();
    if (was && was.playing) pause(was);
    var i = by > 0 ? M.nextIndex(all.i, all.list.length) : all.i;
    if (i < 0) return closeAll();
    all.i = i;
    var one = all.list[i];
    var e = entryFor(all.cid, all.aid, one.sid, one.rec);
    e.at = 0;
    e.p.seek(0);
    play(e);
  }

  /** The bar's play and pause. */
  function toggleAll() {
    var e = entryOfAll();
    if (!e) return;
    if (e.playing) pause(e);
    else play(e);
  }

  function closeAll() {
    var e = entryOfAll();
    if (e && e.playing) pause(e);
    all = null;
    W.AssignAudioBar.close();
  }

  /** Everything stops: the page is left. */
  function stop() {
    Object.keys(entries).forEach(function (k) {
      var e = entries[k];
      e.p.destroy();
      e.rels.forEach(function (r) {
        r();
      });
    });
    entries = {};
    all = null;
    W.AssignAudioBar.close();
  }

  function goToPart(cid: string, aid: string, sid: string, part: number) {
    var rec = W.AssignAudio.recFor(cid, aid, sid);
    if (!rec || !rec.parts[part]) return;
    var e = entryFor(cid, aid, sid, rec);
    seek(e, W.RecordingModel.offsetOf(rec.parts, rec.parts[part].id));
    if (!e.playing) {
      closeAll();
      play(e);
    }
  }

  return {
    stateOf: stateOf,
    toggle: toggle,
    seekTo: seekTo,
    goToPart: goToPart,
    nextRate: nextRate,
    listenAll: listenAll,
    step: step,
    toggleAll: toggleAll,
    closeAll: closeAll,
    stop: stop,
    isPlaying: function () {
      return Object.keys(entries).some(function (k) {
        return entries[k].playing;
      });
    },
  };
})();

window.AssignAudioPlay = AssignAudioPlay; // bridge until the classic files that read it import it
