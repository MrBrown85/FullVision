// @ts-check
/* shared/line-icons-more.js — line icons added to LINE_ICONS (shared/constants.js).

   constants.js is at its size limit, so icons the app gains after it was
   are added here, drawn the same way (_LINE_SVG) and used the same way
   (LINE_ICONS.calendar). Loaded right after constants.js. */
(function () {
  var icons = /** @type {Record<string, string>} */ (LINE_ICONS);
  var more = {
    // Late Work's Until a Day… and Bulk Edit's Dates…
    calendar: '<rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3"/>',
    // Reopen, Marked Late
    unlock: '<rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 4.9-.7"/>',
    // Until End of Term: a calendar with the term's last day marked
    termEnd: '<rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3M10.5 9v3"/>',
    // All Dates … Later and … Earlier
    later: '<path d="M3 8h10M9 4l4 4-4 4"/>',
    earlier: '<path d="M13 8H3M7 4L3 8l4 4"/>',
    // The Assignments calendar: previous and next month, + N More and Show Less
    prev: '<path d="M10 3L5 8l5 5"/>',
    next: '<path d="M6 3l5 5-5 5"/>',
    down: '<path d="M4 6l4 4 4-4"/>',
    up: '<path d="M4 10l4-4 4 4"/>',
    // The calendar's bar menu: Module, Hide From Calendar and Show, Remove Due Date
    folder: '<path d="M1.5 4.5a1 1 0 0 1 1-1h3.5l1.5 1.5h6a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z"/>',
    hide: '<path d="M1.5 8S4 3.5 8 3.5c1.2 0 2.3.4 3.2 1M14.5 8S12 12.5 8 12.5c-1.2 0-2.3-.4-3.2-1"/><path d="M2 14L14 2"/>',
    show: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>',
    noDue:
      '<rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3M6 9l4 3.5M10 9l-4 3.5"/>',
    // The Assignments views (assign-views.js): Assess, two cards stacked; the menu's tick on the view shown
    assess:
      '<rect x="2.5" y="2.5" width="11" height="4.5" rx="1.2"/><rect x="2.5" y="9" width="11" height="4.5" rx="1.2"/>',
    check: '<path d="M3 8.5l3.2 3.2L13 4.8"/>',
  };
  Object.keys(more).forEach(function (k) {
    if (!icons[k]) icons[k] = _LINE_SVG + more[/** @type {'calendar'} */ (k)] + '</svg>';
  });
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
