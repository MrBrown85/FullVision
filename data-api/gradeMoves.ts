// Taking back what a change to an assessment did to grades. What it does is told first (gradeMoved.ts).
import { storedPiece, writePiece } from './assessmentFields.ts';
import type { Fields } from './check.ts';
import type { ChangeId, ClassId } from './ids.ts';
import { assessmentIdNow, toAssessmentId } from './ids.ts';
import { MOVED, movesOf } from './gradeMoved.ts';
import { isSame } from './same.ts';
import { lastChange, remember, undoChange } from './undo.ts';

export type { Move } from './gradeMoved.ts';
export { movesOf };

/** Puts back what moved grades, and not the rest of the save. Null when nothing did. */
export function undoneBy(classId: ClassId, before: Fields, after: Fields): (() => void) | null {
  const change = gradingOf(classId, before, after);
  return change.names.length ? () => change.stands() && change.put(before) : null;
}

/** The fields that moved grades, whether the piece still has them as saved, and putting others in their place. */
function gradingOf(classId: ClassId, before: Fields, after: Fields) {
  const names = movesOf(classId, before, after).flatMap(({ what }) => MOVED[what]);
  const now = () => assessmentIdNow(toAssessmentId(after['id']));
  return {
    names,
    put: (from: Fields) => {
      const piece = storedPiece(classId, now());
      if (!piece) return;
      const rest = Object.entries(piece).filter(([name]) => !names.includes(name));
      const back = names.flatMap(name => (name in from ? [[name, from[name]] as const] : []));
      writePiece(classId, now(), Object.fromEntries([...rest, ...back]));
    },
    stands: () => {
      const piece = storedPiece(classId, now());
      return piece !== null && names.every(name => isSame(piece[name] ?? null, after[name] ?? null));
    },
  };
}

/** Keeps the change to take back, once it is saved: only what moved grades, not the rest of the save. `also` takes back
    what else moved them, and can't be done again. Null when nothing did. */
export function undoGrading(
  classId: ClassId,
  before: Fields,
  after: Fields,
  also: (() => void) | null,
): ChangeId | null {
  const { names, put, stands } = gradingOf(classId, before, after);
  if (!names.length && !also) return null;
  remember({
    classId,
    cell: null,
    stands,
    takeBack: () => {
      also?.();
      put(before);
      return () => {
        if (!also) put(after);
        return !also;
      };
    },
  });
  return lastChange(classId);
}

/** One Undo for a change and for what followed it in other classes. */
export function undoTogether(classId: ClassId, first: ChangeId | null, elsewhere: () => void): ChangeId | null {
  remember({
    classId,
    cell: null,
    stands: () => true,
    takeBack: () => {
      elsewhere();
      if (first) undoChange(first);
      return () => false;
    },
  });
  return lastChange(classId);
}
