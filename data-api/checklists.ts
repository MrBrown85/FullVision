// Hide Checklists: whether an Advanced rubric's boxes start open in the Assignments page's cards and in the Grader. One
// choice for both, on this device.
import { noteChoice } from './changes.ts';
import './layer.ts';
import { _safeLSSet } from '../shared/data-local-copies.ts';

export function hideChecklists(isHidden: boolean): void {
  _safeLSSet('rsg-checklists', isHidden ? 'hide' : 'show');
  noteChoice();
}
