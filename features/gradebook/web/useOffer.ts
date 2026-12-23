import { useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { Told } from '../model/act.ts';
import { toldBack, toldOf, toldStands } from '../model/act.ts';

interface Offer {
  readonly key: string;
  /** "Score cleared for Mateo Cruz". */
  readonly words: string;
  /** Null when there is nothing to take back: a list was copied. */
  readonly undo: (() => Undone | null | void) | null;
  /** Undone another way, or changed since: there is nothing left to take back. */
  readonly isOver: () => boolean;
}

/** What was just done, for as long as it can be taken back. */
export function useOffer(classId: ClassId) {
  const [last, show] = useState<Offer | null>(null);
  const isOver = useDoor(() => last !== null && last.isOver());
  /** Offers back what the page rules say was just done (model/act.ts). */
  const give = (told: Told | null) =>
    show(
      told && {
        key: told.change ?? `${told.takingBack?.assessmentId} ${told.takingBack?.studentId}`,
        words: told.words,
        undo: () => toldBack(told),
        isOver: () => !toldStands(told),
      },
    );
  /** Offers back the change just made. */
  const tell = (words: string) => give(toldOf({ classId }, words));
  /** Says what was done, with no Undo. */
  const say = (words: string) => show({ key: words, words, undo: null, isOver: () => false });
  const undo = (): Undone | null => {
    show(null);
    return last?.undo?.() ?? null;
  };
  return { offer: isOver ? null : last, give, tell, say, undo, drop: () => show(null) };
}
