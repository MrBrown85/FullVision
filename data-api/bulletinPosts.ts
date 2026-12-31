// Writing to a class: a bulletin posted, changed, pinned, deleted, put back at the top of a student's page, or taken back
// before it is sent. Each is kept on this device at once and goes to the server by itself, files and all, with the internet
// or without it. Null, or a sentence why not, is only for what can't be kept.
import type { NewBulletinFile } from './bulletinFiles.ts';
import { heldFiles } from './bulletinFiles.ts';
import { fieldsOf, oneOf, textOf } from './check.ts';
import { hashOf } from '../layer/hash.ts';
import type { FileId } from '../layer/ids.ts';
import { BULLETIN_WORDS_MAX, bulletinDraftProblem } from '../shared/bulletin-words.ts';
import { may } from './access.ts';
import { kept } from './changes.ts';
import { keepHere, readHere } from './device.ts';
import type { AssessmentId, BulletinId, ClassId, StudentId, BulletinFileId } from './ids.ts';
import { toAssessmentId, toBulletinFileId } from './ids.ts';
import { layer } from './parts.ts';

/** All a teacher sets on a bulletin, but its files. A reminder's own two are kept through a change of mind, and an
 * announcement is posted without them. */
export interface BulletinWords {
  readonly kind: (typeof KINDS)[number];
  readonly text: string;
  /** The two boxes for a link are open. */
  readonly hasLink: boolean;
  readonly link: string;
  readonly linkName: string;
  /** The last day it stays pinned, "2026-11-19", or ''. */
  readonly until: string;
  readonly workId: AssessmentId | null;
  readonly reactionsOn: boolean;
}

export interface Answer {
  readonly isDone: boolean;
  /** Why not, in a sentence. '' when there is nothing to say. */
  readonly why: string;
}

/** One already posted, to change. */
export interface Editable {
  readonly words: BulletinWords;
  readonly files: readonly { readonly id: BulletinFileId; readonly name: string; readonly pages: number }[];
  /** A reminder that has been unpinned has no last day to change. */
  readonly isUnpinned: boolean;
}

export interface LinkableWork {
  readonly id: AssessmentId;
  readonly title: string;
}

/** What a change of files got through, so the rest can be tried again without doing any twice. */
export interface FilesLeft {
  readonly add: readonly NewBulletinFile[];
  readonly remove: readonly BulletinFileId[];
}

/** What taking one back does now. waiting: it is never sent. sent: students may have it, so it is deleted. none: there is
 * no such bulletin. */
export type TakeBackStands = 'waiting' | 'sent' | 'none';

/** One of words alone that the server turned down, or that was lost on its way. */
export interface Returned {
  readonly key: string;
  /** When it was written, to the millisecond. */
  readonly written: string;
  readonly words: BulletinWords;
  /** '' when it was lost. */
  readonly why: string;
}

type Bulletins = ReturnType<typeof layer>['bulletins'];

type Kept = ReturnType<Bulletins['refused']>[number]['bulletin'];

type Paper = Parameters<Bulletins['post']>[2][number];

export const MOST_BULLETIN_WORDS = BULLETIN_WORDS_MAX;

const KINDS = ['announcement', 'reminder'] as const;

const DONE: Answer = { isDone: true, why: '' };

const NOT_ALLOWED: Answer = { isDone: false, why: 'Not saved. You can look at this class, but not change it.' };

const NO_ROOM: Answer = { isDone: false, why: 'Bulletins could not be saved. Try again in a moment.' };

const NOT_THERE: Answer = { isDone: false, why: 'That bulletin is no longer there.' };

/** What is missing or wrong, in a sentence, or ''. `pages`: how many each file has. */
export function problemWith(classId: ClassId, words: BulletinWords, pages: readonly number[]): string {
  const isReminder = words.kind === 'reminder';
  return bulletinDraftProblem({
    kind: words.kind,
    body: words.text,
    link_url: words.hasLink ? words.link : '',
    link_title: words.hasLink ? words.linkName : '',
    pinned_until: isReminder ? words.until : '',
    today: layer().today(classId),
    files: pages.map(each => ({ pages: each })),
  });
}

/** What of it is kept. An announcement is posted without a reminder's own two. */
function fieldsFor({ kind, text, hasLink, link, linkName, until, workId, reactionsOn }: BulletinWords) {
  const isReminder = kind === 'reminder';
  const address = hasLink ? link.trim() : '';
  return {
    kind,
    words: text.trim(),
    link: address || null,
    linkTitle: (address && linkName.trim()) || null,
    isPinned: isReminder,
    pinnedUntil: (isReminder && until) || null,
    work: isReminder ? workId : null,
    reactionsOn,
  };
}

