import { useState } from 'react';

const kept = new Map<string, unknown>();

/** Like useState, but what was chosen stays for every student until FullVision is closed. */
export function useKept<T extends string>(name: string, first: T, choices: readonly T[]) {
  const [chosen, setChosen] = useState<T>(() => choices.find(each => each === kept.get(name)) ?? first);
  const choose = (next: T) => {
    kept.set(name, next);
    setChosen(next);
  };
  return [chosen, choose] as const;
}
