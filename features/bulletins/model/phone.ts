// The Bulletins tab on the iPhone: a conversation, the oldest first, with what each bubble says, and the reminder on the bar
// above it.
import type { NewBulletinFile } from '../../../data-api/bulletinFiles.ts';
import type { Answer, BulletinWords, LinkableWork } from '../../../data-api/bulletinPosts.ts';
import {
  changeBulletin,
  postBulletin,
  readEditable,
  readFirstLastDay,
  readLinkableWork,
  readReturned,
} from '../../../data-api/bulletinPosts.ts';
import type { Bulletin, BulletinsState } from '../../../data-api/bulletins.ts';
import { readBulletins, readBulletinsState, readDeviceDay, readReaders } from '../../../data-api/bulletins.ts';
import { clockWords } from '../../../data-api/clockWords.ts';
import { keepClassChoice, readClassChoice } from '../../../data-api/dashboardChoices.ts';
import type { BulletinFileId, BulletinId, ClassId } from '../../../data-api/ids.ts';
import { dayName } from './feed.ts';
import { LABELS } from './labels.ts';

interface PhoneBulletinFile {
  readonly id: BulletinFileId;
  readonly isPhoto: boolean;
  readonly name: string;
  readonly pages: number;
}

interface PhoneBulletinLink {
  readonly href: string;
  /** '' when it was given none. */
  readonly name: string;
}

interface PhoneBulletin {
  readonly id: BulletinId;
  /** The same before it is sent and after. */
  readonly key: string;
  readonly stands: 'posted' | 'waiting' | 'stalled';
  readonly canTakeBack: boolean;
  readonly isReminder: boolean;
  readonly isPinned: boolean;
  /** "Fri, Nov 20", or ''. */
  readonly until: string;
  readonly words: string;
  readonly link: PhoneBulletinLink | null;
  /** Those that can be shown. */
  readonly files: readonly PhoneBulletinFile[];
  /** "12:17 p.m. · Edited". */
  readonly time: string;
  /** "Today", or "Fri, Nov 13": over the first of its day. */
  readonly day: string;
  /** "8 Not Seen", or "All Seen". '' for one no student has, or while it isn't known. */
  readonly seen: string;
  readonly isSeenByAll: boolean;
  /** "Seen by 18 of 26 · 8 Not Seen", read out. */
  readonly spokenSeen: string;
  /** In place of who has seen it. */
  readonly problem: string;
  /** What Copy and Share give. '' for nothing. */
  readonly share: string;
  /** Its first words, else its kind. */
  readonly name: string;
  /** What Search looks in. */
  readonly sought: string;
}

interface PhoneReminder {
  readonly id: BulletinId;
  readonly words: string;
  /** "Until Thursday", or ''. */
  readonly until: string;
}

interface PhoneBulletins {
  readonly state: BulletinsState;
  readonly isPageOn: boolean;
  readonly bulletins: readonly PhoneBulletin[];
  /** On the bar: the one that ends soonest, of those not ticked off on this phone. */
  readonly reminder: PhoneReminder | null;
  /** What a reminder can be linked to. */
  readonly work: readonly LinkableWork[];
  /** A last day can't be before it: "2026-11-17". */
  readonly firstLastDay: string;
}

const PROBLEMS: Readonly<Record<Bulletin['state'], string>> = {
  posted: '',
  waiting: 'Not Sent Yet',
  stalled: 'Its file didn’t finish uploading. Delete it and post again.',
};
const MOST_NAMED = 60;

const shortDay = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long' });
const noonOf = (day: string): Date => new Date(`${day}T12:00`);

function nameOf({ words, kind }: Bulletin): string {
  const said = words.split(/\s+/).filter(Boolean).join(' ');
  if (!said) return kind === 'reminder' ? LABELS.reminder : LABELS.announcement;
  return said.length > MOST_NAMED ? `${said.slice(0, MOST_NAMED - 1)}…` : said;
}

function seenOf({ seen }: Bulletin): Pick<PhoneBulletin, 'seen' | 'isSeenByAll' | 'spokenSeen'> {
  if (!seen) return { seen: '', isSeenByAll: false, spokenSeen: '' };
  const isSeenByAll = !seen.notSeen && seen.words.startsWith('Seen by All');
  return {
    seen: isSeenByAll ? 'All Seen' : seen.notSeen || seen.words,
    isSeenByAll,
    spokenSeen: [seen.words, seen.notSeen].filter(Boolean).join(' · '),
  };
}

