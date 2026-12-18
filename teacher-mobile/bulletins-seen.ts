// @ts-check
/* bulletins-seen.js — the markup of the phone's Seen sheet (teacher-mobile/tab-bulletins.js opens it, reads who has
   seen the bulletin, handles its taps and puts this in the sheet).

   Headings and names, no counts and no grey lines (Colin, Dec 6 2026, the text audit: "Yes, apply all"): the title
   says how many have seen it; Not Seen Yet lists them, with Show It Again and Record an Observation, each naming
   the students for a screen reader; with Reactions on, who answered what (the question first); the students not
   counted under Page Paused and No Card Yet; Show Who Has Seen It opens the rest. Then Delete This Bulletin. No Unpin here
   (Colin, Dec 6: "i don't want unpin"): the tick on the reminder's bar clears it from this screen, as a student's
   does. */
/** Who has seen a bulletin: student ids in class-list order (getBulletinSeen's answer). */
export interface BulletinSeenData {
  ok: boolean;
  not_seen: string[];
  seen: string[];
  reactions: { got_it: string[]; done: string[]; question: string[] };
  paused: string[];
  no_card: string[];
}

/** The Seen sheet's own state while it is open. */
export interface BulletinSeenSheet {
  data: BulletinSeenData | null;
  again: boolean;
  open: boolean;
}

export const MBulletinsSeen = (function () {
  'use strict';
  const W = window;
  const esc = (s: string) => W.MComponents.esc(s);

  /**
   * The student with this id in the class, or null.
   **/
  function studentIn(cid: string, id: string) {
    return (W.getStudents(cid) || []).find((s: FvStudent) => s.id === id) || null;
  }

  function nameOf(cid: string, id: string) {
    const st = studentIn(cid, id);
    return st ? W.displayName(st) : 'A student';
  }

  /** "Darius Thompson and Caleb Firth", for a screen reader's label on a button the names sit above.
   **/
  function names(cid: string, ids: string[]) {
    const all = ids.map(id => nameOf(cid, id));
    return all.length < 3 ? all.join(' and ') : all.slice(0, -1).join(', ') + ' and ' + all[all.length - 1];
  }

  /**
   * The students as a list of rows, each with its coloured initials.
   **/
  function cells(cid: string, ids: string[]) {
    const MC = W.MComponents;
    const row = (id: string) => {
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

  /**
   * A heading and its names, or nothing with no names.
   **/
  function group(cid: string, head: string, ids: string[]) {
    return ids && ids.length ? '<h3 class="m-bulletin-sec">' + esc(head) + '</h3>' + cells(cid, ids) : '';
  }

  /**
   * Not Seen Yet, with its two buttons.
   **/
  function notSeen(cid: string, d: BulletinSeenData, again: boolean) {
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

  /**
   * Who answered what (the question first), then the students not counted.
   **/
  function others(cid: string, b: Bulletin, d: BulletinSeenData) {
    const words: ('question' | 'got_it' | 'done')[] =
      !b.reactions_on || !d.reactions ? [] : ['question', 'got_it', 'done'];
    return (
      words.map(w => group(cid, W.BULLETIN_REACTION_WORDS[w], d.reactions[w] || [])).join('') +
      group(cid, 'Page Paused', d.paused) +
      group(cid, 'No Card Yet', d.no_card)
    );
  }

  /**
   * The whole sheet. html-safe: every word and name goes through esc; the rest is fixed markup.
   *@param b the bulletin*/
  function html(cid: string, b: Bulletin, seen: BulletinSeenSheet) {
    const d = seen.data;
    let body;
    if (!d)
      body = ''; // the names are on their way (whenRead): no Loading line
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
      // A wrong photo can be removed from the phone that posted it.
      '<button type="button" class="m-bulletin-text-btn m-bulletin-delete" data-m-bulletin="delete" data-id="' +
      esc(b.id) +
      '">Delete This Bulletin</button>'
    );
  }

  /* Who has seen a bulletin, read ahead and kept a while, so the sheet opens with its names and never a Loading
     line (Colin, Dec 6 2026: "'just loading' is quick but janky for users"). Pressing "N Not Seen" starts the
     read before the tap lands; the sheet waits for it up to WAIT ms, and a sheet opened again shows what was read
     while it reads again. */
  const WAIT = 450;
  const FRESH = 15000;
  const reads: Map<
    string,
    { at: number; data: BulletinSeenData | null; wait: Promise<BulletinSeenData | null> | null }
  > = new Map();

  function read(cid: string, id: string) {
    let r = reads.get(cid + '|' + id);
    if (r && (r.wait || Date.now() - r.at < FRESH)) return r;
    const me = { at: Date.now(), data: r ? r.data : null, wait: null as Promise<BulletinSeenData | null> | null };
    me.wait = Promise.resolve(W.getBulletinSeen(cid, id)).then(d => {
      if ((d && d.ok) || !me.data) me.data = d;
      me.at = Date.now();
      me.wait = null;
      return me.data;
    });
    reads.set(cid + '|' + id, me);
    return me;
  }

  /**
   * `show(data)` once the names are in, or with null after WAIT ms; `update(data)` when a read lands after that.
   **/
  function whenRead(
    cid: string,
    id: string,
    show: (d: BulletinSeenData | null) => void,
    update: (d: BulletinSeenData | null) => void,
  ) {
    const r = read(cid, id);
    if (r.data) {
      show(r.data);
      if (r.wait) r.wait.then(update);
      return;
    }
    let shown = false;
    const late = setTimeout(() => {
      shown = true;
      show(null);
    }, WAIT);
    if (r.wait)
      r.wait.then(d => {
        if (shown) return update(d);
        clearTimeout(late);
        shown = true;
        show(d);
      });
  }

  // A finger on "N Not Seen" starts the read, a tenth of a second or so before the tap opens the sheet.
  document.addEventListener(
    'pointerdown',
    e => {
      const el = e.target instanceof Element ? e.target.closest('.m-bulletin-seen[data-id]') : null;
      if (el && typeof W.getActiveCourse === 'function') read(W.getActiveCourse(), el.getAttribute('data-id') || '');
    },
    { capture: true, passive: true },
  );

  /** The sheet's frame, empty until tab-bulletins.js draws it.*/
  function present(onClose: () => void) {
    W.MComponents.presentSheet('<div class="m-bulletin-sheet" id="m-bulletin-seen-sheet"></div>', { onClose: onClose });
  }

  return { html: html, whenRead: whenRead, present: present };
})();

window.MBulletinsSeen = MBulletinsSeen; // bridge until the classic files that read it import it
