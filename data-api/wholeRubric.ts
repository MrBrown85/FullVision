// A rubric whole: its rows, the words and boxes at each level, its own levels and the comments kept with it. What the
// editor changes is a copy, saved whole.
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, CheckId, ClassId, LinkedTagId, RowId, RubricId } from './ids.ts';
import { toAssessmentId, toCheckId, toLinkedTagId, toRowId, toRubricId } from './ids.ts';
import './layer.ts';
import { competenciesScored } from '../layer/grades/graded-class.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { getRubricById, getRubrics, rubricStyle } from '../shared/data-rubrics.ts';
import { getScores } from '../shared/data-shape-upgrades.ts';
import { formatShortDate, uid } from '../shared/data-utilities.ts';
import { RubricComments } from '../shared/rubric-comments.ts';

export type RubricStyle = 'standard' | 'advanced' | 'single_point';

/** A box to tick while grading. */
interface RubricBox {
  readonly id: CheckId;
  readonly level: number;
  readonly label: string;
}

/** A comment kept to give again. */
interface KeptComment {
  readonly level: number;
  readonly text: string;
}

/** By level: "3", or a rubric's own "6". */
export type WordsByLevel = Readonly<Record<string, string>>;
type PointsByLevel = Readonly<Record<string, number>>;

export interface RubricRow {
  readonly id: RowId;
  readonly name: string;
  /** The competencies it scores. */
  readonly tagIds: readonly LinkedTagId[];
  readonly words: WordsByLevel;
  readonly weight: number;
  /** What each of the four levels is worth. Null while they are 4, 3, 2 and 1. */
  readonly points: PointsByLevel | null;
  readonly boxes: readonly RubricBox[];
  readonly comments: readonly KeptComment[];
  /** On pair or group work, it starts graded for each student. */
  readonly isEach: boolean;
}

/** One of a rubric's own levels, lowest first. `mod`: 1 for +, -1 for −. */
interface OwnLevel {
  readonly k: number;
  readonly name: string;
  readonly level: number;
  readonly mod: number;
}

export interface WholeRubric {
  readonly id: RubricId;
  readonly name: string;
  readonly style: RubricStyle;
  /** Null for the four levels every class has. */
  readonly levels: readonly OwnLevel[] | null;
  /** Competencies the whole rubric scores, with one level from all of its rows. */
  readonly tagIds: readonly LinkedTagId[];
  readonly rows: readonly RubricRow[];
  /** Comments on the whole piece. */
  readonly comments: readonly string[];
  readonly copyGroup: string;
}

const texts = (value: unknown): readonly string[] => listOf(value).map(textOf).filter(Boolean);

const byLevel = <T>(value: unknown, read: (each: unknown) => T): Readonly<Record<string, T>> =>
  Object.fromEntries(Object.entries(fieldsOf(value)).map(([level, each]) => [level, read(each)]));

function toRow(value: unknown): RubricRow {
  const row = fieldsOf(value);
  const points = fieldsOf(row['levelValues']);
  return {
    id: toRowId(row['id']),
    name: textOf(row['name']),
    tagIds: texts(row['tagIds']).map(toLinkedTagId),
    words: byLevel(row['levels'], textOf),
    weight: numberOf(row['weight']) ?? 1,
    points: Object.values(points).some(each => numberOf(each) !== null)
      ? byLevel(points, each => numberOf(each) ?? 0)
      : null,
    boxes: [...listOf(row['checks'])].map(each => {
      const { id, level, label } = fieldsOf(each);
      return { id: toCheckId(id), level: numberOf(level) ?? 0, label: textOf(label) };
    }),
    comments: listOf(row['comments']).map(each => {
      const { level, text } = fieldsOf(each);
      return { level: numberOf(level) ?? 0, text: textOf(text) };
    }),
    isEach: row['gradeIndividually'] === true,
  };
}

/** What the data layer keeps, as the door has it. */
export function toWhole(value: unknown): WholeRubric {
  const rubric = fieldsOf(value);
  const own = listOf(rubric['scale']).map(each => {
    const { k, name, level, mod } = fieldsOf(each);
    return { k: numberOf(k) ?? 0, name: textOf(name), level: numberOf(level) ?? 1, mod: numberOf(mod) ?? 0 };
  });
  return {
    id: toRubricId(rubric['id']),
    name: textOf(rubric['name']) || textOf(rubric['title']),
    style: oneOf(rubricStyle({ style: textOf(rubric['style']) }), ['advanced', 'single_point']) ?? 'standard',
    levels: own.length > 1 ? own : null,
    tagIds: texts(rubric['tagIds']).map(toLinkedTagId),
    rows: listOf(rubric['criteria']).map(toRow),
    comments: texts(rubric['overallComments']),
    copyGroup: textOf(rubric['copyGroup']),
  };
}

/** And back. Boxes and comments left empty are nothing to keep. */
export function toStored({ levels, rows, comments, ...rubric }: WholeRubric) {
  return {
    id: String(rubric.id),
    name: rubric.name,
    style: rubric.style,
    scale: levels && levels.map(level => ({ ...level })),
    tagIds: [...rubric.tagIds],
    overallComments: comments.filter(text => text.trim()),
    ...(rubric.copyGroup && { copyGroup: rubric.copyGroup }),
    criteria: rows.map(row => ({
      id: row.id,
      name: row.name,
      tagIds: [...row.tagIds],
      levels: { ...row.words },
      weight: row.weight,
      levelValues: row.points && { ...row.points },
      checks: row.boxes.filter(({ label }) => label.trim()).map((box, displayOrder) => ({ ...box, displayOrder })),
      comments: row.comments.filter(({ text }) => text.trim()).map(comment => ({ ...comment })),
      ...(row.isEach && { gradeIndividually: true }),
    })),
  };
}

