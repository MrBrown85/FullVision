// @ts-check
/* bulletins-seen.ts — the markup of the phone's Seen sheet (teacher-mobile/tab-bulletins.ts opens it, reads who has
   seen the bulletin, handles its taps and puts this in the sheet).

   Headings and names, no counts and no grey lines (Colin, Dec 6 2026, the text audit: "Yes, apply all"): the title
   says how many have seen it; Not Seen Yet lists them, with Show It Again and Record an Observation, each naming
   the students for a screen reader; with Reactions on, who answered what (the question first); the students not
   counted under Page Paused and No Card Yet; Show Who Has Seen It opens the rest. Then Delete This Bulletin. No Unpin here
   (Colin, Dec 6: "i don't want unpin"): the tick on the reminder's bar clears it from this screen, as a student's
   does. */
import type { WhoHasSeen } from '../data-api/bulletinSeen.ts';
import { whoHasSeen } from '../data-api/bulletinSeen.ts';
import type { BulletinId, ClassId } from '../data-api/ids.ts';
import { toBulletinId } from '../data-api/ids.ts';
import { openClassId } from '../data-api/open.ts';
import type { PhoneBulletin } from './bulletins-model.ts';

type People = WhoHasSeen['seen'];

/** 'failed' when it could not be read. */
export type BulletinSeenData = WhoHasSeen | 'failed';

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

  /** "Darius Thompson and Caleb Firth", for a screen reader's label on a button the names sit above.
   **/
  function names(people: People) {
    const all = people.map(p => p.name);
    return all.length < 3 ? all.join(' and ') : all.slice(0, -1).join(', ') + ' and ' + all[all.length - 1];
  }

  /**
   * The students as a list of rows, each with its coloured initials.
   **/
  function cells(people: People) {
    const row = (p: People[number]) =>
      '<div class="m-cell"><div class="m-cell-avatar" style="background:' +
      esc(W.MComponents.avatarColor(p.id)) +
      '">' +
      esc(p.initials) +
      '</div><div class="m-cell-body"><div class="m-cell-title">' +
      esc(p.name) +
      '</div></div></div>';
    return '<div class="m-list m-bulletin-names">' + people.map(row).join('') + '</div>';
  }

  /**
   * A heading and its names, or nothing with no names.
   **/
  function group(head: string, people: People) {
    return people.length ? '<h3 class="m-bulletin-sec">' + esc(head) + '</h3>' + cells(people) : '';
  }

  /**
   * Not Seen Yet, with its two buttons.
   **/
  function notSeen(d: WhoHasSeen, again: boolean) {
    if (!d.notSeen.length) return '';
    const who = names(d.notSeen);
    return (
      group('Not Seen Yet', d.notSeen) +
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
   * Who gave each reaction, in Messages' order, then the students not counted.
   **/
  function others(b: PhoneBulletin, d: WhoHasSeen) {
    const reactions = b.reactions_on ? d.reactions : [];
    return (
      reactions.map(r => group(r.emoji + ' ' + r.name, r.by)).join('') +
      group('Page Paused', d.pausedStudents) +
      group('No Card Yet', d.studentsWithoutCard)
    );
  }

  /**
   * The whole sheet. html-safe: every word and name goes through esc; the rest is fixed markup.
   *@param b the bulletin*/
  function html(b: PhoneBulletin, seen: BulletinSeenSheet) {
    const d = seen.data;
    let body;
    if (!d)
      body = ''; // the names are on their way (whenRead): no Loading line
    else if (d === 'failed') body = '<p class="m-bulletin-hint">This shows once you’re back online.</p>';
    else
      body =
        notSeen(d, seen.again) +
        others(b, d) +
        (d.seen.length
          ? '<button type="button" class="m-bulletin-text-btn" data-m-bulletin="show-seen" aria-expanded="' +
            (seen.open ? 'true' : 'false') +
            '">Show Who Has Seen It</button>' +
            (seen.open ? cells(d.seen) : '')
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

  function read(cid: ClassId, id: BulletinId) {
    const r = reads.get(cid + '|' + id);
    if (r && (r.wait || Date.now() - r.at < FRESH)) return r;
    const me = { at: Date.now(), data: r ? r.data : null, wait: null as Promise<BulletinSeenData | null> | null };
    me.wait = whoHasSeen(cid, id).then(d => {
      if (d || !me.data) me.data = d || 'failed';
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
    cid: ClassId,
    id: BulletinId,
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
      const cid = el && openClassId();
      if (cid) read(cid, toBulletinId(el.getAttribute('data-id')));
    },
    { capture: true, passive: true },
  );

  /** The sheet's frame, empty until tab-bulletins.ts draws it.*/
  function present(onClose: () => void) {
    W.MComponents.presentSheet('<div class="m-bulletin-sheet" id="m-bulletin-seen-sheet"></div>', { onClose: onClose });
  }

  return { html: html, whenRead: whenRead, present: present };
})();

window.MBulletinsSeen = MBulletinsSeen; // bridge until the classic files that read it import it
