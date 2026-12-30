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

/** Withdraws each of these whole, the newest first: for an Undo that is not a step of ⌘Z, and has its own rule for when. */
export const turnBack = (changes: readonly string[]): readonly string[] =>
  [...changes].reverse().flatMap(id => layer().changes.undo(id) ?? []);

/** Whether some of what the last of them did is as it left it. */
export const stand = (changes: readonly string[]): boolean => layer().changes.stands(changes.at(-1) ?? '');

/** The cell of a press, or that of the first in the group whose mark these changes did change. */
function changedOn(cell: RowCell | null, changes: readonly string[]): RowCell | null {
  const students = layer()
    .changes.did(changes)
    .flatMap(({ edit }) => ('student' in edit ? [edit.student] : []));
  const [first] = students;
  return cell && first && !students.includes(cell.studentId) ? { ...cell, studentId: first } : cell;
}

/** Keeps the changes one press made, oldest first. */
export function keepPress(press: Press, changes: readonly string[]): ChangeId {
  const { classId, cell, isScore, key, isApart, holds = () => true } = press;
  const at = cell && { student: cell.studentId, work: cell.assessmentId };
  const back = layer().marks.backFrom(classId, changes, at);
  let shownOn = cell;
  return remember({
    classId,
    cell,
    ...(key && { key }),
    ...(isApart && { isApart }),
    stands: () => may(classId, 'edit') && back.stands() && holds(),
    isHeld: () => Boolean(isScore && cell && isLocked(cell)),
    shownOn: () => shownOn,
    takeBack() {
      const turned = back.turn();
      const again = layer().marks.backFrom(classId, turned, at);
      shownOn = changedOn(cell, turned);
      return () => {
        if (!may(classId, 'edit') || !again.stands() || !holds()) return false;
        const done = again.turn();
        keepPress(press, done);
        shownOn = changedOn(cell, done);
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
