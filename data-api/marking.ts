// What work marked with levels is marked on, in full: its rubric, or its competencies. And the box ticked under a level.
import { kept, keptForStudent } from './changes.ts';
import { fieldsOf, handBack, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, CheckId, ClassId, RowId, RubricId, StudentId } from './ids.ts';
import { toCheckId, toRowId, toRubricId } from './ids.ts';
import './layer.ts';
import { levelOrderFor, normalizeScoreMod, PROF_CODES, UNLINKED_TAG_ID } from '../shared/constants.ts';
import { getTagById } from '../shared/data-learning-map.ts';
import { scoreKeyInfo } from '../shared/data-lookups.ts';
import {
  getRubricCriterionBeyond,
  getRubricCriterionComment,
  getRubricCriterionOwn,
  getTagComment,
} from '../shared/data-report-notes.ts';
import { getRubricById, getRubricCheckIds, rubricStyle } from '../shared/data-rubrics.ts';
import { _isUuid } from '../shared/data-utilities.ts';
import { Grader } from '../shared/grader.ts';
import { RubricChecks } from '../shared/rubric-checks.ts';
import { RubricScale } from '../shared/rubric-scale.ts';
import type { Cell, Level, LevelNumber, Saved } from './marks.ts';
import { readMark, refusal, save, setLevel } from './marks.ts';
import { readAssessment } from './assessments.ts';
import { isWithGroup } from './groups.ts';
import { pieceOf } from './piece.ts';
import { isOwnRow } from './rowsApart.ts';
import { typeRowComment, undoably } from './typed.ts';

/** competencies: no rubric, or one that can't be found. */
type MarkingKind = 'standard' | 'advanced' | 'singlePoint' | 'competencies';

/** A level a row can be given: one of the four, or one of a rubric's own two to six. */
export interface MarkingLevel extends Level {
  /** What a key on the keyboard picks it by, and its number on a rubric with its own. */
  readonly key: number;
  readonly name: string;
  /** "PRF", for one of the four. */
  readonly short: string;
  /** "Proficient +". */
  readonly countsAs: string;
  /** Whether it can be made finer. Emerging takes no −, Extending no +, and a rubric's own levels neither. */
  readonly takesMinus: boolean;
  readonly takesPlus: boolean;
}

interface Check {
  readonly id: CheckId;
  readonly words: string;
}

/** What a row says at one level. */
interface LevelWords {
  readonly key: number;
  readonly words: string;
  readonly checks: readonly Check[];
}

export interface MarkingRow {
  readonly id: RowId;
  readonly name: string;
  readonly codes: readonly string[];
  /** A competency's words, where they say more than its name. */
  readonly words: string;
  /** In the class's order. */
  readonly levels: readonly LevelWords[];
}

export interface Marking {
  readonly kind: MarkingKind;
  /** The rubric's, '' for none. */
  readonly name: string;
  /** Its levels are the rubric's own. */
  readonly hasOwnLevels: boolean;
  /** In the class's order. */
  readonly levels: readonly MarkingLevel[];
  readonly rows: readonly MarkingRow[];
  /** Work with no competency has only the Overall Comment, and so has work whose rubric can't be found. */
  readonly takesComments: boolean;
}

const levelIn = (value: unknown) => {
  const { k, name, level, mod } = fieldsOf(value);
  return { k: numberOf(k) ?? 0, name: textOf(name), level: numberOf(level) ?? 0, mod: numberOf(mod) ?? 0 };
};

const checkIn = (value: unknown) => {
  const { id, level, label, displayOrder } = fieldsOf(value);
  return {
    id: toCheckId(id),
    level: numberOf(level) ?? 0,
    label: textOf(label),
    displayOrder: numberOf(displayOrder) ?? 0,
  };
};

const keptIn = (value: unknown) => {
  const { level, text } = fieldsOf(value);
  return { level: numberOf(level) ?? 0, text: textOf(text) };
};

const criterionIn = (value: unknown) => {
  const { id, name, tagIds, levels, checks, comments } = fieldsOf(value);
  return {
    id: textOf(id),
    name: textOf(name),
    tagIds: listOf(tagIds).map(textOf),
    words: fieldsOf(levels),
    checks: listOf(checks).map(checkIn),
    comments: listOf(comments).map(keptIn),
  };
};

/** The work's rubric, with no rows and '' for its id where it has none or it can't be found. */
export function rubricOf(classId: ClassId, assessmentId: AssessmentId) {
  const { rubricId, rubric_id: sent } = pieceOf(classId, assessmentId) ?? {};
  const { id, name, style, kind, scale, criteria, overallComments } = fieldsOf(
    getRubricById(classId, textOf(rubricId ?? sent)),
  );
  return {
    id: textOf(id),
    name: textOf(name),
    style: textOf(style),
    kind: textOf(kind),
    scale: listOf(scale).map(levelIn),
    criteria: listOf(criteria).map(criterionIn),
    overallComments: listOf(overallComments).map(textOf),
  };
}

/** The work's rubric, '' for none. */
export const readRubricId = kept((classId: ClassId, assessmentId: AssessmentId): RubricId =>
  toRubricId(rubricOf(classId, assessmentId).id),
);

