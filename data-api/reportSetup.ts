// How a class's reports are set up: which parts are on, in what order, and every choice made in them. Kept on the class,
// under the shape today's Print Reports has, so either app opens what the other saved. What each key means is the page's
// (features/print-reports/model/setup.ts). This file checks that each value is of its kind, and saves it.
import { may } from './access.ts';
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import { passOn } from './passOn.ts';
import './layer.ts';
import { getReportConfig, saveReportConfig } from '../shared/data-term-ratings.ts';
import { readPicker } from './classes.ts';

export type OptionValue = string | number | boolean;
type Named<T> = Readonly<Record<string, T>>;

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

const namedOf = <T>(value: unknown, read: (each: unknown) => T): Named<T> =>
  Object.fromEntries(Object.entries(fieldsOf(value)).map(([key, each]) => [key, read(each)]));

const textsOf = (value: unknown): readonly string[] => listOf(value).map(textOf).filter(Boolean);

const optionsOf = (value: unknown): Named<OptionValue> =>
  Object.fromEntries(
    Object.entries(fieldsOf(value)).flatMap(([key, each]) =>
      typeof each === 'string' || typeof each === 'number' || typeof each === 'boolean' ? [[key, each]] : [],
    ),
  );

const leftOffOf = (row: Fields): LeftOff => ({
  removed: namedOf(row['removed'], textsOf),
  removedIds: namedOf(row['removedIds'], textsOf),
});

function statementOf(value: unknown): Statement {
  if (typeof value === 'string') return { label: value, prompt: '', group: '' };
  const { label, prompt, group } = fieldsOf(value);
  return { label: textOf(label), prompt: textOf(prompt), group: textOf(group) };
}

function wordingOf(value: unknown): Wording {
  const row = fieldsOf(value);
  const words = (key: string) => (typeof row[key] === 'string' ? { [key]: textOf(row[key]) } : {});
  const list = (key: string) => (Array.isArray(row[key]) ? { [key]: listOf(row[key]).map(textOf) } : {});
  return {
    ...words('title'),
    ...words('intro'),
    ...list('scale'),
    ...(Array.isArray(row['items']) && { items: listOf(row['items']).map(statementOf) }),
    ...words('checkHead'),
    ...list('checks'),
    ...list('fields'),
    ...list('open'),
  };
}

function setupOf(value: unknown): SavedSetup {
  const row = fieldsOf(value);
  const feedback = fieldsOf(row['feedback']);
  return {
    setup: textOf(row['setup']),
    parts: textsOf(row['parts']),
    feedback: {
      rubrics: Boolean(feedback['rubrics']),
      comments: Boolean(feedback['comments']),
      observations: Boolean(feedback['observations']),
    },
    options: namedOf(row['options'], optionsOf),
    lines: namedOf(row['lines'], each => numberOf(each) ?? 0),
    titles: namedOf(row['titles'], textOf),
    wording: namedOf(row['wording'], wordingOf),
    perStudent: namedOf(row['perStudent'], each => {
      const student = fieldsOf(each);
      return { on: textsOf(student['on']), off: textsOf(student['off']), ...leftOffOf(student) };
    }),
    ...leftOffOf(row),
  };
}

const fieldsOrNull = (value: unknown): Fields | null =>
  typeof value === 'object' && value !== null ? fieldsOf(value) : null;

/** From all that is kept of a class's reports. */
export function classSetupIn(config: Fields): ClassSetup {
  const [quick, form] = [fieldsOrNull(config['gradeReport']), fieldsOrNull(config['form'])];
  const mode = config['progressMode'];
  const isBuilt = form !== null && (mode === 'build' || (mode !== 'grade' && !quick));
  return {
    saved: config['one'] ? setupOf(config['one']) : null,
    old: { quick, form: isBuilt ? form : null },
  };
}

export const readClassSetup = kept((classId: ClassId): ClassSetup => classSetupIn(fieldsOf(getReportConfig(classId))));

/** All that is to be kept of them once the setup is this one. */
export function withSetup(config: Fields, setup: SavedSetup | null): Fields {
  const { one: _was, ...others } = config;
  // `v`: today's app has it on every setup it saves.
  return setup ? { ...others, one: { v: 1, ...setup } } : others;
}

/** Null puts back what the class had before anything was changed. Everything else kept with the class's reports stays. */
export function saveClassSetup(classId: ClassId, setup: SavedSetup | null): void {
  if (!may(classId, 'edit')) return;
  passOn('saveClassSetup', classId, setup);
  saveReportConfig(classId, withSetup(fieldsOf(getReportConfig(classId)), setup));
}

/** The teacher's other classes, without the archived ones. */
export const readOtherClasses = kept((classId: ClassId) => readPicker(classId).filter(({ id }) => id !== classId));
