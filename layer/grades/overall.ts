// Grades as they are shown beside a name or for the whole class: a student's overall, a category's, and the class average.
import type { CompetencyId, FolderId, StudentId } from '../ids.ts';
import type { Category, Piece } from './graded-class.ts';
import type { Grades } from './grades.ts';
import { direction, mean, oneDecimal } from './numbers.ts';
import { fillOf, LETTERS, levelOfPercent, levelRead, percentOf } from './scale.ts';
import type { Level } from './scale.ts';
import { classWord, codeOf, figure, nameOf } from './words.ts';

interface Shown {
  readonly text: string;
  /** The whole level its colour is. 0: none. */
  readonly level: Level;
}

/** What a report prints for the letter and %, as the teacher chose. grade: the grade worked out. */
export type Basis = 'grade' | 'ie' | 'language_goals' | 'iep_goals';

interface Parts {
  /** The level out of 4. Null in a Letter class, and with nothing to show. */
  readonly level: Shown | null;
  /** The letter and %. Null in a Proficiency class, and with nothing to show. */
  readonly letter: Shown | null;
}

const isShown = (value: number | null): value is number => value !== null && value > 0;
const levelShown = (value: number | null): Shown | null =>
  isShown(value) ? { text: figure(value), level: levelRead(value) } : null;
/** "B 82%", for a % as the class shows one. */
export const letterShown = (grades: Grades, percent: number | null): Shown | null =>
  percent === null ? null : { text: `${grades.letter(percent)} ${percent}%`, level: levelOfPercent(percent) };

/** Those of the two that the class's style shows. */
const byStyle = ({ of: { style } }: Grades, { level, letter }: Parts): Parts => ({
  level: style === 'letter' ? null : level,
  letter: style === 'proficiency' ? null : letter,
});

function onBasis(letter: Shown | null, basis: Basis): Shown | null {
  if (basis === 'grade') return letter;
  return basis === 'ie' ? { text: 'IE', level: 1 } : { text: 'No Letter Grade', level: 0 };
}

export const overallParts = (grades: Grades, student: StudentId, basis: Basis = 'grade'): Parts =>
  byStyle(grades, {
    level: levelShown(grades.overall(student)),
    letter: onBasis(letterShown(grades, grades.course(student).percent), basis),
  });

/** "3.0 · B 82%". Its colour is the level's, or in a Letter class the letter's. */
const inOne = ({ level, letter }: Parts, words = level?.text): Shown => ({
  text: [words, letter?.text].filter(Boolean).join(' · '),
  level: (level ?? letter)?.level ?? 0,
});

export const overallShown = (grades: Grades, student: StudentId, basis: Basis = 'grade'): Shown =>
  inOne(overallParts(grades, student, basis));

/** As students and families read it: "Proficient · B 82%". */
export const overallForStudents = (grades: Grades, student: StudentId, basis: Basis = 'grade'): Shown =>
  inOne(overallParts(grades, student, basis), classWord(grades.of, grades.overall(student)));

/** Beside a name: the level as its code, "PRF", and IE until the student has one. */
export function rosterParts(grades: Grades, student: StudentId): Parts & { readonly name: string } {
  const { level, letter } = overallParts(grades, student);
  const code = level?.level ?? 0;
  return {
    level: grades.of.style === 'letter' ? null : { text: codeOf(code), level: code },
    letter,
    name: nameOf(code),
  };
}

/** What a list sorted by grade goes by. Null: none yet. */
export function overallValue(grades: Grades, student: StudentId): number | null {
  return grades.of.style === 'letter' ? grades.course(student).percent : grades.overall(student) || null;
}

/** A grade on some of the work: a category's, a unit's. Null: nothing in it counts. */
export interface GroupGrade {
  /** Out of 4. */
  readonly level: number | null;
  readonly percent: number | null;
}

export const gradeOn = (
  grades: Grades,
  student: StudentId,
  work: readonly Piece[],
  counting?: Category['counting'],
): GroupGrade => ({ level: grades.levelOf(student, work), percent: grades.percentOf(student, work, counting) });

