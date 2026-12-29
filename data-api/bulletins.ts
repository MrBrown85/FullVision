// A class's bulletins, who can read them, and asking the server for news of both. Only reads: nothing here reaches a
// student. Writing them is in bulletinPosts.ts.
import { kept, noteChoice, onChange } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, BulletinFileId, BulletinId, ClassId } from './ids.ts';
import { toAssessmentId, toBulletinFileId, toBulletinId, toClassId } from './ids.ts';
import './layer.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import {
  _bltOnServer,
  bulletinCanTakeBack,
  BULLETIN_REFRESH_MS,
  bulletinLinkShown,
  bulletinReactionText,
  bulletinSeenText,
  bulletinsState,
  getBulletins,
  getBulletinsMeta,
  getReturnedBulletins,
  refreshBulletins as askServer,
} from '../shared/data-bulletins.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';
import { getStudentPageOptions, loadStudentPageOptions } from '../shared/data-reflect.ts';
import { getTodayStr } from '../shared/data-utilities.ts';
import { isSame } from './same.ts';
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

function linkOf(row: ReturnType<typeof fieldsOf>): Bulletin['link'] {
  const shown = bulletinLinkShown(row['link_url']);
  return shown && { href: shown.href, site: shown.host, name: textOf(row['link_title']) || shown.host };
}

const toFile = (row: unknown, isWaiting: boolean): BulletinFile => {
  const file = fieldsOf(row);
  return {
    id: toBulletinFileId(file['id']),
    kind: file['kind'] === 'pdf' ? 'pdf' : 'photo',
    name: textOf(file['title']),
    pages: numberOf(file['page_count']) ?? 1,
    // One still on this device has its first photo there.
    hasPictures:
      file['status'] === 'ready' || listOf(file['paths']).length > 0 || (isWaiting && file['kind'] !== 'pdf'),
  };
};

/** The work it is linked to, a draft included. Null once that is deleted. */
function workOf(classId: ClassId, id: unknown): Bulletin['work'] {
  const work = id && listOf(getAssessments(classId)).find(each => fieldsOf(each)['id'] === id);
  return work ? { id: toAssessmentId(id), title: textOf(fieldsOf(work)['title']) || 'Untitled' } : null;
}

function stateOf({ stalled, waiting }: ReturnType<typeof fieldsOf>): Bulletin['state'] {
  if (stalled) return 'stalled';
  return waiting ? 'waiting' : 'posted';
}

function seenOf(row: ReturnType<typeof fieldsOf>): Bulletin['seen'] {
  const [seen, canSee] = [numberOf(row['seen']) ?? 0, numberOf(row['can_see']) ?? 0];
  const [words = '', notSeen = ''] = bulletinSeenText(seen, canSee).split(' · ');
  return { words, notSeen, percent: canSee ? Math.round((100 * seen) / canSee) : 0 };
}

/** The pinned ones first, then the newest first. */
export const readBulletins = kept((classId: ClassId): readonly Bulletin[] =>
  getBulletins(classId).map(bulletin => {
    const row = fieldsOf(bulletin);
    const state = stateOf(row);
    const isPosted = state === 'posted';
    const key = textOf(row['key']);
    return {
      id: toBulletinId(row['id']),
      key: key || textOf(row['idempotency_key']) || textOf(row['id']),
      kind: row['kind'] === 'reminder' ? 'reminder' : 'announcement',
      words: textOf(row['body']),
      link: linkOf(row),
      files: listOf(row['files']).map(file => toFile(file, state === 'waiting')),
      isPinned: row['pinned'] === true,
      pinnedUntil: textOf(row['pinned_until']),
      posted: textOf(row['posted_at']) || textOf(row['created_at']),
      isEdited: Boolean(row['edited_at']),
      state,
      takeBackKey: state === 'waiting' && bulletinCanTakeBack(classId, key) ? key : '',
      reactionsOn: row['reactions_on'] === true,
      seen: isPosted ? seenOf(row) : null,
      reactions: isPosted ? bulletinReactionText(bulletin) : '',
      work: isPosted ? workOf(classId, row['assessment_id']) : null,
    };
  }),
);

