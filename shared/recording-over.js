// @ts-check
/* recording-over.js — a sent recording's length against the piece's Maximum Length, where the teacher sees it:
   "6:40 (1:40 over)". A recording never stops at the limit on the student's page (Colin, Dec 2: "Yes, warn only";
   s/rec-limit.js), so the teacher is told how far past it one ran. Plain words, never a warning colour, and nothing
   else changes: no grade, no flag, no sort.

   The limit is the piece's `recording_minutes` (RecordingData.settings). It is held against the whole recording
   when it counts "In All", and for a recording of one student either way. "Each Student" on a pair or group is
   per student, so the whole recording's length is shown as it was.

   RecordingOver.limit(cid, aid, rec) → ms or null; RecordingOver.words(ms, limit) → "6:40" or "6:40 (1:40 over)";
   RecordingOver.length(cid, aid, rec) → the recording's whole length in those words. */
export const RecordingOver = (function () {
  'use strict';
  var W = /** @type {any} */ (window);

  /** @param {string} cid @param {string} aid @param {any} rec */
  function limit(cid, aid, rec) {
    var D = W.RecordingData;
    if (!cid || !aid || !D || typeof D.settings !== 'function') return null;
    var s = D.settings(cid, aid);
    if (!s || !s.minutes) return null;
    var one = !rec || !rec.members || rec.members.length <= 1;
    return s.per === 'each' && !one ? null : s.minutes * 60000;
  }

  /** @param {number} ms @param {number | null} max */
  function words(ms, max) {
    var M = W.RecordingModel;
    var t = M.fmt(ms);
    // Whole seconds, as the time reads: 5:00 against 5 min is not over.
    var over = max ? Math.floor(ms / 1000) * 1000 - max : 0;
    return over > 0 ? t + ' (' + M.fmt(over) + ' over)' : t;
  }

  /** @param {string} cid @param {string} aid @param {any} rec */
  function length(cid, aid, rec) {
    var ms = W.RecordingModel.total((rec && rec.parts) || []);
    return words(ms, limit(cid, aid, rec));
  }

  return { limit: limit, words: words, length: length };
})();

window.RecordingOver = RecordingOver; // bridge until the classic files that read it import it
