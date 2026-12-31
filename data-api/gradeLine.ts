// One student's grade on each day some of their work counted, to today, for the line on their Overview.
import { gradeOn } from '../layer/grades/over-time.ts';
import { LETTERS, levelRead } from '../layer/grades/scale.ts';
import { classWord } from '../layer/grades/words.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { ClassId, StudentId, AssessmentId } from './ids.ts';
import { layer } from './parts.ts';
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
const isOn =
  (today: string) =>
  ({ counts, status, date, isScored }: StudentPiece): boolean =>
    counts && status !== 'excused' && date !== '' && date <= today && (status === 'missing' || isScored);

export const readGradeLine = kept((classId: ClassId, studentId: StudentId): GradeLine => {
  const grades = classGrades(classId);
  const today = layer().today(classId);
  if (!grades) return { days: [], today, isByLevel: true, marks: [] };
  const { of } = grades;
  const pieces = readPieces(classId, studentId).filter(isOn(today));
  const days = pieces.length ? [...new Set([...pieces.map(({ date }) => date), today])].sort() : [];
  const isByLevel = of.style === 'proficiency';
  return {
    days: gradeOn(grades, studentId, days).flatMap(({ day, value, level, text }) => {
      if (value === null) return [];
      const those = pieces.filter(({ date }) => date === day).map(({ id }) => id);
      return { day, value, text, word: classWord(of, level), level: level > 0 ? levelRead(level) : 0, pieces: those };
    }),
    today,
    isByLevel,
    marks: isByLevel
      ? [1, 2, 3, 4].map(level => ({ value: level, name: classWord(of, level) }))
      : LETTERS.map(({ min, letter }) => ({ value: min, name: letter })),
  };
});
