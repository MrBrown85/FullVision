import { useEffect, useEffectEvent, useState } from 'react';
import { useUnsaved } from '../../../data-api/useDoor.ts';

interface Typed {
  readonly text: string;
  /** The saved words it was typed over. */
  readonly over: string;
  /** Why it was not saved. */
  readonly problem?: string | undefined;
}

/** What a `Field` needs to save as the teacher leaves it: by a press elsewhere, Tab, or another page. Closing the
    browser's tab with the cursor still in it loses what was typed. Nothing is saved unless the teacher typed. When the
    saved words change under what is typed, as from another device, they take its place. `save` answers with what is
    wrong, and the cursor comes back; null for words that are only to read. */
export function useSavedOnLeaving(about: string, saved: string, save: ((text: string) => string | undefined) | null) {
  const [typed, setTyped] = useState<Typed | null>(null);
  if (typed && typed.over !== saved) setTyped(null);
  const isUnsaved = typed !== null && typed.text !== saved;
  const leave = () => (isUnsaved ? save?.(typed.text) : undefined);
  const leaveLast = useEffectEvent(leave);
  useUnsaved(about, isUnsaved);
  // Another page takes the box away without its blur.
  useEffect(() => () => void leaveLast(), []);
  return {
    text: typed?.text ?? saved,
    problem: typed?.problem,
    onType: save ? (text: string) => setTyped({ text, over: saved }) : undefined,
    onLeave: (box: HTMLElement) => {
      const problem = leave();
      setTyped(typed && problem ? { ...typed, problem } : null);
      // The first time, the Field takes the cursor back itself, once it says why.
      if (problem && typed?.problem) box.focus();
    },
  };
}

/** For a box that saves by its own blur: saves once more as it goes, since another page takes it away without one. */
export function useSavedAsItGoes(save: () => void): void {
  const saveLast = useEffectEvent(save);
  useEffect(() => () => saveLast(), []);
}
