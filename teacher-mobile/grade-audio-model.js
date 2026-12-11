// @ts-check
/* grade-audio-model.js — the pure parts of grading a recording on the phone (docs/plans/audio-submissions-plan.md,
   slice A8; artboards 61 and 62). Nothing here touches the page or the data: the words a part row says, where a
   comment at a moment sits on the wave, the five seconds a comment hears again, the nudge, and which comments sit
   under which criterion. The time words come from RecordingModel (shared/recording-model.js). */
export const MGradeAudioModel = (function () {
  'use strict';

  /** How much of the recording a comment hears again, and how far a nudge moves it, in ms. */
  var WINDOW_MS = 5000;
  var NUDGE_MS = 5000;
  var SKIP_MS = 10000;
  var SPEEDS = [1, 1.5, 2];

  /** @param {number} ms */
  function fmt(ms) {
    return window.RecordingModel.fmt(ms);
  }

  /** @param {number} n @param {number} lo @param {number} hi */
  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  /** The first word of a name. @param {string} name */
  function firstName(name) {
    return String(name || '')
      .trim()
      .split(/\s+/)[0];
  }

  /** Who spoke a part, by first name: its speakers, else whoever recorded it. @param {any} rec @param {any} part */
  function whoOf(rec, part) {
    var ids = part.speakers && part.speakers.length ? part.speakers : part.by ? [part.by] : [];
    return ids
      .map(function (/** @type {string} */ id) {
        var m = (rec.members || []).find(function (/** @type {any} */ x) {
          return x.id === id;
        });
        return m ? firstName(m.name) : '';
      })
      .filter(Boolean)
      .join(' and ');
  }

  /** The part's own name: "Opening", or '' while it is still "Part 3". @param {any} part @param {number} n */
  function ownName(part, n) {
    var name = String(part.name || '').trim();
    return name && name !== 'Part ' + n ? name : '';
  }

  /**
   * The parts as rows (artboard 61): "2 · Interview" over "Jordan · 4:05", "Playing" added on the one playing.
   * @param {any} rec @param {number} playingIndex  -1 when none
   */
  function partRows(rec, playingIndex) {
    return (rec.parts || []).map(function (/** @type {any} */ part, /** @type {number} */ i) {
      var n = i + 1;
      var name = ownName(part, n);
      var who = whoOf(rec, part);
      var len = fmt(window.RecordingModel.partMs(part));
      return {
        id: part.id,
        index: i,
        title: name ? n + ' · ' + name : 'Part ' + n,
        line: (who ? who + ' · ' : '') + len + (i === playingIndex ? ' · Playing' : ''),
        playing: i === playingIndex,
        by: part.speakers && part.speakers[0] ? part.speakers[0] : part.by,
      };
    });
  }

  /**
   * "Part 2 · Interview · Jordan" for the comment sheet (artboard 62); an unnamed part is "Part 2 · Jordan".
   * @param {any} rec @param {number} at ms into the whole recording
   */
  function whereText(rec, at) {
    var loc = window.RecordingModel.locate(rec.parts || [], at);
    if (!loc || !loc.part) return '';
    var n = loc.index + 1;
    var name = ownName(loc.part, n);
    var who = whoOf(rec, loc.part);
    return ['Part ' + n, name, who].filter(Boolean).join(' · ');
  }

  /** The moment a comment at `at` hears again: five seconds up to it. @param {number} at */
  function windowOf(at) {
    return { from: Math.max(0, at - WINDOW_MS), to: at };
  }

  /** "5:01 to 5:06". @param {number} at */
  function windowText(at) {
    var w = windowOf(at);
    return fmt(w.from) + ' to ' + fmt(w.to);
  }

  /** A moment moved earlier (-1) or later (+1) by five seconds, kept inside the recording. @param {number} at @param {number} dir @param {number} total */
  function nudge(at, dir, total) {
    return clamp(at + dir * NUDGE_MS, 0, Math.max(0, total));
  }

  /** A time on the wave, as a percent of its width. @param {number} at @param {number} total */
  function percent(at, total) {
    return total > 0 ? clamp((at / total) * 100, 0, 100) : 0;
  }

  /** A pin's name, as a screen reader says it: "Comment at 2:14, Communicating". @param {{ at:number, crit:string|null }} c @param {Record<string,string>} names */
  function pinLabel(c, names) {
    var name = c.crit ? names[c.crit] : '';
    return 'Comment at ' + fmt(c.at) + (name ? ', ' + name : '');
  }

  /**
   * Comments by criterion, each list in time order; General (no criterion) under ''.
   * @param {{ id:string, at:number, crit:string|null, text:string }[]} comments
   */
  function byCriterion(comments) {
    /** @type {Record<string, any[]>} */
    var out = {};
    (comments || [])
      .slice()
      .sort(function (a, b) {
        return a.at - b.at;
      })
      .forEach(function (c) {
        var k = c.crit || '';
        (out[k] = out[k] || []).push(c);
      });
    return out;
  }

  /**
   * Bars for the whole recording, n of them, 0-100 each: the loudest of the part's own peaks under each slice,
   * with the part's kept ranges laid end to end as they play.
   * @param {any[]} parts @param {number} n
   */
  function peaksOf(parts, n) {
    var segs = window.RecordingModel.segments(parts || []);
    var total = window.RecordingModel.total(parts || []);
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = (i / n) * total;
      var b = ((i + 1) / n) * total;
      var top = 0;
      for (var k = 0; k < 3; k++) top = Math.max(top, peakAt(segs, a + ((b - a) * (k + 0.5)) / 3));
      out.push(top);
    }
    return out;
  }

  /** The part's peak under timeline time t, 0 when the part has none. @param {any[]} segs @param {number} t */
  function peakAt(segs, t) {
    var seg = segs.find(function (/** @type {any} */ s) {
      return t >= s.offset && t <= s.offset + (s.to - s.from);
    });
    var peaks = seg && seg.part.peaks;
    if (!peaks || !peaks.length || !(seg.part.ms > 0)) return 0;
    var file = seg.from + (t - seg.offset);
    return Number(peaks[clamp(Math.floor((file / seg.part.ms) * peaks.length), 0, peaks.length - 1)]) || 0;
  }

  /** The speed after this one: 1×, 1.5×, 2×, round again. @param {number} rate */
  function nextSpeed(rate) {
    var i = SPEEDS.indexOf(rate);
    return SPEEDS[(i + 1) % SPEEDS.length];
  }

  /** "1.5×". @param {number} rate */
  function speedText(rate) {
    return rate + '×';
  }

  /** The lock screen's two lines: "Priya Kaur · Part 2" over the piece's name. @param {number} index @param {string} student @param {string} piece */
  function mediaTitles(index, student, piece) {
    return { title: student + ' · Part ' + (index + 1), artist: piece };
  }

  return {
    WINDOW_MS: WINDOW_MS,
    NUDGE_MS: NUDGE_MS,
    SKIP_MS: SKIP_MS,
    SPEEDS: SPEEDS,
    firstName: firstName,
    whoOf: whoOf,
    partRows: partRows,
    whereText: whereText,
    windowOf: windowOf,
    windowText: windowText,
    nudge: nudge,
    percent: percent,
    pinLabel: pinLabel,
    byCriterion: byCriterion,
    peaksOf: peaksOf,
    nextSpeed: nextSpeed,
    speedText: speedText,
    mediaTitles: mediaTitles,
    clamp: clamp,
  };
})();

window.MGradeAudioModel = MGradeAudioModel; // bridge until the classic files that read it import it
