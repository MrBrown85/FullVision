import { createContext, useState } from 'react';
import type { ClassId } from '../data-api/ids.ts';
import { isLocked, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';

/** The same, for the page inside the frame: it and the student list change class together. */
export const ShownClass = createContext<ClassId | null>(null);

/** The open class, once it has loaded. Until then, the class that was open stays on screen. */
export function useShownClass(): ClassId | null {
  const open = useDoor(openClassId);
  const isLoading = useDoor(isLocked);
  const [shown, setShown] = useState(open);
  if (shown !== open && !isLoading) setShown(open);
  return shown;
}
