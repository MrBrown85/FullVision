import { useState } from 'react';
import { LABELS } from '../model/labels.ts';
import type { PartKey } from '../model/partList.ts';

/** The panel's sections that are folded, and the parts whose choices are open. They stay as they were left, whatever tab,
 * class or page is on screen between, until FullVision is loaded again. */
let folded: readonly string[] = [LABELS.addPart];
let open: readonly PartKey[] = [];

const turned = <T>(all: readonly T[], one: T): readonly T[] =>
  all.includes(one) ? all.filter(each => each !== one) : [...all, one];

export function useFolded() {
  const [now, setNow] = useState(folded);
  return {
    isFolded: (name: string) => now.includes(name),
    fold: (name: string) => setNow((folded = turned(folded, name))),
  };
}

export function useOpenChoices(of: PartKey) {
  const [isOpen, setIsOpen] = useState(open.includes(of));
  const turn = () => {
    open = turned(open, of);
    setIsOpen(open.includes(of));
  };
  return { isOpen, turn };
}
