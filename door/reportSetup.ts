// How a class's reports are set up, kept with the class.
import { fieldsOf } from '../data-api/check.ts';
import { passOn } from '../data-api/passOn.ts';
import type { ClassSetup, SavedSetup } from '../data-api/reportSetup.ts';
import { classSetupIn, withSetup } from '../data-api/reportSetup.ts';
import type { Fields } from '../layer/fields.ts';
import { may } from './access.ts';
import { kept } from './changes.ts';
import { readPicker } from './classes.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';

export type * from '../data-api/reportSetup.ts';

/** All that is kept of a class's reports: how they print, and the lines its comments share. */
export const keptSetup = (classId: ClassId) => fieldsOf(layer().things.read(classId, 'class', classId)?.reportSetup);

export const readClassSetup = kept((classId: ClassId): ClassSetup => classSetupIn(keptSetup(classId)));

export function keepSetup(classId: ClassId, all: ReturnType<typeof keptSetup>): void {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- plain data: it came from storage, or from the page's own choices
  layer().things.set(classId, 'class', classId, { reportSetup: all as Fields<'class'>['reportSetup'] });
}

/** Null puts back what the class had before anything was changed. Everything else kept with the class's reports stays. */
export function saveClassSetup(classId: ClassId, setup: SavedSetup | null): void {
  if (!may(classId, 'edit')) return;
  passOn('saveClassSetup', classId, setup);
  keepSetup(classId, withSetup(keptSetup(classId), setup));
}

/** The teacher's other classes, without the archived ones. */
export const readOtherClasses = kept((classId: ClassId) => readPicker(classId).filter(({ id }) => id !== classId));
