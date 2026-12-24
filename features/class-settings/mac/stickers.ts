// Print Sticker Sheets for the Mac: everyone's code, and what each student's stickers say.
import { readClassDetails } from '../../../data-api/classDetails.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { readPageStudents } from '../../../data-api/pageStudents.ts';
import { askForStickers, newSticker } from '../../../data-api/stickerSheets.ts';
import type { SettingsQuestion } from '../model/moves.ts';
import {
  askNewSticker,
  newStickerSaid,
  sheetsSaid,
  STICKER_MARK,
  stickerClass,
  stickerName,
} from '../model/stickers.ts';

interface StickerPage {
  readonly studentId: StudentId;
  readonly firstName: string;
  readonly fullName: string;
  /** "Rowan F." */
  readonly name: string;
  readonly className: string;
  /** What its QR holds. */
  readonly text: string;
}
interface StickerPages {
  readonly pages: readonly StickerPage[];
  /** Why there are none, in words to show. */
  readonly refused: string;
}

/** A sheet for every student, by last name. A code is made for those with none. */
export async function askForStickerPages(classId: ClassId): Promise<StickerPages> {
  const { codes, refused } = await askForStickers(classId);
  const of = readClassDetails(classId);
  const pages = readPageStudents(classId).flatMap(student => {
    const code = codes.get(student.id);
    if (code === undefined) return [];
    return {
      studentId: student.id,
      firstName: student.firstName,
      fullName: student.name,
      name: stickerName(student),
      className: stickerClass(of?.name ?? '', of?.block ?? ''),
      text: STICKER_MARK + code,
    };
  });
  return { pages, refused };
}

export function askStickerRenewed(classId: ClassId, studentId: StudentId): SettingsQuestion | null {
  const student = readPageStudents(classId).find(({ id }) => id === studentId);
  if (!student) return null;
  const { title, message, yes } = askNewSticker(student);
  return { title, words: [message], yes };
}

interface StickerRenewed {
  /** '' when it did not change. */
  readonly text: string;
  readonly says: string;
}
export async function renewSticker(classId: ClassId, studentId: StudentId): Promise<StickerRenewed> {
  const student = readPageStudents(classId).find(({ id }) => id === studentId);
  const { code, refused } = await newSticker(classId, studentId);
  return { text: code && STICKER_MARK + code, says: student ? newStickerSaid(student, code, refused) : refused };
}

/** "27 sheets · 80 stickers each" */
export const stickerSheetsSaid = (count: number): string => sheetsSaid(count);
