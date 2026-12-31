// Hide Checklists: whether an Advanced rubric's boxes start open in the Assignments page's cards and in the Grader. One
// choice for both, on this device.
import { keepHere } from './device.ts';
import { noteChoice } from './changes.ts';

export function hideChecklists(isHidden: boolean): void {
  keepHere('rsg-checklists', isHidden ? 'hide' : 'show');
  noteChoice();
}
