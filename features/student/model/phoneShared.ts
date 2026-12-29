// What a phone shows of a student on more than one of its screens: how they stand, a piece's whole score, their drafts, and
// the work on a competency with no scores. The iPhone's pages and the phone app both draw these.
import type { Assessment } from '../../../data-api/assessments.ts';
import { readAssessments } from '../../../data-api/assessments.ts';
import { readLevelNames } from '../../../data-api/classColumns.ts';
import type { CellShown } from '../../../data-api/grades.ts';
import { readCellShown, readGrade } from '../../../data-api/grades.ts';
import type { AssessmentId, ClassId, CompetencyId, StudentId } from '../../../data-api/ids.ts';
import { readOverall } from '../../../data-api/overall.ts';
import type { PieceStatus, StudentPiece } from '../../../data-api/studentPieces.ts';
import { readPieces } from '../../../data-api/studentPieces.ts';
import type { Student } from '../../../data-api/students.ts';
import { readCellWaiting } from '../../../data-api/waiting.ts';
import { LABELS } from './labels.ts';
import { counted } from './words.ts';

/** "Proficient", or a letter class's "B 78%", with a bar for each level, 0 for none. */
export interface PhoneStanding {
  readonly word: string;
  readonly bars: number;
  readonly level: number;
}

export interface PhoneDraft {
  readonly id: AssessmentId;
  readonly title: string;
  /** "3+ · Avery can’t see it yet". */
  readonly line: string;
}

export function standingOf(classId: ClassId, studentId: StudentId): PhoneStanding | null {
  const names = readLevelNames(classId);
  const grade = readGrade(classId, studentId);
  // A Letter class has no levels, and its grade is the word.
  if (!names.length) return grade.text ? { word: grade.text, bars: 0, level: grade.level } : null;
  const { grades, sortsBy } = readOverall(classId, studentId);
  const bars = sortsBy ? (grades[0]?.level ?? 0) : 0;
  const word = names.find(({ level }) => level === bars)?.name ?? '';
  return bars && word ? { word, bars, level: grade.level || bars } : null;
}

/** A piece's score with nothing left out: "65/80 · 81%". */
export const scoreLine = (piece: StudentPiece, { kind, text }: CellShown): string =>
  kind === 'points' ? `${piece.points.replace(' / ', '/')} · ${piece.score}` : text;

/** What the student can't see yet. A status is not one of them. */
function givenOn(classId: ClassId, studentId: StudentId, id: AssessmentId): string {
  const cell = readCellShown(classId, studentId, id);
  if (cell.kind === 'complete' || cell.kind === 'incomplete') return LABELS[cell.kind];
  if (cell.kind === 'level') return cell.text;
  const piece = cell.kind === 'points' && readPieces(classId, studentId).find(each => each.id === id);
  return piece ? scoreLine(piece, cell) : '';
}

export function draftsOf(classId: ClassId, student: Student, pieces: readonly Assessment[]): readonly PhoneDraft[] {
  const hidden = `${student.shortName || student.name} can’t see it yet`;
  return pieces
    .filter(({ id }) => readCellWaiting(classId, student.id, id).draft)
    .map(({ id, title }) => ({
      id,
      title,
      line: [givenOn(classId, student.id, id), hidden].filter(Boolean).join(' · '),
    }));
}

/** With nothing scored: the work there is on it. "2 assessments marked Missing". */
export function unscored(classId: ClassId, id: CompetencyId, pieces: readonly StudentPiece[]): string {
  const on = new Set(readAssessments(classId).flatMap(piece => (piece.competencyIds.includes(id) ? [piece.id] : [])));
  const those = pieces.filter(piece => on.has(piece.id));
  const count = (words: string, isOne: (status: PieceStatus | null) => boolean) => {
    const many = those.filter(({ status }) => isOne(status)).length;
    return many ? [`${counted(many, 'assessment')} ${words}`] : [];
  };
  return [
    ...count('marked Missing', status => status === 'missing'),
    ...count('marked Excused', status => status === 'excused'),
    ...count('assigned but not yet scored', status => status !== 'missing' && status !== 'excused'),
  ].join('\n');
}
