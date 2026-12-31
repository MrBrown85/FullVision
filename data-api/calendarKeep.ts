// What a class's calendar keeps out of sight, on this device: a module's work, one assessment, or all with no due date.
import { keepHere, readJsonHere } from './device.ts';
import { kept, noteChoice } from './changes.ts';
import { listOf, textOf } from './check.ts';
import type { AssessmentId, ChangeId, ClassId, ModuleId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import { isSame } from './same.ts';
import { remember } from './undo.ts';

export interface Hidden {
  readonly modules: readonly string[];
  readonly pieces: readonly AssessmentId[];
  /** Everything with no due date. */
  readonly isNoDue: boolean;
}

const keysOf = (classId: ClassId) => ({
  modules: `gb-assign-cal-hidden-${classId}`,
  pieces: `gb-assign-cal-hidden-pieces-${classId}`,
  isNoDue: `gb-assign-cal-nodue-${classId}`,
});

export const readHidden = kept((classId: ClassId): Hidden => {
  const keys = keysOf(classId);
  return {
    modules: listOf(readJsonHere(keys.modules)).map(textOf),
    pieces: listOf(readJsonHere(keys.pieces)).flatMap(id => (textOf(id) ? [toAssessmentId(id)] : [])),
    isNoDue: readJsonHere(keys.isNoDue) === 1,
  };
});

function keep(classId: ClassId, { modules, pieces, isNoDue }: Hidden): void {
  const keys = keysOf(classId);
  keepHere(keys.modules, JSON.stringify(modules));
  keepHere(keys.pieces, JSON.stringify(pieces));
  keepHere(keys.isNoDue, JSON.stringify(isNoDue ? 1 : null));
  noteChoice();
}

/** A module's bars. Undo doesn't cover it: its button is right there. */
export function hideModule(classId: ClassId, id: ModuleId, isHidden: boolean): void {
  const was = readHidden(classId);
  const others = was.modules.filter(each => each !== id);
  keep(classId, { ...was, modules: isHidden ? [...others, id] : others });
}

/** Hides these, or everything with no due date, or shows them, and answers with the way back. */
export function setHidden(classId: ClassId, to: Partial<Pick<Hidden, 'pieces' | 'isNoDue'>>): ChangeId {
  const was = readHidden(classId);
  const now = { ...was, ...to };
  keep(classId, now);
  return remember({
    classId,
    cell: null,
    isApart: true,
    stands: () => isSame({ ...readHidden(classId), modules: [] }, { ...now, modules: [] }),
    takeBack: () => {
      keep(classId, { ...readHidden(classId), pieces: was.pieces, isNoDue: was.isNoDue });
      return () => Boolean(setHidden(classId, to));
    },
  });
}
