// Which of the Assignments page's three views this device was left on. Today's page keeps the same two words.
import { keepHere, readHere } from './device.ts';
import { noteChoice } from './changes.ts';

/** assess: the cards. */
export type AssignView = 'assess' | 'calendar' | 'bulk';

export function readAssignView(): AssignView {
  if (readHere('fv-assign-calendar') === '1') return 'calendar';
  return readHere('fv-assign-view') === 'list' ? 'bulk' : 'assess';
}

export function setAssignView(view: AssignView): void {
  keepHere('fv-assign-calendar', view === 'calendar' ? '1' : '');
  keepHere('fv-assign-view', view === 'bulk' ? 'list' : '');
  noteChoice();
}
