// @ts-check
import type { RecScreen } from './rec.ts';
import type { RecEditState } from './rec-edit.ts';
/* rec-edit-split.ts — saving Edit a Part with Done (s/rec-edit.ts): the part's
   new kept ranges through RecData.updatePart, and when a Split was asked for,
   the split itself through RecData.splitPart.

   The server splits (rec_part_split; RecDataSplit in Demo Mode): the second
   half is a new part that plays the same stored file, right after the first,
   keeping the rest. The sound is never cut, copied or re-encoded, and nothing
   is uploaded, so a part recorded on an earlier visit, on another device or
   by a file splits as a part just recorded does.

   Done pressed again after a failure: once the split has been asked for (its
   key is made then), only the split is asked again, with the same key. The
   kept ranges went in before it, and sending them again would put the stretch
   the split took off back on the first half if the split had landed and only
   its answer was lost; the server answers a split it already made with the
   halves as they are. What is changed on the screen after such a failure (the
   ends, the split's place) is not sent: once Done goes through, the screen is
   drawn again from the server. */
export const RecEditSplit = (function () {
  'use strict';

  function newKey() {
    const c = globalThis.crypto;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    const b = new Uint8Array(16);
    c.getRandomValues(b);
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    const h = Array.prototype.map.call(b, (x: number) => (x + 256).toString(16).slice(1)).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  /**
   * Saves what the edit changed.
   **/
  function save(R: RecScreen, E: RecEditState): Promise<void> {
    const D = window.RecData;
    if (E.splitKey) return D.splitPart(R.aid, E.id, E.splitAt, E.splitKey); // asked before: that split alone, again
    const kept = D.updatePart(R.aid, E.id, { keep: E.keep });
    if (E.split == null) return kept;
    return kept.then(function () {
      E.splitKey = newKey();
      E.splitAt = E.split!;
      return D.splitPart(R.aid, E.id, E.splitAt, E.splitKey);
    });
  }

  return { save: save };
})();

window.RecEditSplit = RecEditSplit; // bridge until the classic files that read it import it
