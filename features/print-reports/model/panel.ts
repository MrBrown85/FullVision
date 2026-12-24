// What the panel says of each part: its small line, and the words for what a change did.
import type { Fit } from './fit.ts';
import type { ClassKind, PartKey } from './partList.ts';
import { wordedKey } from './partList.ts';
import { isAtFoot, isPartOn, nameOf } from './setup.ts';
import type { SavedSetup } from '../../../data-api/reportSetup.ts';
import type { StudentId } from '../../../data-api/ids.ts';

export interface OnScreen {
  readonly id: StudentId;
  readonly shortName: string;
}

export const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Over the classes a form's words can go to, and on the button. */
export const asItIs = (part: string): string => `${part}, as it is in this class now.`;
export const useInClasses = (n: number): string => `Use in ${count(n, 'Class', 'Classes')}`;

/** How many rows of a part are left off, by the class and by the student on screen. */
const offCount = (setup: SavedSetup, key: PartKey, id: StudentId | undefined): number =>
  new Set([...(setup.removed[key] ?? []), ...((id && setup.perStudent[id]?.removed[key]) ?? [])]).size;

/** What is different about a part, under its name. `scope`: whether changes are for the student on screen. */
export function partNote(
  setup: SavedSetup,
  key: PartKey,
  kind: ClassKind,
  shown: OnScreen | null,
  scope: StudentId | null,
): string {
  const own = shown && setup.perStudent[shown.id];
  const isOn = isPartOn(setup, key, scope);
  const isClassOn = setup.parts.includes(key);
  const left = isOn ? offCount(setup, key, shown?.id) : 0;
  const isPieces = key === 'assessments';
  const [one, many] = isPieces ? ['assessment left off', 'assessments left off'] : ['row left off', 'rows left off'];
  const worded = wordedKey(key);
  return [
    // It stops being theirs alone once the class has the part too.
    own?.on.includes(key) && !isClassOn && `For ${shown?.shortName} only`,
    own?.off.includes(key) && !scope && `Off for ${shown?.shortName}`,
    left > 0 && count(left, one ?? '', many ?? ''),
    setup.titles[key] && `Prints as “${setup.titles[key]}”`,
    worded && setup.wording[worded] && 'Your wording',
    key === 'parent-response' && isOn && (isAtFoot(setup) ? 'At the bottom of the last page' : 'After the part above'),
    key === 'proficiency' &&
      isOn &&
      isPartOn(setup, 'course-grade', scope) &&
      `Overall prints under ${nameOf('course-grade', kind)}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** "3 students have none", '' when everyone has a comment or it isn't known yet. */
export function withoutComment(fits: readonly Fit[], isWhole: boolean): string {
  const none = fits.filter(({ hasNoComment }) => hasNoComment).length;
  return isWhole && none ? count(none, 'student has none', 'students have none') : '';
}

/** Said to a screen reader after a part is moved: "Attendance, 3 of 7 on the report." */
export const placeWords = (keys: readonly PartKey[], key: PartKey, kind: ClassKind): string =>
  `${nameOf(key, kind)}, ${keys.indexOf(key) + 1} of ${keys.length} on the report.`;
