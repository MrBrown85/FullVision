// A rubric whole: its rows, the words and boxes at each level, its own levels and the comments kept with it. What the
// editor changes is a copy, saved whole. A row and a box go by what their marks are kept under, which a copy in the same
// class shares with the first: so marks follow work from one to the other.
import type { Held } from '../layer/change.ts';
import { text } from '../layer/reads.ts';
import { displayNameFirst, formatShortDate } from '../shared/data-utilities.ts';
import { RubricComments } from '../shared/rubric-comments.ts';
import { kept } from './changes.ts';
import type { AssessmentId, CheckId, ClassId, RowId, RubricId, LinkedTagId } from './ids.ts';
import { toCheckId, toLinkedTagId, toRowId, toRubricId } from './ids.ts';
import { layer } from './parts.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from '../data-api/check.ts';
import { competenciesScored } from '../layer/grades/graded-class.ts';
import { rubricStyle } from '../shared/data-rubrics.ts';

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

export interface RubricUse {
  readonly id: AssessmentId;
  readonly title: string;
  /** The day it was assigned, as YYYY-MM-DD, and as "Oct 10". '' when not set. */
  readonly assigned: string;
  readonly day: string;
}

/** The rubrics' own limits. */
export const COMMENT_LENGTH = RubricComments.MAX_TEXT;

export const MOST_COMMENTS = RubricComments.MAX_COMMENTS;

const bare = (rubric: WholeRubric): WholeRubric => ({
  ...rubric,
  tagIds: [],
  rows: rubric.rows.map(row => ({ ...row, tagIds: [] })),
});

/** As it would arrive, to look at. */
export const asCopied = (rubric: WholeRubric, isSame: boolean): WholeRubric => (isSame ? rubric : bare(rubric));

type Kept = ReturnType<ReturnType<typeof layer>['rubrics']['list']>[number];

const asWhole = ({ id, name, style, levels, competencies, comments, copyGroup, rows }: Kept): WholeRubric => ({
  id,
  name,
  style,
  levels: levels && levels.map(({ k, name: called, level, sign }) => ({ k, name: called, level, mod: sign })),
  tagIds: competencies.map(toLinkedTagId),
  comments,
  copyGroup: copyGroup ?? '',
  rows: rows.map(row => ({
    id: toRowId(row.origin),
    name: row.name,
    tagIds: row.competencies.map(toLinkedTagId),
    words: row.words,
    weight: row.weight,
    points: row.points,
    boxes: row.boxes.map(({ origin, level, label }) => ({ id: toCheckId(origin), level, label })),
    comments: row.comments,
    isEach: row.isEach,
  })),
});

/** Null when it is not in the class. */
export const readWholeRubric = kept((classId: ClassId, id: RubricId): WholeRubric | null => {
  const rubric = layer().rubrics.read(classId, id);
  return rubric && asWhole(rubric);
});

export const newRubricId = (): RubricId => toRubricId(crypto.randomUUID());

export const newRowId = (): RowId => toRowId(crypto.randomUUID());

export const newBoxId = (): CheckId => toCheckId(crypto.randomUUID());

/** The assessments on it, newest first. */
export const readRubricUses = kept((classId: ClassId, id: RubricId): readonly RubricUse[] =>
  layer()
    .work.list(classId)
    .filter(({ rubric }) => rubric === id)
    .sort((one, other) => other.assigned.localeCompare(one.assigned))
    .map(({ id: work, title, assigned }) => ({
      id: work,
      title,
      assigned,
      day: assigned && formatShortDate(assigned),
    })),
);

const idsOf = (classId: ClassId, id: RubricId): readonly AssessmentId[] =>
  readRubricUses(classId, id).map(use => use.id);

interface Has {
  readonly student: string;
  readonly held: readonly Held[];
}