export const readReaders = kept((classId: ClassId): Readers => {
  const { page_on: isPageOn, no_card: withoutCard, paused } = getBulletinsMeta(classId);
  const options = fieldsOf(getStudentPageOptions(classId));
  const names = new Map<string, string>(readStudents(classId, 'lastName').map(({ id, name }) => [id, name]));
  const isPaused = (id: string) => Boolean(fieldsOf(options[id])['paused_at']);
  const pausedNames = Object.keys(options)
    .filter(isPaused)
    .flatMap(id => names.get(id) ?? []);
  const mayViewAsStudent = getReturnSettings(classId).student_page && names.size > 0;
  return { isPageOn, mayViewAsStudent, withoutCard, paused, pausedNames };
});

/** Today by this device's clock, as the times on a bulletin are: "2026-11-17". */
export const readDeviceDay = (): string => getTodayStr();

const answered = new Set<ClassId>(); // the classes the server was asked about, whatever came back
const told = new Map<ClassId, unknown>(); // what each class's screens last heard

export function readBulletinsState(classId: ClassId): BulletinsState {
  if (!answered.has(classId)) return 'coming';
  const state = bulletinsState(classId);
  if (state === 'missing') return 'missing';
  return state === 'ok' ? 'here' : 'failed'; // the data layer says nothing of a call that broke
}

/** Says something changed only when it did, the day included: the data layer's own event comes with every read. */
function tellNews(classId: ClassId): void {
  const now = [
    readBulletinsState(classId),
    getBulletins(classId),
    getBulletinsMeta(classId),
    getReturnedBulletins(classId),
    getStudentPageOptions(classId),
    readDeviceDay(),
  ];
  if (isSame(told.get(classId), now)) return;
  told.set(classId, now);
  noteChoice();
}

// A post, a change, or one of either that the outbox has just sent.
document.addEventListener('fv:bulletins-changed', event => {
  const cid = textOf(fieldsOf('detail' in event ? event.detail : null)['cid']);
  if (!cid) return;
  if (bulletinsState(cid)) answered.add(toClassId(cid)); // the event of the answer itself comes first
  tellNews(toClassId(cid));
});

/** Asks the server for them now, and answers once it has: false when it could not be read. The answer is kept for the class
 * it was asked for, whichever is open when it comes. */
export async function askForBulletins(classId: ClassId): Promise<boolean> {
  const isRead = await askServer(classId, { force: true });
  if (isRead || _bltOnServer(classId)) answered.add(classId); // a class only on this device was never asked about
  tellNews(classId);
  return isRead;
}

/** The same, for a page that waits for nothing. */
export function refreshBulletins(classId: ClassId): void {
  askForBulletins(classId).catch(reportError);
}

let leave = (): void => {};
let following = 0;

/** Keeps one class's fresh while they are on screen: asks at once, every 15 seconds or as often as the page says, and when
 * the teacher comes back to the tab. The next to follow takes its place. Answers with the ticket that ends it. */
export function followBulletins(classId: ClassId, everyMs: number = BULLETIN_REFRESH_MS): number {
  leave();
  const ask = () => {
    if (document.visibilityState !== 'hidden') refreshBulletins(classId);
  };
  ask();
  Promise.resolve(loadStudentPageOptions(classId))
    .then(() => tellNews(classId))
    .catch(reportError); // who is paused
  // One deleted with no internet goes from the list once its delete is in the outbox, which only the saves say.
  const stop = onChange(({ saving }) => saving && tellNews(classId));
  const timer = setInterval(ask, everyMs);
  document.addEventListener('visibilitychange', ask);
  leave = () => {
    stop();
    clearInterval(timer);
    document.removeEventListener('visibilitychange', ask);
  };
  return ++following;
}

/** Ends it, unless another has taken its place: a page that has gone never stops the one on screen. */
export function leaveBulletins(ticket: number): void {
  if (ticket === following) leave();
}
