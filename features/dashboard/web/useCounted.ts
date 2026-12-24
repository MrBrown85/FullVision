import { useMemo } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { useRest } from '../../../data-api/useDoor.ts';

/** A read over a whole class, worked out again a moment after the changes stop, so typing a score never waits for it.
 * `also`: a choice it is read again for at once. */
export function useCounted<T>(read: () => T, classId: ClassId, also?: unknown): T {
  // React's compiler would leave `rest` out, because nothing below reads it, and never count again.
  'use no memo';
  const rest = useRest();
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- these say when to read again
  return useMemo(() => read(), [rest, classId, also]);
}
