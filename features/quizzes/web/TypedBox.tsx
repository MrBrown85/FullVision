import type { KeyboardEvent } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import { useUnsaved } from '../../../data-api/useDoor.ts';

/** A box for a number. It saves when it is left, on Enter, and when the page goes with the cursor still in it, and then
    says what was kept. */
export function TypedBox(props: {
  readonly label: string;
  readonly text: string;
  readonly className: string | undefined;
  /** Nothing is saved in it yet. */
  readonly isDashed: boolean;
  /** Assess Question goes to it. */
  readonly isAsked?: boolean;
  readonly onSave: (typed: string) => void;
  readonly onEnter?: (box: HTMLInputElement) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  useUnsaved(props.label, typed !== null);
  const save = () => {
    if (typed === null) return;
    setTyped(null);
    if (typed.trim() !== props.text) props.onSave(typed);
  };
  const saveLast = useEffectEvent(save);
  // Back takes the box away without its blur.
  useEffect(() => () => saveLast(), []);
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    save();
    props.onEnter?.(event.currentTarget);
  };
  return (
    <input
      className={props.className}
      inputMode="decimal"
      autoComplete="off"
      aria-label={props.label}
      data-dashed={props.isDashed || undefined}
      data-assess={props.isAsked || undefined}
      value={typed ?? props.text}
      onChange={({ target }) => {
        setTyped(target.value);
      }}
      onBlur={save}
      onKeyDown={onKeyDown}
    />
  );
}
