// @ts-check
/* The audio engine's timeline maths (docs/plans/audio-submissions-plan.md,
   "The audio engine"). Pure: no audio, no DOM. AudioPlayer plays several
   files as one timeline through these.

   A segment is { part, from, to, offset }, as RecordingModel.segments gives
   it: `part` is the part (or its id), `from`/`to` the kept range inside that
   part's file in ms, `offset` where the segment starts on the whole
   timeline in ms. Segments are in play order and do not overlap. */
export const AudioTimeline = (function () {
  /** @typedef {{ part:any, from:number, to:number, offset:number }} AudioSegment */
  var CATCH = 1.25; // the clock's pace while it catches up with the sound

  /** The id of a segment's part: the part's id, or the part itself when it is a string. @param {any} part */
  function partId(part) {
    return part && typeof part === 'object' ? String(part.id) : String(part);
  }

  /** Length of the whole timeline in ms. @param {AudioSegment[]} segments */
  function total(segments) {
    var end = 0;
    (segments || []).forEach(function (s) {
      end = Math.max(end, s.offset + (s.to - s.from));
    });
    return end;
  }

  /** @param {number} ms @param {number} lo @param {number} hi */
  function clamp(ms, lo, hi) {
    if (!isFinite(ms)) return lo;
    return Math.min(hi, Math.max(lo, ms));
  }

  /**
   * Where `ms` on the timeline falls: the segment's index and the time inside
   * that part's file. Past the end gives the last segment at its end.
   * @param {AudioSegment[]} segments @param {number} ms
   * @returns {{ index:number, file:number } | null}
   */
  function locate(segments, ms) {
    if (!segments || !segments.length) return null;
    var t = clamp(ms, 0, total(segments));
    for (var i = 0; i < segments.length; i++) {
      var s = segments[i];
      var len = s.to - s.from;
      if (t < s.offset + len || i === segments.length - 1) {
        return { index: i, file: s.from + clamp(t - s.offset, 0, len) };
      }
    }
    return null;
  }

  /** Timeline ms for a time inside segment `index`'s file. @param {AudioSegment[]} segments @param {number} index @param {number} fileMs */
  function toTimeline(segments, index, fileMs) {
    var s = segments[index];
    if (!s) return 0;
    return s.offset + clamp(fileMs, s.from, s.to) - s.from;
  }

  /**
   * Silences of one part, in file ms, sorted and merged, kept only where they
   * fall inside [from, to). @param {number[][]} silences @param {number} from @param {number} to
   */
  function silencesIn(silences, from, to) {
    var list = (silences || [])
      .filter(function (r) {
        return r && r[1] > from && r[0] < to && r[1] > r[0];
      })
      .map(function (r) {
        return [Math.max(from, r[0]), Math.min(to, r[1])];
      })
      .sort(function (a, b) {
        return a[0] - b[0];
      });
    /** @type {number[][]} */
    var out = [];
    list.forEach(function (r) {
      var last = out[out.length - 1];
      if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
      else out.push([r[0], r[1]]);
    });
    return out;
  }

  /* Skip Silence keeps a short breath at each end of a gap, so speech is not
     clipped: a jump lands KEEP ms before the silence ends, and only when at
     least KEEP ms in. */
  var KEEP = 250;

  /**
   * Where playback should jump to, in file ms, when it is at `fileMs` inside
   * one of the part's silences; null when it should keep playing.
   * @param {number[][]} silences file-ms ranges, as silencesIn gives them
   * @param {number} fileMs
   */
  function skipTarget(silences, fileMs) {
    for (var i = 0; i < (silences || []).length; i++) {
      var r = silences[i];
      if (fileMs >= r[0] + KEEP && fileMs < r[1] - KEEP) return r[1] - KEEP;
    }
    return null;
  }

  /** Each segment's silences in its own file ms, by segment index. @param {AudioSegment[]} segments @param {Record<string, number[][]>} byPart */
  function segmentSilences(segments, byPart) {
    return (segments || []).map(function (s) {
      return silencesIn((byPart || {})[partId(s.part)] || [], s.from, s.to);
    });
  }

  /** A loop or preview range, put in order and inside the timeline; null when it is empty. @param {number} a @param {number} b @param {number} end */
  function range(a, b, end) {
    var lo = clamp(Math.min(a, b), 0, end);
    var hi = clamp(Math.max(a, b), 0, end);
    return hi - lo >= 50 ? [lo, hi] : null;
  }

  /**
   * How fast the player's steady clock runs next, as a share of the playback
   * rate: `clock` is where it says it is, `sound` where the sound is (both
   * timeline ms), `was` the pace it ran at. While playing the clock never
   * goes back: when the sound is more than `drift` behind it, the clock
   * holds (0) until the sound reaches it; when the sound is more than
   * `drift` ahead, the clock runs a quarter faster until it is level.
   * @param {number} clock @param {number} sound @param {number} drift @param {number} was
   */
  function pace(clock, sound, drift, was) {
    var gap = sound - clock;
    if (was === 0 ? gap < 0 : gap < -drift) return 0;
    if (was > 1 ? gap > 0 : gap > drift) return CATCH;
    return 1;
  }

  return {
    CATCH: CATCH,
    pace: pace,
    KEEP: KEEP,
    partId: partId,
    total: total,
    clamp: clamp,
    locate: locate,
    toTimeline: toTimeline,
    silencesIn: silencesIn,
    skipTarget: skipTarget,
    segmentSilences: segmentSilences,
    range: range,
  };
})();

window.AudioTimeline = AudioTimeline; // bridge until the classic files that read it import it