/** What each student has on these, a withdrawn one too. */
function marksOn(classId: ClassId, works: readonly AssessmentId[]): readonly Has[] {
  const { changes } = layer();
  const uses: ReadonlySet<string> = new Set(works);
  return changes.keys(classId).flatMap(key => {
    const [student = '', work = ''] = key.split('/');
    return uses.has(work) ? [{ student, held: Object.values(changes.read(classId, key).parts) }] : [];
  });
}

const levelsIn = ({ held }: Has): readonly string[] =>
  held.flatMap(({ part, put, criterion }) => (part === 'level' && put !== null && criterion ? criterion : []));

/** How many students have a level on each row, by the row's id, on any assessment that uses the rubric. */
export const readRowsScored = kept((classId: ClassId, id: RubricId): Readonly<Record<string, number>> => {
  const marks = marksOn(classId, idsOf(classId, id));
  const scoredOn = (row: string): number =>
    new Set(marks.flatMap(mark => (levelsIn(mark).includes(row) ? mark.student : []))).size;
  return Object.fromEntries(readWholeRubric(classId, id)?.rows.map(row => [row.id, scoredOn(row.id)]) ?? []);
});

/** How many students have a level on any of its rows, on these. */
export function readScoredOn(classId: ClassId, id: RubricId, works: readonly AssessmentId[]): number {
  const rows: readonly string[] = readWholeRubric(classId, id)?.rows.map(row => row.id) ?? [];
  const scored = marksOn(classId, works).filter(mark => levelsIn(mark).some(row => rows.includes(row)));
  return new Set(scored.map(({ student }) => student)).size;
}

/** The same, on every assessment that uses it. */
export const readStudentsScored = kept((classId: ClassId, id: RubricId): number =>
  readScoredOn(classId, id, idsOf(classId, id)),
);

/** How many students have a comment with each of these in it, their name filled in. One counts once. */
function usesOf(
  classId: ClassId,
  uses: readonly AssessmentId[],
  comments: readonly { readonly key: string; readonly words: string }[],
  isMeant: (held: Held) => boolean,
): Readonly<Record<string, number>> {
  if (!comments.length) return {};
  const { changes, students } = layer();
  const all = students.list(classId).map(student => ({
    name: displayNameFirst(student),
    said: uses.flatMap(work =>
      Object.values(changes.read(classId, `${student.id}/${work}`).parts)
        .filter(isMeant)
        .map(({ put }) => text(put)),
    ),
  }));
  const count = (words: string): number =>
    all.filter(({ name, said }) => said.some(one => one.includes(RubricComments.fill(words, name)))).length;
  return Object.fromEntries(comments.map(({ key, words }) => [key, count(words)]));
}

/** How many students have been given each comment kept with a row, by "3|its words". */
export const readCommentUses = kept(
  (classId: ClassId, id: RubricId, rowId: RowId): Readonly<Record<string, number>> => {
    const row = readWholeRubric(classId, id)?.rows.find(each => each.id === rowId);
    const comments = row?.comments.map(({ level, text: words }) => ({ key: `${level}|${words}`, words })) ?? [];
    const isMeant = ({ part, criterion }: Held): boolean => part === 'line' && criterion === String(rowId);
    return usesOf(classId, idsOf(classId, id), comments, isMeant);
  },
);

/** The same for those on the whole piece, by their words. */
export const readOverallUses = kept((classId: ClassId, id: RubricId): Readonly<Record<string, number>> => {
  const comments = readWholeRubric(classId, id)?.comments.map(words => ({ key: words, words })) ?? [];
  return usesOf(classId, idsOf(classId, id), comments, ({ part }) => part === 'comment');
});

/** "Lab Rubric", or "Lab Rubric (2)" when the class has one of that name. */
export function freeName(classId: ClassId, name: string): string {
  const taken = layer()
    .rubrics.list(classId)
    .map(each => each.name.trim().toLowerCase());
  const base = name.trim() || 'Rubric';
  const names = [base, ...taken.map((_, at) => `${base} (${at + 2})`)];
  return names.find(each => !taken.includes(each.toLowerCase())) ?? base;
}
