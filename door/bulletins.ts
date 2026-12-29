// A class's bulletins, who can read them, and asking the server who has. Only reads: nothing here reaches a student.
// Writing them is in bulletinPosts.ts.
import type { Bulletin, BulletinsState, Readers } from '../data-api/bulletins.ts';
import { reactionWord } from '../shared/bulletin-reactions.ts';
import {
  BULLETIN_REFRESH_MS,
  bulletinLinkShown,
  bulletinReactionText,
  bulletinSeenText,
} from '../shared/data-bulletins.ts';
import { getTodayStr } from '../shared/data-utilities.ts';
import type { Audience } from './bulletinReaders.ts';
import { askReaders, isNewToReaders, readAudience, seenBy } from './bulletinReaders.ts';
import { kept, onChange } from './changes.ts';
import type { ClassId } from './ids.ts';
import { toBulletinFileId } from './ids.ts';
import { couldNotOpen, isHere } from './open.ts';
import { layer } from './parts.ts';
import { readStudents } from './students.ts';

export type * from '../data-api/bulletins.ts';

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