const present = (values: readonly (number | null)[]): readonly number[] => values.flatMap(value => value ?? []);

/** Each student's grade on it, averaged. */
export function classGradeOn(
  grades: Grades,
  students: readonly StudentId[],
  work: readonly Piece[],
  counting?: Category['counting'],
): GroupGrade {
  const each = students.map(student => gradeOn(grades, student, work, counting));
  return {
    level: mean(present(each.map(({ level }) => level))),
    percent: mean(present(each.map(({ percent }) => percent))),
  };
}

const groupParts = (grades: Grades, { level, percent }: GroupGrade): Parts =>
  byStyle(grades, {
    level: level === null ? null : { text: figure(level), level: levelRead(level) },
    letter: letterShown(grades, percent === null ? null : grades.shown(percent)),
  });

/** Its colour is the letter's only in a Letter class: Missing work alone is a 0%, and says nothing of the level. */
export function groupShown(grades: Grades, group: GroupGrade): Shown {
  const parts = groupParts(grades, group);
  return { ...inOne(parts), level: (grades.of.style === 'letter' ? parts.letter : parts.level)?.level ?? 0 };
}
/** How full a bar of it is, in percent, to agree with its text. */
export const groupFill = ({ of: { style } }: Grades, { level, percent }: GroupGrade): number =>
  fillOf(level, style === 'proficiency' ? null : percent);

export const groupForStudents = (grades: Grades, group: GroupGrade): string =>
  inOne(groupParts(grades, group), classWord(grades.of, group.level ?? 0)).text;

/** The class's mean overall and mean course %, each null when nobody has one. */
const classMeans = (grades: Grades, students: readonly StudentId[]): GroupGrade => ({
  level: mean(students.map(student => grades.overall(student)).filter(level => level > 0)),
  percent: mean(present(students.map(student => grades.course(student).percent))),
});

export const classShown = (grades: Grades, students: readonly StudentId[]): Shown =>
  groupShown(grades, classMeans(grades, students));

/** The class average beside what it was in another of its reports. Null: one of the two has no grades. */
export function classChange(now: Grades, before: Grades, students: readonly StudentId[]) {
  const part = now.of.style === 'letter' ? 'percent' : 'level';
  const [to, from] = [classMeans(now, students)[part], classMeans(before, students)[part]];
  if (to === null || from === null) return null;
  const shown = part === 'percent' ? now.shown : oneDecimal;
  const change = oneDecimal(shown(to) - shown(from));
  const amount = part === 'percent' ? `${Math.abs(change)}%` : figure(Math.abs(change));
  const dir = direction(change);
  return { dir, text: dir === 0 ? 'No Change' : `${dir > 0 ? '▲' : '▼'} ${amount}` };
}

interface Band extends Shown {
  readonly students: readonly StudentId[];
}

/** How many are at each grade, the best first: by letter in a Letter class, else by level. */
export function classBands(grades: Grades, students: readonly StudentId[]): readonly Band[] {
  if (grades.of.style !== 'letter') {
    return ([4, 3, 2, 1] as const).map(level => ({
      text: nameOf(level),
      level,
      students: students.filter(student => levelRead(grades.overall(student)) === level),
    }));
  }
  return LETTERS.map(({ min, level }) => {
    const text = grades.letter(min);
    return { text, level, students: students.filter(student => grades.course(student).letter === text) };
  });
}

type CompetencyOrFolder = { readonly competency: CompetencyId } | { readonly folder: FolderId };

/** How the class is on a competency, or on a folder of them. */
export function classLevels(grades: Grades, students: readonly StudentId[], on: CompetencyOrFolder) {
  const levels = students.flatMap(student => {
    const value = 'folder' in on ? grades.folder(student, on.folder) : grades.competency(student, on.competency);
    return value > 0 ? [{ student, value }] : [];
  });
  const level = mean(levels.map(({ value }) => value));
  // The mean of their percents, never the mean level's: levels aren't evenly spaced in percent.
  const percent = mean(levels.map(({ value }) => percentOf(value, grades.of.scale)));
  return { levels, level, percent };
}