type Rubric = ReturnType<typeof rubricOf>;

function kindOf(rubric: Rubric): MarkingKind {
  if (!rubric.criteria.length) return 'competencies';
  const style = rubricStyle(rubric);
  if (style === 'single_point') return 'singlePoint';
  return style === 'advanced' && rubric.criteria.some(row => RubricChecks.hasChecks(row)) ? 'advanced' : 'standard';
}

const codeOf = (classId: ClassId, id: string): string => {
  const tag = fieldsOf(getTagById(classId, id));
  return textOf(tag['code']) || (tag['id'] && !_isUuid(id) ? id : '');
};

const LEVELS: readonly LevelNumber[] = [1, 2, 3, 4];

function levelsOf(classId: ClassId, rubric: Rubric): readonly MarkingLevel[] {
  const isOwn = RubricScale.has(rubric);
  return RubricScale.keys(rubric, levelOrderFor(classId)).flatMap(key => {
    const stored = RubricScale.toStored(rubric, key);
    const level = LEVELS.find(each => each === stored?.level);
    if (!stored || !level) return [];
    const plusMinus = stored.mod > 0 ? 1 : stored.mod < 0 ? -1 : 0;
    return {
      key,
      name: RubricScale.name(rubric, key),
      short: isOwn ? '' : textOf(fieldsOf(PROF_CODES)[key]),
      level,
      plusMinus,
      countsAs: RubricScale.countsAs(rubric, key),
      takesMinus: !isOwn && normalizeScoreMod(level, -1) === -1,
      takesPlus: !isOwn && normalizeScoreMod(level, 1) === 1,
    };
  });
}

/** The four every class has, in its order. */
export const readFourLevels = kept((classId: ClassId): readonly MarkingLevel[] => levelsOf(classId, NO_RUBRIC));
const NO_RUBRIC: Rubric = {
  id: '',
  name: '',
  style: '',
  kind: '',
  scale: [],
  criteria: [],
  overallComments: [],
};

function criterionRow(classId: ClassId, criterion: Rubric['criteria'][number], keys: readonly number[]): MarkingRow {
  const codes = criterion.tagIds.map(id => {
    return codeOf(classId, id) || textOf(fieldsOf(getTagById(classId, id))['label']);
  });
  const levels = keys.map(key => ({
    key,
    words: textOf(criterion.words[key]),
    checks: RubricChecks.checksAt(criterion, key).map(({ id, label }) => ({ id: toCheckId(id), words: textOf(label) })),
  }));
  const name = criterion.name || 'Criterion';
  return { id: toRowId(criterion.id), name, codes: codes.filter(Boolean), words: '', levels };
}

function competencyRow(classId: ClassId, assessmentId: AssessmentId, id: RowId, keys: readonly number[]): MarkingRow {
  const { label, text } = fieldsOf(scoreKeyInfo(classId, handBack(pieceOf(classId, assessmentId) ?? {}), id));
  const [name, words, code] = [textOf(label), textOf(text), codeOf(classId, id)];
  const levels = keys.map(key => ({ key, words: '', checks: [] }));
  return { id, name, codes: code ? [code] : [], words: words === name ? '' : words, levels };
}

export const readMarking = kept((classId: ClassId, assessmentId: AssessmentId): Marking | null => {
  const assessment = readAssessment(classId, assessmentId);
  if (assessment?.scoring !== 'levels') return null;
  const rubric = rubricOf(classId, assessmentId);
  const kind = kindOf(rubric);
  const levels = levelsOf(classId, rubric);
  const keys = levels.map(({ key }) => key);
  const rows = rubric.criteria.length
    ? rubric.criteria.map(criterion => criterionRow(classId, criterion, keys))
    : assessment.rows.map(({ id }) => competencyRow(classId, assessmentId, id, keys));
  const isLinked = !assessment.onRubric && rows[0]?.id !== UNLINKED_TAG_ID;
  const takesComments = rubric.criteria.length > 0 || isLinked;
  return { kind, name: rubric.name, hasOwnLevels: RubricScale.has(rubric), levels, rows, takesComments };
});

/** What is said on a row. '' for nothing. */
export interface RowComments {
  /** Work On, on a single-point rubric. */
  readonly comment: string;
  readonly wentBeyond: string;
  /** For this student alone, of a group. */
  readonly own: string;
}

/** Where a student is on it. */
export interface Marked {
  /** The key of each row's level. A row with none isn't in it. */
  readonly keys: Readonly<Record<RowId, number>>;
  readonly ticked: readonly CheckId[];
  readonly comments: Readonly<Record<RowId, RowComments>>;
}

const ticksOf = ({ classId, studentId, assessmentId }: Cell): CheckId[] =>
  listOf(getRubricCheckIds(classId, studentId, assessmentId)).map(toCheckId);

const keyAt = (rubric: Rubric, cell: Cell, rowId: RowId): number => {
  const now = readMark(cell).levels[rowId];
  return now ? RubricScale.fromStored(rubric, now.level, now.plusMinus) : 0;
};

