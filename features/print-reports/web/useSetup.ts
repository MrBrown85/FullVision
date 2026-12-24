import { useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { SavedSetup } from '../../../data-api/reportSetup.ts';
import { readClassSetup, saveClassSetup } from '../../../data-api/reportSetup.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { readSetup } from '../model/shown.ts';

interface Step {
  readonly before: SavedSetup | null;
  /** The setup as this change left it: one changed since, here or on another computer, is not undone over. */
  readonly after: SavedSetup | null;
  readonly words: string;
}

/** The changes ⌘Z goes back through, for the class open now. */
const KEPT = 50;

export interface Told {
  readonly key: number;
  readonly words: string;
  readonly undo: () => void;
}

export interface SetupInUse {
  readonly setup: SavedSetup;
  /** Saves it for the class. `words` name it on Undo. A small one says nothing, and ⌘Z still takes it back. */
  readonly change: (next: SavedSetup, words: string, isSmall?: boolean) => void;
  readonly told: Told | null;
  readonly forget: () => void;
  /** Takes back the last change. Answers with what it was, or null for none. */
  readonly undoLast: () => string | null;
}

/** The class's setup, and every change to it. */
export function useSetup(classId: ClassId): SetupInUse {
  const setup = useDoor(() => readSetup(classId));
  const [steps, setSteps] = useState<readonly Step[]>([]);
  const [told, setTold] = useState<Told | null>(null);
  const saved = () => readClassSetup(classId).saved;
  const undo = (step: Step) => {
    setTold(null);
    setSteps(all => all.filter(each => each !== step));
    if (JSON.stringify(saved()) !== JSON.stringify(step.after)) return false;
    saveClassSetup(classId, step.before);
    return true;
  };
  return {
    setup,
    change: (next, words, isSmall = false) => {
      const before = saved();
      saveClassSetup(classId, next);
      const step = { before, after: saved(), words };
      setSteps(all => [...all, step].slice(-KEPT));
      setTold(isSmall ? null : { key: Date.now(), words, undo: () => undo(step) });
    },
    told,
    forget: () => setTold(null),
    undoLast: () => {
      const step = steps.at(-1);
      return step && undo(step) ? step.words : null;
    },
  };
}
