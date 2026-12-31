// A class's bulletins, who can read them, and asking the server who has. Only reads: nothing here reaches a student.
// Writing them is in bulletinPosts.ts.
import { reactionWord } from '../shared/bulletin-reactions.ts';
import {
  BULLETIN_REFRESH_MS,
  bulletinLinkShown,
  bulletinReactionText,
  bulletinSeenText,
} from '../shared/bulletin-words.ts';
import { getTodayStr } from '../shared/names-and-dates.ts';
import type { Audience } from './bulletinReaders.ts';
import { askReaders, isNewToReaders, readAudience, seenBy } from './bulletinReaders.ts';
import { kept, onChange } from './changes.ts';
import type { ClassId, AssessmentId, BulletinFileId, BulletinId } from './ids.ts';
import { toBulletinFileId } from './ids.ts';
import { couldNotOpen, isHere } from './open.ts';
import { layer } from './parts.ts';
import { readStudents } from './students.ts';

interface BulletinFile {
  readonly id: BulletinFileId;
  readonly kind: 'pdf' | 'photo';
  /** '' when it was given none. */
  readonly name: string;
  readonly pages: number;
  /** Its pages can be shown (`bulletinPicture`). */
  readonly hasPictures: boolean;
}

interface BulletinLink {
  readonly href: string;
  readonly site: string;
  readonly name: string;
}

interface BulletinSeen {
  /** "Seen by 18 of 26" */
  readonly words: string;
  /** "8 Not Seen", or '' for none. */
  readonly notSeen: string;
  /** The share who have, of 100. */
  readonly percent: number;
}

interface BulletinWork {
  readonly id: AssessmentId;
  readonly title: string;
}

export interface Bulletin {
  readonly id: BulletinId;
  /** The same before it is sent and after, when its id is not. */
  readonly key: string;
  readonly kind: 'announcement' | 'reminder';
  readonly words: string;
  /** Where the link really goes, with any user name in it dropped. Null for none, and for one that isn't safe to open. */
  readonly link: BulletinLink | null;
  readonly files: readonly BulletinFile[];
  readonly isPinned: boolean;
  /** "2026-11-19", or '' for no last day. */
  readonly pinnedUntil: string;
  /** When it was posted, to the millisecond. */
  readonly posted: string;
  /** Its words or its link were changed since. */
  readonly isEdited: boolean;
  /** waiting: not sent yet. stalled: its file never finished, so no student has it. */
  readonly state: 'posted' | 'waiting' | 'stalled';
  /** One not sent yet that can still be taken back (`takeBack`), or ''. */
  readonly takeBackKey: string;
  readonly reactionsOn: boolean;
  /** Of the students who can open their page. Null, with no reactions or work, for one no student has. */
  readonly seen: BulletinSeen | null;
  /** "❤️ 4 · 👍 2". '' for none, and with reactions off. */
  readonly reactions: string;
  readonly work: BulletinWork | null;
}

/** Who can read a class's bulletins. */
export interface Readers {
  /** Whether the class's Student Page is on, as the last answer about its bulletins said. */
  readonly isPageOn: boolean;
  /** By the class's own setting, and only with a student to view it as. It can differ from `isPageOn` for a while, after
   * the page is turned off with no internet or on another device: today's page has the same two sources. */
  readonly mayViewAsStudent: boolean;
  readonly withoutCard: number;
  readonly paused: number;
  readonly pausedNames: readonly string[];
}

/** here: read. coming: not answered yet, or a class the server doesn't have yet. failed: they could not be read.
 * missing: this server has no bulletins. */
export type BulletinsState = 'here' | 'coming' | 'failed' | 'missing';

type Kept = ReturnType<ReturnType<typeof layer>['bulletins']['list']>[number];

function linkOf({ link, linkTitle }: Kept): Bulletin['link'] {
  const shown = bulletinLinkShown(link);
  return shown && { href: shown.href, site: shown.host, name: linkTitle || shown.host };
}

/** A file is known by its first page. */
function fileOf(classId: ClassId, { name, kind, pages }: Kept['files'][number]): Bulletin['files'][number] {
  const { files, things } = layer();
  const canShow = (id: (typeof pages)[number]): boolean =>
    files.isLeft(id) || Boolean(things.read(classId, 'file', id)?.arrivedAt);
  return {
    id: toBulletinFileId(pages[0]),
    kind,
    name,
    pages: pages.length,
    hasPictures: pages.length > 0 && pages.every(canShow),
  };
}

