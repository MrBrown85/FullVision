// What work marked with levels is marked on, in full: its rubric, or its competencies. And the box ticked under a level.
import { asGroups, wordsOn } from '../layer/alone.ts';
import type { Held, MarkState } from '../layer/change.ts';
import { partKey } from '../layer/change.ts';
import { signOn } from '../layer/grades/scale.ts';
import { text } from '../layer/reads.ts';
import { PROF_CODES } from '../shared/constants.ts';
import { RubricChecks } from '../shared/rubric-checks.ts';
import { RubricScale } from '../shared/rubric-scale.ts';
import { readAssessment } from './assessments.ts';
import { kept, keptForStudent } from './changes.ts';
import { keyOf, WHOLE } from './classGrades.ts';
import { isWithGroup } from './groups.ts';
import type { AssessmentId, CheckId, ClassId, CompetencyId, RowId, RubricId, StudentId } from './ids.ts';
import { toCheckId, toRowId, toRubricId } from './ids.ts';
import type { Cell, Level, LevelNumber, Saved } from './marks.ts';
import { giveTo, readMark, refusal, rowAt, setLevel } from './marks.ts';
import { layer } from './parts.ts';
import type { WorkRubric } from './rubricOf.ts';
import { rubricOf } from './rubricOf.ts';
import { levelsInOrder } from './results.ts';
import { isOwnRow } from './rowsApart.ts';
import { markOn, saidOn } from './separate.ts';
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

/** What the boxes for comments hold. A pair's or group's are filled from one member's mark, and hold only what is the
    group's: what was written for that student alone is never in them. */
export interface Boxes {
  /** The Overall Comment's. */
  readonly comment: string;
  /** Beside it, the line for this student alone. Null for one who has none to write: not graded with a group. */
  readonly own: string | null;
  readonly rows: Marked['comments'];
}

/** Which of a row's comments. */
export type RowComment = 'comment' | 'wentBeyond' | 'own';

/** The work's rubric, '' for none. */
export const readRubricId = kept((classId: ClassId, assessmentId: AssessmentId): RubricId =>
  toRubricId(rubricOf(classId, assessmentId)?.id ?? ''),
);

function kindOf(rubric: WorkRubric | null): Marking['kind'] {
  if (!rubric) return 'competencies';
  if (rubric.style === 'single_point') return 'singlePoint';
  return rubric.style === 'advanced' && rubric.rows.some(row => RubricChecks.hasChecks(row)) ? 'advanced' : 'standard';
}

const LEVELS: readonly LevelNumber[] = [1, 2, 3, 4];

function levelsOf(classId: ClassId, rubric: WorkRubric | null): readonly MarkingLevel[] {
  const isOwn = RubricScale.has(rubric);
  const order = levelsInOrder(classId).map(({ level }) => level);
  return RubricScale.keys(rubric, order).flatMap(key => {
    const stored = RubricScale.toStored(rubric, key);
    const level = LEVELS.find(each => each === stored?.level);
    if (!stored || !level) return [];
    return {
      key,
      name: RubricScale.name(rubric, key),
      short: isOwn ? '' : (PROF_CODES[level] ?? ''),
      level,
      plusMinus: stored.mod > 0 ? 1 : stored.mod < 0 ? -1 : 0,
      countsAs: RubricScale.countsAs(rubric, key),
      takesMinus: !isOwn && signOn(level, -1) === -1,
      takesPlus: !isOwn && signOn(level, 1) === 1,
    };
  });
}

/** The four every class has, in its order. */
export const readFourLevels = kept((classId: ClassId): readonly MarkingLevel[] => levelsOf(classId, null));

function criterionRow(
  classId: ClassId,
  { id, name, words, competencies, ...boxes }: WorkRubric['rows'][number],
  keys: readonly number[],
): MarkingRow {
  const codes = layer()
    .things.list(classId, 'competency')
    .filter(each => competencies.includes(each.id))
    .map(({ code, name: whole }) => code || whole);
  const levels = keys.map(key => ({
    key,
    words: words[key] ?? '',
    checks: RubricChecks.checksAt(boxes, key).map(({ id: box, label = '' }) => ({ id: toCheckId(box), words: label })),
  }));
  return { id, name, codes: codes.filter(Boolean), words: '', levels };
}

