// What the Dashboard remembers: Cards or Grid with the teacher's own settings, and the rest on this device for each class.
// The iPhone's Sweep, Bulletins and Grade keep their own there too.
// The names are today's page's, so a choice made there holds here.
import { noteChoice } from './changes.ts';
import { fieldsOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { _safeLSSet } from '../shared/data-local-copies.ts';
import { getDashboardPrefs, getViewPref, saveDashboardPrefs } from '../shared/data-term-ratings.ts';

export type StudentsAs = 'cards' | 'grid';

export const readStudentsAs = (): StudentsAs =>
  fieldsOf(getDashboardPrefs())['studentView'] === 'grid' ? 'grid' : 'cards';

export function keepStudentsAs(studentView: StudentsAs): void {
  saveDashboardPrefs({ studentView });
  noteChoice();
}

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

const keyOf = (kind: ClassChoiceKind, classId: ClassId): string => `fv-dash-${kind}:${classId}`;

/** '' for none. */
export const readClassChoice = (kind: ClassChoiceKind, classId: ClassId): string =>
  textOf(getViewPref(keyOf(kind, classId)));

export function keepClassChoice(kind: ClassChoiceKind, classId: ClassId, choice: string): void {
  _safeLSSet(keyOf(kind, classId), choice);
  noteChoice();
}
