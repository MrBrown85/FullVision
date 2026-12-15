// @ts-check
/* dash-notes-need.js — how tall the Dashboard's Bulletins notes grow (DECISIONS, "A long bulletin shows whole
   when the tile has room"). DashRowSize sizes the notes at most 168 px; when the tile has more room than that,
   a note whose message is longer grows to show all of it, up to the room. The notes in a row share one height. */
export const DashNotesNeed = (function () {
  'use strict';

  /** The height the tallest shown note needs for all its words, measured with no line limit
   * (a note with a photo is left out: its photo fills whatever height the note has).
   * @param {HTMLElement} ol @param {HTMLElement[]} notes @param {number} shown */
  function need(ol, notes, shown) {
    ol.style.setProperty('--dbn-h', 'auto');
    ol.style.setProperty('--dbn-lines', 'none');
    ol.style.setProperty('--dbn-lines-rem', 'none');
    var h = 0;
    notes.slice(0, shown).forEach(function (el) {
      if (!el.querySelector('.has-pic')) h = Math.max(h, el.offsetHeight);
    });
    return h;
  }

  /** The notes' height: `noteH` (DashRowSize's), or more, up to `room`, when a shown message needs it.
   * Leaves the measuring styles on `ol`; DashRowSize sets the final ones after.
   * @param {HTMLElement} ol @param {HTMLElement[]} notes @param {number} shown @param {number} noteH @param {number} room */
  function grow(ol, notes, shown, noteH, room) {
    if (room <= noteH) return noteH;
    return Math.min(room, Math.max(noteH, Math.ceil(need(ol, notes, shown) / 4) * 4));
  }

  return { grow: grow };
})();

window.DashNotesNeed = DashNotesNeed; // bridge until the classic files that read it import it
