// @ts-check
/* bulletins-seen.js — the markup of the phone's Seen sheet (teacher-mobile/tab-bulletins.js opens it, reads who has
   seen the bulletin, handles its taps and puts this in the sheet).

   Headings and names, no counts and no grey lines (Colin, Dec 6 2026, the text audit: "Yes, apply all"): the title
   says how many have seen it; Not Seen Yet lists them, with Show It Again and Record an Observation, each naming
   the students for a screen reader; with Reactions on, who answered what (the question first); the students not
   counted under Page Paused and No Card Yet; Show Who Has Seen It opens the rest. Then Unpin or Pin (Colin, Dec 6:
   "Yes, add Unpin"), as the desktop's menu has it, and Delete This Bulletin. */
/** @type {any} */ (window).MBulletinsSeen = (function () {
  'use strict';
  /** @type {any} */
  const W = window;
  /** @param {string} s */
  const esc = s => W.MComponents.esc(s);

  /** The student with this id in the class, or null. @param {string} cid @param {string} id */
  function studentIn(cid, id) {
    return (
      ((typeof W.getStudents === 'function' && W.getStudents(cid)) || []).find((/** @type {any} */ s) => s.id === id) ||
      null
    );
  }

  /** @param {string} cid @param {string} id */
  function nameOf(cid, id) {
    const st = studentIn(cid, id);
    return st ? W.displayName(st) : 'A student';
  }

  /** "Darius Thompson and Caleb Firth", for a screen reader's label on a button the names sit above.
   * @param {string} cid @param {string[]} ids */
  function names(cid, ids) {
    const all = ids.map(id => nameOf(cid, id));
    return all.length < 3 ? all.join(' and ') : all.slice(0, -1).join(', ') + ' and ' + all[all.length - 1];
  }

  /** The students as a list of rows, each with its coloured initials. @param {string} cid @param {string[]} ids */
  function cells(cid, ids) {
    const MC = W.MComponents;
    const row = (/** @type {string} */ id) => {
      const st = studentIn(cid, id);
      return (
        '<div class="m-cell"><div class="m-cell-avatar" style="background:' +
        esc(MC.avatarColor(id)) +
        '">' +
        esc(st ? MC.avatarInitials(st) : '') +
        '</div><div class="m-cell-body"><div class="m-cell-title">' +
        esc(nameOf(cid, id)) +
        '</div></div></div>'
      );
    };
    return '<div class="m-list m-bulletin-names">' + ids.map(row).join('') + '</div>';
  }

  /** A heading and its names, or nothing with no names. @param {string} cid @param {string} head @param {string[]} ids */
  function group(cid, head, ids) {
    return ids && ids.length ? '<h3 class="m-bulletin-sec">' + esc(head) + '</h3>' + cells(cid, ids) : '';
  }

  /** Not Seen Yet, with its two buttons. @param {string} cid @param {any} d @param {boolean} again */
  function notSeen(cid, d, again) {
    if (!d.not_seen.length) return '';
    const who = names(cid, d.not_seen);
    return (
      group(cid, 'Not Seen Yet', d.not_seen) +
      '<div class="m-bulletin-acts">' +
      '<button type="button" class="m-bulletin-btn m-bulletin-btn-main" data-m-bulletin="again"' +
      (again ? ' disabled>Shown Again' : ' aria-label="' + esc('Show It Again to ' + who) + '">Show It Again') +
      '</button>' +
      '<button type="button" class="m-bulletin-btn" data-m-bulletin="observe-these" aria-label="' +
      esc('Record an Observation for ' + who) +
      '">Record an Observation</button></div>'
    );
  }

  /** Who answered what (the question first), then the students not counted. @param {string} cid @param {any} b @param {any} d */
  function others(cid, b, d) {
    const words = !b.reactions_on || !d.reactions ? [] : ['question', 'got_it', 'done'];
    return (
      words.map(w => group(cid, W.BULLETIN_REACTION_WORDS[w], d.reactions[w] || [])).join('') +
      group(cid, 'Page Paused', d.paused) +
      group(cid, 'No Card Yet', d.no_card)
    );
  }

  /**
   * The whole sheet. html-safe: every word and name goes through esc; the rest is fixed markup.
   * @param {string} cid @param {any} b the bulletin @param {{ data: any, again: boolean, open: boolean }} seen
   */
  function html(cid, b, seen) {
    const d = seen.data;
    let body;
    if (!d) body = '<p class="m-bulletin-hint">Loading…</p>';
    else if (!d.ok) body = '<p class="m-bulletin-hint">This shows once you’re back online.</p>';
    else
      body =
        notSeen(cid, d, seen.again) +
        others(cid, b, d) +
        (d.seen.length
          ? '<button type="button" class="m-bulletin-text-btn" data-m-bulletin="show-seen" aria-expanded="' +
            (seen.open ? 'true' : 'false') +
            '">Show Who Has Seen It</button>' +
            (seen.open ? cells(cid, d.seen) : '')
          : '');
    return (
      '<div class="m-bulletin-sheet-head"><h2 class="m-bulletin-sheet-title" id="m-bulletin-seen-title">' +
      esc(W.MBulletinsModel.seenLine(b).main) +
      '</h2><button type="button" class="m-bulletin-head-btn" data-m-bulletin="close">Done</button></div>' +
      body +
      '<button type="button" class="m-bulletin-text-btn" data-m-bulletin="pin" data-id="' +
      esc(b.id) +
      '" data-pinned="' +
      (b.pinned ? 'true">Unpin' : 'false">Pin') +
      '</button>' +
      // A wrong photo can be removed from the phone that posted it.
      '<button type="button" class="m-bulletin-text-btn m-bulletin-delete" data-m-bulletin="delete" data-id="' +
      esc(b.id) +
      '">Delete This Bulletin</button>'
    );
  }

  return { html: html };
})();
