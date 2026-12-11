// @ts-check
/* rec-icons.js — the line icons the editing, file, link and wide-screen parts of
   the recording screens add to s/rec-ui.js's set (artboards 31, 10, 51, 52). The
   same drawing as RecUi.icon (24 px grid, round caps, strokes follow the text
   colour); a name RecUi already has is drawn by RecUi. */
import { esc } from '../shared/html.js';

export const RecIcons = (function () {
  'use strict';
  /** @type {Record<string, string>} */
  var P = {
    scissors:
      '<circle cx="6" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><path d="M20 4L8.1 15.9"></path><path d="M14.5 14.5L20 20"></path><path d="M8.1 8.1L12 12"></path>',
    startHere: '<path d="M7 4v16"></path><path d="M7 12h13"></path><path d="M15 7l5 5-5 5"></path>',
    endHere: '<path d="M17 4v16"></path><path d="M4 12h13"></path><path d="M9 7l-5 5 5 5"></path>',
    back5: '<path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path>',
    fwd5: '<path d="M21 12a9 9 0 1 1-3-6.7"></path><path d="M21 4v5h-5"></path>',
    undo2: '<path d="M9 14L4 9l5-5"></path><path d="M4 9h11a5 5 0 0 1 0 10h-3"></path>',
    split: '<path d="M12 3v18"></path><path d="M5 8l-3 4 3 4"></path><path d="M19 8l3 4-3 4"></path>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path><path d="M14 3v5h5"></path>',
    headset:
      '<path d="M3 18v-6a9 9 0 0 1 18 0v6"></path><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3z"></path><path d="M3 19a2 2 0 0 0 2 2h1v-6H3z"></path>',
    chevronDown: '<path d="M6 9l6 6 6-6"></path>',
    wave: '<path d="M4 10v4"></path><path d="M8 7v10"></path><path d="M12 4v16"></path><path d="M16 7v10"></path><path d="M20 10v4"></path>',
    warn: '<circle cx="12" cy="12" r="9"></circle><path d="M12 7.5v5.5"></path><path d="M12 16.5h.01"></path>',
  };
  var DOTS =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"></circle><circle cx="12" cy="12" r="2"></circle><circle cx="19" cy="12" r="2"></circle></svg>';

  /** @param {string} name @param {number} [size] @param {number} [stroke] */
  function icon(name, size, stroke) {
    if (!P[name]) return window.RecUi.icon(name, size, stroke);
    var n = size || 18;
    return (
      '<svg width="' +
      n +
      '" height="' +
      n +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
      (stroke || 2) +
      '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      P[name] +
      '</svg>'
    );
  }

  /** A button with its icon first, of any size. @param {string} cls @param {string} act @param {string} ic @param {string} label @param {string} [extra] */
  function btn(cls, act, ic, label, extra) {
    return (
      '<button type="button" class="sp-btn ' +
      cls +
      '" data-act="' +
      act +
      '"' +
      (extra || '') +
      '>' +
      icon(ic, 18, 2) +
      esc(label) +
      '</button>'
    );
  }

  return { icon: icon, btn: btn, DOTS: DOTS };
})();

window.RecIcons = RecIcons; // bridge until the classic files that read it import it
