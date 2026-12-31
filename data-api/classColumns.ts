// A class's competencies as the Dashboard's cards and grid have them: a folder is one column, and so is a competency in no
// folder. Every level is layer/grades'.
import type { Fields } from '../layer/fields.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { classLevels } from '../layer/grades/overall.ts';
import { levelText, nameOf, NONE, wordLevel } from '../layer/grades/words.ts';
import { kept, keptForStudent } from './changes.ts';
import { classGrades } from './classGrades.ts';
import { folderNote, levelIn } from './competencyLevels.ts';
import { headingOf, shortHeadingOf } from './competencyNames.ts';
import type { ClassId, CompetencyId, StudentId, FolderId } from './ids.ts';
import { idsIn } from './overall.ts';
import { layer } from './parts.ts';
import { levelsInOrder } from './results.ts';
import type { Shown } from './grades.ts';

export interface ClassColumn {
  readonly key: string;
  /** Null for a competency in no folder. */
  readonly folderId: FolderId | null;
  readonly competencyIds: readonly CompetencyId[];
  /** Its competencies' own codes, '' for one with none: "CE1". */
  readonly codes: readonly string[];
  readonly name: string;
  /** In full. */
  readonly title: string;
  /** How a folder counts, when it isn't counted as one. '' otherwise. */
  readonly note: string;
}

/** One student in one column. */
export interface ColumnLevel extends Shown {
  /** "Proficient", '' in a Letter class and with no level. */
  readonly word: string;
  /** What the column sorts by. 0 for no level. */
  readonly value: number;
  /** How many of its competencies have work. */
  readonly withWork: number;
}

export interface Band {
  readonly level: number;
  /** "Proficient". */
  readonly name: string;
  readonly students: readonly StudentId[];
}

/** The whole class in one column. */
export interface ColumnSpread {
  readonly average: string;
  /** Emerging to Extending. */
  readonly bands: readonly Band[];
}

/** One competency as a column of its own. */
const columnFor = (own: Fields<'competency'> & { readonly id: CompetencyId }): ClassColumn => ({
  key: `s:${own.id}`,
  folderId: null,
  competencyIds: [own.id],
  codes: [own.code ?? ''],
  name: shortHeadingOf(own),
  title: headingOf(own),
  note: '',
});

/** The folders, then the competencies in none. Every competency, in the class's order, when there are no folders. */
export const readColumnsOf = kept((classId: ClassId): readonly ClassColumn[] => {
  const { things } = layer();
  const of = classGrades(classId)?.of;
  const all = things.list(classId, 'competency');
  const folders = things.list(classId, 'folder').flatMap(({ id, name, isOne }): readonly ClassColumn[] => {
    const inside = all.filter(({ folder }) => folder === id).map(columnFor);
    if (!inside.length || !of) return [];
    return [
      {
        key: `g:${id}`,
        folderId: id,
        competencyIds: inside.flatMap(({ competencyIds }) => competencyIds),
        codes: inside.flatMap(({ codes }) => codes),
        name,
        title: name,
        note: folderNote(of, isOne),
      },
    ];
  });
  const inFolder = new Set(folders.flatMap(({ competencyIds }) => competencyIds));
  return [...folders, ...all.filter(({ id }) => !inFolder.has(id)).map(columnFor)];
});

type Of = { readonly folder: FolderId } | { readonly competency: CompetencyId } | null;
/** What a column's level is of. */
const onOf = ({ folderId, competencyIds: [competency] }: ClassColumn): Of =>
  folderId ? { folder: folderId } : competency ? { competency } : null;

function valueIn(grades: Grades, student: StudentId, column: ClassColumn): number {
  const on = onOf(column);
  if (!on) return 0;
  return 'folder' in on ? grades.folder(student, on.folder) : grades.competency(student, on.competency);
}

/** In the order of `readColumnsOf`. */
export const readColumnLevels = keptForStudent((classId: ClassId, studentId: StudentId): readonly ColumnLevel[] => {
  const grades = classGrades(classId);
  if (!grades) return [];
  return readColumnsOf(classId).map(column => {
    const { value, text, word } = levelIn(grades.of, valueIn(grades, studentId, column));
    return {
      text: value > 0 ? text : '',
      level: value > 0 ? wordLevel(value) : 0,
      word,
      value,
      withWork: column.competencyIds.filter(id => grades.evidence(studentId, id).length > 0).length,
    };
  });
});

const LEVELS = [1, 2, 3, 4] as const;

type On = Parameters<typeof classLevels>[2];

/** Where the class is on a competency or a folder: its average, who is at each level, and each one's own. */
export function spreadOn(grades: Grades, students: readonly StudentId[], on: On) {
  const { levels, level, percent } = classLevels(grades, students, on);
  const bands: readonly Band[] = LEVELS.map(each => ({
    level: each,
    name: nameOf(each),
    students: levels.filter(({ value }) => wordLevel(value) === each).map(({ student }) => student),
  }));
  return { average: level === null ? NONE : levelText(grades.of, level, percent ?? 0), bands, levels };
}

/** In the order of `readColumnsOf`. */
export const readColumnSpreads = kept((classId: ClassId): readonly ColumnSpread[] => {
  const grades = classGrades(classId);
  if (!grades) return [];
  return readColumnsOf(classId).flatMap(column => {
    const on = onOf(column);
    if (!on) return [];
    const { average, bands } = spreadOn(grades, idsIn(classId), on);
    return [{ average, bands }];
  });
});

/** The levels' names in the order the class has them. None in a Letter class, which has no words for them. */
export const readLevelNames = kept((classId: ClassId): readonly { readonly level: number; readonly name: string }[] =>
  classGrades(classId)?.of.style === 'letter' ? [] : levelsInOrder(classId),
);
