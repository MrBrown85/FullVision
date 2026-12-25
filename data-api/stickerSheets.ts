// Sticker sheets: a code of each student's own, which names their paper in a scanned pile. Reading them from a scan is
// Add Work's.
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { issueScanLabels, reissueScanLabel, SCAN_LABEL_REFUSED } from '../shared/data-scan-labels.ts';

export interface StickerCodes {
  readonly codes: ReadonlyMap<StudentId, string>;
  /** Why there are none, in words to show. '' when there are. */
  readonly refused: string;
}

const NONE: ReadonlyMap<StudentId, string> = new Map();

/** A code for every student, made for those with none. */
export async function askForStickers(classId: ClassId): Promise<StickerCodes> {
  const { data, refused } = fieldsOf(await issueScanLabels(classId));
  if (refused || !data) return { codes: NONE, refused: textOf(refused) || SCAN_LABEL_REFUSED.failed };
  const labels = listOf(fieldsOf(data)['labels']).map(fieldsOf);
  const codes = labels.map(label => [toStudentId(label['enrollment_id']), textOf(label['code'])] as const);
  return { codes: new Map(codes), refused: '' };
}

/** A student's new code. Their old stickers stop working. `code` is '' when it did not change. */
export async function newSticker(
  classId: ClassId,
  studentId: StudentId,
): Promise<{ readonly code: string; readonly refused: string }> {
  const { data, refused } = fieldsOf(await reissueScanLabel(classId, studentId));
  return { code: textOf(fieldsOf(fieldsOf(data)['label'])['code']), refused: textOf(refused) };
}