const KEY = 'gb-bulletins-draft-';

/** Keeps what is half written on this device, so a reload brings it back: not its files. Null once it is posted or
 * cancelled. */
export const keepBulletinWords = (classId: ClassId, words: BulletinWords | null): void =>
  keepHere(KEY + classId, JSON.stringify(words));

function draftIn(classId: ClassId): ReturnType<typeof fieldsOf> | null {
  try {
    const row: unknown = JSON.parse(readHere(KEY + classId) ?? 'null');
    return row ? fieldsOf(row) : null;
  } catch {
    return null;
  }
}

export function keptBulletinWords(classId: ClassId): BulletinWords | null {
  const row = draftIn(classId);
  if (!row) return null;
  const [link, workId] = [textOf(row['link']), textOf(row['workId'])];
  return {
    kind: oneOf(row['kind'], KINDS) ?? 'announcement',
    text: textOf(row['text']),
    hasLink: row['hasLink'] === true || link !== '',
    link,
    linkName: textOf(row['linkName']),
    until: textOf(row['until']),
    workId: workId ? toAssessmentId(workId) : null,
    reactionsOn: row['reactionsOn'] === true,
  };
}

const wordsOf = ({ kind, words, link, linkTitle, pinnedUntil, work, reactionsOn }: Kept): BulletinWords => ({
  kind,
  text: words,
  hasLink: Boolean(link),
  link: link ?? '',
  linkName: linkTitle ?? '',
  until: pinnedUntil ?? '',
  workId: work,
  reactionsOn,
});

/** One the server has. */
const posted = (classId: ClassId, id: BulletinId): Kept | null =>
  layer()
    .bulletins.list(classId)
    .find(each => each.id === id && each.isPosted) ?? null;

/** Null once it is gone. */
export const readEditable = kept((classId: ClassId, id: BulletinId): Editable | null => {
  const bulletin = posted(classId, id);
  if (!bulletin) return null;
  const isUnpinned = bulletin.kind === 'reminder' && !bulletin.isPinned;
  const words = wordsOf(bulletin);
  return {
    words: isUnpinned ? { ...words, until: '' } : words,
    files: bulletin.files.map(({ name, pages }) => ({
      id: toBulletinFileId(pages[0]),
      name,
      pages: pages.length,
    })),
    isUnpinned,
  };
});

const toLinkable = ({ id, title }: { readonly id: AssessmentId; readonly title: string }): LinkableWork => ({
  id,
  title: title || 'Untitled',
});

/** The class's work a reminder can be linked to, the newest first. */
export const readLinkableWork = kept((classId: ClassId): readonly LinkableWork[] =>
  [...layer().work.list(classId)].sort((a, b) => b.assigned.localeCompare(a.assigned)).map(toLinkable),
);

/** The same in the class's own order, as the phone app lists it. */
export const readLinkableInOrder = kept((classId: ClassId): readonly LinkableWork[] =>
  layer().work.list(classId).map(toLinkable),
);

/** Today, where the class is: a last day can't be before it. */
export const readFirstLastDay = (classId: ClassId): string => layer().today(classId);

const papersOf = (files: readonly NewBulletinFile[]): Promise<readonly Paper[]> =>
  Promise.all(
    heldFiles(files).map(async ({ kind, title: name, pages }) => ({
      kind,
      name,
      pages: await Promise.all(
        pages.map(async ({ blob, thumb }) => ({
          data: blob,
          ...(thumb && { small: thumb }),
          type: blob.type || 'image/jpeg',
          sha256: await hashOf(blob),
        })),
      ),
    })),
  );

/** Answers once this device has it. Until the server does, files and all, it shows as not sent yet. One turned down comes
 * back in `readReturned`. */
export async function postBulletin(
  classId: ClassId,
  words: BulletinWords,
  files: readonly NewBulletinFile[],
): Promise<Answer> {
  if (!may(classId, 'edit')) return NOT_ALLOWED;
  const why = problemWith(
    classId,
    words,
    files.map(({ pages }) => pages),
  );
  if (why) return { isDone: false, why };
  const post = async () => layer().bulletins.post(classId, fieldsFor(words), await papersOf(files));
  return (await post().catch(() => null)) ? DONE : NO_ROOM;
}

