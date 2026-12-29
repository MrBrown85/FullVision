// Writing to a class: a bulletin posted, changed, pinned, deleted, put back at the top of a student's page, or taken back
// before it is sent. Each says whether it was done and, if not, why. One of words alone waits on this device with no
// internet, and goes later by itself.
import { may } from './access.ts';
import type { NewBulletinFile } from './bulletinFiles.ts';
import { heldFiles } from './bulletinFiles.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, BulletinFileId, BulletinId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId, toBulletinFileId, toBulletinId } from './ids.ts';
import './layer.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { bulletinEditPatch, saveBulletinChanges } from '../shared/data-bulletin-files.ts';
import type { Bulletin, BulletinPayload } from '../shared/data-bulletins.ts';
import {
  _bltAssessmentOk,
  BULLETIN_WORDS_MAX,
  bulletinDraftProblem,
  deleteBulletin,
  dropReturnedBulletin,
  getBulletins,
  getReturnedBulletins,
  postBulletin as postWithFiles,
  setBulletinPinned,
  showBulletinAgain,
  takeBackBulletin,
} from '../shared/data-bulletins.ts';
import { bulletinTakeBackState, resumeBulletinUploads } from '../shared/data-bulletins-queue.ts';
import { _bltMessage } from '../shared/bulletins-refusals.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { _safeLSSet, _safeParseLS } from '../shared/data-local-copies.ts';
import { courseToday } from '../shared/data.ts';
import { v2Queue } from '../shared/offline-queue.ts';

export const MOST_BULLETIN_WORDS = BULLETIN_WORDS_MAX;
const KINDS = ['announcement', 'reminder'] as const;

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

const NOT_ALLOWED: Answer = { isDone: false, why: 'Not saved. You can look at this class, but not change it.' };
const answerOf = ({ ok, message }: { readonly ok: boolean; readonly message?: string }): Answer => ({
  isDone: ok,
  why: ok ? '' : (message ?? ''),
});

const draftOf = (words: BulletinWords) => {
  const isReminder = words.kind === 'reminder';
  return {
    kind: words.kind,
    body: words.text,
    link_url: words.hasLink ? words.link : '',
    link_title: words.hasLink ? words.linkName : '',
    pinned: isReminder,
    pinned_until: isReminder ? words.until : '',
    assessment_id: isReminder ? (words.workId ?? '') : '',
    reactions_on: words.reactionsOn,
  };
};

/** What is missing or wrong, in a sentence, or ''. `pages`: how many each file has. */
export const problemWith = (classId: ClassId, words: BulletinWords, pages: readonly number[]): string =>
  bulletinDraftProblem({ ...draftOf(words), cid: classId, files: pages.map(each => ({ pages: each })) });

const KEY = 'gb-bulletins-draft-';

/** Keeps what is half written on this device, so a reload brings it back: not its files. Null once it is posted or
 * cancelled. */
export const keepBulletinWords = (classId: ClassId, words: BulletinWords | null): void =>
  void _safeLSSet(KEY + classId, JSON.stringify(words));

