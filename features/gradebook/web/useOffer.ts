import { useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { Told } from '../model/act.ts';
import { toldBack, toldOf, toldStands } from '../model/act.ts';

/** What was just done, for as long as it can be taken back. `onTold` puts away another message. */
export function useOffer(classId: ClassId, onTold: () => void) {
  /** `give` offers back what the page rules say was just done (model/act.ts). */
  const [last, setLast] = useState<Told | null>(null);
  const give = (told: Told | null) => {
    if (told) onTold();
    setLast(told);
  };
  // Undone another way, or changed since: there is nothing left to take back.
  const isOver = useDoor(() => last !== null && !toldStands(last));
  /** Offers back the change just made. */
  const tell = (words: string) => give(toldOf({ classId }, words));
  /** Says what was done, with no Undo. */
  const say = (words: string) => give({ words, undoes: null });
  const undo = (): Undone | null => {
    give(null);
    return last && toldBack(last);
  };
  return { offer: isOver ? null : last, give, tell, say, undo, drop: () => give(null) };
}