/** The competencies it scores, by the tag each is stored as: its rows', and the whole rubric's. */
export const tagsScored = ({ rows, tagIds }: WholeRubric): readonly LinkedTagId[] =>
  competenciesScored({ rows: rows.map(row => ({ competencies: row.tagIds })), competencies: tagIds });

/** Null when it is not in the class. */
export const readWholeRubric = kept((classId: ClassId, id: RubricId): WholeRubric | null => {
  const rubric: unknown = getRubricById(classId, id);
  return rubric ? toWhole(rubric) : null;
});

export const newRubricId = (): RubricId => toRubricId(uid());
/** Local ids, until the server names them. */
export const newRowId = (): RowId => toRowId(uid());
export const newBoxId = (): CheckId => toCheckId(uid());

export interface RubricUse {
  readonly id: AssessmentId;
  readonly title: string;
  /** The day it was assigned, as YYYY-MM-DD, and as "Oct 10". '' when not set. */
  readonly assigned: string;
  readonly day: string;
}

const assignedOn = (piece: Fields): string => textOf(piece['dateAssigned']) || textOf(piece['date']);

/** The assessments on it, newest first. */
export const readRubricUses = kept((classId: ClassId, id: RubricId): readonly RubricUse[] =>
  listOf(getAssessments(classId))
    .map(fieldsOf)
    .filter(piece => piece['rubricId'] === id)
    .sort((a, b) => assignedOn(b).localeCompare(assignedOn(a)))
    .map(piece => ({
      id: toAssessmentId(piece['id']),
      title: textOf(piece['title']),
      assigned: assignedOn(piece),
      day: assignedOn(piece) && textOf(formatShortDate(assignedOn(piece))),
    })),
);

/** How many students have a level on each row, by the row's id, on any assessment that uses the rubric. */
export const readRowsScored = kept((classId: ClassId, id: RubricId): Readonly<Record<string, number>> => {
  const uses: readonly string[] = readRubricUses(classId, id).map(use => use.id);
  const entries = Object.values(fieldsOf(getScores(classId))).map(list => listOf(list).map(fieldsOf));
  const isScore = (entry: Fields, rowId: RowId) =>
    uses.includes(textOf(entry['assessmentId'])) && entry['tagId'] === rowId && textOf(entry['score']) !== '';
  return Object.fromEntries(
    listOf(fieldsOf(getRubricById(classId, id))['criteria']).map(row => {
      const rowId = toRowId(fieldsOf(row)['id']);
      return [rowId, entries.filter(own => own.some(entry => isScore(entry, rowId))).length];
    }),
  );
});

/** How many students have a level on any of its rows. */
export const readStudentsScored = kept((classId: ClassId, id: RubricId): number => {
  const uses: readonly string[] = readRubricUses(classId, id).map(use => use.id);
  const rows = listOf(fieldsOf(getRubricById(classId, id))['criteria']).map(row => fieldsOf(row)['id']);
  const isScore = (entry: Fields) =>
    uses.includes(textOf(entry['assessmentId'])) && rows.includes(entry['tagId']) && textOf(entry['score']) !== '';
  return Object.values(fieldsOf(getScores(classId))).filter(list => listOf(list).map(fieldsOf).some(isScore)).length;
});

/** How many students have been given each comment kept with a row, by "3|its words". */
export const readCommentUses = kept(
  (classId: ClassId, id: RubricId, rowId: RowId): Readonly<Record<string, number>> => {
    const rubric = fieldsOf(getRubricById(classId, id));
    const row = listOf(rubric['criteria']).find(each => fieldsOf(each)['id'] === rowId);
    return row ? byLevel(RubricComments.uses(classId, id, fieldsOf(row)), each => numberOf(each) ?? 0) : {};
  },
);

/** The same for those on the whole piece, by their words. */
export const readOverallUses = kept((classId: ClassId, id: RubricId): Readonly<Record<string, number>> =>
  getRubricById(classId, id) ? byLevel(RubricComments.overallUses(classId, id), each => numberOf(each) ?? 0) : {},
);

/** The rubrics' own limits. */
export const COMMENT_LENGTH = RubricComments.MAX_TEXT;
export const MOST_COMMENTS = RubricComments.MAX_COMMENTS;

/** "Lab Rubric", or "Lab Rubric (2)" when the class has one of that name. */
export function freeName(classId: ClassId, name: string): string {
  const taken = listOf(getRubrics(classId)).map(each => textOf(fieldsOf(each)['name']).trim().toLowerCase());
  const base = name.trim() || 'Rubric';
  const names = [base, ...taken.map((_, at) => `${base} (${at + 2})`)];
  return names.find(each => !taken.includes(each.toLowerCase())) ?? base;
}

const bare = (rubric: WholeRubric): WholeRubric => ({
  ...rubric,
  tagIds: [],
  rows: rubric.rows.map(row => ({ ...row, tagIds: [] })),
});

/** As it would arrive, to look at. */
export const asCopied = (rubric: WholeRubric, isSame: boolean): WholeRubric => (isSame ? rubric : bare(rubric));
