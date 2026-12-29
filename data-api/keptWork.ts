// Work a teacher added that the server refused once they had gone on, or had left Add Work. Its pages stay on this device,
// for the student they were for, until the teacher adds them again or takes them off (Colin, Dec 23 2026: "Keep them on this
// computer"). open.ts reads this file, so a refusal is heard on whichever page is open.
import { noteChoice } from './changes.ts';
import { fieldsOf } from './check.ts';
import type { StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { _workUploadAbandon, _workUploads, _workUploadsSave, _workWriteLanded } from '../shared/data-student-work.ts';
import { _updateSyncIndicator } from '../shared/data-sync-status.ts';
import { PhotoQueue } from '../shared/photo-queue.ts';
import type { WorkAnswer } from '../shared/work-refused-keep.ts';
import { keptWork } from '../shared/work-refused-keep.ts';
import type { WorkPlace } from './sameAssessment.ts';
import type { WorkPage } from './workPages.ts';

/** The data layer has its own way with these: a full class, or no answer, is tried again by itself, and work whose place has
 * gone goes in as new. */
const GOES_AGAIN: readonly (string | undefined)[] = ['class_full', 'nothing_sent', undefined];

const keep = (key: string, answer: WorkAnswer): boolean => {
  const all = _workUploads();
  const upload = all[key];
  // Whatever is in by the time a Replace Them could go again may be work nobody has seen, so it never does.
  if (!upload || (upload.mode !== 'replace' && GOES_AGAIN.includes(answer?.result))) return false;
  delete upload.restarting;
  delete upload.server;
  const { result = '', room } = answer ?? {};
  Object.assign(upload, { kept: true, held: result === 'ready' || !result ? 'store_failed' : result, room });
  _workUploadsSave(all);
  _workWriteLanded(upload.cid);
  _updateSyncIndicator();
  noteChoice();
  return true;
};
// The phone app shows no kept work yet, so there a refusal still lets its pages go and says so on the sync dot.
if (!fieldsOf(window)['__MOBILE']) keptWork.keep = keep;

export interface KeptWork {
  /** What `readUpload` asks about it by. */
  readonly upload: string;
  readonly studentId: StudentId;
}

/** This device's refused work for one assessment, the oldest first. */
export const readKeptWork = ({ classId, assessmentId }: WorkPlace): readonly KeptWork[] =>
  Object.values(_workUploads())
    .filter(({ cid, aid, held }) => cid === classId && aid === assessmentId && held)
    .sort((a, b) => a.at.localeCompare(b.at))
    .map(({ batch, sid }) => ({ upload: batch, studentId: toStudentId(sid) }));

const uploadOf = (upload: string) => Object.values(_workUploads()).find(({ batch }) => batch === upload);

/** Its pages, in order. None when any is no longer on this device: part of a piece of work is never added as the whole. */
export async function openKeptWork(upload: string): Promise<readonly WorkPage[]> {
  const own = uploadOf(upload);
  if (!own) return [];
  const pages = await Promise.all(
    own.ids.map(async (id, at) => {
      const { hash, width, height } = own.pages[at] ?? {};
      const found: unknown = await PhotoQueue.blobs(id);
      const { photo, thumb } = fieldsOf(found);
      return photo instanceof Blob && thumb instanceof Blob
        ? [{ blob: photo, thumb, hash: hash ?? '', width: width ?? 0, height: height ?? 0 }]
        : [];
    }),
  );
  return pages.some(page => !page.length) ? [] : pages.flat();
}

/** They are on the page, so they go only when the teacher says: another student may have them by then. */
export function holdKeptWork(uploads: readonly string[]): void {
  const all = _workUploads();
  const own = Object.values(all).filter(({ batch, held, kept }) => held && !kept && uploads.includes(batch));
  for (const upload of own) upload.kept = true;
  if (own.length) _workUploadsSave(all);
}

/** The teacher has added them again, or taken them off. Work that is still on its way is left alone. */
export async function letKeptWorkGo(uploads: readonly string[]): Promise<void> {
  for (const upload of uploads) {
    const own = uploadOf(upload);
    if (own?.held) await _workUploadAbandon(own.key);
  }
  _updateSyncIndicator();
}
