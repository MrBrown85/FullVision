import type { ChangeEvent } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import { useUnsaved } from '../../../data-api/useDoor.ts';

/** A box that saves as the teacher leaves it, by any way out, with no Save button. What is typed stays through every
    redraw, unless the saved words changed meanwhile, as from another device: then those show. */
export function useSavedOnLeaving(about: string, saved: string, save: (typed: string) => unknown) {
  const [typed, setTyped] = useState<{ readonly text: string; readonly over: string } | null>(null);
  const text = typed?.over === saved ? typed.text : saved;
  const isChanged = text.trim() !== saved;
  const leave = () => {
    if (isChanged) save(text);
    setTyped(null);
  };
  const leaveLast = useEffectEvent(leave);
  useUnsaved(about, isChanged);
  // Back, or another page, takes the box away without its blur.
  useEffect(() => () => leaveLast(), []);
  return {
    value: text,
    onChange: (event: ChangeEvent<HTMLTextAreaElement>) => setTyped({ text: event.target.value, over: saved }),
    onBlur: leave,
  };
}
