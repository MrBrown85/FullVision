// Sticker sheets: a code of each student's own, which names their paper in a scanned pile. This device makes them, so a
// sheet can be printed with no internet.
import { SCAN_LABEL_REFUSED } from '../shared/data-scan-labels.ts';
import { may } from './access.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';

export interface StickerCodes {
  readonly codes: ReadonlyMap<StudentId, string>;
  /** Why there are none, in words to show. '' when there are. */
  readonly refused: string;
}

/** A code for every student, made for those with none. */
export function askForStickers(classId: ClassId): Promise<StickerCodes> {
  if (!may(classId, 'edit')) return Promise.resolve({ codes: new Map(), refused: SCAN_LABEL_REFUSED.failed });
  const { stickers, students } = layer();
  const ids = students.list(classId).map(({ id }) => id);
  return Promise.resolve({ codes: stickers.forEach(classId, ids), refused: '' });
}

/** A student's new code. Their old stickers stop working. `code` is '' when it did not change. */
export function newSticker(
  classId: ClassId,
  studentId: StudentId,
): Promise<{ readonly code: string; readonly refused: string }> {
  if (!may(classId, 'edit')) return Promise.resolve({ code: '', refused: SCAN_LABEL_REFUSED.failed });
  return Promise.resolve({ code: layer().stickers.replace(classId, studentId), refused: '' });
}
