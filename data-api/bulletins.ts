// A class's bulletins, who can read them, and asking the server for news of both. Only reads: nothing here reaches a student.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, BulletinId, ClassId } from './ids.ts';
import { toAssessmentId, toBulletinId } from './ids.ts';
import {
  _bltOnServer,
  BULLETIN_REFRESH_MS,
  bulletinLinkShown,
  bulletinReactionText,
  bulletinSeenText,
  bulletinsState,
  getAssessments,
  getBulletins,
  getBulletinsMeta,
  getStudentPageOptions,
  getTodayStr,
  loadStudentPageOptions,
  refreshBulletins as askServer,
} from './layer.ts';
import { isSame } from './same.ts';
import { readStudents } from './students.ts';

interface BulletinFile {
  readonly kind: 'pdf' | 'photo';
  /** '' when it was given none. */
  readonly name: string;
  readonly pages: number;
}

export interface Bulletin {
  readonly id: BulletinId;
  readonly kind: 'announcement' | 'reminder';
  readonly words: string;
  /** Where the link really goes, with any user name in it dropped. Null for none, and for one that isn't safe to open. */
  readonly link: { readonly href: string; readonly site: string; readonly name: string } | null;
  readonly files: readonly BulletinFile[];
  readonly isPinned: boolean;
  /** "2026-11-19", or '' for no last day. */
  readonly pinnedUntil: string;
  /** When it was posted, to the millisecond. */
  readonly posted: string;
  /** waiting: not sent yet. stalled: its file never finished, so no student has it. */
  readonly state: 'posted' | 'waiting' | 'stalled';
  /** Of the students who can open their page: "Seen by 18 of 26", "8 Not Seen" ('' for none), and the share who have.
   * Null, with no reactions or work, for one no student has. */
  readonly seen: { readonly words: string; readonly notSeen: string; readonly percent: number } | null;
  /** "❤️ 4 · 👍 2". '' for none, and with reactions off. */
  readonly reactions: string;
  readonly work: { readonly id: AssessmentId; readonly title: string } | null;
}

/** Who can read a class's bulletins. */
export interface Readers {
  /** Whether the class's Student Page is on. */
  readonly isPageOn: boolean;
  readonly hasStudents: boolean;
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

const toFile = (row: unknown): BulletinFile => {
  const file = fieldsOf(row);
  return {
    kind: file['kind'] === 'pdf' ? 'pdf' : 'photo',
    name: textOf(file['title']),
    pages: numberOf(file['page_count']) ?? 1,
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
    return {
      id: toBulletinId(row['id']),
      kind: row['kind'] === 'reminder' ? 'reminder' : 'announcement',
      words: textOf(row['body']),
      link: linkOf(row),
      files: listOf(row['files']).map(toFile),
      isPinned: row['pinned'] === true,
      pinnedUntil: textOf(row['pinned_until']),
      posted: textOf(row['posted_at']) || textOf(row['created_at']),
      state,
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
  return { isPageOn, hasStudents: names.size > 0, withoutCard, paused, pausedNames };
});

/** Today by this device's clock, as the times on a bulletin are: "2026-11-17". */
export const readDeviceDay = (): string => getTodayStr();

const answered = new Set<ClassId>(); // the classes the server was asked about, whatever came back
const told = new Map<ClassId, unknown>(); // what each class's screens last heard
const STATES = new Map<string, BulletinsState>([
  ['ok', 'here'],
  ['missing', 'missing'],
]);

export function readBulletinsState(classId: ClassId): BulletinsState {
  if (!answered.has(classId)) return 'coming';
  return STATES.get(bulletinsState(classId)) ?? 'failed'; // the data layer says nothing of a call that broke
}

/** Says something changed only when it did, the day included: the data layer's own event comes with every read. Step 8's
 * posts must come through here too, not by hearing that event (fv:bulletins-changed) in changes.ts. */
function tellNews(classId: ClassId): void {
  const now = [
    readBulletinsState(classId),
    getBulletins(classId),
    getBulletinsMeta(classId),
    getStudentPageOptions(classId),
    readDeviceDay(),
  ];
  if (isSame(told.get(classId), now)) return;
  told.set(classId, now);
  noteChoice();
}

/** Asks the server for them now. The answer is kept for the class it was asked for, whichever is open when it comes. */
export function refreshBulletins(classId: ClassId): void {
  askServer(classId, { force: true })
    .then(isRead => {
      if (isRead || _bltOnServer(classId)) answered.add(classId); // a class only on this device was never asked about
      tellNews(classId);
    })
    .catch(reportError);
}

/** Keeps them fresh while they are on screen: asks at once, every 15 seconds, and when the teacher comes back to the tab.
 * Stops when the function it answers with is called. */
export function followBulletins(classId: ClassId): () => void {
  const ask = () => {
    if (document.visibilityState !== 'hidden') refreshBulletins(classId);
  };
  ask();
  Promise.resolve(loadStudentPageOptions(classId))
    .then(() => tellNews(classId))
    .catch(reportError); // who is paused
  const timer = setInterval(ask, BULLETIN_REFRESH_MS);
  document.addEventListener('visibilitychange', ask);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', ask);
  };
}