function toPhone(bulletin: Bulletin, today: string): PhoneBulletin {
  const { id, key, kind, words, link, files, state, posted, isEdited, pinnedUntil } = bulletin;
  const at = new Date(posted);
  // Its site stands for a name it wasn't given.
  const linked = link && { href: link.href, name: link.name === link.site ? '' : link.name };
  return {
    id,
    key,
    stands: state,
    canTakeBack: bulletin.takeBackKey !== '',
    isReminder: kind === 'reminder',
    isPinned: bulletin.isPinned,
    until: pinnedUntil && shortDay.format(noonOf(pinnedUntil)),
    words,
    link: linked,
    files: files
      .filter(({ hasPictures }) => hasPictures)
      .map(file => ({ id: file.id, isPhoto: file.kind === 'photo', name: file.name, pages: file.pages })),
    time: [clockWords(at), isEdited && 'Edited'].filter(Boolean).join(' · '),
    day: dayName(at, today),
    ...seenOf(bulletin),
    problem: PROBLEMS[state],
    share: [words.trim(), linked && [linked.name, linked.href].filter(Boolean).join(': ')].filter(Boolean).join('\n'),
    name: nameOf(bulletin),
    sought: [words, link?.name, link?.href, ...files.map(file => file.name)].filter(Boolean).join('\n'),
  };
}

const tickedIn = (classId: ClassId): readonly string[] =>
  readClassChoice('bulletins-ticked', classId).split(' ').filter(Boolean);

function reminderOf(classId: ClassId, bulletins: readonly Bulletin[]): PhoneReminder | null {
  const ticked = tickedIn(classId);
  const endOf = ({ pinnedUntil }: Bulletin): string => pinnedUntil || '9999-12-31';
  const [first] = bulletins
    .filter(
      ({ id, kind, isPinned, state }) => kind === 'reminder' && isPinned && state === 'posted' && !ticked.includes(id),
    )
    .sort((a, b) => endOf(a).localeCompare(endOf(b)) || b.posted.localeCompare(a.posted));
  if (!first) return null;
  const { id, words, pinnedUntil } = first;
  return { id, words, until: pinnedUntil && `Until ${weekday.format(noonOf(pinnedUntil))}` };
}

export function readPhoneBulletins(classId: ClassId): PhoneBulletins {
  const [bulletins, today] = [readBulletins(classId), readDeviceDay()];
  const placeOf = ({ posted }: Bulletin): number => Date.parse(posted) || 0;
  return {
    state: readBulletinsState(classId),
    isPageOn: readReaders(classId).isPageOn,
    bulletins: [...bulletins]
      .reverse()
      .sort((a, b) => placeOf(a) - placeOf(b))
      .map(each => toPhone(each, today)),
    reminder: reminderOf(classId, bulletins),
    work: readLinkableWork(classId),
    firstLastDay: readFirstLastDay(classId),
  };
}

/** Posts it, its files waiting on the phone with it when there is no internet. */
export const phoneBulletinPosted = (
  classId: ClassId,
  words: BulletinWords,
  files: readonly NewBulletinFile[],
): Promise<Answer> => postBulletin(classId, words, files, true);

interface PhoneFileOn {
  readonly id: BulletinFileId;
  readonly isPhoto: boolean;
  readonly name: string;
  readonly pages: number;
}

interface BulletinToEdit {
  readonly words: BulletinWords;
  readonly files: readonly PhoneFileOn[];
  /** A reminder that has been unpinned has no last day to change. */
  readonly isUnpinned: boolean;
}

/** Null once it is gone. */
export function readBulletinToEdit(classId: ClassId, id: BulletinId): BulletinToEdit | null {
  const own = readEditable(classId, id);
  const on = readBulletins(classId).find(each => each.id === id)?.files ?? [];
  const isPhoto = (file: BulletinFileId): boolean => on.find(each => each.id === file)?.kind === 'photo';
  return own && { ...own, files: own.files.map(file => ({ ...file, isPhoto: isPhoto(file.id) })) };
}

interface BulletinChanged {
  readonly isDone: boolean;
  readonly why: string;
  /** The new files, and those to take off, that are still to go. */
  readonly added: readonly NewBulletinFile[];
  readonly removed: readonly BulletinFileId[];
}

export async function phoneBulletinChanged(
  classId: ClassId,
  id: BulletinId,
  words: BulletinWords,
  added: readonly NewBulletinFile[],
  removed: readonly BulletinFileId[],
): Promise<BulletinChanged> {
  const { isDone, why, left } = await changeBulletin(classId, id, words, { add: added, remove: removed });
  return { isDone, why, added: left.add, removed: left.remove };
}

interface BulletinNotPosted {
  readonly key: string;
  readonly words: BulletinWords;
  /** '' when it was lost. */
  readonly why: string;
}

/** Those the server turned down, or that were lost on their way, the oldest first. */
export const readNotPosted = (classId: ClassId): readonly BulletinNotPosted[] =>
  readReturned(classId).map(({ key, words, why }) => ({ key, words, why }));

/** Ticked off the bar, on this phone alone: students still have it. */
export const reminderTicked = (classId: ClassId, id: BulletinId): void =>
  // An old one has long since come off the bar.
  keepClassChoice('bulletins-ticked', classId, [...tickedIn(classId), id].slice(-100).join(' '));

/** Pinned again, it shows on this phone again. */
export const reminderShown = (classId: ClassId, id: BulletinId): void =>
  keepClassChoice(
    'bulletins-ticked',
    classId,
    tickedIn(classId)
      .filter(each => each !== id)
      .join(' '),
  );
