// Class Settings' Student Page switches: the page itself, when a grade shows on it, and what students can do there.
import type { Extra, PageChange, PageSwitches } from '../data-api/pageSwitches.ts';
import { releasesDrafts } from '../data-api/pageSwitches.ts';
import type { Fields } from '../layer/fields.ts';
import { classEdits, saveEdits } from './asIf.ts';
import { kept } from './changes.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { sendNow } from './sending.ts';
import { isDraft } from './standing.ts';
import { everyone } from './students.ts';

// Preview as Student is today's until it moves: on the new layer it opens with nothing in it.
export { previewLearning, releasesDrafts } from '../data-api/pageSwitches.ts';
export type * from '../data-api/pageSwitches.ts';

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

/** Milliseconds a count waits for the server. */
const LONGEST = 15_000;

/** Whether this device has all the server has of the class now. */
function isUpToDate(classId: ClassId): Promise<boolean> {
  const asked = sendNow(classId).then(
    () => true,
    () => false,
  );
  const late = new Promise<false>(resolve => {
    setTimeout(resolve, LONGEST, false);
  });
  return Promise.race([asked, late]);
}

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
    was given once grades were held back. The server returns every draft when the class stops holding them, so that waits for
    the server too: made with no internet, it would give what was marked elsewhere before it was sent. */
export async function changePage(classId: ClassId, change: PageChange): Promise<boolean> {
  if (releasesDrafts(change) && !(await isUpToDate(classId))) return false;
  return set(classId, 'isOn' in change ? { studentPage: change.isOn } : { returns: change.returns });
}

const FIELD = { sendWork: 'sendWork', reflect: 'reflect', overall: 'showOverall' } as const satisfies Record<
  Extra,
  string
>;

export function setExtra(classId: ClassId, extra: Extra, isOn: boolean): void {
  set(classId, { [FIELD[extra]]: isOn });
}
