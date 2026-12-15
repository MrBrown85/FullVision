// @ts-check
/* RecDataSplit: Split Here in Demo Mode, as the server does it (rec_part_split, migrations/2026120203_split_recording_part.sql),
   for s/rec-data.js (RecData.splitPart). Loaded before s/rec-data.js.

   A part splits into two parts that play the same file: the sound is never cut, copied or re-encoded
   (docs/plans/audio-submissions-plan.md). The first keeps its id, name and place, and keeps what was kept up to the
   split; the second is new, unnamed, right after it, and keeps the rest. Only the student who recorded a part splits it
   (not_yours), and only with a second or more of kept sound on each side (bad_split). The same request again (its key)
   answers the same two parts. A file goes only when the last part that plays it goes (`release`). */
export const RecDataSplit = (function () {
  'use strict';
  var EDGE = 1000; // the least each side keeps

  /** What each half keeps, or null when `at` is not inside a kept range with a second or more of kept sound each side.
   * @param {number[][]} keep @param {number} at @returns {number[][][] | null} */
  function halves(keep, at) {
    var ok =
      typeof at === 'number' && isFinite(at) && Math.floor(at) === at && keep.some(r => at >= r[0] && at <= r[1]);
    var first = keep.filter(r => r[0] < at).map(r => [r[0], Math.min(r[1], at)]);
    var second = keep.filter(r => r[1] > at).map(r => [Math.max(r[0], at), r[1]]);
    var ms = (/** @type {number[][]} */ k) => k.reduce((n, r) => n + r[1] - r[0], 0);
    return ok && ms(first) >= EDGE && ms(second) >= EDGE ? [first, second] : null;
  }

  /** @param {any} v */
  function copy(v) {
    return JSON.parse(JSON.stringify(v));
  }

  /** Demo Mode's split. `s` is RecData's Demo state, `p` the part (in s.rec.parts), `key` the request's id.
   * @param {any} s @param {any} p @param {number} at @param {string} key */
  function demo(s, p, at, key) {
    s.splits = s.splits || {};
    var done = key ? s.splits[key] : null;
    var again = done && s.rec.parts.filter((/** @type {any} */ x) => x.id === done)[0];
    if (again) return { first: copy(p), second: copy(again), replayed: true };
    if (p.by !== s.rec.me) throw new Error('not_yours');
    var cut = halves(p.keep, at);
    if (!cut) throw new Error('bad_split');
    s.n = (s.n || 0) + 1;
    var second = Object.assign(copy(p), { id: p.id + '-s' + s.n, name: '', keep: cut[1] });
    p.keep = cut[0];
    s.rec.parts.splice(s.rec.parts.indexOf(p) + 1, 0, second);
    if (s.urls[p.id]) s.urls[second.id] = s.urls[p.id]; // one file, two parts
    if (key) s.splits[key] = second.id;
    return { first: copy(p), second: copy(second), replayed: false };
  }

  /** A part goes: its recorded file goes too, unless another part (a split's other half) still plays it.
   * @param {any} s @param {string} id */
  function release(s, id) {
    var url = s.urls[id];
    delete s.urls[id];
    var shared = Object.keys(s.urls).some(k => s.urls[k] === url);
    if (url && !shared && /^blob:/.test(url) && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
  }

  return { halves: halves, demo: demo, release: release, copy: copy, EDGE: EDGE };
})();

window.RecDataSplit = RecDataSplit; // bridge until the classic files that read it import it
