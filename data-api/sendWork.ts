// Sending the work a teacher adds for a student, and what became of it. Pages are kept on this device first and go up by
// themselves (shared/photo-queue.ts). Until the server has answered nobody is told that they are in, and Replace Them never
// waits to go later or goes twice: it would delete whatever was in by then (Colin, Dec 23 2026,
// docs/plans/add-work-parity.md, "Faults in Today's Add Work").
import { may } from './access.ts';
import { readWorkIn, readWorkInState } from './addWork.ts';
import { noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { assessmentIdNow, studentIdNow } from './ids.ts';
import './layer.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import {
  _workServerTake,
  _workUploadAbandon,
  _workUploads,
  _workUploadsSave,
  addStudentWorkPages,
  getStudentSubmission,
  markStudentWorkOnPaper,
  refreshStudentWork,
  replaceStudentWorkPages,
} from '../shared/data-student-work.ts';
import { keptWork } from '../shared/work-refused-keep.ts';
import type { Cell } from './marks.ts';
import { isOffline } from './saving.ts';
import type { WorkPage } from './workPages.ts';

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

type Upload = ReturnType<typeof _workUploads>[string];

const uploadsOf = ({ classId, studentId, assessmentId }: Cell): readonly Upload[] =>
  Object.values(_workUploads())
    .filter(({ cid, sid, aid }) => cid === classId && sid === studentId && aid === assessmentId)
    .sort((a, b) => b.at.localeCompare(a.at));

/** Gives up what of this student's hasn't been answered, so that nothing goes twice. */
async function letUnansweredGo(cell: Cell, isGone: (upload: Upload) => boolean): Promise<void> {
  for (const upload of uploadsOf(cell)) if (!upload.server && isGone(upload)) await _workUploadAbandon(upload.key);
}

/** What is in has to be what the teacher chose to replace. The device's own copy may be old, so the server is asked. */
async function whyNotReplace(cell: Cell, seen: string): Promise<WhyNotAdded | null> {
  const { classId, studentId, assessmentId } = cell;
  if (!inDemoMode()) {
    if (isOffline()) return 'not_saved';
    const read = await refreshStudentWork(classId, { force: true });
    if ('error' in read && read.error) return 'not_saved';
  }
  const now = readWorkIn(classId, studentId, assessmentId);
  if (!now) return 'nothing_sent';
  if (!now.seen) return 'uploading';
  if (now.seen === seen) return null;
  return now.isOnPaper ? 'on_paper' : 'already_sent';
}

/** The data layer starts an upload again when the server has let it go. As `new`, the server refuses it if anything is in;
 * as `replace`, it would delete that. */
function neverReplaceAgain(cell: Cell): void {
  const all = _workUploads();
  const own = uploadsOf(cell).filter(({ mode }) => mode === 'replace');
  for (const upload of own) all[upload.key] = { ...upload, mode: 'new', target: null };
  if (own.length) _workUploadsSave(all);
}

/** No name of a file goes with its pages. */
const unnamed = (pages: readonly WorkPage[]) =>
  pages.map((page, at) => ({ ...page, name: `page-${at + 1}.jpg`, page: at + 1, pages: pages.length }));

/** Sends pages for one student. `seen` is the work the teacher chose to replace, as `readWorkIn` had it. `kept`: the
 * refused uploads these pages were in, for the new data layer. Here they go only by `letKeptWorkGo`. */
export async function sendPages(
  to: Cell,
  pages: readonly WorkPage[],
  how: HowAdded,
  seen: string,
  _kept: readonly string[] = [],
): Promise<Sent> {
  // The server may have named either since the page was drawn.
  const cell = { ...to, studentId: studentIdNow(to.studentId), assessmentId: assessmentIdNow(to.assessmentId) };
  const { classId, studentId, assessmentId } = cell;
  if (!may(classId, 'edit')) return refused('not_saved');
  const why = how === 'replace' ? await whyNotReplace(cell, seen) : null;
  if (why) return refused(why);
  // One that goes again by itself would go up beside this one. One kept stays until this one is in, or is kept in turn. The
  // phone app keeps none and shows it as in, so there it stays, and is on its way as far as these pages go.
  if (keptWork.keep) await letUnansweredGo(cell, ({ held, kept }) => Boolean(held) && !kept);
  const answer = fieldsOf(
    how === 'replace'
      ? await replaceStudentWorkPages(classId, studentId, assessmentId, unnamed(pages))
      : await addStudentWorkPages(classId, studentId, assessmentId, unnamed(pages), { mode: how }),
  );
  // The answer can come before the data layer has put away the work it tells of, and the teacher is asked about that work.
  if (answer['submission'] && !readWorkIn(classId, studentId, assessmentId))
    _workServerTake(classId, fieldsOf(answer['submission']));
  noteChoice();
  if (answer['result'] !== 'sent')
    return refused(oneOf(answer['result'], REASONS) ?? 'not_saved', numberOf(answer['room']) ?? 0);
  if (how === 'replace') {
    if (answer['queued']) {
      await letUnansweredGo(cell, ({ mode }) => mode === 'replace');
      return refused('not_saved');
    }
    neverReplaceAgain(cell);
  }
  const upload = answer['queued'] ? uploadsOf(cell).find(({ server }) => !server) : null;
  return upload ? going(upload.batch) : IN;
}

/** Why, by what is in now: that may have changed since the server refused it. */
function whyHeld({ classId, studentId, assessmentId }: Cell, { held }: Upload): WhyNotAdded {
  const why = oneOf(held, REASONS) ?? 'not_saved';
  if ((why !== 'already_sent' && why !== 'on_paper') || readWorkInState(classId) !== 'here') return why;
  const work = readWorkIn(classId, studentId, assessmentId);
  if (!work) return 'not_saved';
  return work.isOnPaper ? 'on_paper' : 'already_sent';
}

/** What became of an upload the server hadn't answered. `hashes` are its pages': how it is known once it has been handed
 * in, when nothing else is left of it on this device. */
export function readUpload(cell: Cell, upload: string, hashes: readonly string[]): Sent {
  const { classId, studentId, assessmentId } = cell;
  const own = Object.values(_workUploads()).find(({ batch }) => batch === upload);
  if (own?.server) return IN;
  if (own?.held) return refused(whyHeld(cell, own), own.room ?? 0, upload);
  if (own || readWorkInState(classId) !== 'here') return going(upload);
  const files = listOf(fieldsOf(getStudentSubmission(classId, studentId, assessmentId))['files']);
  if (files.some(file => hashes.includes(textOf(fieldsOf(file)['sha256'])))) return IN;
  const work = readWorkIn(classId, studentId, assessmentId);
  if (!work) return refused('not_saved');
  return refused(work.isOnPaper ? 'on_paper' : 'already_sent');
}

/** Handed In on Paper, for those with nothing in. It never sets Late, Missing or a score. */
export async function setOnPaper(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentIds: readonly StudentId[],
): Promise<boolean> {
  if (!may(classId, 'edit')) return false;
  const { result } = fieldsOf(await markStudentWorkOnPaper(classId, assessmentId, [...studentIds]));
  noteChoice();
  return result === 'sent';
}
