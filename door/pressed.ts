// A press on the new layer, kept so that undo.ts can take it back and do it again.
import type { Cell, Saved } from '../data-api/marks.ts';
import type { RowCell } from '../data-api/typed.ts';
import { remember } from '../data-api/undo.ts';
import { isWithheld } from '../layer/limits.ts';
import type { Give } from '../layer/limits.ts';
import { may } from './access.ts';
import type { ChangeId, ClassId } from './ids.ts';
import { layer } from './parts.ts';
import { markOn } from './separate.ts';

interface Press {
  readonly classId: ClassId;
  /** Where, when it was one cell. */
  readonly cell: RowCell | null;
  /** Changed a score: while the cell is Missing or Excused it waits its turn. */
  readonly isScore?: boolean;
  /** Names what a menu can also take back by itself. */
  readonly key?: string;
  /** Only its own message takes it back. */
  readonly isApart?: true;
  /** What else has to hold for it to be taken back. */
  readonly holds?: () => boolean;
}

export const isLocked = (cell: Cell): boolean => isWithheld(markOn(cell));

/** Undoes each of these, the newest first, and answers with the changes that did. */
export const turnBack = (changes: readonly string[]): readonly string[] =>
  [...changes].reverse().flatMap(id => layer().changes.undo(id) ?? []);

/** Whether everything the last of them did is as it left it, or some of it. */
export const stand = (changes: readonly string[]): boolean => layer().changes.stands(changes.at(-1) ?? '');

/** Keeps the changes one press made, oldest first. */
export function keepPress(press: Press, changes: readonly string[]): ChangeId {
  const { classId, cell, isScore, key, isApart, holds = () => true } = press;
  const canTurn = (ids: readonly string[]): boolean => may(classId, 'edit') && stand(ids) && holds();
  return remember({
    classId,
    cell,
    ...(key && { key }),
    ...(isApart && { isApart }),
    stands: () => canTurn(changes),
    isHeld: () => Boolean(isScore && cell && isLocked(cell)),
    takeBack() {
      const back = turnBack(changes);
      return () => {
        if (!canTurn(back)) return false;
        keepPress(press, turnBack(back));
        return true;
      };
    },
  });
}

const WHY = { locked: 'locked', 'not here': 'not found', 'not possible': 'not a possible mark' } as const;
/** What the press being put together has made. Null between presses: a save with no Undo of its own is nobody's. */
let made: string[] | null = null;

/** Gives one student's marks on one piece. */
export function give(cell: Cell, gives: readonly Give[]): Saved {
  const { refused, change } = layer().marks.give(cell.classId, gives);
  return saidOf(change, refused[0]?.why);
}

/** Takes the score off, with a rubric's ticks and each row's own comments. */
export function clear(cell: Cell): Saved {
  const at = { student: cell.studentId, work: cell.assessmentId };
  const { refused, change } = layer().marks.clear(cell.classId, [at], 'score');
  return saidOf(change, refused[0]?.why);
}

/** Graded on their own, or with their group again: on the whole work, or one row of it. */
export function separate(cell: Cell, isApart: boolean, row: Row = {}): Saved {
  const at = { student: cell.studentId, work: cell.assessmentId };
  const { refused, change } = layer().marks.separate(cell.classId, at, isApart, row);
  return saidOf(change, refused[0]?.why);
}
type Row = { readonly criterion?: string; readonly competency?: string };

function saidOf(change: string | null, why: keyof typeof WHY | undefined): Saved {
  if (change) made?.push(change);
  return why ? { saved: false, why: WHY[why] } : { saved: true };
}

/** Saves, and answers with the changes it made that a teacher can see. */
export function changesOf(write: () => Saved): { readonly saved: Saved; readonly changes: readonly string[] } {
  const changes: string[] = [];
  made = changes;
  try {
    return { saved: write(), changes };
  } finally {
    made = null;
  }
}
