// How a class's reports are set up, kept with the class.
import type { Fields as Opaque } from '../data-api/check.ts';
import { fieldsOf } from '../data-api/check.ts';
import { passOn } from '../data-api/passOn.ts';
import type { Named } from '../data-api/reportKept.ts';
import { classSetupIn, withSetup } from '../data-api/reportKept.ts';
import type { Fields } from '../layer/fields.ts';
import { may } from './access.ts';
import { kept } from './changes.ts';
import { readPicker } from './classes.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';

export type OptionValue = string | number | boolean;

/** The rows a teacher took off, by part. Today's app keeps competencies and habits by the name they print, and pieces of
 * work by id. `removedIds` has them all by id, so one renamed since stays off. Today's app drops it when it saves, and
 * then the names are the newer of the two. */
export interface LeftOff {
  readonly removed: Named<readonly string[]>;
  readonly removedIds: Named<readonly string[]>;
}

/** What is changed for one student. */
export interface StudentChanges extends LeftOff {
  readonly on: readonly string[];
  readonly off: readonly string[];
}

/** A statement to rate, with the line under it, under a heading. */
export interface Statement {
  readonly label: string;
  readonly prompt: string;
  readonly group: string;
}

/** The words of a reflection, or of the Parent / Guardian Response. What a form has no use for is left out. */
export interface Wording {
  readonly title?: string;
  readonly intro?: string;
  readonly scale?: readonly string[];
  readonly items?: readonly Statement[];
  readonly checkHead?: string;
  readonly checks?: readonly string[];
  readonly fields?: readonly string[];
  readonly open?: readonly string[];
}

export interface SavedSetup extends LeftOff {
  /** Which of the four it started from, '' for the teacher's own. */
  readonly setup: string;
  readonly parts: readonly string[];
  readonly feedback: { readonly rubrics: boolean; readonly comments: boolean; readonly observations: boolean };
  readonly options: Named<Named<OptionValue>>;
  /** How many writing lines a part has. */
  readonly lines: Named<number>;
  readonly titles: Named<string>;
  readonly wording: Named<Wording>;
  readonly perStudent: Named<StudentChanges>;
}

/** What a class saved before reports were one list of parts, as it is: features/print-reports/model/oldSetup.ts reads it. */
interface OldSetup {
  /** The Quick Report's choices. */
  readonly quick: Opaque | null;
  /** A form built block by block, if the class prints it. */
  readonly form: Opaque | null;
}

export interface ClassSetup {
  /** Null until something is changed: the class still has the old one, or none. */
  readonly saved: SavedSetup | null;
  readonly old: OldSetup;
}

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
