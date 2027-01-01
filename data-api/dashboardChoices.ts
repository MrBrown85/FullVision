// What the Dashboard remembers: Cards or Grid with the teacher's own settings, and the rest on this device for each class.
import { noteChoice } from './changes.ts';
import { keepHere, readHere } from './device.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';

export type StudentsAs = 'cards' | 'grid';

/** comp-page: Curricular or Core. comp-span: the term or the year. inbox-view: To Grade or Roll Call. inbox-rollpiece:
 * the assessment Roll Call shows. inbox-seen: when the teacher last looked. sweep-order: the longest since observed first, or not. sweep-skipped: a day,
 * and who was skipped on it. bulletins-ticked: the reminders ticked off the iPhone's bar. grade-filter: what the
 * iPhone's Grade list is narrowed to. last-comments: the last comment written on each criterion there. */
export type ClassChoiceKind =
  | 'comp-page'
  | 'comp-span'
  | 'inbox-view'
  | 'inbox-rollpiece'
  | 'inbox-seen'
  | 'sweep-order'
  | 'sweep-skipped'
  | 'bulletins-ticked'
  | 'grade-filter'
  | 'last-comments';

const STUDENTS_AS = 'dashboardStudents';

export const readStudentsAs = (): StudentsAs => (layer().own?.choice(STUDENTS_AS) === 'grid' ? 'grid' : 'cards');

export const keepStudentsAs = (as: StudentsAs): void => void layer().own?.choose(STUDENTS_AS, as);

const COMPETENCIES_OPEN = 'dashboardCompetencies';

/** Whether Competencies stands beside the Inbox. The teacher's own choice, in every class, as the student list's is. */
export const readCompetenciesOpen = (): boolean => layer().own?.choice(COMPETENCIES_OPEN) !== false;

export const keepCompetenciesOpen = (isOpen: boolean): void => void layer().own?.choose(COMPETENCIES_OPEN, isOpen);

/** Today's names, so a choice made there holds here. */
const keyOf = (kind: ClassChoiceKind, classId: ClassId): string => `fv-dash-${kind}:${classId}`;

/** '' for none. */
export const readClassChoice = (kind: ClassChoiceKind, classId: ClassId): string =>
  readHere(keyOf(kind, classId)) ?? '';

export function keepClassChoice(kind: ClassChoiceKind, classId: ClassId, choice: string): void {
  keepHere(keyOf(kind, classId), choice);
  noteChoice();
}