function toWords(row: ReturnType<typeof fieldsOf>): BulletinWords {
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

export function keptBulletinWords(classId: ClassId): BulletinWords | null {
  const row: unknown = _safeParseLS(KEY + classId, null);
  return row ? toWords(fieldsOf(row)) : null;
}

/** From a bulletin as the data layer has it. */
const wordsOf = (row: ReturnType<typeof fieldsOf>): BulletinWords =>
  toWords({
    kind: row['kind'],
    text: row['body'],
    link: row['link_url'],
    linkName: row['link_title'],
    until: row['pinned_until'],
    workId: row['assessment_id'],
    reactionsOn: row['reactions_on'],
  });

/** One already posted, to change. */
export interface Editable {
  readonly words: BulletinWords;
  readonly files: readonly { readonly id: BulletinFileId; readonly name: string; readonly pages: number }[];
  /** A reminder that has been unpinned has no last day to change. */
  readonly isUnpinned: boolean;
}

const rowOf = (classId: ClassId, id: BulletinId) => getBulletins(classId).find(each => each.id === id && !each.waiting);

/** Null once it is gone. */
export const readEditable = kept((classId: ClassId, id: BulletinId): Editable | null => {
  const bulletin = rowOf(classId, id);
  if (!bulletin) return null;
  const isUnpinned = bulletin.kind === 'reminder' && !bulletin.pinned;
  const words = wordsOf(fieldsOf(bulletin));
  return {
    words: isUnpinned ? { ...words, until: '' } : words,
    files: bulletin.files.map(file => ({
      id: toBulletinFileId(file.id),
      name: file.title || (file.kind === 'pdf' ? 'PDF' : 'Photo'),
      pages: file.page_count,
    })),
    isUnpinned,
  };
});

export interface LinkableWork {
  readonly id: AssessmentId;
  readonly title: string;
}

const linkableIn = (classId: ClassId) =>
  listOf(getAssessments(classId))
    .map(fieldsOf)
    .filter(({ id }) => _bltAssessmentOk(id));
const toLinkable = ({ id, title }: ReturnType<typeof fieldsOf>): LinkableWork => ({
  id: toAssessmentId(id),
  title: textOf(title) || 'Untitled',
});

/** The class's work a reminder can be linked to, the newest first. One the server has not named yet is left out. */
export const readLinkableWork = kept((classId: ClassId): readonly LinkableWork[] =>
  linkableIn(classId)
    .sort((a, b) => textOf(b['date']).localeCompare(textOf(a['date'])))
    .map(toLinkable),
);

/** The same in the class's own order, as the phone app lists it. */
export const readLinkableInOrder = kept((classId: ClassId): readonly LinkableWork[] =>
  linkableIn(classId).map(toLinkable),
);

/** Today, where the class is: a last day can't be before it. */
export const readFirstLastDay = (classId: ClassId): string => courseToday(classId);

/** Answers once the server has it and its files. Of words alone the page shows it at once, and one refused comes back
 * in `readReturned`. With `filesWait`, which the iPhone asks for, its files wait on the device too: it answers once they are
 * kept there, and they go by themselves. */
export async function postBulletin(
  classId: ClassId,
  words: BulletinWords,
  files: readonly NewBulletinFile[],
  filesWait = false,
): Promise<Answer> {
  if (!may(classId, 'edit')) return NOT_ALLOWED;
  return answerOf(await postWithFiles(classId, draftOf(words), heldFiles(files), { queue: filesWait }));
}

/** What a change of files got through, so the rest can be tried again without doing any twice. */
export interface FilesLeft {
  readonly add: readonly NewBulletinFile[];
  readonly remove: readonly BulletinFileId[];
}

/** Only what is not as it was. */
const patchOf = (words: BulletinWords, bulletin: Bulletin): BulletinPayload =>
  fieldsOf(
    bulletinEditPatch(
      {
        kind: words.kind,
        body: words.text,
        linkOn: words.hasLink,
        linkUrl: words.link,
        linkTitle: words.linkName,
        until: words.until,
        assessmentId: words.workId ?? '',
        reactions: words.reactionsOn,
      },
      bulletin,
    ),
  );

/** Sends only what changed: the words, then each new file, then each taken off, so students never see it empty. It stops
 * at the first that is refused. */
export async function changeBulletin(
  classId: ClassId,
  id: BulletinId,
  words: BulletinWords,
  { add, remove }: FilesLeft,
): Promise<Answer & { readonly left: FilesLeft }> {
  if (!may(classId, 'edit')) return { ...NOT_ALLOWED, left: { add, remove } };
  const bulletin = rowOf(classId, id);
  if (!bulletin) return { isDone: false, why: 'That bulletin is no longer there.', left: { add, remove } };
  const patch = patchOf(words, bulletin);
  const [toAdd, toRemove] = [[...add], [...remove]];
  type Step = Parameters<typeof saveBulletinChanges>;
  const send = async (change: BulletinPayload, files: Step[3], removes: Step[4]): Promise<Answer> => {
    const answer = fieldsOf(await saveBulletinChanges(classId, id, change, files, removes));
    return answerOf({ ok: answer['ok'] === true, message: textOf(answer['message']) });
  };
  const count = toAdd.length + toRemove.length;
  if (count && navigator.onLine === false && !inDemoMode()) {
    // It refuses files with no internet, and says so. Asked first, or the words would go without them.
    return { ...(await send({}, [], [...toRemove, ''])), left: { add, remove } };
  }
  let answer = await send(patch, [], []);
  while (answer.isDone && toAdd[0]) {
    answer = await send({}, heldFiles([toAdd[0]]), []);
    if (answer.isDone) toAdd.shift();
  }
  while (answer.isDone && toRemove[0]) {
    answer = await send({}, [], [toRemove[0]]);
    if (answer.isDone) toRemove.shift();
  }
  return { ...answer, left: { add: toAdd, remove: toRemove } };
}

/** A reminder pinned again has no last day. */
export const pinBulletin = async (classId: ClassId, id: BulletinId, isPinned: boolean): Promise<Answer> =>
  may(classId, 'edit') ? answerOf(await setBulletinPinned(classId, id, isPinned)) : NOT_ALLOWED;

/** With its files and who has seen it. There is no Undo. One already gone is done. */
export async function removeBulletin(classId: ClassId, id: BulletinId): Promise<Answer> {
  if (!may(classId, 'edit')) return NOT_ALLOWED;
  const answer = await deleteBulletin(classId, id);
  return answerOf(answer.gone ? { ok: true } : answer);
}

/** A delete the server turned down when nobody was waiting for its answer, as after a reload. */
interface DeleteRefused {
  readonly id: BulletinId;
  readonly why: string;
}

/** Those of the class, each told once: the page says so on the bulletin, which is back, and the sync dot lets it go. */
export const takeRefusedDeletes = (classId: ClassId): readonly DeleteRefused[] =>
  listOf(v2Queue.deadLetter()).flatMap(entry => {
    const { id: sent, endpoint, payload, last_code: code, last_error: message } = fieldsOf(entry);
    const id = endpoint === 'delete_bulletin' ? textOf(fieldsOf(payload)['p_bulletin_id']) : '';
    if (!id || !getBulletins(classId).some(each => each.id === id)) return [];
    v2Queue.dismissDeadLetter(textOf(sent));
    return [{ id: toBulletinId(id), why: _bltMessage({ code, message }, 'delete_bulletin') }];
  });

/** Puts it back at the top of these students' pages, or with none named, everyone's who has not seen it. */
export const remindOf = async (classId: ClassId, id: BulletinId, students: readonly StudentId[]): Promise<Answer> =>
  may(classId, 'edit')
    ? answerOf(await showBulletinAgain(classId, id, students.length ? [...students] : null))
    : NOT_ALLOWED;

/** Takes back one not sent yet (`Bulletin.takeBackKey`): it is never sent. */
export const takeBack = (classId: ClassId, key: string): boolean => takeBackBulletin(classId, key) === true;

/** What taking one back does now. waiting: it is never sent. sent: students may have it, so it is deleted. none: there is
 * no such bulletin. */
export type TakeBackStands = 'waiting' | 'sent' | 'none';

export const readTakeBack = (classId: ClassId, key: string): TakeBackStands =>
  oneOf(bulletinTakeBackState(classId, key), ['waiting', 'sent']) ?? 'none';

/** Those with files, written on this phone and not all sent, go on where they stopped. Asked once, as the phone app opens. */
export const sendWaitingBulletins = (): void => resumeBulletinUploads();

/** One of words alone that the server turned down, or that was lost on its way. */
export interface Returned {
  readonly key: string;
  /** When it was written, to the millisecond. */
  readonly written: string;
  readonly words: BulletinWords;
  /** '' when it was lost. */
  readonly why: string;
}

/** The oldest first. Kept on this device until dropped. */
export const readReturned = kept((classId: ClassId): readonly Returned[] =>
  listOf(getReturnedBulletins(classId)).map(row => {
    const { key, at, bulletin, message } = fieldsOf(row);
    return { key: textOf(key), written: textOf(at), words: wordsOf(fieldsOf(bulletin)), why: textOf(message) };
  }),
);

export function dropReturned(classId: ClassId, key: string): void {
  dropReturnedBulletin(classId, key);
  noteChoice(); // nothing else says so
}
