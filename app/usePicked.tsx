// The students picked in the class list, for a page that narrows itself to them. On every other page a click on a name
// opens that student.
import type { ReactNode } from 'react';
import { createContext, use, useEffect, useMemo, useState } from 'react';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { studentIdNow, toStudentId } from '../data-api/ids.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { Pressed } from '../features/observations/web/useNote.ts';

type Picked = readonly StudentId[];
/** The class goes with them, so one class's are never another's, not even for the moment a class takes to change. */
interface Kept {
  readonly classId: ClassId;
  readonly picked: Picked;
  /** Shift adds a student or takes them off. On a page that shows one, it is an ordinary click. */
  readonly takesSeveral: boolean;
  /** The press on a name that picked them. Null when the page did. */
  readonly pressed: Pressed | null;
}
const NOBODY: Picked = [];
const Keeper = createContext<{ readonly kept: Kept | null; readonly setKept: (kept: Kept | null) => void }>({
  kept: null,
  setKept: () => {},
});

/** Round the class list and the page, which share who is picked. */
export function PickedKeeper({ children }: { readonly children: ReactNode }) {
  const [kept, setKept] = useState<Kept | null>(null);
  // As one text, which React can compare: a student picked before the server named them goes by their new id at once.
  const now = useDoor(() => kept?.picked.map(studentIdNow).join() ?? '');
  const shared = useMemo(
    () => ({ kept: kept && { ...kept, picked: now ? now.split(',').map(toStudentId) : NOBODY }, setKept }),
    [kept, now],
  );
  return <Keeper value={shared}>{children}</Keeper>;
}

/** For the class list: who is picked. Null when no page is picking, and a name opens its student. */
export function usePicked(classId: ClassId) {
  const { kept, setKept } = use(Keeper);
  const takesSeveral = kept?.takesSeveral ?? false;
  return {
    picked: kept?.classId === classId ? kept.picked : null,
    pressed: kept?.classId === classId ? kept.pressed : null,
    takesSeveral,
    setPicked: (picked: Picked) => setKept({ classId, picked, takesSeveral, pressed: null }),
    /** With Shift it `isAdding`. */
    press: (picked: Picked, isAdding: boolean) =>
      setKept({ classId, picked, takesSeveral, pressed: { picked, was: kept?.picked ?? NOBODY, isAdding } }),
  };
}

/** For a page: the students picked while it is on screen, nobody at first, and the way to change them. */
export function usePicking(classId: ClassId, takesSeveral = false) {
  const { setKept } = use(Keeper);
  const { picked, pressed, setPicked, press } = usePicked(classId);
  useEffect(() => {
    setKept({ classId, picked: NOBODY, takesSeveral, pressed: null });
    return () => setKept(null);
  }, [classId, takesSeveral, setKept]);
  return { picked: picked ?? NOBODY, pressed, setPicked, press };
}
