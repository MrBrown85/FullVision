// A class's competencies as the Dashboard's cards and grid have them: a folder is one column, and so is a competency in no
// folder. shared/calc.ts works out every level.
import { kept, keptForStudent } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { Shown } from './grades.ts';
import { idsOf } from './results.ts';
import type { ClassId, CompetencyId, FolderId, StudentId } from './ids.ts';
import { toCompetencyId, toFolderId } from './ids.ts';
import './layer.ts';
import {
  competencyDistribution,
  courseGradeMode,
  folderAverageNote,
  formatLevel,
  getGroupProficiency,
  getSectionEvidenceCount,
  getSectionProficiency,
  levelWord,
  roundLevel,
} from '../shared/calc.ts';
import { levelOrderFor, PROF_LABELS } from '../shared/constants.ts';
import { getGroupedSections, getSections } from '../shared/data-learning-map.ts';
import { everyone } from './students.ts';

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

const tagOf = (section: unknown) => fieldsOf(listOf(fieldsOf(section)['tags'])[0]);

/** One competency as a column of its own. */
export function columnOf(section: unknown): ClassColumn {
  const row = fieldsOf(section);
  const tag = tagOf(row);
  const id = toCompetencyId(row['id']);
  const title = textOf(row['name']);
  return {
    key: `s:${id}`,
    folderId: null,
    competencyIds: [id],
    codes: [textOf(tag['code'])],
    name: textOf(row['shortName']) || textOf(tag['label']) || textOf(tag['code']) || textOf(tag['name']) || title,
    title,
    note: '',
  };
}

function folderColumn(classId: ClassId, row: unknown): readonly ClassColumn[] {
  const { group, sections } = fieldsOf(row);
  const inside = listOf(sections).map(columnOf);
  const id = textOf(fieldsOf(group)['id']);
  const name = textOf(fieldsOf(group)['name']);
  if (!inside.length) return [];
  return [
    {
      key: `g:${id}`,
      folderId: toFolderId(id),
      competencyIds: inside.flatMap(({ competencyIds }) => competencyIds),
      codes: inside.flatMap(({ codes }) => codes),
      name,
      title: name,
      note: folderAverageNote(classId, id),
    },
  ];
}

/** The folders, then the competencies in none. Every competency, in the class's order, when there are no folders. */
export const readColumnsOf = kept((classId: ClassId): readonly ClassColumn[] => {
  const { groups, ungrouped } = fieldsOf(getGroupedSections(classId));
  const folders = listOf(groups).flatMap(row => folderColumn(classId, row));
  return folders.length ? [...folders, ...listOf(ungrouped).map(columnOf)] : listOf(getSections(classId)).map(columnOf);
});

/** One student in one column. */
export interface ColumnLevel extends Shown {
  /** "Proficient", '' in a Letter class and with no level. */
  readonly word: string;
  /** What the column sorts by. 0 for no level. */
  readonly value: number;
  /** How many of its competencies have work. */
  readonly withWork: number;
}

const valueOf = (classId: ClassId, studentId: StudentId, { folderId, competencyIds }: ClassColumn): number =>
  numberOf(
    folderId
      ? getGroupProficiency(classId, studentId, folderId)
      : getSectionProficiency(classId, studentId, competencyIds[0] ?? ''),
  ) ?? 0;

/** 1 to 4 for any level at all, 0 for none. */
const bandOf = (value: number): number => (value > 0 ? Math.max(1, Math.min(4, roundLevel(value))) : 0);

/** In the order of `readColumnsOf`. */
export const readColumnLevels = keptForStudent((classId: ClassId, studentId: StudentId): readonly ColumnLevel[] =>
  readColumnsOf(classId).map(column => {
    const value = valueOf(classId, studentId, column);
    return {
      text: formatLevel(classId, value, ''),
      level: bandOf(value),
      word: textOf(levelWord(classId, value)),
      value,
      withWork: column.competencyIds.filter(id => getSectionEvidenceCount(classId, studentId, id) > 0).length,
    };
  }),
);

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

export const toBands = (rows: unknown): readonly Band[] =>
  listOf(rows).map(row => {
    const { level, label, ids } = fieldsOf(row);
    return { level: numberOf(level) ?? 0, name: textOf(label), students: idsOf(ids) };
  });

/** In the order of `readColumnsOf`. */
export const readColumnSpreads = kept((classId: ClassId): readonly ColumnSpread[] => {
  const ids = everyone(classId).map(({ id }) => id);
  return readColumnsOf(classId).map(({ folderId, competencyIds }) => {
    const which = folderId ? { groupId: folderId } : { sectionId: competencyIds[0] ?? '' };
    const { text, bands } = competencyDistribution(classId, ids, which);
    return { average: textOf(text), bands: toBands(bands) };
  });
});

/** The levels' names in the order the class has them. None in a Letter class, which has no words for them. */
export const readLevelNames = kept((classId: ClassId): readonly { readonly level: number; readonly name: string }[] =>
  courseGradeMode(classId) === 'letter'
    ? []
    : listOf(levelOrderFor(classId)).map(each => {
        const level = numberOf(each) ?? 0;
        return { level, name: textOf(fieldsOf(PROF_LABELS)[level]) };
      }),
);
