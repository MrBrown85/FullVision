import type { ReactNode } from 'react';
import { useState } from 'react';
import { readClassDetails, readClassesIn } from '../../../data-api/classDetails.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readClassSetup, readOtherClasses, saveClassSetup } from '../../../data-api/reportSetup.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { count } from '../model/panel.ts';
import type { WordedKey } from '../model/partList.ts';
import { nameOf, setWording } from '../model/setup.ts';
import { readSetup } from '../model/shown.ts';
import type { FormActs } from './useRowMenu.tsx';
import type { PrintReportsPage } from './usePrintReports.ts';
import { UseElsewhere } from './UseElsewhere.tsx';

/** Putting a form's words back as they were first, and using them in the teacher's other classes. */
/** The app's own way to use a form's words in other classes: on the Mac the pages know of this class alone. */
export interface Elsewhere {
  readonly hasOthers: boolean;
  readonly open: (key: WordedKey) => void;
}

export function useForms(page: PrintReportsPage, elsewhere: Elsewhere | null): FormActs & { readonly box: ReactNode } {
  const { classId, setup, change, kind } = page;
  const others = useDoor(() => readOtherClasses(classId));
  const [asked, setAsked] = useState<{ readonly key: WordedKey; readonly isRead: boolean } | null>(null);
  const isOwn = (key: WordedKey) => setup.wording[key] !== undefined;
  const putIn = (key: WordedKey, ids: readonly ClassId[]) => {
    const before = ids.map(id => ({ id, saved: readClassSetup(id).saved }));
    for (const id of ids) saveClassSetup(id, setWording(readSetup(id), key, setup.wording[key] ?? null));
    const takeBack = () => {
      for (const { id, saved } of before) saveClassSetup(id, saved);
    };
    const words = `Used this wording in ${count(ids.length, 'other class', 'other classes')}`;
    page.remember({ words, stands: () => true, takeBack }, 'said once');
  };
  const classes = asked?.isRead
    ? others
        // One that couldn't be read would lose its own setup to an empty one.
        .filter(({ id }) => readClassDetails(id)?.students !== null)
        .map(({ id, name }) => ({ id, name, isOwn: readSetup(id).wording[asked.key] !== undefined }))
    : null;
  return {
    hasOtherClasses: elsewhere ? elsewhere.hasOthers : others.length > 0,
    isOwn,
    reset: key => change(setWording(setup, key, null), `Put back the original wording of ${nameOf(key, kind)}`),
    useElsewhere: key => {
      if (elsewhere) return elsewhere.open(key);
      setAsked({ key, isRead: false });
      // Their setups are saved whole, so each class is read before anything can be put in it.
      readClassesIn(classId).then(() => setAsked(now => now && { ...now, isRead: true }), reportError);
    },
    box: asked && (
      <UseElsewhere
        part={nameOf(asked.key, kind)}
        classes={classes}
        onUse={ids => {
          setAsked(null);
          putIn(asked.key, ids);
        }}
        onClose={() => setAsked(null)}
      />
    ),
  };
}
