// Class Settings' Student Page switches: the page itself, when a grade shows on it, and what students can do there.
import { releasesDrafts } from '../data-api/returnWays.ts';
import { isSame } from '../data-api/same.ts';
import type { Fields } from '../layer/fields.ts';
import { may } from './access.ts';
import { classEdits, saveEdits } from './asIf.ts';
import { kept } from './changes.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { isInStep } from './sending.ts';
import { isDraft } from './standing.ts';
import { everyone } from './students.ts';
import type { GradingStyle } from './classes.ts';

export { releasesDrafts } from '../data-api/returnWays.ts';

/** When a grade shows on a student's page: when the teacher returns it, or as soon as it is saved. */
export type ReturnWay = 'on_return' | 'on_save';

/** What a student may do or see on their page. */
interface Extras {
  readonly sendWork: boolean;
  /** Reflect on Feedback. */
  readonly reflect: boolean;
  /** Show Overall Grade, for the class. */
  readonly overall: boolean;
}

/** One of them. */
export type Extra = 'sendWork' | 'reflect' | 'overall';

export interface PageSwitches {
  readonly isOn: boolean;
  /** Null when the teacher has never chosen: a grade then shows as soon as it is saved. */
  readonly returns: ReturnWay | null;
  /** Null until the server keeps these for the class. */
  readonly extras: Extras | null;
  /** Photos of student work are kept, whatever Send Work is now. */
  readonly hasPhotos: boolean;
  readonly style: GradingStyle;
}

export type PageChange = { readonly isOn: boolean } | { readonly returns: ReturnWay };

/** Pictures and files that were handed in, of one student or of anyone. */
export function hasFilesSent(classId: ClassId, student: StudentId | null): boolean {
  const { things } = layer();
  const whose = new Set(
    things.list(classId, 'handin').flatMap(each => (!student || each.student === student ? [each.id] : [])),
  );
  return things.list(classId, 'file').some(({ handin }) => handin !== null && whose.has(handin));
}

const OFF: PageSwitches = { isOn: false, returns: null, extras: null, hasPhotos: false, style: 'proficiency' };

export const readPageSwitches = kept((classId: ClassId): PageSwitches => {
  const its = layer().things.read(classId, 'class', classId);
  if (!its) return OFF;
  const { studentPage: isOn, returns, sendWork, reflect, showOverall: overall, gradingStyle: style } = its;
  return {
    isOn,
    returns,
    extras: isOn ? { sendWork, reflect, overall } : null,
    hasPhotos: isOn && hasFilesSent(classId, null),
    style,
  };
});

/** Milliseconds the server is given to answer. */
const LONGEST = 15_000;

/** What the server said. False when no answer came. */
function inTime(asked: Promise<boolean>): Promise<boolean> {
  const late = new Promise<false>(resolve => {
    setTimeout(resolve, LONGEST, false);
  });
  return Promise.race([asked.catch(() => false), late]);
}

/** Whether this device has all the server has of the class now. */
const isUpToDate = (classId: ClassId): Promise<boolean> => inTime(isInStep(classId));

/** How many grades wait as drafts, those marked on another device too. Null when the server can't be asked: this device's own
    count could leave some out, and they would be given with the rest. */
export async function countDrafts(classId: ClassId): Promise<number | null> {
  if (!(await isUpToDate(classId))) return null;
  const works = layer().work.list(classId);
  return everyone(classId).flatMap(({ id: studentId }) =>
    works.filter(({ id: assessmentId }) => isDraft({ classId, studentId, assessmentId })),
  ).length;
}

const set = (classId: ClassId, puts: Partial<Fields<'class'>>): boolean =>
  saveEdits(classId, classEdits(classId, puts));

/** False when it couldn't be changed. It goes up before any mark made after it, so one is never shown to a student that
    was given once grades were held back. */
export async function changePage(classId: ClassId, change: PageChange): Promise<boolean> {
  const puts = 'isOn' in change ? { studentPage: change.isOn } : { returns: change.returns };
  return releasesDrafts(change) ? release(classId, puts) : set(classId, puts);
}

/** The server returns every draft when the class stops holding them. So this never waits on the device: sent later, it would
    give what was marked elsewhere meanwhile, which nobody was asked about. */
async function release(classId: ClassId, puts: Partial<Fields<'class'>>): Promise<boolean> {
  if (!may(classId, 'manage') || !(await isUpToDate(classId))) return false;
  const isMade = await inTime(layer().askNow(classId, classEdits(classId, puts)));
  // The switch shows what the server has, which may have it though its answer was lost.
  const isRead = await isUpToDate(classId);
  const now = layer().things.read(classId, 'class', classId);
  return isMade || (isRead && isSame({ ...now, ...puts }, now));
}

const FIELD = { sendWork: 'sendWork', reflect: 'reflect', overall: 'showOverall' } as const satisfies Record<
  Extra,
  string
>;

export function setExtra(classId: ClassId, extra: Extra, isOn: boolean): void {
  set(classId, { [FIELD[extra]]: isOn });
}
