// All Your Work, on the Overview: every piece of the year so far, the newest first and already open to read.
import { kept } from '../../../data-api/changes.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { PieceStatus, StudentPiece } from '../../../data-api/studentPieces.ts';
import { readOutlook, readPieces } from '../../../data-api/studentPieces.ts';
import { LABELS } from './labels.ts';
import type { PieceFilter, PieceScore } from './pieces.ts';
import { newestFirst, passes, scoreOf } from './pieces.ts';
import { shortDay } from './words.ts';

export interface OpenPiece {
  readonly id: AssessmentId;
  readonly title: string;
  readonly status: PieceStatus | null;
  /** "Oct 4 · Quizzes", or "Was due Oct 4 · Quizzes". */
  readonly about: string;
  readonly score: PieceScore;
  /** "+4% when it’s in". '' when that can't be told. */
  readonly gain: string;
  readonly task: string;
}

const openPiece = (piece: StudentPiece, hasPercent: boolean): OpenPiece => {
  const isMissing = piece.status === 'missing';
  const day = isMissing ? `Was due ${shortDay(piece.wasDue)}` : shortDay(piece.date);
  return {
    id: piece.id,
    title: piece.title,
    status: piece.status,
    about: [day, piece.category].filter(Boolean).join(' · '),
    score: scoreOf(piece, hasPercent),
    gain: piece.gain > 0 ? `+${piece.gain}% ${LABELS.whenIn}` : '',
    task: isMissing ? piece.description : '',
  };
};

/** `competency`: only the work it was scored on. '' for all. */
export const readYourWork = kept(
  (classId: ClassId, studentId: StudentId, filter: PieceFilter, competency: string): readonly OpenPiece[] => {
    const hasPercent = readOutlook(classId, studentId).now !== null;
    return newestFirst(readPieces(classId, studentId))
      .filter(passes(filter))
      .filter(({ competencyIds }) => !competency || competencyIds.some(id => id === competency))
      .map(piece => openPiece(piece, hasPercent));
  },
);
