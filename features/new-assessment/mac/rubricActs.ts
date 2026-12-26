// What a key or a press does to a rubric being written, by its name.
import { readChoosable } from '../../../data-api/choosable.ts';
import { readCompetencies } from '../../../data-api/competencies.ts';
import type { ClassId, LinkedTagId, RowId } from '../../../data-api/ids.ts';
import { toCheckId, toLinkedTagId, toRowId } from '../../../data-api/ids.ts';
import { wordsFor } from '../../../data-api/levelWording.ts';
import { withLevel, withLevelNamed, withoutLevel, withStep } from '../../../data-api/rubricLevels.ts';
import type { RubricRow, WholeRubric } from '../../../data-api/wholeRubric.ts';
import { foldersShown } from '../model/choosing.ts';
import {
  STYLES,
  tagsTaken,
  weightFrom,
  withBox,
  withBoxLabel,
  withComment,
  withCompetencyRow,
  withDuplicate,
  withMoved,
  withNewRow,
  withOverallComment,
  withoutRow,
  withPoints,
  withRow,
  withStyle,
  withTag,
} from '../model/rubricEdit.ts';

export type RubricDoes =
  | 'name'
  | 'style'
  | 'tag'
  | 'untag'
  | 'addRow'
  | 'fromCompetency'
  | 'rowName'
  | 'words'
  | 'addBox'
  | 'box'
  | 'comment'
  | 'overall'
  | 'weight'
  | 'points'
  | 'each'
  | 'duplicate'
  | 'moveUp'
  | 'moveDown'
  | 'removeRow'
  | 'levelName'
  | 'addLevel'
  | 'levelBefore'
  | 'levelAfter'
  | 'removeLevel'
  | 'countsAs';

/** What it is done to. A part it doesn't need is '' or 0. */
export interface RubricAct {
  readonly does: RubricDoes;
  /** A row's id. '' for the whole rubric. */
  readonly row: string;
  /** A level's place. */
  readonly level: number;
  /** A comment's place among those of its level. */
  readonly at: number;
  /** What was typed, or the id of what was picked. */
  readonly text: string;
}

const oneLine = (text: string): string => text.replaceAll('\n', ' ');

type OnRow = (row: RubricRow, act: RubricAct) => RubricRow;
const ON_ROW: Readonly<Partial<Record<RubricDoes, OnRow>>> = {
  rowName: (row, { text }) => ({ ...row, name: oneLine(text) }),
  words: (row, { level, text }) => ({ ...row, words: { ...row.words, [level]: text } }),
  addBox: (row, { level }) => withBox(row, level),
  // Which box is in `text`, before its words.
  box: (row, { text }) => {
    const at = text.indexOf('|');
    return withBoxLabel(row, toCheckId(text.slice(0, at)), oneLine(text.slice(at + 1)));
  },
  comment: (row, { level, at, text }) => withComment(row, level, at, oneLine(text)),
  weight: (row, { text }) => ({ ...row, weight: weightFrom(text) }),
  points: (row, { level, text }) => withPoints(row, level, text),
  each: row => ({ ...row, isEach: !row.isEach }),
};

type OnRubric = (rubric: WholeRubric, act: RubricAct, classId: ClassId) => WholeRubric;
const rowOf = ({ row }: RubricAct): RowId | null => (row ? toRowId(row) : null);
const ON_RUBRIC: Readonly<Partial<Record<RubricDoes, OnRubric>>> = {
  name: (rubric, { text }) => ({ ...rubric, name: oneLine(text) }),
  style: (rubric, { text }) => withStyle(rubric, STYLES.find(({ id }) => id === text)?.id ?? rubric.style),
  tag: (rubric, act) => withTag(rubric, rowOf(act), toLinkedTagId(act.text), true),
  untag: (rubric, act) => withTag(rubric, rowOf(act), toLinkedTagId(act.text), false),
  addRow: rubric => withNewRow(rubric),
  fromCompetency: (rubric, { text }, classId) => {
    const one = readChoosable(classId).find(({ storedAs }) => storedAs === text);
    if (!one) return rubric;
    const tagId = one.storedAs;
    return withCompetencyRow(rubric, { tagId, name: one.name || one.code, words: wordsFor(classId, tagId) });
  },
  overall: (rubric, { at, text }) => withOverallComment(rubric, at, oneLine(text)),
  duplicate: (rubric, { row }) => withDuplicate(rubric, toRowId(row)),
  moveUp: (rubric, { row }) => withMoved(rubric, toRowId(row), -1),
  moveDown: (rubric, { row }) => withMoved(rubric, toRowId(row), 1),
  removeRow: (rubric, { row }) => withoutRow(rubric, toRowId(row)),
  levelName: (rubric, { level, text }) => withLevelNamed(rubric, level, oneLine(text)),
  addLevel: (rubric, _, classId) => withLevel(classId, rubric, null),
  levelBefore: (rubric, { level }, classId) => withLevel(classId, rubric, { k: level, isAfter: false }),
  levelAfter: (rubric, { level }, classId) => withLevel(classId, rubric, { k: level, isAfter: true }),
  removeLevel: (rubric, { level }) => withoutLevel(rubric, level),
  countsAs: (rubric, { level, text }) => withStep(rubric, level, text),
};

export function rubricAfter(classId: ClassId, rubric: WholeRubric, act: RubricAct): WholeRubric {
  const onRow = ON_ROW[act.does];
  if (onRow) return withRow(rubric, toRowId(act.row), row => onRow(row, act));
  return ON_RUBRIC[act.does]?.(rubric, act, classId) ?? rubric;
}

interface RubricTagChoice {
  readonly id: LinkedTagId;
  readonly code: string;
  readonly name: string;
}

export interface RubricTagGroup {
  readonly name: string;
  readonly tags: readonly RubricTagChoice[];
}

/** What a row, the whole rubric (''), or a new row ('new') may be linked to, for a search. */
export function tagGroups(
  classId: ClassId,
  rubric: WholeRubric,
  row: string,
  search: string,
): readonly RubricTagGroup[] {
  const taken = row === 'new' ? rubric.tagIds : tagsTaken(rubric, row ? toRowId(row) : null);
  const free = readChoosable(classId).filter(({ storedAs }) => !taken.includes(storedAs));
  return foldersShown(readCompetencies(classId), free, search).map(({ name, competencies }) => ({
    name,
    tags: competencies.map(({ storedAs, code, name: short }) => ({ id: storedAs, code, name: short })),
  }));
}
