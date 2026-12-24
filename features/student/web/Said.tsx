import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import type { Say } from './saidContext.ts';
import { SaidContext } from './saidContext.ts';

interface Message {
  readonly key: number;
  readonly words: string;
  readonly lasts?: number | undefined;
  readonly onUndo: () => void;
  readonly onGone?: (() => void) | undefined;
}

/** Holds the page's one message. A new one, or leaving the page, ends the one before it: what it could undo is done. */
export function Said({ children }: { readonly children: ReactNode }) {
  const [message, setMessage] = useState<Message | null>(null);
  const now = useRef<Message>(null);
  const end = (undo: boolean) => {
    const last = now.current;
    now.current = null;
    setMessage(null);
    if (undo) last?.onUndo();
    else last?.onGone?.();
  };
  const say: Say = (words, onUndo, { lasts, onGone } = {}) => {
    const key = (now.current?.key ?? 0) + 1;
    end(false);
    now.current = { key, words, lasts, onUndo, onGone };
    setMessage(now.current);
  };
  useEffect(
    () => () => {
      now.current?.onGone?.();
      now.current = null;
    },
    [],
  );
  return (
    <SaidContext value={say}>
      {children}
      {message && (
        <UndoMessage
          key={message.key}
          words={message.words}
          {...(message.lasts && { lasts: message.lasts })}
          onUndo={() => end(true)}
          onGone={() => end(false)}
        />
      )}
    </SaidContext>
  );
}
