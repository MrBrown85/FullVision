// The Bulletins tile: the pinned one, then the newest, and what each says of itself.
import type { Bulletin } from '../../../data-api/bulletins.ts';
import { readBulletins, readBulletinsState, readDeviceDay, readReaders } from '../../../data-api/bulletins.ts';
import { readHasBulletins, readReach } from '../../../data-api/bulletinPictures.ts';
import type { BulletinId, ClassId } from '../../../data-api/ids.ts';
import { LABELS } from './labels.ts';

export interface BulletinNote {
  readonly id: BulletinId;
  readonly isReminder: boolean;
  /** "Reminder", "Announcement" or "Photo". */
  readonly kind: string;
  /** "Until Thu", '' for none. */
  readonly until: string;
  readonly words: string;
  /** A photo and no words: its note shows the photo. */
  readonly isPhoto: boolean;
  readonly time: string;
  readonly isNew: boolean;
  /** "Seen by 24 of 26", or why no one can have. */
  readonly seen: string;
  readonly isPosted: boolean;
  readonly spoken: string;
}

export interface BulletinsTile {
  /** off: the class's Student Page is, so no one can read them. */
  readonly state: 'none' | 'empty' | 'off' | 'notes';
  readonly notes: readonly BulletinNote[];
  /** "26 can see it, 1 page paused". */
  readonly reach: string;
  /** It is something to act on: said on the notes too. */
  readonly needsLook: boolean;
}

const MOST = 5;
const MINUTE = 60_000;
const DAY = 86_400_000;

const isoDay = new Intl.DateTimeFormat('sv-SE');
const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
const shortDay = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const clock = new Intl.DateTimeFormat('en-CA', { hour: 'numeric', minute: '2-digit' });
/** A day, "2026-11-19", at noon. */
const noonOf = (day: string): Date => new Date(`${day}T12:00`);

/** What it says on the paper, and in full to a screen reader. */
function timeWords({ posted, state }: Bulletin, now: Date): { readonly short: string; readonly full: string } {
  const at = new Date(posted);
  if (state === 'waiting' || Math.abs(now.getTime() - at.getTime()) < MINUTE)
    return { short: LABELS.justNow, full: LABELS.justNow };
  const time = clock.format(at);
  const back = Math.round((Date.parse(isoDay.format(now)) - Date.parse(isoDay.format(at))) / DAY);
  // Chrome writes "p.m." and Safari's engine, which the Mac app runs on, "PM".
  if (back === 0) return { short: time.replace(/\s*[ap]\.?m\.?$/i, ''), full: time };
  const day = back === 1 ? 'Yesterday' : (back > 1 && back < 7 ? weekday : shortDay).format(at);
  return { short: day, full: `${day} ${time}` };
}

function kindOf({ kind, link, files }: Bulletin): string {
  if (kind === 'reminder') return LABELS.reminder;
  return !link && files.length === 1 && files[0]?.kind === 'photo' ? LABELS.photo : LABELS.announcement;
}

/** Its message, or what stands in for one. */
function wordsOf({ words, link, files: [file] }: Bulletin): string {
  const said = words.replace(/\s+/g, ' ').trim();
  if (said || link) return said || (link?.name ?? '');
  if (!file) return 'A bulletin';
  return file.kind === 'photo' ? 'A photo' : file.name || 'A file';
}

const PROBLEMS = { posted: '', waiting: LABELS.notSentYet, stalled: LABELS.didntFinish } as const;

export function noteOf(bulletin: Bulletin, now: Date): BulletinNote {
  const { id, kind, pinnedUntil, words, files, seen, state } = bulletin;
  const time = timeWords(bulletin, now);
  const until = kind === 'reminder' && pinnedUntil ? `Until ${weekday.format(noonOf(pinnedUntil))}` : '';
  const said = wordsOf(bulletin);
  const name = kindOf(bulletin);
  return {
    id,
    isReminder: kind === 'reminder',
    kind: name,
    until,
    words: said,
    isPhoto: !words.trim() && files[0]?.kind === 'photo',
    time: time.short,
    isNew: time.short === LABELS.justNow,
    seen: PROBLEMS[state] || (seen?.words ?? ''),
    isPosted: state === 'posted',
    spoken: `${[name, until].filter(Boolean).join(' · ')}: ${said}, ${time.full}`,
  };
}

/** The pinned one first, through its last day, then the newest. */
export function picked(bulletins: readonly Bulletin[], today: string): readonly Bulletin[] {
  const newest = [...bulletins].sort((a, b) => b.posted.localeCompare(a.posted));
  const first = newest.find(({ isPinned, pinnedUntil }) => isPinned && !(pinnedUntil && pinnedUntil < today));
  return [...(first ? [first] : []), ...newest.filter(bulletin => bulletin !== first)].slice(0, MOST);
}

export function readBulletinsTile(classId: ClassId, now: Date): BulletinsTile {
  const { canSee, paused } = readReach(classId);
  const pages = paused === 1 ? 'page' : 'pages';
  const reach = [canSee ? `${canSee} can see it` : LABELS.noOneCanSee, paused && `${paused} ${pages} paused`];
  const tile = { notes: [], reach: reach.filter(Boolean).join(', '), needsLook: !canSee || paused > 0 };
  // Until the first answer nothing is said of them, never that nothing is posted.
  if (readBulletinsState(classId) === 'coming' || !readHasBulletins(classId)) return { ...tile, state: 'none' };
  if (!readReaders(classId).isPageOn) return { ...tile, state: 'off' };
  const notes = picked(readBulletins(classId), readDeviceDay()).map(bulletin => noteOf(bulletin, now));
  return { ...tile, notes, state: notes.length ? 'notes' : 'empty' };
}
