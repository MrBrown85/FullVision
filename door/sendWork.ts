// Sending the work a teacher adds for a student, and what became of it. Pages are kept on this device first and go up by
// themselves. Until the server has answered nobody is told that they are in. Replace Them names the work the teacher saw,
// so whenever it lands it can take the place of nothing else (Colin, Dec 23 2026, docs/plans/add-work-parity.md, "Faults in
// Today's Add Work").
import type { Cell } from './marks.ts';
import type { WorkPage } from '../data-api/workPages.ts';
import { may } from './access.ts';
import { MOST_PAGES, readWorkIn } from './addWork.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { isOffline, isSignedOut } from './saving.ts';
import { filesSent, isInStep } from './sending.ts';

/** new: nothing is in. add: more pages on what is in. replace: what is in is deleted. */
export type HowAdded = 'new' | 'add' | 'replace';

const REASONS = [
  'already_sent',
  'on_paper',
  'too_many_pages',
  'uploading',
  'nothing_sent',
  'not_found',
  'class_full',
  'storage_full',
  'not_saved',
] as const;

/** Why pages were not added. not_saved: no plain reason. */
export type WhyNotAdded = (typeof REASONS)[number];

/** in: the server has taken them. going: it hasn't answered yet; `upload` asks again (`readUpload`). */
export interface Sent {
  readonly state: 'in' | 'going' | 'refused';
  readonly why: WhyNotAdded | null;
  /** For too_many_pages: how many more would fit. */
  readonly room: number;
  /** '' unless it is going, or is kept here to go again by itself. */
  readonly upload: string;
}

const IN: Sent = { state: 'in', why: null, room: 0, upload: '' };

const going = (upload: string): Sent => ({ state: 'going', why: null, room: 0, upload });

const refused = (why: WhyNotAdded, room = 0, upload = ''): Sent => ({ state: 'refused', why, room, upload });

const workIn = ({ classId, studentId, assessmentId }: Cell) => readWorkIn(classId, studentId, assessmentId);

/** Sends what waits in the class, and hears what is new. False when the server can't be asked, or gave no answer. */
async function ask(classId: ClassId): Promise<boolean> {
  if (isOffline() || isSignedOut()) return false;
  return isInStep(classId);
}

/** What is in has to be what the teacher chose to replace. The device's own copy may be old, so the server is asked. */
async function whyNotReplace(cell: Cell, seen: string): Promise<WhyNotAdded | null> {
  if (!(await ask(cell.classId))) return 'not_saved';
  const now = workIn(cell);
  if (!now) return 'nothing_sent';
  if (!now.seen) return 'uploading';
  if (now.seen === seen) return null;
  return now.isOnPaper ? 'on_paper' : 'already_sent';
}

/** Why, by what is in now: that may have changed since it was refused. */
function whyNow(cell: Cell, why: string): WhyNotAdded {
  const isHere = layer()
    .students.list(cell.classId)
    .some(({ id }) => id === cell.studentId);
  if (!isHere) return 'not_found';
  if (why === 'too many pages') return 'too_many_pages';
  if (why === 'nothing in') return 'nothing_sent';
  if (why === 'class full') return 'class_full';
  const work = why === 'already in' || why === 'on paper' ? workIn(cell) : null;
  if (!work) return 'not_saved';
  return work.isOnPaper ? 'on_paper' : 'already_sent';
}

const fileOf = ({ blob, thumb, hash, width, height }: WorkPage) => ({
  data: blob,
  small: thumb,
  type: blob.type || 'image/jpeg',
  sha256: hash,
  width,
  height,
});

/** Sends pages for one student. `seen` is the work the teacher chose to replace, as `readWorkIn` had it. `kept`: the
 * refused uploads these pages were in (keptWork.ts), which they take the place of. */
export async function sendPages(
  cell: Cell,
  pages: readonly WorkPage[],
  how: HowAdded,
  seen: string,
  kept: readonly string[] = [],
): Promise<Sent> {
  const { classId, studentId, assessmentId } = cell;
  if (!may(classId, 'edit')) return refused('not_saved');
  const why = how === 'replace' ? await whyNotReplace(cell, seen) : null;
  if (why) return refused(why);
  const { handins } = layer();
  const at = { student: studentId, work: assessmentId };
  const now = how === 'replace' ? handins.latest(classId, at) : null;
  const way = now ? { replace: now.id } : how === 'add' ? 'add' : 'new';
  // It rejects when this device has no room.
  const added = await handins.add(classId, at, pages.map(fileOf), way, kept).catch(() => null);
  if (!added) return refused('storage_full');
  if (added.why) return refused(whyNow(cell, added.why), added.room);
  if (await ask(classId)) await filesSent();
  const sent = readUpload(cell, added.change, []);
  if (sent.state !== 'refused') return sent;
  // These are all there is of what was kept before, so they are kept in turn.
  if (kept.length) return sent;
  // The page still has them, and says why. Only what is refused later is kept (keptWork.ts).
  await handins.letGo(classId, [added.change]);
  return { ...sent, upload: '' };
}

/** What became of an upload the server hadn't answered. */
export function readUpload(cell: Cell, upload: string, _hashes: readonly string[]): Sent {
  const { handins } = layer();
  const held = handins.refused(cell.classId).find(({ change }) => change === upload);
  if (held) return refused(whyNow(cell, held.why), MOST_PAGES - (workIn(cell)?.photos ?? 0), upload);
  return handins.isIn(cell.classId, upload) ? IN : going(upload);
}

/** Handed In on Paper, for those with nothing in. It never sets Late, Missing or a score. */
export async function setOnPaper(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentIds: readonly StudentId[],
): Promise<boolean> {
  if (!may(classId, 'edit')) return false;
  // What came in meanwhile is heard of first, so nobody is set to paper over it.
  await ask(classId);
  layer().handins.onPaper(classId, assessmentId, studentIds);
  await ask(classId);
  return true;
}
