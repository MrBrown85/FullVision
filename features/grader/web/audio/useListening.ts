import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import type { Cell } from '../../../../data-api/marks.ts';
import type { Recording } from '../../../../data-api/recordings.ts';
import { partAt } from '../../model/moments.ts';
import type { Session } from './session.ts';
import { makeSession } from './session.ts';
import type { Listening } from './store.ts';

/** The open recording. Another student's, one sent since, or First Time is another. */
export function useSession(
  cell: Cell | null,
  recording: Recording | null,
  isFirst: boolean,
  onEnd: () => void,
): Session | null {
  const parts = recording?.parts.map(({ id }) => id);
  const key =
    recording &&
    JSON.stringify([cell?.classId, cell?.assessmentId, recording.owner, parts, recording.first?.sentAt, isFirst]);
  const make = () => ({ key, session: recording && cell && makeSession(cell, recording, isFirst) });
  const [open, setOpen] = useState(make);
  if (open.key !== key) setOpen(make());
  const { session } = open;
  const ended = useEffectEvent(onEnd);
  useEffect(() => {
    if (!session) return undefined;
    const close = session.open();
    const stop = session.ends(() => ended());
    return () => {
      stop();
      close();
    };
  }, [session]);
  return open.key === key ? session : null;
}

const silent = () => () => undefined;

/** What of it shows, drawn again when that changes. `read` answers with the same thing until it does. */
export const useSessionNow = <T>(session: Session | null, read: (now: Listening) => T, none: T): T =>
  useSyncExternalStore(session?.changes ?? silent, () => (session ? read(session.now()) : none));

/** Drawn again only as what `read` makes of the time changes. */
export const useTime = <T extends number | string>(session: Session, read: (at: number) => T): T =>
  useSyncExternalStore(session.times, () => read(session.time()));

/** The place of the part it is at. */
export const usePartAt = (session: Session): number =>
  useTime(session, at => (session.card ? partAt(session.card.parts, at) : 0));
