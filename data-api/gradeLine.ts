// One student's grade on each day some of their work counted, to today, for the line on their Overview. shared/calc.ts
// reads each as the grade stood on that day.
import { kept } from './changes.ts';
import { fieldsOf, numberOf, textOf } from './check.ts';
import { readToday } from './classObservations.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { courseGradeMode, gradeOverYear, levelWord, roundLevel } from '../shared/calc.ts';
import { BC_LETTER_BANDS } from '../shared/constants.ts';
import type { StudentPiece } from './studentPieces.ts';
import { readPieces } from './studentPieces.ts';

export interface GradeDay {
  /** "2026-10-16". */
  readonly day: string;
  /** The percent, or in a Proficiency class the level: to place it, never to show. */
  readonly value: number;
  /** "B 78%", or "3.1" with "Proficient". */
  readonly text: string;
  readonly word: string;
  readonly level: number;
  /** The work that counted from that day. None for today, unless some did. */
  readonly pieces: readonly AssessmentId[];
}

export interface GradeLine {
  readonly days: readonly GradeDay[];
  readonly today: string;
  /** The scale: the four levels, or the percent each letter starts at, highest first. */
  readonly isByLevel: boolean;
  readonly marks: readonly { readonly value: number; readonly name: string }[];
}

/** Work that is assessed or missing, by the day of the work and not the day it was graded. */
const isOn = (today: string) => (piece: StudentPiece) =>
  piece.counts &&
  piece.status !== 'excused' &&
  piece.date !== '' &&
  piece.date <= today &&
  (piece.status === 'missing' || piece.isScored);

export const readGradeLine = kept((classId: ClassId, studentId: StudentId): GradeLine => {
  const today = readToday(classId);
  const pieces = readPieces(classId, studentId).filter(isOn(today));
  const days = [...new Set(pieces.map(({ date }) => date))].sort();
  if (days.length && !days.includes(today)) days.push(today);
  const isByLevel = courseGradeMode(classId) === 'proficiency';
  return {
    days: gradeOverYear(classId, studentId, days).flatMap(value => {
      const at = fieldsOf(value);
      const [grade, level] = [numberOf(at['value']), numberOf(at['level']) ?? 0];
      if (grade === null) return [];
      const day = textOf(at['day']);
      return {
        day,
        value: grade,
        text: textOf(at['text']),
        word: textOf(at['word']),
        level: level > 0 ? roundLevel(level) : 0,
        pieces: pieces.filter(({ date }) => date === day).map(({ id }) => id),
      };
    }),
    today,
    isByLevel,
    marks: isByLevel
      ? [1, 2, 3, 4].map(level => ({ value: level, name: textOf(levelWord(classId, level)) }))
      : BC_LETTER_BANDS.map(({ min, label }) => ({ value: min, name: label })),
  };
});
