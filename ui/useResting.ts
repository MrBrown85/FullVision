import { useEffect, useRef, useState } from 'react';

/** How long the pointer rests on something before its card shows. */
const REST = 250;

/** Whether the pointer has rested on something, or the keyboard is on it, to show a card about it. Spread `restsOn` on
    it. */
export function useResting() {
  const [isResting, setIsResting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const rest = (wait: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setIsResting(true), wait);
  };
  const leave = () => {
    clearTimeout(timer.current);
    setIsResting(false);
  };
  const restsOn = {
    onPointerEnter: ({ pointerType }: { readonly pointerType: string }) => pointerType === 'mouse' && rest(REST),
    onPointerLeave: leave,
    onFocus: ({ currentTarget }: { readonly currentTarget: Element }) =>
      currentTarget.matches(':focus-visible') && rest(0),
    onBlur: leave,
  };
  return { isResting, leave, restsOn };
}
