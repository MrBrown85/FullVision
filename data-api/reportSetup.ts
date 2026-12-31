// How a class's reports are set up: which parts are on, in what order, and every choice made in them. Kept on the class,
// under the shape today's Print Reports has, so either app opens what the other saved. What each key means is the page's
// (features/print-reports/model/setup.ts). This file checks that each value is of its kind, and saves it.
import { may } from './access.ts';
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf } from './check.ts';
import type { ClassId } from './ids.ts';
import { passOn } from './passOn.ts';
import './layer.ts';
import { getReportConfig, saveReportConfig } from '../shared/data-term-ratings.ts';
import { readPicker } from './classes.ts';
import { classSetupIn, withSetup } from './reportKept.ts';
import type { Named } from './reportKept.ts';

export { classSetupIn, withSetup } from './reportKept.ts';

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
  readonly quick: Fields | null;
  /** A form built block by block, if the class prints it. */
  readonly form: Fields | null;
}

export interface ClassSetup {
  /** Null until something is changed: the class still has the old one, or none. */
  readonly saved: SavedSetup | null;
  readonly old: OldSetup;
}

export const readClassSetup = kept((classId: ClassId): ClassSetup => classSetupIn(fieldsOf(getReportConfig(classId))));

/** Null puts back what the class had before anything was changed. Everything else kept with the class's reports stays. */
export function saveClassSetup(classId: ClassId, setup: SavedSetup | null): void {
  if (!may(classId, 'edit')) return;
  passOn('saveClassSetup', classId, setup);
  saveReportConfig(classId, withSetup(fieldsOf(getReportConfig(classId)), setup));
}

/** The teacher's other classes, without the archived ones. */
export const readOtherClasses = kept((classId: ClassId) => readPicker(classId).filter(({ id }) => id !== classId));