function competencyRow(classId: ClassId, id: RowId, competency: CompetencyId | undefined, keys: readonly number[]) {
  const {
    name = 'Overall',
    code = '',
    words = 'Not linked to a competency',
  } = (competency && layer().things.read(classId, 'competency', competency)) || {};
  const levels = keys.map(key => ({ key, words: '', checks: [] }));
  return { id, name, codes: code ? [code] : [], words: words === name ? '' : (words ?? ''), levels };
}

export const readMarking = kept((classId: ClassId, assessmentId: AssessmentId): Marking | null => {
  const assessment = readAssessment(classId, assessmentId);
  if (assessment?.scoring !== 'levels') return null;
  const rubric = rubricOf(classId, assessmentId);
  const levels = levelsOf(classId, rubric);
  const keys = levels.map(({ key }) => key);
  const rows = rubric
    ? rubric.rows.map(row => criterionRow(classId, row, keys))
    : assessment.rows.map(({ id }, place) => competencyRow(classId, id, assessment.competencyIds[place], keys));
  return {
    kind: kindOf(rubric),
    name: rubric?.name ?? '',
    hasOwnLevels: RubricScale.has(rubric),
    levels,
    rows,
    takesComments: rubric !== null || (!assessment.onRubric && rows[0]?.id !== WHOLE),
  };
});

/** The boxes ticked for a student. */
export const ticksOf = (cell: Cell): CheckId[] =>
  Object.values(markOn(cell).parts).flatMap(({ part, checkbox, put }) =>
    part === 'tick' && put === true && checkbox ? [toCheckId(checkbox)] : [],
  );

const keyAt = (rubric: WorkRubric | null, cell: Cell, rowId: RowId): number => {
  const now = readMark(cell).levels[rowId];
  return now ? RubricScale.fromStored(rubric, now.level, now.plusMinus) : 0;
};

/** Which part of a mark holds each. */
const PARTS = { comment: 'line', wentBeyond: 'beyond', own: 'own' } as const;

function commentsOn({ parts }: MarkState, rowId: RowId): RowComments {
  const said = (which: RowComment): string => {
    const held = Object.values(parts).find(
      ({ part, criterion, competency }) => part === PARTS[which] && (criterion ?? competency) === keyOf(rowId),
    );
    return text(held?.put);
  };
  return { comment: said('comment'), wentBeyond: said('wentBeyond'), own: said('own') };
}

export const readMarked = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Marked => {
    const cell = { classId, studentId, assessmentId };
    const rubric = rubricOf(classId, assessmentId);
    const given = Object.keys(readMark(cell).levels).map(toRowId);
    const rows = readAssessment(classId, assessmentId)?.rows ?? [];
    return {
      keys: Object.fromEntries(given.map(id => [id, keyAt(rubric, cell, id)])),
      ticked: ticksOf(cell),
      comments: Object.fromEntries(rows.map(({ id }) => [id, commentsOn(markOn(cell), id)])),
    };
  },
);

