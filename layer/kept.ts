// What was worked out from a class, kept until anything in the class changes: a page asks the same of it thousands of times.
import type { Changes } from './changes.ts';
import type { ClassId } from './ids.ts';

/** Answers with what `make` made the first time `about` was asked of the class as it is now. Only for what comes from the
    class's own changes: nothing by the clock, nor of another class. */
export type Keep = <T>(classId: ClassId, about: string, make: () => T) => T;

export function openKept(changes: Pick<Changes, 'keys'>): Keep {
  // The list of keys is another one after every change (changes.ts).
  const classes = new WeakMap<readonly string[], Map<string, unknown>>();
  return <T>(classId: ClassId, about: string, make: () => T): T => {
    const keys = changes.keys(classId);
    const made = classes.get(keys) ?? new Map<string, unknown>();
    classes.set(keys, made);
    if (!made.has(about)) made.set(about, make());
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- made above, for this same question
    return made.get(about) as T;
  };
}
