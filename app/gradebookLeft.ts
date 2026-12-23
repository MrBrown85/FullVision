// How the Gradebook was left for New Assessment, to come back to. Any other visit starts it fresh.
import type { ClassId } from '../data-api/ids.ts';
import type { Choices } from '../features/gradebook/model/sheet.ts';

let left: { readonly classId: ClassId; readonly choices: Choices } | null = null;
let back: { readonly isCreated: boolean } | null = null;

export const keepChoices = (classId: ClassId, choices: Choices): void => {
  left = { classId, choices };
  back = null;
};

/** New Assessment is going back to it, with a new column or without. */
export const noteReturn = (isCreated: boolean): void => {
  back = { isCreated };
};

/** What it opens with: `choices` when the teacher is coming back to it, and whether to show the newest column. */
export const readReturn = (classId: ClassId) => ({
  choices: back && left?.classId === classId ? left.choices : null,
  hasNew: back?.isCreated === true,
});
