import { dataVersion } from '../../../data-api/changes.ts';
import { useDoor } from '../../../data-api/useDoor.ts';

/** A read that takes what is being typed as well as ids, so it can't be `kept`: again at each draw, and at each change to
    the data. */
export function useRead<T>(read: () => T): T {
  // React's compiler would keep the last answer, because nothing it can see has changed.
  'use no memo';
  useDoor(dataVersion);
  return read();
}
