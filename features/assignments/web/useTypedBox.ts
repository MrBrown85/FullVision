import type { ChangeEvent } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';

interface Typed {
  readonly key: string;
  readonly text: string;
  /** Its own save, so the words go to whoever they were typed for, wherever the page has gone since. */
  readonly save: (text: string) => void;
  /** Saved while it was still being typed in. */
  readonly isSaved: boolean;
}

export interface TypedBox {
  readonly value: string;
  readonly isTyped: boolean;
  readonly onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  readonly onBlur: () => void;
  /** Saves what is typed now, and shows what was saved. */
  readonly leave: () => void;
  /** Puts the saved words back. */
  readonly drop: () => void;
}

/** A box that shows what is saved until it is typed in, and saves when it is left: by the keyboard, by the page, or by
    going on to another student (`key`). With `savesAfter` it saves too once typing has rested that many milliseconds. */
export function useTypedBox(key: string, saved: string, save: (text: string) => void, savesAfter = 0): TypedBox {
  const [typed, setTyped] = useState<Typed | null>(null);
  const mine = typed?.key === key ? typed : null;
  const commit = useEffectEvent(() => {
    if (typed && !typed.isSaved) typed.save(typed.text);
  });
  const rest = useEffectEvent(() => {
    commit();
    if (typed) setTyped({ ...typed, isSaved: true });
  });
  const leave = () => {
    if (typed && !typed.isSaved) typed.save(typed.text);
    setTyped(null);
  };
  useEffect(() => {
    if (!savesAfter || !typed || typed.isSaved) return undefined;
    const timer = setTimeout(() => rest(), savesAfter);
    return () => clearTimeout(timer);
  }, [savesAfter, typed]);
  useEffect(() => {
    const gone = () => commit();
    // Before the outbox stops listening for this page's saves (shared/offline-queue.ts).
    window.addEventListener('pagehide', gone, { capture: true });
    return () => {
      window.removeEventListener('pagehide', gone, { capture: true });
      gone();
      setTyped(null);
    };
  }, [key]);
  return {
    value: mine?.text ?? saved,
    isTyped: mine !== null,
    onChange: ({ target }) => setTyped({ key, text: target.value, save, isSaved: false }),
    onBlur: leave,
    leave,
    drop: () => setTyped(null),
  };
}
