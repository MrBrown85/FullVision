import { useState } from 'react';
import type { ClassState } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { openClass } from '../../../data-api/open.ts';
import { readClassAgain } from '../../../data-api/readAgain.ts';

/** Asks for a class that didn't load, once at a time. The page is made afresh for another class, so a late answer finds
    nothing here to change. */
export function useTryAgain(classId: ClassId) {
  const [isTrying, setIsTrying] = useState(false);
  const [failures] = useState(1);
  const readAgain = async () => {
    if (isTrying) return;
    setIsTrying(true);
    await readClassAgain(classId).finally(() => {
      setIsTrying(false);
      openClass(classId).catch(() => {});
    });
  };
  return {
    isTrying,
    failures,
    onTry: () => void readAgain().catch(reportError),
    /** It has failed until it is here, so the button stays under the keyboard. */
    stateShown: (state: ClassState): ClassState =>
      isTrying && (state === 'unchecked' || state === 'coming') ? 'failed' : state,
  };
}
