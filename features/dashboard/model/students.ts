// The Dashboard's Students: the bar over them, and a card or a row for each.
import { kept } from '../../../data-api/changes.ts';
import type { CardFigures, Noticed, Trend } from '../../../data-api/cardFigures.ts';
import { readCardFigures, readNoticed } from '../../../data-api/cardFigures.ts';
import type { ClassColumn, ColumnLevel } from '../../../data-api/classColumns.ts';
import { readColumnLevels, readColumnsOf, readLevelNames } from '../../../data-api/classColumns.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import type { Shown } from '../../../data-api/grades.ts';
import { readGrade } from '../../../data-api/grades.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { readOverall } from '../../../data-api/overall.ts';
import type { ObservationType } from '../../../data-api/observations.ts';
import type { Designation, Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { codesOf } from './codes.ts';
import { LABELS } from './labels.ts';
import type { Sort, SortChoice } from './order.ts';
import { inOrder, isFound, sortChoices } from './order.ts';

/** One competency or folder on a card. */
export interface ColumnChip {
  readonly key: string;
  readonly code: string;
  readonly level: number;
  /** Its name, then what is known of it. */
  readonly lines: readonly string[];
}

interface Observed {
  readonly words: string;
  /** "· 5 in all", '' with none. */
  readonly count: string;
  readonly types: readonly (ObservationType | null)[];
  /** "Newest: strength, no type". */
  readonly spokenTypes: string;
  /** Three weeks or more. */
  readonly isOld: boolean;
}

export interface PupilCard {
  readonly id: StudentId;
  readonly name: string;
  /** "Noor K." */
  readonly shortName: string;
  readonly initials: string;
  readonly colour: string;
  readonly designations: readonly Designation[];
  readonly flagged: boolean;
  /** "3.1", '—' for none. */
  readonly grade: string;
  readonly level: number;
  /** ○ ◐ ● or ◆, '' in a Letter class. */
  readonly shape: string;
  readonly word: string;
  readonly spokenGrade: string;
  readonly trend: Trend;
  readonly trendWords: string;
  readonly chips: readonly ColumnChip[];
  readonly observed: Observed;
  readonly missing: number;
  /** "2 labelled Missing" */
  readonly missingWords: string;
  readonly notAssessed: number;
  /** "3 competencies have no scored work yet" */
  readonly notAssessedWords: string;
}

/** The bar over the students. */
export interface StudentsBar {
  readonly count: number;
  readonly flagged: number;
  readonly sorts: readonly SortChoice[];
}

export interface StudentCards {
  /** Too many to have words on them: thin bars. */
  readonly areBars: boolean;
  /** Those a search and Show let through, in order. */
  readonly cards: readonly PupilCard[];
}

const MOST_CHIPS = 8;
/** Days without a note before it is said in amber. */
export const LONG_AGO = 21;
const SHAPES = ['', '○', '◐', '●', '◆'];

/** A Letter class has no levels to draw. */
export const shapeOf = (classId: ClassId, level: number): string =>
  readLevelNames(classId).length ? (SHAPES[level] ?? '') : '';

const TRENDS: Readonly<Record<Trend, string>> = {
  rising: 'Rising: later work scores higher than earlier work',
  falling: 'Falling: later work scores lower than earlier work',
  steady: 'Steady',
};

/** "Noor K.": the name they go by, with an initial unless it has two words already. */
export function shortNameOf({ shortName, lastName }: Pick<Student, 'shortName' | 'lastName'>): string {
  const isWhole = !lastName.trim() || shortName === lastName || shortName.includes(' ');
  return isWhole ? shortName : `${shortName} ${lastName.trim().charAt(0)}.`;
}

function chipOf(column: ClassColumn, code: string, { text, word, level, withWork }: ColumnLevel): ColumnChip {
  const { competencyIds, title, name, folderId, note } = column;
  const known = text ? [text, word].filter(Boolean).join(' ') : LABELS.notAssessedYet;
  const inside = `${withWork} of ${competencyIds.length} competencies with evidence`;
  const own = title && name !== title ? `${title} — ${name}` : title || name;
  const lines = folderId ? [title, known, inside, note].filter(Boolean) : [own, known];
  return { key: column.key, code, level, lines };
}

function whenWords(days: number | null): string {
  if (days === null) return 'No observations yet';
  if (days < 2) return days ? 'Last observed yesterday' : 'Last observed today';
  return `Last observed ${days} days ago`;
}

const observedOf = ({ types, days, count }: Noticed): Observed => ({
  words: whenWords(days),
  count: days === null ? '' : `· ${count} in all`,
  types: days === null ? [] : types,
  spokenTypes: `Newest: ${types.map(type => type ?? 'no type').join(', ')}`,
  isOld: days !== null && days >= LONG_AGO,
});

interface Facts {
  readonly grade: Shown;
  readonly figures: CardFigures;
  readonly noticed: Noticed;
  readonly chips: readonly ColumnChip[];
}

function cardOf(student: Student, shape: string, { grade, figures, noticed, chips }: Facts): PupilCard {
  const { id, name, initials, colour, designations, flagged } = student;
  const { word, trend, missing, notAssessed } = figures;
  return {
    id,
    name,
    shortName: shortNameOf(student),
    initials,
    colour,
    designations,
    flagged,
    grade: grade.text || '—',
    level: grade.level,
    shape,
    word,
    spokenGrade: ['Overall', grade.text || 'not yet graded', word].filter(Boolean).join(' '),
    trend,
    trendWords: TRENDS[trend],
    chips,
    observed: observedOf(noticed),
    missing,
    missingWords: `${missing} labelled Missing`,
    notAssessed,
    notAssessedWords: `${notAssessed} ${notAssessed === 1 ? 'competency has' : 'competencies have'} no scored work yet`,
  };
}

/** Who a search and Show let through, in order. */
export function studentsShown(classId: ClassId, search: string, isFlagged: boolean, sort: Sort): readonly Student[] {
  const today = readToday(classId);
  const ordered = inOrder(
    readStudents(classId, 'lastName'),
    readStudents(classId, 'firstName'),
    sort,
    readColumnsOf(classId),
    {
      overall: ({ id }) => readOverall(classId, id).sortsBy,
      levels: ({ id }) => readColumnLevels(classId, id),
      days: ({ id }) => readNoticed(classId, id, today).days,
    },
  );
  return ordered.filter(student => (!isFlagged || student.flagged) && isFound(student, search));
}

export const readStudentsBar = kept((classId: ClassId, sort: Sort): StudentsBar => {
  const students = readStudents(classId, 'lastName');
  return {
    count: students.length,
    flagged: students.filter(({ flagged }) => flagged).length,
    sorts: sortChoices(sort, readColumnsOf(classId)),
  };
});

/** `show`: 'all' or 'flagged'. */
export const readStudentCards = kept((classId: ClassId, search: string, show: string, sort: Sort): StudentCards => {
  const columns = readColumnsOf(classId);
  const codes = codesOf(columns);
  const today = readToday(classId);
  const cards = studentsShown(classId, search, show === 'flagged', sort).map(student => {
    const grade = readGrade(classId, student.id);
    const levels = readColumnLevels(classId, student.id);
    return cardOf(student, shapeOf(classId, grade.level), {
      grade,
      figures: readCardFigures(classId, student.id),
      noticed: readNoticed(classId, student.id, today),
      chips: columns.flatMap((column, i) => {
        const level = levels[i];
        return level ? [chipOf(column, codes[i] ?? '', level)] : [];
      }),
    });
  });
  return { areBars: columns.length > MOST_CHIPS, cards };
});
