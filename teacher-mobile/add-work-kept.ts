// @ts-check
/* add-work-kept.ts — photos the server turned down after Add Work had gone on (the student handed in first, say). They stay
   on this phone, on the row for them on their student's card, and Add Work opens with them, until they are in
   (data-api/keptWork.ts; on the computer, features/add-work/web/useKept.ts). */
import { MOST_PAGES } from '../data-api/addWork.ts';
import { readAssessments } from '../data-api/assessments.ts';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { letKeptWorkGo, openKeptWork, readKeptWork } from '../data-api/keptWork.ts';
import type { Cell } from '../data-api/marks.ts';
import { readUpload } from '../data-api/sendWork.ts';
import type { WorkPage } from '../data-api/workPages.ts';
import { footWords, isFull, rowWords } from '../features/add-work/model/notAdded.ts';
import { saveRefused } from './add-work-view.ts';

const uploadsOf = (cell: Cell): readonly string[] =>
  readKeptWork(cell).flatMap(({ upload, studentId }) => (studentId === cell.studentId ? upload : []));

export const hasKept = (cell: Cell): boolean => uploadsOf(cell).length > 0;

/** The student's work this phone still has, by assessment. */
export const keptCells = (classId: ClassId, studentId: StudentId): readonly Cell[] =>
  readAssessments(classId)
    .map(({ id }) => ({ classId, studentId, assessmentId: id }))
    .filter(hasKept);

/** Why it isn't in, as the computer's Add Work says it. '' with nothing kept. `first`: the student's first name. */
export function keptWords(cell: Cell, first: string): string {
  const [upload] = uploadsOf(cell);
  if (!upload) return '';
  const { why, room } = readUpload(cell, upload, []);
  const refused = { why: why ?? 'not_saved', room };
  // The computer's words for too many are of files to take off, which the phone hasn't.
  if (refused.why === 'too_many_pages') return `Not added. ${saveRefused(refused.why, room, first)}`;
  return isFull(refused) ? footWords(0, 0, [refused]) : rowWords(refused, first);
}

export interface Kept {
  readonly uploads: readonly string[];
  readonly pages: readonly WorkPage[];
}

/** Its pages, the oldest first. What doesn't fit whole stays for another time. */
export async function openKept(cell: Cell): Promise<Kept> {
  const uploads: string[] = [];
  const pages: WorkPage[] = [];
  for (const upload of uploadsOf(cell)) {
    const own = await openKeptWork(upload);
    if (!own.length || pages.length + own.length > MOST_PAGES) continue;
    uploads.push(upload);
    pages.push(...own);
  }
  return { uploads, pages };
}

/** They have been added again. */
export const keptAreIn = (uploads: readonly string[]): Promise<void> =>
  uploads.length ? letKeptWorkGo(uploads).catch(reportError) : Promise.resolve();
