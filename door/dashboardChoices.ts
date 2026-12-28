// What the Dashboard remembers: Cards or Grid with the teacher's own settings, and the rest on this device for each class.
import type { ClassChoiceKind, StudentsAs } from '../data-api/dashboardChoices.ts';
import { noteChoice } from './changes.ts';
import { keepHere, readHere } from './device.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';

export type * from '../data-api/dashboardChoices.ts';

const STUDENTS_AS = 'dashboardStudents';

export const readStudentsAs = (): StudentsAs => (layer().own?.choice(STUDENTS_AS) === 'grid' ? 'grid' : 'cards');
export const keepStudentsAs = (as: StudentsAs): void => void layer().own?.choose(STUDENTS_AS, as);

/** Today's names, so a choice made there holds here. */
const keyOf = (kind: ClassChoiceKind, classId: ClassId): string => `fv-dash-${kind}:${classId}`;

/** '' for none. */
export const readClassChoice = (kind: ClassChoiceKind, classId: ClassId): string =>
  readHere(keyOf(kind, classId)) ?? '';

export function keepClassChoice(kind: ClassChoiceKind, classId: ClassId, choice: string): void {
  keepHere(keyOf(kind, classId), choice);
  noteChoice();
}
