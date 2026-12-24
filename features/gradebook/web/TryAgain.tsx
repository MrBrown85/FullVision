import { useLayoutEffect, useRef } from 'react';
import { LABELS } from '../../../ui/labels.ts';

interface Props {
  readonly className: string | undefined;
  readonly isTrying: boolean;
  readonly onTry: () => void;
  readonly onGone: () => void;
}

/** Gone once the class is here. If the keyboard was on it, `onGone` puts it somewhere that stays. */
export function TryAgain({ className, isTrying, onTry, onGone }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const gone = useRef(onGone);
  useLayoutEffect(() => {
    const [here, leave] = [button.current, gone.current];
    return () => {
      if (here === document.activeElement) leave();
    };
  }, []);
  return (
    <button ref={button} type="button" className={className} aria-disabled={isTrying} onClick={onTry}>
      {isTrying ? LABELS.tryingAgain : LABELS.tryAgain}
    </button>
  );
}
