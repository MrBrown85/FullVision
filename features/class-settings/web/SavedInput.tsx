import parts from './Parts.module.css';
import { useSavedOnLeaving } from './useSavedOnLeaving.ts';

/** A box that saves as it is left. `save` answers with what is wrong. Enter leaves it; Escape puts back what was saved. */
export function SavedInput(props: {
  readonly about: string;
  readonly label: string;
  readonly text: string;
  readonly className?: string | undefined;
  readonly placeholder?: string;
  readonly maxLength?: number;
  readonly isOff?: boolean;
  /** Has the cursor when it appears, with its words selected. */
  readonly isFirst?: boolean;
  readonly save: (text: string) => string | undefined;
}) {
  const { text, onType, onLeave } = useSavedOnLeaving(props.about, props.text, props.isOff ? null : props.save);
  return (
    <input
      ref={box => {
        if (props.isFirst) box?.select();
      }}
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- a new one opens ready to be named
      autoFocus={props.isFirst}
      className={props.className ?? parts['input']}
      aria-label={props.label}
      placeholder={props.placeholder}
      maxLength={props.maxLength}
      readOnly={!onType}
      value={text}
      onChange={event => onType?.(event.target.value)}
      onBlur={event => onLeave(event.currentTarget)}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') onType?.(props.text);
      }}
    />
  );
}
