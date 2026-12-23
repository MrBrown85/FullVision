// The block choices on Details: none, a school's lettered blocks, or a label typed beside them.
import { LABELS } from './labels.ts';

const CHOICES = ['', 'A', 'B', 'C', 'D', 'E', 'X'];

export const BLOCKS = CHOICES.map(id => ({ id, name: id || LABELS.none }));
export interface BlockChoice {
  readonly id: string;
  readonly name: string;
}

export function blockChoices(): readonly BlockChoice[] {
  return BLOCKS;
}

/** The most a typed block keeps. */
export function longestBlock(): number {
  return 24;
}

/** What the box beside the choices holds: a block that isn't one of them. */
export function otherBlock(block: string): string {
  return CHOICES.includes(block) ? '' : block;
}

/** The choice shown as on. Typing beside them lets it go, and it comes back if that is emptied. */
export function blockChosen(block: string, typedBeside: string): string {
  return typedBeside.trim() || (CHOICES.includes(block) ? block : '');
}