/** Only what is not as it was. An unpinned reminder stays so, unless it is only now a reminder. */
function changesTo(was: Kept, words: BulletinWords) {
  const now = fieldsFor(words);
  const isKindKept = was.kind === now.kind;
  const { kind, words: text, link, linkTitle, isPinned, pinnedUntil, work, reactionsOn } = now;
  return {
    ...(!isKindKept && { kind, isPinned }),
    ...(text !== was.words.trim() && { words: text }),
    ...(link !== was.link && { link }),
    ...(link !== null && linkTitle !== was.linkTitle && { linkTitle }),
    ...((was.isPinned || !isKindKept) && pinnedUntil !== was.pinnedUntil && { pinnedUntil }),
    ...(work !== was.work && { work }),
    ...(reactionsOn !== was.reactionsOn && { reactionsOn }),
  };
}

/** Sends only what changed, as one change: students see all of it or none, but a new file, which they see once it is
 * stored. */
export async function changeBulletin(
  classId: ClassId,
  id: BulletinId,
  words: BulletinWords,
  left: FilesLeft,
): Promise<Answer & { readonly left: FilesLeft }> {
  if (!may(classId, 'edit')) return { ...NOT_ALLOWED, left };
  const was = posted(classId, id);
  if (!was) return { ...NOT_THERE, left };
  const puts = changesTo(was, words);
  const day = puts.pinnedUntil;
  if (day && day < readFirstLastDay(classId))
    return { isDone: false, why: 'Stays Pinned Until cannot be before today.', left };
  const { add, remove } = left;
  const done = { ...DONE, left: { add: [], remove: [] } };
  if (!Object.keys(puts).length && !add.length && !remove.length) return done;
  const isStaying = ({ pages: [first] }: { readonly pages: readonly FileId[] }): boolean =>
    !remove.includes(toBulletinFileId(first));
  const set = async () => {
    const files = add.length || remove.length ? [...was.files.filter(isStaying), ...(await papersOf(add))] : undefined;
    return layer().bulletins.set(classId, id, puts, files);
  };
  const change = await set().catch(() => undefined);
  if (change === undefined) return { ...NO_ROOM, left };
  return change === null ? { isDone: false, why: 'Write something, add a link or add a file.', left } : done;
}

/** Pinned again, or unpinned, it has no last day. */
export async function pinBulletin(classId: ClassId, id: BulletinId, isPinned: boolean): Promise<Answer> {
  if (!may(classId, 'edit')) return NOT_ALLOWED;
  if (!posted(classId, id)) return NOT_THERE;
  await layer().bulletins.set(classId, id, { isPinned, pinnedUntil: null });
  return DONE;
}

/** With its files and who has seen it. There is no Undo. One already gone is done. */
export function removeBulletin(classId: ClassId, id: BulletinId): Promise<Answer> {
  if (!may(classId, 'edit')) return Promise.resolve(NOT_ALLOWED);
  if (layer().things.read(classId, 'bulletin', id)) layer().bulletins.remove(classId, id);
  return Promise.resolve(DONE);
}

/** None: one turned down comes back by itself, and the sync dot says so. */
export const takeRefusedDeletes = (
  _classId: ClassId,
): readonly { readonly id: BulletinId; readonly why: string }[] => [];

/** Puts it back at the top of these students' pages, or with none named, everyone's who has not seen it. */
export function remindOf(classId: ClassId, id: BulletinId, students: readonly StudentId[]): Promise<Answer> {
  if (!may(classId, 'edit')) return Promise.resolve(NOT_ALLOWED);
  if (!posted(classId, id)) return Promise.resolve(NOT_THERE);
  layer().bulletins.remind(classId, id, students);
  return Promise.resolve(DONE);
}

/** Takes back one no student can see yet (`Bulletin.takeBackKey`): it is never shown. */
export function takeBack(classId: ClassId, key: string): boolean {
  const { bulletins } = layer();
  const own = bulletins.list(classId).find(({ id, isPosted }) => id === key && !isPosted);
  if (own) bulletins.remove(classId, own.id);
  return Boolean(own);
}

export function readTakeBack(classId: ClassId, key: string): TakeBackStands {
  const own = layer()
    .bulletins.list(classId)
    .find(({ id }) => id === key);
  if (!own) return 'none';
  return own.isPosted ? 'sent' : 'waiting';
}

/** They go by themselves, files and all. */
export const sendWaitingBulletins = (): void => {};

/** The oldest first. Kept on this device until dropped. */
export const readReturned = kept((classId: ClassId): readonly Returned[] =>
  layer()
    .bulletins.refused(classId)
    .map(({ change, writtenAt, bulletin }) => ({
      key: change,
      written: new Date(writtenAt).toISOString(),
      words: wordsOf(bulletin),
      why: 'This bulletin was not accepted. Check it and try again.',
    })),
);

export function dropReturned(classId: ClassId, key: string): void {
  layer().bulletins.letGo(classId, key).catch(reportError);
}
