import { useState } from 'react';
import css from './Reflect.module.css';
import { useSavedAsItGoes } from './useSavedOnLeaving.ts';

/** Words that save as the box is left. One emptied goes back when `onSave` keeps nothing. */
export function WordsBox(props: {
  readonly label: string;
  readonly words: string;
  readonly isFirst?: boolean;
  readonly onSave: (words: string) => unknown;
}) {
  const { label, words, isFirst, onSave } = props;
  const [typed, setTyped] = useState<string | null>(null);
  const leave = () => {
    if (isFirst || (typed !== null && typed !== words)) onSave(typed ?? '');
    setTyped(null);
  };
  useSavedAsItGoes(() => typed !== null && leave());
  return (
    <textarea
      className={css['words']}
      aria-label={label}
      rows={1}
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- a new question opens ready to be typed
      autoFocus={isFirst}
      value={typed ?? words}
      onChange={event => setTyped(event.target.value)}
      onBlur={leave}
    />
  );
}
