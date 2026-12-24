// Type: what kind of task it is. Only the teacher sees it.
import type { ClassId } from '../../../data-api/ids.ts';
import { cleanKind, KINDS, kindName, OLD_KINDS, readFormStart } from '../../../data-api/newAssessment.ts';

interface KindChoice {
  readonly id: string;
  readonly name: string;
}

export interface KindChoices {
  readonly usual: readonly KindChoice[];
  /** The teacher's own words, on this class's work. */
  readonly own: readonly KindChoice[];
}

/** An old word, Video or Photo, is offered only on work that has it. */
export function kindChoices(classId: ClassId, chosen: string): KindChoices {
  const own = readFormStart(classId).ownKinds;
  const isUsual = [...KINDS, ...OLD_KINDS].includes(chosen);
  const added = !chosen || isUsual || own.includes(chosen) ? own : [...own, chosen].sort((a, b) => a.localeCompare(b));
  const toChoice = (id: string) => ({ id, name: kindName(id) });
  return {
    usual: [...KINDS, ...(OLD_KINDS.includes(chosen) || !chosen ? [chosen] : [])].map(toChoice),
    own: added.map(toChoice),
  };
}

/** The word typed in Add a Type…, or the one like it already there. Null for nothing typed. */
export function kindAdded(classId: ClassId, typed: string, chosen: string): string | null {
  const kind = cleanKind(typed);
  const { usual, own } = kindChoices(classId, chosen);
  const same = [...usual, ...own].find(({ id }) => id.toLowerCase() === kind.toLowerCase());
  return same?.id || kind || null;
}
