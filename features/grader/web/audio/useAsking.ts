import { useState } from 'react';
import type { MomentId, RowId } from '../../../../data-api/ids.ts';
import type { Session } from './session.ts';
import type { Row } from './Transport.tsx';

/** Adding a comment where the recording is: which criterion first, and then its box has the keyboard. With no rubric it
    asks nothing. */
export function useAsking(session: Session, rows: readonly Row[]) {
  const [at, setAt] = useState<number | null>(null);
  const [newest, setNewest] = useState<MomentId | null>(null);
  const add = (time: number, rowId: RowId | null) => {
    setAt(null);
    setNewest(session.comments.add(time, rowId));
  };
  return {
    /** Null while nothing is asked. */
    at,
    newest,
    /** Here, or at another moment of it. */
    ask: (time = session.time()) => {
      if (session.isFirst) return;
      if (at !== null) setAt(null);
      else if (rows.length) setAt(time);
      else add(time, null);
    },
    pick: (rowId: RowId | null) => {
      if (at !== null) add(at, rowId);
    },
    stop: () => setAt(null),
  };
}
