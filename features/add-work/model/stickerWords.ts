// What a piece's sticker says that the teacher should know.
import type { StudentId } from '../../../data-api/ids.ts';
import type { Piece } from './pieces.ts';
import { pieceNumbers } from './pieces.ts';
import type { PageStudent } from './where.ts';
import { callOf } from './where.ts';

const pieceWords = (ats: readonly number[]): string => `${ats.length === 1 ? 'piece' : 'pieces'} ${pieceNumbers(ats)}`;

function whyNobody({ why, also }: NonNullable<Piece['sticker']>, isTwo: boolean): string {
  switch (why) {
    case 'twice':
      return `The same sticker is on ${pieceWords(also)}. Type the name.`;
    case 'retired':
      return 'This sticker is from a sheet that was replaced.';
    case 'other class':
      return `This sticker isn’t one of ${isTwo ? 'these classes’' : 'this class’s'}.`;
    case 'left the class':
      return 'This sticker is for a student no longer in the class.';
    case null:
      return '';
  }
}

/** '' for nothing to say. */
export function stickerWords(piece: Piece, students: readonly PageStudent[]): string {
  const { wrong, clashesWith, clashedBy, sticker, studentId } = piece;
  const call = (id: StudentId): string => callOf(students, id) || 'a student';
  const isTwo = students.some(({ className }) => className);
  if (piece.isWaiting) return 'Reading this piece’s pages…';
  if (wrong) {
    const other = `a sticker that isn’t ${isTwo ? 'one of these classes’' : 'this class’s'}.`;
    const whose = wrong.studentId ? `${call(wrong.studentId)}’s sticker.` : other;
    return `Page ${wrong.place} of this piece has ${whose} Check where this piece ends.`;
  }
  if (clashesWith !== null && sticker?.studentId)
    return `The sticker says ${call(sticker.studentId)}, who is typed on piece ${clashesWith + 1}.`;
  if (clashedBy.length && studentId) return `The sticker on ${pieceWords(clashedBy)} says ${call(studentId)} too.`;
  if (!sticker) return '';
  if (sticker.why) return whyNobody(sticker, isTwo);
  const isOther = piece.isTyped && sticker.studentId !== null && sticker.studentId !== studentId;
  return isOther && sticker.studentId ? `The sticker says ${call(sticker.studentId)}.` : '';
}
