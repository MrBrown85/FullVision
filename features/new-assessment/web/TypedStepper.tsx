import type { ComponentProps } from 'react';
import { useState } from 'react';
import { Stepper } from '../../../ui/Stepper.tsx';

type Props = Omit<ComponentProps<typeof Stepper>, 'text' | 'onType' | 'onLeave' | 'isWide'>;

/** A stepper that reads as words, "Up To 3", and takes a number typed over them once the box is left. */
export function TypedStepper({
  words,
  onTyped,
  ...props
}: Props & { readonly words: string; readonly onTyped: (text: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const leave = () => {
    if (typed !== null) onTyped(typed);
    setTyped(null);
  };
  return <Stepper {...props} isWide text={typed ?? words} onType={setTyped} onLeave={leave} />;
}
