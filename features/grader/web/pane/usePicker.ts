import { useEffect, useEffectEvent, useState } from 'react';

/** The writings that take comments. */
function makeWritings() {
  const writings = new Set<() => boolean>();
  const join = (begin: () => boolean) => {
    writings.add(begin);
    return () => {
      writings.delete(begin);
    };
  };
  return { writings, join };
}

/** Comment on the work's bar: with words selected it is for them, and with none, the next press on a sentence pins to it.
    Each writing joins with what it does with its own selection, and answers whether it had one. */
export function usePicker(onBegin: () => unknown) {
  const [isPicking, setPicking] = useState(false);
  const [{ writings, join }] = useState(makeWritings);
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !isPicking) return;
    event.preventDefault();
    event.stopPropagation();
    setPicking(false);
  });
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, []);
  return {
    isPicking,
    stop: () => setPicking(false),
    press: () => {
      onBegin();
      if (![...writings].some(begin => begin())) setPicking(!isPicking);
    },
    join,
  };
}

export type Picker = ReturnType<typeof usePicker>;
