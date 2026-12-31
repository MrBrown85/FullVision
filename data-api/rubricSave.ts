// Saving a whole rubric, and copying one. Marks are kept under the first rubric's rows, which a copy's lead back to, so
// work put on the copy has them already.
import { may } from './access.ts';
import type { AssessmentId, ChangeId, ClassId, RowId, RubricId } from './ids.ts';
import { anotherId, toCompetencyId, toCriterionId } from './ids.ts';
import { learnFrom } from './levelWording.ts';
import { layer } from './parts.ts';
import { keepPress } from './pressed.ts';
import type { WholeRubric } from './wholeRubric.ts';
import { newRubricId, readRowsScored, readWholeRubric } from './wholeRubric.ts';

/** Which part of the first each part of a copy came from, by the copy's own ids. */
export interface CopiedFrom {
  readonly rows: Readonly<Record<string, string>>;
  readonly boxes: Readonly<Record<string, string>>;
}

export interface RubricCopy {
  readonly rubric: WholeRubric;
  readonly from: CopiedFrom;
}

/** A copy for the same class, linked to nothing. Its rows and boxes go by the first's. */
export function copyRubric(rubric: WholeRubric, name: string): RubricCopy {
  const itself = (ids: readonly string[]) => Object.fromEntries(ids.map(id => [id, id]));
  return {
    rubric: { ...rubric, id: newRubricId(), name, copyGroup: '' },
    from: {
      rows: itself(rubric.rows.map(({ id }) => id)),
      boxes: itself(rubric.rows.flatMap(({ boxes }) => boxes.map(({ id }) => id))),
    },
  };
}

type Kept = NonNullable<Parameters<ReturnType<typeof layer>['rubrics']['save']>[1]>;

type KeptRow = Kept['rows'][number];

type Row = WholeRubric['rows'][number];

/** The id of a row or a box: the one it has in this rubric, else its own, unless another rubric's has that. */
const idFor = <T extends string>(origin: T, own: T | undefined, isTaken: boolean): T =>
  own ?? (isTaken ? anotherId(origin) : origin);

function boxesAsKept(classId: ClassId, { boxes }: Row, had: KeptRow | undefined): KeptRow['boxes'] {
  const { things } = layer();
  return boxes.map(({ id: origin, level, label }) => {
    const own = had?.boxes.find(each => each.origin === origin)?.id;
    return { id: idFor(origin, own, things.read(classId, 'checkbox', origin) !== null), origin, level, label };
  });
}

/** A row it has already stays the same row. One another rubric of the class has is a copy of that one, and any other is
    new. */
function rowAsKept(classId: ClassId, row: Row, had: Kept | null): KeptRow {
  const origin = toCriterionId(row.id);
  const own = had?.rows.find(each => each.origin === origin);
  const { name, words, points, weight, comments, isEach } = row;
  return {
    id: idFor(origin, own?.id, layer().things.read(classId, 'criterion', origin) !== null),
    origin,
    name,
    words,
    points,
    weight,
    comments,
    isEach,
    competencies: row.tagIds.map(toCompetencyId),
    boxes: boxesAsKept(classId, row, own),
  };
}

function asKept(classId: ClassId, { id, name, style, comments, ...rubric }: WholeRubric): Kept {
  const had = layer().rubrics.read(classId, id);
  return {
    id,
    name,
    style,
    comments,
    levels:
      rubric.levels && rubric.levels.map(({ k, name: called, level, mod }) => ({ k, name: called, level, sign: mod })),
    competencies: rubric.tagIds.map(toCompetencyId),
    copyGroup: rubric.copyGroup || null,
    rows: rubric.rows.map(row => rowAsKept(classId, row, had)),
  };
}

/** The last change each rubric had from here. */
const lastSaved = new Map<RubricId, string>();

/** Saves it, new or in place of the one with its id. */
export function saveRubricBehind(classId: ClassId, rubric: WholeRubric): void {
  if (!may(classId, 'edit')) return;
  learnFrom(classId, rubric);
  const change = layer().rubrics.save(classId, asKept(classId, rubric));
  if (change) lastSaved.set(rubric.id, change);
}

/** The same, and answers with what was saved. */
export async function saveRubric(classId: ClassId, rubric: WholeRubric): Promise<WholeRubric> {
  saveRubricBehind(classId, rubric);
  return Promise.resolve(readWholeRubric(classId, rubric.id) ?? rubric);
}

/** Nothing to do: a copy's marks are the first's. */
export const moveScoresTo = (_classId: ClassId, _id: AssessmentId, _copy: RubricCopy, _saved: WholeRubric): void =>
  undefined;

/** Keeps the last change to a rubric to take back. Not after a row added since has been scored: that score would no
    longer show. */
export function undoRubric(classId: ClassId, was: WholeRubric): ChangeId | null {
  const change = lastSaved.get(was.id);
  if (!change) return null;
  const had: readonly RowId[] = was.rows.map(({ id }) => id);
  const holds = () =>
    Object.entries(readRowsScored(classId, was.id)).every(([id, count]) => !count || had.some(row => row === id));
  return keepPress({ classId, cell: null, holds }, [change]);
}
