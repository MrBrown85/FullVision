// Which of the Assignments page's three views this device was left on. Today's page keeps the same two words.
import { noteChoice } from './changes.ts';
import './layer.ts';
import { _safeLSSet } from '../shared/data-local-copies.ts';
import { getViewPref } from '../shared/data-term-ratings.ts';

/** assess: the cards. */
export type AssignView = 'assess' | 'calendar' | 'bulk';

export function readAssignView(): AssignView {
  if (getViewPref('fv-assign-calendar') === '1') return 'calendar';
  return getViewPref('fv-assign-view') === 'list' ? 'bulk' : 'assess';
}

export function setAssignView(view: AssignView): void {
  _safeLSSet('fv-assign-calendar', view === 'calendar' ? '1' : '');
  _safeLSSet('fv-assign-view', view === 'bulk' ? 'list' : '');
  noteChoice();
}
