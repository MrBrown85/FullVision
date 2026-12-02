// @ts-check
/* rec-edit-split.js — saving Edit a Part with Done (s/rec-edit.js): the part's
   new kept ranges through RecData.updatePart, and when a Split was asked for,
   the split itself through RecData.splitPart.

   The server splits (rec_part_split; RecDataSplit in Demo Mode): the second
   half is a new part that plays the same stored file, right after the first,
   keeping the rest. The sound is never cut, copied or re-encoded, and nothing
   is uploaded, so a part recorded on an earlier visit, on another device or
   by a file splits as a part just recorded does. One key per edit: Done
   pressed again after a lost answer asks for the same split, and the server
   answers the halves it already made. */
window.RecEditSplit = (function () {
  'use strict';

  function newKey() {
    var c = /** @type {any} */ (globalThis).crypto;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    var b = new Uint8Array(16);
    c.getRandomValues(b);
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, (/** @type {number} */ x) => (x + 256).toString(16).slice(1)).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  /** Saves what the edit changed. @param {any} R @param {any} E @returns {Promise<any>} */
  function save(R, E) {
    var D = window.RecData;
    var kept = D.updatePart(R.aid, E.id, { keep: E.keep });
    if (E.split == null) return kept;
    E.splitKey = E.splitKey || newKey();
    return kept.then(() => D.splitPart(R.aid, E.id, E.split, E.splitKey));
  }

  return { save: save };
})();
