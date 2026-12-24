import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import type { Added } from '../model/act.ts';
import type { Writing } from './writing.ts';

/** How long a message stays, and how long a sentence just put in is ringed, in milliseconds. */
const LASTS = 6000;
const RINGED = 1600;

type Message = Parameters<Writing['say']>[0];

interface TellingNow extends Pick<Writing, 'tell' | 'say' | 'added'> {
  readonly message: ReactNode;
}

/** What a press did: a message, with Undo when there is one, or the sentence it put in, ringed for a moment. */
export function useTelling(): TellingNow {
  const [last, setLast] = useState<{ readonly said: Message; readonly key: number } | null>(null);
  const [added, setAdded] = useState('');
  const open = useRef<Message>(null);
  const finish = (next: Message | null) => {
    const { current } = open;
    open.current = next;
    current?.end?.();
    setLast(was => next && { said: next, key: (was?.key ?? 0) + 1 });
  };
  const undo = (said: Message) => {
    open.current = null; // taken back, so it never ends
    said.undo?.();
    setLast(null);
  };
  const tell = (answer: Added) => {
    if (!answer) return;
    if ('added' in answer) setAdded(answer.added);
    else finish(answer);
  };
  useEffect(() => {
    if (!added) return undefined;
    const timer = setTimeout(() => setAdded(''), RINGED);
    return () => clearTimeout(timer);
  }, [added]);
  useEffect(() => () => open.current?.end?.(), []);
  const message = last && (
    <UndoMessage
      key={last.key}
      words={last.said.words}
      lasts={LASTS}
      onUndo={last.said.undo ? () => undo(last.said) : undefined}
      onGone={() => finish(null)}
    />
  );
  return { tell, say: finish, added, message };
}