function commentsOn(rubric: Rubric, { classId, studentId, assessmentId }: Cell, rowId: RowId): RowComments {
  const row = { id: rowId };
  if (!rubric.criteria.length)
    return { comment: textOf(getTagComment(classId, studentId, assessmentId, rowId)), wentBeyond: '', own: '' };
  return {
    comment: textOf(getRubricCriterionComment(classId, studentId, assessmentId, row)),
    wentBeyond: textOf(getRubricCriterionBeyond(classId, studentId, assessmentId, row)),
    own: textOf(getRubricCriterionOwn(classId, studentId, assessmentId, row)),
  };
}

export const readMarked = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Marked => {
    const cell = { classId, studentId, assessmentId };
    const rubric = rubricOf(classId, assessmentId);
    const rows = Object.keys(readMark(cell).levels).map(toRowId);
    return {
      keys: Object.fromEntries(rows.map(id => [id, keyAt(rubric, cell, id)])),
      ticked: ticksOf(cell),
      comments: Object.fromEntries(
        (readAssessment(classId, assessmentId)?.rows ?? []).map(({ id }) => [id, commentsOn(rubric, cell, id)]),
      ),
    };
  },
);

/** What the boxes for comments hold. A pair's or group's are filled from one member's mark, and hold only what is the
    group's: what was written for that student alone is never in them. */
export interface Boxes {
  /** The Overall Comment's. */
  readonly comment: string;
  /** Beside it, the line for this student alone. Null for one who has none to write: not graded with a group. */
  readonly own: string | null;
  readonly rows: Marked['comments'];
}

export const readBoxes = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Boxes => ({
    comment: readMark({ classId, studentId, assessmentId }).comment,
    own: null,
    rows: readMarked(classId, studentId, assessmentId).comments,
  }),
);

/** Gives a row a level, with its + or −, or clears it. */
export const giveRowLevel = (cell: Cell, rowId: RowId, level: Level | null): Saved =>
  undoably(cell, () => setLevel(cell, rowId, level), rowId);

/** Which of a row's comments. */
export type RowComment = 'comment' | 'wentBeyond' | 'own';

const hasOwn = ({ classId, studentId, assessmentId }: Cell, rowId: RowId): boolean =>
  Boolean(readMarked(classId, studentId, assessmentId).comments[rowId]?.own);

/** Saves a comment on a row, or with '' takes it off. The row's level stays as it is. */
export function giveRowComment(cell: Cell, rowId: RowId, which: RowComment, comment: string): Saved {
  const { classId, studentId, assessmentId } = cell;
  const marking = readMarking(classId, assessmentId);
  const isRow = marking?.takesComments && marking.rows.some(({ id }) => id === rowId);
  // One of a group can hold any of them on a row, from before it was their own.
  const isHeld = marking?.kind === 'singlePoint' && which === 'wentBeyond';
  // On a group's row, a line for one student alone. Someone who has one can always change it.
  const isAlone = which === 'own' && (isWithGroup(cell) || hasOwn(cell, rowId));
  const mayHold = isHeld || (marking?.kind !== 'competencies' && (isAlone || isOwnRow(cell, rowId)));
  const isThere = isRow && (which === 'comment' || mayHold);
  const onRow = marking?.kind === 'competencies' ? Grader.setCompetencyComment : Grader.setCriterionComment;
  const give = { comment: onRow, wentBeyond: Grader.setWentBeyond, own: Grader.setCriterionOwn }[which];
  const write = (): unknown => give(classId, studentId, assessmentId, rowId, comment);
  return typeRowComment(cell, rowId, which, () =>
    save(cell, refusal(cell, 'levels') ?? (isThere ? null : 'not found'), write),
  );
}

/** Ticks a box or clears it, and gives the level the boxes now come to, unless the teacher picked another by hand. */
export const typeTick = (cell: Cell, rowId: RowId, checkId: CheckId, isOn: boolean): Saved =>
  tickWith(Grader.setLevel, cell, rowId, checkId, isOn);

/** The same, giving the level with `give`: the phone app has its own (phoneLevels.ts). */
export function tickWith(
  give: typeof Grader.setLevel,
  cell: Cell,
  rowId: RowId,
  checkId: CheckId,
  isOn: boolean,
): Saved {
  const { classId, studentId, assessmentId } = cell;
  const rubric = rubricOf(classId, assessmentId);
  const criterion = rubric.criteria.find(({ id }) => id === rowId);
  const isThere = criterion?.checks.some(({ id }) => id === checkId);
  const write = (): unknown => {
    const [now, before] = [keyAt(rubric, cell, rowId), ticksOf(cell)];
    Grader.setTick(classId, studentId, assessmentId, checkId, isOn);
    const next = RubricChecks.levelAfterTick(criterion, now, before, ticksOf(cell));
    if (next === now) return true;
    const level = RubricScale.toStored(rubric, next);
    return give(classId, studentId, assessmentId, rowId, level?.level ?? 0, level?.mod ?? 0);
  };
  return undoably(cell, () => save(cell, refusal(cell, 'levels') ?? (isThere ? null : 'not found'), write), rowId);
}