export const readBoxes = keptForStudent((classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Boxes => {
  const cell = { classId, studentId, assessmentId };
  const isTheirs = ({ criterion, competency }: Held): boolean => {
    const row = criterion ?? competency;
    return row !== undefined && isOwnRow(cell, toRowId(row));
  };
  const isInGroup = isWithGroup(cell);
  const mark = isInGroup ? asGroups(saidOn(cell), held => !isTheirs(held)) : markOn(cell);
  const rows = readAssessment(classId, assessmentId)?.rows ?? [];
  const rowOf = (id: RowId): RowComments => {
    const said = commentsOn(mark, id);
    const earlier = isInGroup ? aloneOn(cell, id).map(({ words }) => words) : [];
    return { ...said, own: [said.own, ...earlier].filter(Boolean).join('\n\n') };
  };
  return {
    comment: text(mark.parts['comment/']?.put),
    own: isInGroup ? (wordsOn(saidOn(cell).parts, 'comment/').own ?? '') : null,
    rows: Object.fromEntries(rows.map(({ id }) => [id, rowOf(id)])),
  };
});

/** What was written on a group's row for this student alone before the row was the group's: it stands with the group's own
    comment, and shows on the line for this student. */
function aloneOn(cell: Cell, rowId: RowId) {
  if (isOwnRow(cell, rowId)) return [];
  const { parts } = saidOn(cell);
  return (['line', 'beyond'] as const).flatMap(part => {
    const { own: words } = wordsOn(parts, partKey({ part, ...rowAt(cell, rowId) }));
    return words === null ? [] : [{ part, words }];
  });
}

/** Gives a row a level, with its + or −, or clears it. */
export const giveRowLevel = (cell: Cell, rowId: RowId, level: Level | null): Saved =>
  undoably(cell, () => setLevel(cell, rowId, level), rowId);

/** Saves a comment on a row, or with '' takes it off. The row's level stays as it is. */
export function giveRowComment(cell: Cell, rowId: RowId, which: RowComment, comment: string): Saved {
  const marking = readMarking(cell.classId, cell.assessmentId);
  const isRow = marking?.takesComments && marking.rows.some(({ id }) => id === rowId);
  // One of a group can hold any of them on a row, from before it was their own.
  const isHeld = marking?.kind === 'singlePoint' && which === 'wentBeyond';
  // On a group's row, a line for one student alone. Someone who has one can always change it.
  const isAlone = which === 'own' && (isWithGroup(cell) || commentsOn(markOn(cell), rowId).own !== '');
  const earlier = which === 'own' && isWithGroup(cell) ? aloneOn(cell, rowId) : [];
  const takesOwn = marking?.kind !== 'competencies';
  const mayHold = isHeld || earlier.length > 0 || (takesOwn && (isAlone || isOwnRow(cell, rowId)));
  const isThere = isRow && (which === 'comment' || mayHold);
  const why = refusal(cell, 'levels') ?? (isThere ? null : 'not found');
  const at = rowAt(cell, rowId);
  // Changed, those words are on the line for them, or where the row has none stay in its comment.
  const whose = 'student' as const;
  const moved = earlier.map(({ part }, i) => ({ part, ...at, put: takesOwn || i ? null : comment, whose }));
  const given = which === 'own' && !takesOwn ? [] : [{ part: PARTS[which], ...at, put: comment }];
  return typeRowComment(cell, rowId, which, () => giveTo(cell, why, [...given, ...moved]));
}

/** Ticks a box or clears it, and gives the level the boxes now come to, unless the teacher picked another by hand. */
export function typeTick(cell: Cell, rowId: RowId, checkId: CheckId, isOn: boolean): Saved {
  const rubric = rubricOf(cell.classId, cell.assessmentId);
  const row = rubric?.rows.find(({ id }) => id === rowId);
  const isThere = row?.checks.some(({ id }) => id === checkId);
  const why = refusal(cell, 'levels') ?? (isThere ? null : 'not found');
  const [now, before] = [keyAt(rubric, cell, rowId), ticksOf(cell)];
  const after = isOn ? [...before, checkId] : before.filter(id => id !== checkId);
  const next = RubricChecks.levelAfterTick(row, now, before, after);
  const to = RubricScale.toStored(rubric, next);
  const level = next === now ? [] : [{ part: 'level' as const, ...rowAt(cell, rowId), put: to && toPut(to) }];
  return undoably(cell, () => giveTo(cell, why, [{ part: 'tick', checkbox: checkId, put: isOn }, ...level]), rowId);
}

const toPut = ({ level, mod }: { readonly level: number; readonly mod: number }) => ({ level, sign: mod });
