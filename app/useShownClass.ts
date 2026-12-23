import { createContext, useState } from 'react';
import type { ClassId } from '../data-api/ids.ts';
import { isSwitching, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';

/** The same, for the page inside the frame: it and the student list change class together. */
export const ShownClass = createContext<ClassId | null>(null);

/** The open class. With `keepsLast`, the class that was open stays on screen until there is something of the next to show:
    the saved copy is enough. */
export function useShownClass(keepsLast: boolean): ClassId | null {
  const open = useDoor(openClassId);
  const isOnItsWay = useDoor(isSwitching);
  const [shown, setShown] = useState(open);
  if (shown === open || (keepsLast && isOnItsWay)) return shown;
  setShown(open);
  return open;
}
