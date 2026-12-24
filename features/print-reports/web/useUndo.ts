import { useState } from 'react';

/** One change that can be taken back. */
interface Step {
  readonly words: string;
  /** False once something newer has changed the same thing, here or on another computer: that stays. */
  readonly stands: () => boolean;
  readonly takeBack: () => void;
}

/** How many ⌘Z goes back through. */
const KEPT = 50;

export interface Told {
  readonly key: number;
  readonly words: string;
  readonly undo: () => void;
}

export interface Undo {
  /** Keeps a change to take back, and says so. A small one says nothing, and ⌘Z still takes it back. One `said once` has
   * only the message's Undo. */
  readonly remember: (step: Step, how?: 'small' | 'said once') => void;
  readonly told: Told | null;
  readonly forget: () => void;
  /** Takes back the last change. Answers with what it was, or null for none. */
  readonly undoLast: () => string | null;
}

/** The changes made to this class's reports since the page opened. */
export function useUndo(): Undo {
  const [steps, setSteps] = useState<readonly Step[]>([]);
  const [told, setTold] = useState<Told | null>(null);
  const undo = (step: Step): boolean => {
    setTold(null);
    setSteps(all => all.filter(each => each !== step));
    if (!step.stands()) return false;
    step.takeBack();
    return true;
  };
  return {
    remember: (step, how) => {
      if (how !== 'said once') setSteps(all => [...all, step].slice(-KEPT));
      setTold(how === 'small' ? null : { key: Date.now(), words: step.words, undo: () => undo(step) });
    },
    told,
    forget: () => setTold(null),
    undoLast: () => {
      const step = steps.at(-1);
      return step && undo(step) ? step.words : null;
    },
  };
}
