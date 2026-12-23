// The block choices on Details: none, a school's lettered blocks, or a label typed beside them.
import { LABELS } from './labels.ts';

const CHOICES = ['', 'A', 'B', 'C', 'D', 'E', 'X'];

export const BLOCKS = CHOICES.map(id => ({ id, name: id || LABELS.none }));
/** The most a typed block keeps. */
export const LONGEST_BLOCK = 24;

/** What the box beside the choices holds: a block that isn't one of them. */
export const otherBlock = (block: string): string => (CHOICES.includes(block) ? '' : block);

/** The choice shown as on. Typing beside them lets it go, and it comes back if that is emptied. */
export const blockChosen = (block: string, typedBeside: string): string =>
  typedBeside.trim() || (CHOICES.includes(block) ? block : '');
