// A read, for React: the screen draws again when its answer changes, and only then. The reads give the same object back
// until something changes (changes.ts, kept), which is what lets React compare them.
import { useSyncExternalStore } from 'react';
import { onChange } from './changes.ts';

/** `useDoor(() => readStudents(classId, 'lastName'))`. */
export const useDoor = <T>(read: () => T): T => useSyncExternalStore(onChange, read);
