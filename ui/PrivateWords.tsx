import { LABELS } from './labels.ts';
import css from './PrivateWords.module.css';

/** A private note's words. They wait for Show, because the teacher may be sharing the screen. */
export function PrivateWords(props: {
  /** Who the note is about. */
  readonly name: string;
  /** Nothing while it is covered. */
  readonly text: string;
  readonly isCovered: boolean;
  readonly onToggle: () => void;
}) {
  const { name, text, isCovered, onToggle } = props;
  const does = isCovered ? LABELS.show : LABELS.hide;
  return (
    <>
      {isCovered ? <span className={css['hidden']}>{LABELS.hidden}</span> : text}
      <button type="button" className={css['show']} aria-label={`${does} Note About ${name}`} onClick={onToggle}>
        {does}
      </button>
    </>
  );
}
