// Why a comment has no support line or language goal, or what the button is for: said under the pointer.
import type { LineKind } from '../../../data-api/classLines.ts';
import { readCourseName } from '../../../data-api/commentFacts.ts';
import type { LineMenu } from './classLines.ts';
import type { Desk } from './desk.ts';

export function menuTip({ place, facts }: Desk, kind: LineKind, { choices, isLeftOut }: LineMenu): string {
  const course = readCourseName(place.classId);
  const name = facts.first;
  const isAny = choices.some(({ isOn }) => isOn);
  const isUsed = choices.some(each => each.isUsed);
  if (kind === 'language') {
    if (isUsed) return `Pick the language goal for ${name}, or tick the lines you use in the class.`;
    return isAny
      ? `No language goal picked for ${name}. The comment leaves this sentence out.`
      : 'Tick the language goal lines you use in the class. Until you do, the comment leaves this sentence out.';
  }
  if (!isAny)
    return `Tick the support lines you will do in ${course}. Until you do, the comment leaves this sentence out.`;
  if (isLeftOut) return `Left out of this comment. Pick a support line for ${name}.`;
  return isUsed
    ? `Pick the support line for ${name}, or tick the lines you will do in ${course}.`
    : `None of the ticked lines fits ${name}, so the comment leaves this sentence out. Pick one for ${name}.`;
}