function saidOf({ id, reactionsOn }: Kept, audience: Audience | null): Pick<Bulletin, 'seen' | 'reactions'> {
  if (!audience?.asked.includes(id)) return { seen: null, reactions: '' };
  const { canSee } = audience;
  const by = seenBy(audience, id);
  const [words = '', notSeen = ''] = bulletinSeenText(by.length, canSee.length).split(' · ');
  const counts: Record<string, number> = {};
  for (const { reaction } of by) {
    const word = reactionWord(reaction);
    if (word) counts[word] = (counts[word] ?? 0) + 1;
  }
  return {
    seen: { words, notSeen, percent: canSee.length ? Math.round((100 * by.length) / canSee.length) : 0 },
    reactions: bulletinReactionText({ reactions_on: reactionsOn, reactions: counts }),
  };
}

function bulletinOf(classId: ClassId, own: Kept, audience: Audience | null): Bulletin {
  const { id, kind, words, files, isPinned, pinnedUntil, postedAt, isPosted, reactionsOn } = own;
  const work = isPosted && own.work ? layer().work.read(classId, own.work) : null;
  return {
    id,
    key: id,
    kind,
    words,
    link: linkOf(own),
    files: files.map(file => fileOf(classId, file)),
    isPinned: isPinned && !(pinnedUntil && pinnedUntil < layer().today(classId)),
    pinnedUntil: pinnedUntil ?? '',
    posted: postedAt ?? new Date().toISOString(), // one not sent yet was written just now
    isEdited: own.editedAt !== null,
    state: isPosted ? 'posted' : 'waiting',
    takeBackKey: isPosted ? '' : id,
    reactionsOn,
    ...(isPosted ? saidOf(own, audience) : { seen: null, reactions: '' }),
    work: work && { id: work.id, title: work.title || 'Untitled' },
  };
}

/** The pinned ones first, then the newest first. */
export const readBulletins = kept((classId: ClassId): readonly Bulletin[] => {
  const audience = readAudience(classId);
  return layer()
    .bulletins.list(classId)
    .map(own => bulletinOf(classId, own, audience))
    .sort((one, other) => Number(other.isPinned) - Number(one.isPinned));
});

export const readReaders = kept((classId: ClassId): Readers => {
  const students = readStudents(classId, 'lastName');
  const isPageOn = layer().things.read(classId, 'class', classId)?.studentPage ?? false;
  const audience = readAudience(classId);
  const pausedNames = students.filter(({ id }) => audience?.paused.includes(id)).map(({ name }) => name);
  return {
    isPageOn,
    mayViewAsStudent: isPageOn && students.length > 0,
    withoutCard: audience?.withoutCard.length ?? 0,
    paused: pausedNames.length,
    pausedNames,
  };
});

/** Today by this device's clock, as the times on a bulletin are: "2026-11-17". */
export const readDeviceDay = (): string => getTodayStr();

/** They come with the class. */
export const readBulletinsState = (classId: ClassId): BulletinsState =>
  isHere(classId) ? 'here' : couldNotOpen(classId) ? 'failed' : 'coming';

/** Asks the server who has seen them now, and answers once it has: false when there was no answer. */
export const askForBulletins = (classId: ClassId): Promise<boolean> => askReaders(classId);

/** The same, for a page that waits for nothing. */
export function refreshBulletins(classId: ClassId): void {
  askForBulletins(classId).catch(reportError);
}

let leave = (): void => {};

let following = 0;

/** Keeps who has seen one class's fresh while they are on screen: asks at once, every 15 seconds or as often as the page
 * says, and when the teacher comes back to the tab. The next to follow takes its place. Answers with the ticket that ends
 * it. */
export function followBulletins(classId: ClassId, everyMs: number = BULLETIN_REFRESH_MS): number {
  leave();
  const ask = () => {
    if (document.visibilityState !== 'hidden') refreshBulletins(classId);
  };
  ask();
  const timer = setInterval(ask, everyMs);
  document.addEventListener('visibilitychange', ask);
  let isAsking = false;
  const stopHearing = onChange(() => {
    if (isAsking || !isNewToReaders(classId)) return;
    isAsking = true;
    askReaders(classId)
      .finally(() => (isAsking = false))
      .catch(reportError);
  });
  leave = () => {
    stopHearing();
    clearInterval(timer);
    document.removeEventListener('visibilitychange', ask);
  };
  return ++following;
}

/** Ends it, unless another has taken its place: a page that has gone never stops the one on screen. */
export function leaveBulletins(ticket: number): void {
  if (ticket === following) leave();
}
