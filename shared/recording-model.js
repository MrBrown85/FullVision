// @ts-check
/* Recording model: the pure arithmetic of a recording made of parts
   (docs/plans/audio-submissions-plan.md, "The seam"). No page, no storage, no
   network: every function takes plain objects and returns new ones.

   A part is one file with `keep` ranges, [startMs, endMs] pairs in the file's
   own time. Editing never touches the sound: trim, cut and split only change
   `keep`. A part's kept length is the sum of its ranges. The recording plays
   each part's kept ranges one after the other, parts in array order; "ms"
   in segments, locate and offsetOf is ms into that whole timeline.

   Times that name a place in a file (cut, trim, split) are in the file's time.
   `locate` answers both: `within` is ms into the part's kept length, `at` is
   the same place in the file. */
export const RecordingModel = (function () {
  /** One colour per person: solid, soft (a row's wash), text (on the soft). None is a level colour. */
  var PALETTE = [
    { solid: '#0066cc', soft: '#e8f1ff', text: '#0058d0' },
    { solid: '#7c4dcc', soft: '#f1ebfa', text: '#6234a8' },
    { solid: '#00838f', soft: '#e0f4f5', text: '#00666f' },
    { solid: '#ad1457', soft: '#fbe7ef', text: '#8e1047' },
    { solid: '#795548', soft: '#f1ebe8', text: '#5d4037' },
    { solid: '#546e7a', soft: '#eceff1', text: '#455a64' },
    { solid: '#424242', soft: '#eeeeee', text: '#303030' },
    { solid: '#827717', soft: '#f3f2df', text: '#5f5711' },
  ];

  /** @param {any} n */
  function num(n) {
    return typeof n === 'number' && isFinite(n) ? n : 0;
  }

  /** The kept ranges of a part, sorted, clipped to the file, empty ones dropped. @param {any} part @returns {number[][]} */
  function ranges(part) {
    var ms = Math.max(0, num(part && part.ms));
    var raw = part && Array.isArray(part.keep) && part.keep.length ? part.keep : [[0, ms]];
    var /** @type {number[][]} */ out = [];
    raw.forEach(function (/** @type {number[] | null | undefined} */ r) {
      var a = Math.max(0, Math.min(ms, num(r && r[0])));
      var b = Math.max(0, Math.min(ms, num(r && r[1])));
      if (b > a) out.push([a, b]);
    });
    out.sort(function (x, y) {
      return x[0] - y[0];
    });
    return out;
  }

  /** @param {any} part */
  function partMs(part) {
    return ranges(part).reduce(function (sum, r) {
      return sum + (r[1] - r[0]);
    }, 0);
  }

  /** @param {any[]} parts */
  function total(parts) {
    return (parts || []).reduce(function (sum, p) {
      return sum + partMs(p);
    }, 0);
  }

  /** "8:57", "0:05", "1:02:10". @param {number} ms */
  function fmt(ms) {
    var s = Math.floor(Math.max(0, num(ms)) / 1000);
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var sec = s % 60;
    var two = function (/** @type {number} */ n) {
      return (n < 10 ? '0' : '') + n;
    };
    return h ? h + ':' + two(m) + ':' + two(sec) : m + ':' + two(sec);
  }

  /** The part's own name, or "Part 3" (n is the part's place, from 1). @param {any} part @param {number} n */
  function label(part, n) {
    var name = part && typeof part.name === 'string' ? part.name.trim() : '';
    return name || 'Part ' + n;
  }

  /** Every kept range in play order: { part, from, to, offset } (from, to in the file; offset in the recording). @param {any[]} parts */
  function segments(parts) {
    var /** @type {{ part: RecPart, from: number, to: number, offset: number }[]} */ out = [];
    var at = 0;
    (parts || []).forEach(function (p) {
      ranges(p).forEach(function (r) {
        out.push({ part: p, from: r[0], to: r[1], offset: at });
        at += r[1] - r[0];
      });
    });
    return out;
  }

  /** The parts that can be played: a part still going up (state 'uploading') is left out. @param {any[]} parts */
  function ready(parts) {
    return (parts || []).filter(function (p) {
      return !p || p.state !== 'uploading';
    });
  }

  /** Whether any part is still going up, so the recording cannot be sent yet. @param {any[]} parts */
  function uploading(parts) {
    return (parts || []).some(function (p) {
      return !!p && p.state === 'uploading';
    });
  }

  /** Where ms falls: { index, part, within, at }. Past the end is the end of the last part; no parts is null. @param {any[]} parts @param {number} ms */
  function locate(parts, ms) {
    var list = parts || [];
    if (!list.length) return null;
    var want = Math.max(0, num(ms));
    var start = 0;
    for (var i = 0; i < list.length; i++) {
      var len = partMs(list[i]);
      if (want < start + len || i === list.length - 1) {
        var within = Math.min(len, want - start);
        return { index: i, part: list[i], within: within, at: fileTime(list[i], within) };
      }
      start += len;
    }
    return null;
  }

  /** The file's time for ms into a part's kept length. @param {any} part @param {number} within */
  function fileTime(part, within) {
    var left = within;
    var rs = ranges(part);
    for (var i = 0; i < rs.length; i++) {
      var len = rs[i][1] - rs[i][0];
      if (left < len || i === rs.length - 1) return rs[i][0] + Math.min(left, len);
      left -= len;
    }
    return 0;
  }

  /** Where a part starts in the recording; -1 when it is not there. @param {any[]} parts @param {string} id */
  function offsetOf(parts, id) {
    var at = 0;
    var list = parts || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return at;
      at += partMs(list[i]);
    }
    return -1;
  }

  /** A new array with the part one place earlier (-1 or 'up') or later (1 or 'down'). @param {any[]} parts @param {string} id @param {number | string} dir */
  function move(parts, id, dir) {
    var list = (parts || []).slice();
    var i = list.findIndex(function (p) {
      return p.id === id;
    });
    var step = dir === 'up' || (typeof dir === 'number' && dir < 0) ? -1 : 1;
    var j = i + step;
    if (i < 0 || j < 0 || j >= list.length) return list;
    var one = list[i];
    list[i] = list[j];
    list[j] = one;
    return list;
  }

  /** Each person's talk time: [{ id, ms, parts }]. A part with n speakers gives each ms/n; no speakers means whoever recorded it. @param {any[]} parts @param {{id:string}[]} members */
  function talkTime(parts, members) {
    /** @type {Record<string, {id:string, ms:number, parts:number}>} */
    var by = {};
    var out = (members || []).map(function (m) {
      by[m.id] = { id: m.id, ms: 0, parts: 0 };
      return by[m.id];
    });
    (parts || []).forEach(function (p) {
      var who = p.speakers && p.speakers.length ? p.speakers : p.by ? [p.by] : [];
      who.forEach(function (/** @type {string} */ id) {
        if (!by[id]) return;
        by[id].ms += partMs(p) / who.length;
        by[id].parts += 1;
      });
    });
    return out;
  }

  /** The colour of one person: { solid, soft, text }. On a student's own device (`me` is their id) they are always blue and the others take the seven after it. @param {{id:string}[]} members @param {string} id @param {string | null | undefined} me */
  function colour(members, id, me) {
    var list = members || [];
    if (me && id === me) return PALETTE[0];
    if (!me) {
      var at = list.findIndex(function (m) {
        return m.id === id;
      });
      return PALETTE[(at < 0 ? 0 : at) % PALETTE.length];
    }
    var others = list.filter(function (m) {
      return m.id !== me;
    });
    var n = others.findIndex(function (m) {
      return m.id === id;
    });
    return PALETTE[1 + ((n < 0 ? 0 : n) % (PALETTE.length - 1))];
  }

  /** @param {any} part @param {number[][]} keep */
  function withKeep(part, keep) {
    return Object.assign({}, part, { keep: keep });
  }

  /** Remove [a, b] (file time) from what is kept. Returns a new part. @param {any} part @param {number} a @param {number} b */
  function cut(part, a, b) {
    var lo = Math.min(a, b);
    var hi = Math.max(a, b);
    var /** @type {number[][]} */ out = [];
    ranges(part).forEach(function (r) {
      if (hi <= r[0] || lo >= r[1]) out.push([r[0], r[1]]);
      else {
        if (lo > r[0]) out.push([r[0], lo]);
        if (hi < r[1]) out.push([hi, r[1]]);
      }
    });
    return withKeep(part, out);
  }

  /** Keep only [a, b] (file time) of what is kept. Returns a new part. @param {any} part @param {number} a @param {number} b */
  function trim(part, a, b) {
    var lo = Math.min(a, b);
    var hi = Math.max(a, b);
    var /** @type {number[][]} */ out = [];
    ranges(part).forEach(function (r) {
      var from = Math.max(r[0], lo);
      var to = Math.min(r[1], hi);
      if (to > from) out.push([from, to]);
    });
    return withKeep(part, out);
  }

  /** Split at `at` (file time) into [first, second]. The first keeps the id and name; the second is `<id>~2`, unnamed and marked isNew. A split outside what is kept gives [part] unchanged. @param {any} part @param {number} at */
  function split(part, at) {
    var first = trim(part, 0, at);
    var second = trim(part, at, Math.max(num(part.ms), at));
    if (!first.keep.length || !second.keep.length) return [part];
    second = Object.assign(second, { id: part.id + '~2', name: '', isNew: true });
    return [first, second];
  }

  /** Whole minutes of listening still to grade: the recordings that are sent, not yet returned, rounded up. @param {any[]} recordings */
  function minutesToGrade(recordings) {
    var ms = (recordings || []).reduce(function (sum, r) {
      return r && r.status === 'sent' ? sum + total(r.parts) : sum;
    }, 0);
    return Math.ceil(ms / 60000);
  }

  /** Bars for a made-up part: n numbers 0-100, the same for the same seed. @param {number} seed @param {number} n */
  function samplePeaks(seed, n) {
    var /** @type {number[]} */ out = [];
    var x = (Math.floor(num(seed)) * 2654435761) % 4294967296 || 12345;
    for (var i = 0; i < Math.min(400, Math.max(0, n)); i++) {
      x = (x * 1664525 + 1013904223) % 4294967296;
      var wobble = 30 + 50 * Math.abs(Math.sin(i / 7 + seed));
      out.push(Math.round(Math.max(4, Math.min(100, wobble * (0.5 + x / 8589934592)))));
    }
    return out;
  }

  return {
    PALETTE: PALETTE,
    partMs: partMs,
    total: total,
    fmt: fmt,
    label: label,
    segments: segments,
    ready: ready,
    uploading: uploading,
    locate: locate,
    offsetOf: offsetOf,
    move: move,
    talkTime: talkTime,
    colour: colour,
    cut: cut,
    trim: trim,
    split: split,
    minutesToGrade: minutesToGrade,
    samplePeaks: samplePeaks,
  };
})();

window.RecordingModel = RecordingModel; // bridge until the classic files that read it import it
