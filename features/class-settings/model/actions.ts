// The Class Actions menu, and what Duplicate Class asks and answers.
import { may } from '../../../data-api/access.ts';
import { kept } from '../../../data-api/changes.ts';
import { readClassDetails } from '../../../data-api/classDetails.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { NewClassAnswer, NewClassProblem } from '../../../data-api/makeClass.ts';
import type { BlockChoice } from './blocks.ts';
import { blockChoices } from './blocks.ts';
import { LABELS } from './labels.ts';

/** duplicate: `askDuplicate`, then `duplicateClass`. backup: `classBackup`. archive and unarchive: `setArchived`, at
    once. */
type ClassActionId = 'duplicate' | 'backup' | 'archive' | 'unarchive' | 'delete';
type ActionIcon = 'copy' | 'download' | 'archive' | 'trash';

interface ClassAction {
  readonly id: ClassActionId;
  readonly name: string;
  readonly icon: ActionIcon;
  /** Drawn in red. */
  readonly isDanger: boolean;
  /** A line goes above it. */
  readonly startsGroup: boolean;
}

export interface ClassMenu {
  readonly actions: readonly ClassAction[];
  /** Under them. '' for none. */
  readonly note: string;
}

const PLAIN = { isDanger: false, startsGroup: false };
const FIRST: readonly ClassAction[] = [
  { ...PLAIN, id: 'duplicate', name: LABELS.duplicateClass, icon: 'copy' },
  { ...PLAIN, id: 'backup', name: LABELS.downloadBackup, icon: 'download' },
];
const IN_USE: readonly ClassAction[] = [
  ...FIRST,
  { id: 'archive', name: LABELS.archiveClass, icon: 'archive', isDanger: true, startsGroup: true },
];
const ARCHIVED: readonly ClassAction[] = [
  ...FIRST,
  { ...PLAIN, id: 'unarchive', name: LABELS.unarchiveClass, icon: 'archive', startsGroup: true },
  { ...PLAIN, id: 'delete', name: LABELS.deleteClass, icon: 'trash', isDanger: true },
];

export function classMenu(isArchived: boolean): ClassMenu {
  return isArchived ? { actions: ARCHIVED, note: '' } : { actions: IN_USE, note: LABELS.deleteOnceArchived };
}

/** Null for a teacher who can't change the class. */
export const readClassMenu = kept((classId: ClassId): ClassMenu | null => {
  const of = readClassDetails(classId);
  return of && may(classId, 'manage') ? classMenu(of.archived) : null;
});

/** Duplicate's box. Its block choices are Details': `blockChosen` says which is on. */
export interface DuplicateBox {
  readonly title: string;
  readonly words: string;
  readonly blockLabel: string;
  readonly blocks: readonly BlockChoice[];
  readonly yes: string;
}

export function askDuplicate(classId: ClassId): DuplicateBox | null {
  const name = readClass(classId)?.name;
  if (name === undefined) return null;
  return {
    title: `Duplicate ${name}`,
    words: LABELS.aboutDuplicate,
    blockLabel: LABELS.blockForNew,
    blocks: blockChoices(),
    yes: LABELS.duplicate,
  };
}

const SAYS: Readonly<Record<NewClassProblem, string>> = {
  'needs connection': LABELS.needsConnection,
  'not allowed': LABELS.cantChange,
  'not loaded': LABELS.cantCopyYet,
  'blank name': LABELS.needsName,
  terms: LABELS.termsWrong,
  'not made': LABELS.notMade,
  'competencies not saved': LABELS.competenciesNotSaved,
};

/** What to say once a class was made, or was not. '' when all is well: open it. With `competencies not saved` it is
    there to open too, and Try Again finishes it. */
export function newClassSays({ why }: NewClassAnswer): string {
  return why ? SAYS[why] : '';
}
