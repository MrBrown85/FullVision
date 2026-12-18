// @ts-check
/* rec-edit-math.js — the arithmetic of Edit a Part and of the silence trimmed
   after a take (docs/plans/audio-submissions-plan.md, slice A3). Pure: no page,
   no storage. A part's `keep` is its kept [startMs, endMs] ranges in the file's
   own time; editing only ever changes those numbers, the sound is never
   re-encoded. The model's own cut, trim and split (shared/recording-model.js)
   do the work they already do; what is here is what the model leaves out:
   moving the start or the end to a place that was trimmed off before, the span
   a part keeps, the playhead's place on the kept timeline and back, and how
   much silence to take off a new take. */
export const RecEditMath = (function () {
  'use strict';
  var MIN = 500; // the least a part can keep, and the least between the two ends
  var PAD = 250; // quiet left on each side of the sound when silence is trimmed
  var LEAST = 1000; // silence under this much, in all, is left alone
  var SPLIT = 1000; // a split keeps at least a second on each side (the server's rule too: rec_part_split)

  /**
   *@returns the kept ranges, sorted, clipped to the file
   */
  function ranges(part: RecPart): number[][] {
    var M = window.RecordingModel;
    var ms = Math.max(0, Number(part && part.ms) || 0);
    var raw = part && Array.isArray(part.keep) && part.keep.length ? part.keep : [[0, ms]];
    var out = M ? M.segments([{ id: 'x', ms: ms, keep: raw } as RecPart]).map(s => [s.from, s.to]) : raw;
    return out;
  }

  /** The first start and the last end of what is kept: [0, 0] when nothing is.*/
  function span(keep: number[][]) {
    if (!keep || !keep.length) return [0, 0];
    return [keep[0][0], keep[keep.length - 1][1]];
  }

  function clamp(v: number, lo: number, hi: number) {
    return Math.max(lo, Math.min(hi, v));
  }

  /**
   * Moves the start to `s` (file time). Earlier than now gives back sound that was trimmed off; later drops what is before it. Returns the new keep ranges.
   **/
  function setStart(keep: number[][], ms: number, s: number) {
    var end = span(keep)[1];
    var at = clamp(Math.round(s), 0, Math.max(0, end - MIN));
    var first = span(keep)[0];
    var out: number[][] = [];
    keep.forEach(function (r) {
      if (r[1] > at) out.push([Math.max(r[0], at), r[1]]);
    });
    if (at < first) out.unshift([at, first]);
    return merge(out);
  }

  /**
   * Moves the end to `e` (file time), the same way.
   **/
  function setEnd(keep: number[][], ms: number, e: number) {
    var start = span(keep)[0];
    var last = span(keep)[1];
    var at = clamp(Math.round(e), Math.min(ms, start + MIN), ms);
    var out: number[][] = [];
    keep.forEach(function (r) {
      if (r[0] < at) out.push([r[0], Math.min(r[1], at)]);
    });
    if (at > last) out.push([last, at]);
    return merge(out);
  }

  /** Joins ranges that touch.*/
  function merge(list: number[][]) {
    var out: number[][] = [];
    list
      .slice()
      .sort((a, b) => a[0] - b[0])
      .forEach(function (r) {
        var last = out[out.length - 1];
        if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
        else out.push([r[0], r[1]]);
      });
    return out;
  }

  /**
   * What is kept after cutting [a, b] out, or null when that would leave less than MIN.
   **/
  function cutOut(keep: number[][], ms: number, a: number, b: number) {
    var M = window.RecordingModel;
    // The model reads an empty keep as the whole file, so look at the ranges it gives back, not at its length.
    var next: number[][] = M.cut({ id: 'x', ms: ms, keep: keep } as RecPart, a, b).keep.filter(
      (r: number[]) => r[1] > r[0],
    );
    return length(next) < MIN ? null : next;
  }

  /** The length of what is kept.*/
  function length(keep: number[][]) {
    return keep.reduce((sum, r) => sum + (r[1] - r[0]), 0);
  }

  /**
   * The place in the file (file time) for a place on the kept timeline, and the reverse.
   **/
  function toFile(keep: number[][], t: number) {
    var left = Math.max(0, t);
    for (var i = 0; i < keep.length; i++) {
      var len = keep[i][1] - keep[i][0];
      if (left < len || i === keep.length - 1) return keep[i][0] + Math.min(left, len);
      left -= len;
    }
    return 0;
  }

  /**
   *@param file ms into the file; a place that is cut is the start of the next kept range
   */
  function toKept(keep: number[][], file: number) {
    var done = 0;
    for (var i = 0; i < keep.length; i++) {
      if (file < keep[i][0]) return done;
      if (file <= keep[i][1]) return done + (file - keep[i][0]);
      done += keep[i][1] - keep[i][0];
    }
    return done;
  }

  /**
   * Everything not kept, as [a, b] pairs in file time (the grey on the waveform).
   **/
  function trimmed(keep: number[][], ms: number) {
    var out: number[][] = [];
    var at = 0;
    keep.forEach(function (r) {
      if (r[0] > at) out.push([at, r[0]]);
      at = r[1];
    });
    if (at < ms) out.push([at, ms]);
    return out;
  }

  /**
   * Is the place inside what is kept, with at least a second of kept sound before it and after it?
   **/
  function splittable(keep: number[][], at: number) {
    var before = length(keep.map(r => [r[0], Math.min(r[1], at)]).filter(r => r[1] > r[0]));
    return before >= SPLIT && length(keep) - before >= SPLIT && keep.some(r => at >= r[0] && at <= r[1]);
  }

  /**
   * Same ranges?
   **/
  function same(a: number[][], b: number[][]) {
    return a.length === b.length && a.every((r, i) => r[0] === b[i][0] && r[1] === b[i][1]);
  }

  /**
   * The silence to take off a new take: what to keep, and how much goes. `lead` and `tail` are the quiet at its start and end (AudioPeaks). Null when there is too little to bother with.
   **/
  function silence(ms: number, lead: number, tail: number) {
    var a = lead > PAD ? lead - PAD : 0;
    var b = ms - (tail > PAD ? tail - PAD : 0);
    var gone = a + (ms - b);
    if (!(ms > 0) || gone < LEAST || b - a < MIN) return null;
    return { keep: [[Math.round(a), Math.round(b)]], gone: Math.round(gone) };
  }

  /**
   * At most `n` bars: each is the loudest of its slice, so a wide waveform still fits a narrow screen.
   **/
  function bars(peaks: number[], n: number) {
    var src = peaks && peaks.length ? peaks : [0];
    if (src.length <= n) return src.slice();
    var out: number[] = [];
    for (var i = 0; i < n; i++) {
      var a = Math.floor((i * src.length) / n);
      var b = Math.max(a + 1, Math.floor(((i + 1) * src.length) / n));
      out.push(Math.max.apply(null, src.slice(a, b)));
    }
    return out;
  }

  return {
    MIN: MIN,
    bars: bars,
    ranges: ranges,
    span: span,
    setStart: setStart,
    setEnd: setEnd,
    cutOut: cutOut,
    length: length,
    toFile: toFile,
    toKept: toKept,
    trimmed: trimmed,
    splittable: splittable,
    same: same,
    silence: silence,
  };
})();

window.RecEditMath = RecEditMath; // bridge until the classic files that read it import it
