// A rubric whole: its rows, the words and boxes at each level, its own levels and the comments kept with it. What the
// editor changes is a copy, saved whole. A row and a box go by what their marks are kept under, which a copy in the same
// class shares with the first: so marks follow work from one to the other.
import type { RubricUse, WholeRubric } from '../data-api/wholeRubric.ts';
import type { Held } from '../layer/change.ts';
import { text } from '../layer/reads.ts';
import { displayNameFirst, formatShortDate } from '../shared/data-utilities.ts';
import { RubricComments } from '../shared/rubric-comments.ts';
import { kept } from './changes.ts';
import type { AssessmentId, CheckId, ClassId, RowId, RubricId } from './ids.ts';
import { toCheckId, toLinkedTagId, toRowId, toRubricId } from './ids.ts';
import { layer } from './parts.ts';

export { asCopied, COMMENT_LENGTH, MOST_COMMENTS, tagsScored, toStored, toWhole } from '../data-api/wholeRubric.ts';
export type { RubricRow, RubricStyle, RubricUse, WholeRubric, WordsByLevel } from '../data-api/wholeRubric.ts';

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
