// @ts-check
/* bulletins-model.ts — the phone's Bulletins feed as data: each card's kind,
   day and Seen line, newest first (teacher-mobile/tab-bulletins.ts draws
   it; slice B1f). No page, no storage; moved here from the tab for its
   size. The class's bulletins come from data-api/ (redraw.ts says how), put
   in the shape the students' page draws, whose bubbles these are. */
import { readEditable } from '../data-api/bulletinPosts.ts';
import type { Bulletin } from '../data-api/bulletins.ts';
import { readBulletins } from '../data-api/bulletins.ts';
import type { AssessmentId, BulletinFileId, BulletinId, ClassId } from '../data-api/ids.ts';

/** One of the class's bulletins, as the phone's files draw it. */
export interface PhoneBulletin {
  id: BulletinId;
  /** Of one not sent yet: what Take It Back names. */
  key: string | null;
  kind: string;
  body: string;
  link_url: string | null;
  link_title: string | null;
  pinned: boolean;
  pinned_until: string | null;
  /** The last day of a reminder no longer pinned, which Edit neither shows nor changes. */
  past_until?: string;
  assessment_id: AssessmentId | null;
  reactions_on: boolean;
  /** No student has it yet. */
  waiting: boolean;
  canTakeBack: boolean;
  posted_at: string;
  created_at: string;
  edited_at: string | null;
  files: PhoneBulletinFile[];
  /** "Seen by 18 of 26" and "8 Not Seen". Null while it isn't known. */
  seen: { readonly words: string; readonly notSeen: string } | null;
}

export interface PhoneBulletinFile {
  id: BulletinFileId;
  kind: string;
  title: string;
  page_count: number;
  status: string;
}

function toPhone(b: Bulletin): PhoneBulletin {
  // One whose file never finished has no student either: Not Sent Yet.
  const waiting = b.state !== 'posted';
  return {
    id: b.id,
    key: b.state === 'waiting' ? b.key : null,
    kind: b.kind,
    body: b.words,
    link_url: b.link && b.link.href,
    link_title: b.link && b.link.name !== b.link.site ? b.link.name : null,
    pinned: b.isPinned,
    pinned_until: b.pinnedUntil || null,
    assessment_id: b.work && b.work.id,
    reactions_on: b.reactionsOn,
    waiting: waiting,
    canTakeBack: b.takeBackKey !== '',
    posted_at: b.posted,
    created_at: b.posted,
    edited_at: b.isEdited ? b.posted : null,
    files: b.files.map(f => ({
      id: f.id,
      kind: f.kind,
      title: f.name,
      page_count: f.pages,
      status: f.hasPictures ? 'ready' : 'uploading',
    })),
    seen: b.seen,
  };
}

/** The class's bulletins, in no order of their own: each screen has its own. */
export const readPhoneBulletins = (classId: ClassId): PhoneBulletin[] => readBulletins(classId).map(toPhone);

/** One of them, with its link and its linked work as they were written, for Edit and Share. Null once it is gone. */
export function readPhoneBulletin(classId: ClassId, id: string): PhoneBulletin | null {
  const b = readPhoneBulletins(classId).find(each => each.id === id);
  const own = b && readEditable(classId, b.id);
  if (!own) return b || null;
  const { link, linkName, workId, until } = own.words;
  const past = b.pinned ? '' : until;
  return { ...b, link_url: link || null, link_title: linkName || null, assessment_id: workId, past_until: past };
}

export const MBulletinsModel = (function () {
  'use strict';

  const W = window;

  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /** "Fri, Nov 20" from 'YYYY-MM-DD'.*/
  function dayText(day: string) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(day || ''));
    if (!m) return '';
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate();
  }

  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  /**
   * The day heading over a card: Today, Yesterday, the weekday within the
   * week, else the date ("Fri, Nov 13"). Cards of one day share a heading.
   *
   */
  function dayLabel(iso: string | null, now?: Date) {
    if (!iso) return '';
    const at = new Date(iso);
    if (isNaN(at.getTime())) return '';
    const t = now || new Date();
    const a = new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
    const b = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
    const back = Math.round((b - a) / 86400000);
    if (back <= 0) return 'Today';
    if (back === 1) return 'Yesterday';
    if (back < 7) return WEEKDAYS[at.getDay()];
    return (
      DAYS[at.getDay()] +
      ', ' +
      MONTHS[at.getMonth()] +
      ' ' +
      at.getDate() +
      (at.getFullYear() !== t.getFullYear() ? ', ' + at.getFullYear() : '')
    );
  }

  /** Announcement, Reminder · Until Thu, Nov 19, or Photo.*/
  function kindLabel(b: PhoneBulletin) {
    if (b.kind === 'reminder') return b.pinned_until ? 'Reminder · Until ' + dayText(b.pinned_until) : 'Reminder';
    const files = b.files || [];
    if (!b.link_url && files.length === 1 && files[0].kind === 'photo') return 'Photo';
    return 'Announcement';
  }

  /**
   * The card's last line: Not Sent Yet for one still on this phone, else
   * "Seen by 18 of 26 · 8 Not Seen", "Seen by All 26" or "Not Seen Yet".
   * `main` and `rest` split it where the Not Seen part starts.
   **/
  function seenLine(b: PhoneBulletin): { waiting: boolean; text: string; main: string; rest: string } {
    if (b.waiting) return { waiting: true, text: 'Not Sent Yet', main: 'Not Sent Yet', rest: '' };
    const said = b.seen || { words: '', notSeen: '' };
    return {
      waiting: false,
      text: [said.words, said.notSeen].filter(Boolean).join(' · '),
      main: said.words,
      rest: said.notSeen,
    };
  }

  /**
   * The feed: one card per bulletin, newest first, as the screen draws it.
   * @param list readPhoneBulletins' answer
   */
  function feedModel(list: PhoneBulletin[], now?: Date) {
    // Newest first (board T1): on the phone a pinned reminder is not lifted above a photo just posted.
    const sorted = (list || []).slice().sort(function (a, b) {
      const ta = Date.parse((a.waiting ? a.created_at : a.posted_at || a.created_at) || '') || 0;
      const tb = Date.parse((b.waiting ? b.created_at : b.posted_at || b.created_at) || '') || 0;
      if (ta !== tb) return tb - ta;
      return String(a.id) < String(b.id) ? -1 : 1;
    });
    return sorted.map(function (b) {
      const files = b.files || [];
      const photo = files.filter(function (f) {
        return f.kind === 'photo';
      })[0];
      const pdfs = files.filter(function (f) {
        return f.kind === 'pdf';
      });
      const time = b.waiting ? b.created_at : b.posted_at || b.created_at;
      const link = b.link_url ? W.StudentBulletinsView.linkOf(b.link_url) : null;
      return {
        id: String(b.id),
        key: b.key || '',
        waiting: !!b.waiting,
        pinned: !!b.pinned,
        kind: kindLabel(b),
        reminder: b.kind === 'reminder',
        day: dayLabel(time, now),
        body: String(b.body || ''),
        photo: photo ? { id: String(photo.id), ready: photo.status === 'ready' } : null,
        pdfs: pdfs.map(function (f) {
          return { title: String(f.title || 'PDF'), pages: Number(f.page_count) || 1 };
        }),
        link: link && { title: String(b.link_title || link.host), host: link.host },
        seen: seenLine(b),
      };
    });
  }

  return {
    dayText: dayText,
    dayLabel: dayLabel,
    kindLabel: kindLabel,
    seenLine: seenLine,
    feedModel: feedModel,
  };
})();

window.MBulletinsModel = MBulletinsModel; // bridge until the classic files that read it import it
