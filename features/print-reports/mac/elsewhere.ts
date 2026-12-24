// Use This Wording in My Other Classes, for the Mac app: its pages know of the open class alone.
import { readClassDetails } from '../../../data-api/classDetails.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readClassSetup, readOtherClasses, saveClassSetup } from '../../../data-api/reportSetup.ts';
import type { ClassSetup } from '../../../data-api/reportSetup.ts';
import { WORDS } from '../model/labels.ts';
import { asItIs, count, useInClasses } from '../model/panel.ts';
import type { WordedKey } from '../model/partList.ts';
import { partKey, wordedKey } from '../model/partList.ts';
import { nameOf, setWording } from '../model/setup.ts';
import { readSetup } from '../model/shown.ts';

interface ClassToUse {
  readonly id: ClassId;
  readonly name: string;
  /** It has its own words for this part, which these would replace. */
  readonly isOwn: boolean;
}

interface WordingElsewhere {
  /** "Reflection: My Learning, as it is in this class now." */
  readonly about: string;
  readonly classes: readonly ClassToUse[];
  /** Under a class with words of its own. */
  readonly replaces: string;
  /** The button, by how many are ticked: "Use in 2 Classes". */
  readonly useIn: readonly string[];
}

export const readHasOthers = (classId: ClassId): boolean => readOtherClasses(classId).length > 0;

const wordedOf = (part: string): WordedKey | null => {
  const key = partKey(part);
  return key && wordedKey(key);
};

export function readWordingElsewhere(classId: ClassId, part: string): WordingElsewhere | null {
  const key = wordedOf(part);
  if (!key) return null;
  // One that couldn't be read would lose its own setup to an empty one.
  const classes = readOtherClasses(classId).filter(({ id }) => readClassDetails(id)?.students !== null);
  return {
    replaces: WORDS.replacesTheirs,
    useIn: [0, ...classes.map((_, i) => i + 1)].map(useInClasses),
    about: asItIs(nameOf(key, { gradingStyle: 'both', hasStudentPage: false })),
    classes: classes.map(({ id, name }) => ({ id, name, isOwn: readSetup(id).wording[key] !== undefined })),
  };
}

let before: readonly { readonly id: ClassId; readonly saved: ClassSetup['saved'] }[] = [];

/** Puts this class's words in the others. Answers with what to say of it. */
export function wordingUsedIn(classId: ClassId, part: string, ids: readonly ClassId[]): string {
  const key = wordedOf(part);
  if (!key) return '';
  before = ids.map(id => ({ id, saved: readClassSetup(id).saved }));
  const words = readSetup(classId).wording[key] ?? null;
  for (const id of ids) saveClassSetup(id, setWording(readSetup(id), key, words));
  return `Used this wording in ${count(ids.length, 'other class', 'other classes')}`;
}

export function wordingTakenBack(): void {
  for (const { id, saved } of before) saveClassSetup(id, saved);
  before = [];
}
