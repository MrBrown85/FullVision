// Pair and group work graded two ways: the rows of it graded for each student, set from the form. How a row goes back to
// the group, and what each member then holds, is layer/each-student.ts's.
import type { Fields as Opaque } from '../data-api/check.ts';
import type { Held } from '../layer/change.ts';
import { may } from './access.ts';
import { pieceFrom } from './assessmentFields.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import { toAssessmentId, toRowId } from './ids.ts';
import { layer } from './parts.ts';
import { stand, turnBack } from './pressed.ts';

export interface EachRows {
  /** The rows graded for each student now. */
  readonly rows: readonly RowId[];
  /** The rubric's rows that are this work's already, so its rubric's own setting for them no longer matters. */
  readonly owned: readonly RowId[];
  /** False while its rubric isn't here, so a row can't be changed. */
  readonly isKnown: boolean;
}

type HeldMark = 'mark' | 'comment' | 'Went Beyond note' | 'checkboxes';

/** What a row going back to the group would do. */
export interface BackToGroup {
  /** Members with nothing on it, who take the group's. */
  readonly takes: readonly StudentId[];
  /** What they take. */
  readonly held: readonly HeldMark[];
  /** Members whose marks differ, who each keep their own. */
  readonly apart: readonly StudentId[];
}

export interface RowSetting {
  readonly rowId: RowId;
  readonly isEach: boolean;
  /** On a copy of the rubric: the first's row was graded for each student, so going back to the group moves marks. */
  readonly wasEach: boolean;
}

export interface RowsSet {
  /** Rows gone back to the group, and what that did. */
  readonly back: readonly (BackToGroup & { readonly rowId: RowId })[];
  /** Puts back every row this set, with the marks, comments and boxes it copied. Null when nothing was set. */
  readonly takeBack: (() => void) | null;
}

/** `owned`: the rubric's rows that are this work's already, so its rubric's own setting for them no longer matters. */
export const readEachRows = kept((classId: ClassId, id: AssessmentId): EachRows => {
  const piece = layer().work.read(classId, id);
  if (!piece || piece.way === 'alone' || piece.scoring === 'reading') return { rows: [], owned: [], isKnown: true };
  const rubric = piece.rubric && layer().rubrics.read(classId, piece.rubric);
  return {
    rows: piece.eachStudent.map(toRowId),
    owned: rubric ? rubric.rows.map(({ origin }) => toRowId(origin)) : [],
    isKnown: true,
  };
});

const KINDS = { level: 'mark', line: 'comment', beyond: 'Went Beyond note', tick: 'checkboxes' } as const;

const kindsOf = (held: readonly Held[]): BackToGroup['held'] => {
  const has = (['level', 'line', 'beyond', 'tick'] as const).filter(kind => held.some(({ part }) => part === kind));
  return has.length ? has.map(kind => KINDS[kind]) : ['mark'];
};

type Back = NonNullable<ReturnType<ReturnType<typeof layer>['eachStudent']['back']>>;

const asTold = ({ takes, apart, held }: Back): BackToGroup => ({
  takes: takes.map(({ student }) => student),
  held: kindsOf(held),
  apart,
});

/** Asked of the piece as the save will leave it, so the question and the save go by the same groups. Null when the row is
    with the group already. */
export function backToGroup(classId: ClassId, piece: Opaque, rowId: RowId): BackToGroup | null {
  const work = { ...pieceFrom(piece), id: toAssessmentId(piece['id']) };
  const back = work.way === 'alone' ? null : layer().eachStudent.back(classId, work, rowId);
  return back && asTold(back);
}

/** Unless one of the marks it moved has changed since. */
function takeBack(change: string): void {
  if (stand([change])) turnBack([change]);
}

/** Sets each row of the saved piece. */
export function setEachRows(classId: ClassId, id: AssessmentId, settings: readonly RowSetting[]): RowsSet {
  const isGrouped = layer().work.read(classId, id)?.way !== 'alone';
  if (!isGrouped || !may(classId, 'edit')) return { back: [], takeBack: null };
  const asked = settings.map(({ rowId, isEach }) => ({ row: rowId, isEach }));
  const { change, back } = layer().eachStudent.set(classId, id, asked);
  const moved = back.filter(({ takes, apart }) => takes.length || apart.length);
  return {
    back: moved.map(each => ({ ...asTold(each), rowId: toRowId(each.row) })),
    takeBack: change === null ? null : () => takeBack(change),
  };
}
