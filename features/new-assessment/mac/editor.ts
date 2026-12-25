// The rubric editor for the Mac: all it shows of a rubric being written, and what each key and press does to it. The rubric
// itself stays in the app's engine.
import { readChoosable } from '../../../data-api/choosable.ts';
import type { CheckId, ClassId, LinkedTagId, RowId } from '../../../data-api/ids.ts';
import type { RubricLevel } from '../../../data-api/rubricLevels.ts';
import { LEAST_LEVELS, levelsOf, MOST_LEVELS, stepOf, stepsFor } from '../../../data-api/rubricLevels.ts';
import type { RubricRow, RubricStyle, WholeRubric } from '../../../data-api/wholeRubric.ts';
import { MOST_COMMENTS, readCommentUses, readOverallUses } from '../../../data-api/wholeRubric.ts';
import { LABELS } from '../model/labels.ts';
import { pointsAt, STYLE_HINTS } from '../model/rubricEdit.ts';

interface EditorTag {
  readonly id: LinkedTagId;
  /** "C1 Reading" */
  readonly name: string;
}

interface EditorStep {
  readonly id: string;
  readonly name: string;
}

interface EditorHead {
  readonly key: number;
  /** As typed, for one of its own. */
  readonly name: string;
  /** What an emptied name reads. */
  readonly called: string;
  readonly tone: number;
  /** "Counts as Proficient +". '' for the plain four. */
  readonly countsAs: string;
  /** What it may count as. None on the plain four, which say so instead. */
  readonly steps: readonly EditorStep[];
  readonly step: string;
}

interface EditorBox {
  readonly id: CheckId;
  readonly label: string;
}

interface EditorComment {
  readonly text: string;
  /** How many students have it. */
  readonly uses: number;
}

interface EditorCell {
  readonly key: number;
  readonly spoken: string;
  readonly placeholder: string;
  readonly words: string;
  readonly boxes: readonly EditorBox[];
  readonly comments: readonly EditorComment[];
}

interface EditorPoint {
  readonly key: number;
  readonly name: string;
  readonly value: string;
}

interface EditorRow {
  readonly id: RowId;
  readonly name: string;
  /** Nobody chose its name: the first key typed replaces it. */
  readonly isUnnamed: boolean;
  readonly tags: readonly EditorTag[];
  readonly weight: string;
  /** What each level is worth. None on Single-Point, and on a rubric with its own levels. */
  readonly points: readonly EditorPoint[];
  readonly hasRoom: boolean;
  /** Grade Individually. Null where that can't be. */
  readonly each: boolean | null;
  readonly cells: readonly EditorCell[];
}

export interface EditorShown {
  readonly name: string;
  readonly style: RubricStyle;
  /** How the style is scored. '' for Standard. */
  readonly hint: string;
  readonly isAdvanced: boolean;
  /** Its heads are only read, not named. */
  readonly isSingle: boolean;
  readonly tags: readonly EditorTag[];
  readonly heads: readonly EditorHead[];
  readonly canAddLevel: boolean;
  readonly canRemoveLevel: boolean;
  readonly rows: readonly EditorRow[];
  readonly overall: readonly EditorComment[];
  readonly overallHasRoom: boolean;
  /** + From Competency, on the plain four. */
  readonly hasFromCompetency: boolean;
}

function headOf(rubric: WholeRubric, { k, name, tone, countsAs }: RubricLevel): EditorHead {
  const isSingle = rubric.style === 'single_point';
  return {
    key: k,
    name: isSingle ? LABELS.proficientStandard : (rubric.levels?.find(own => own.k === k)?.name ?? name),
    called: name,
    tone,
    countsAs: countsAs && `Counts as ${countsAs}`,
    steps: rubric.levels ? stepsFor(rubric, k).map(({ id, name: called }) => ({ id, name: called })) : [],
    step: stepOf(rubric, k),
  };
}

function rowOf(classId: ClassId, rubric: WholeRubric, row: RubricRow, each: boolean | null): EditorRow {
  const levels = levelsOf(classId, rubric);
  const uses = readCommentUses(classId, rubric.id, row.id);
  const hasPoints = rubric.style !== 'single_point' && !rubric.levels;
  return {
    id: row.id,
    name: row.name,
    isUnnamed: /^Criterion \d+$/.test(row.name),
    tags: tagsNamed(classId, row.tagIds),
    weight: String(row.weight),
    points: hasPoints ? levels.map(({ k, name }) => ({ key: k, name, value: String(pointsAt(row, k)) })) : [],
    hasRoom: row.comments.length < MOST_COMMENTS,
    each,
    cells: levels.map(({ k, name }) => ({
      key: k,
      spoken: `${row.name || LABELS.criterion}, ${name}`,
      placeholder: `What does ${name.toLowerCase()} look like?`,
      words: row.words[k] ?? '',
      boxes: row.boxes.filter(({ level }) => level === k).map(({ id, label }) => ({ id, label })),
      comments: row.comments
        .filter(({ level }) => level === k)
        .map(({ text }) => ({ text, uses: uses[`${k}|${text}`] ?? 0 })),
    })),
  };
}

const tagsNamed = (classId: ClassId, ids: readonly LinkedTagId[]): readonly EditorTag[] =>
  readChoosable(classId)
    .filter(({ storedAs }) => ids.includes(storedAs))
    .map(({ storedAs, code, name }) => ({ id: storedAs, name: `${code} ${name}` }));

/** `eachOf`: whether a row is graded for each student, or null where that can't be. */
export function editorOf(
  classId: ClassId,
  rubric: WholeRubric,
  eachOf: (row: RubricRow) => boolean | null,
): EditorShown {
  const levels = levelsOf(classId, rubric);
  const isSingle = rubric.style === 'single_point';
  const uses = readOverallUses(classId, rubric.id);
  return {
    name: rubric.name,
    style: rubric.style,
    hint: STYLE_HINTS[rubric.style],
    isAdvanced: rubric.style === 'advanced',
    isSingle,
    tags: tagsNamed(classId, rubric.tagIds),
    heads: levels.map(level => headOf(rubric, level)),
    canAddLevel: !isSingle && levels.length < MOST_LEVELS,
    canRemoveLevel: !isSingle && levels.length > LEAST_LEVELS,
    rows: rubric.rows.map(row => rowOf(classId, rubric, row, eachOf(row))),
    overall: rubric.comments.map(text => ({ text, uses: uses[text] ?? 0 })),
    overallHasRoom: rubric.comments.length < MOST_COMMENTS,
    hasFromCompetency: !rubric.levels,
  };
}
