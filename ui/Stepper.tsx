import css from './Stepper.module.css';

/** A number with − and + at its sides, which can be typed too. */
export function Stepper(props: {
  readonly id?: string;
  /** The box's name, when no label names it. */
  readonly label?: string;
  readonly less: string;
  readonly more: string;
  readonly text: string;
  readonly keys?: 'decimal' | 'numeric';
  /** Wide enough for words: "Any Number". */
  readonly isWide?: boolean;
  /** There is nothing below it. */
  readonly isLeast?: boolean;
  readonly 'aria-describedby'?: string | undefined;
  /** Without it the number is only stepped. */
  readonly onType?: (text: string) => void;
  /** Done typing. */
  readonly onLeave?: () => void;
  readonly onStep: (by: -1 | 1) => void;
}) {
  const { onType, onStep } = props;
  return (
    <span className={css['stepper']} data-wide={props.isWide || undefined}>
      <Step sign="−" label={props.less} isOff={props.isLeast} onPress={() => onStep(-1)} />
      <input
        id={props.id}
        type="text"
        inputMode={props.keys ?? 'numeric'}
        autoComplete="off"
        className={css['box']}
        aria-label={props.label}
        aria-describedby={props['aria-describedby']}
        readOnly={!onType}
        value={props.text}
        onFocus={event => event.target.select()}
        onChange={event => onType?.(event.target.value)}
        onBlur={props.onLeave}
      />
      <Step sign="+" label={props.more} onPress={() => onStep(1)} />
    </span>
  );
}

const Step = (props: {
  readonly sign: string;
  readonly label: string;
  readonly isOff?: boolean | undefined;
  readonly onPress: () => void;
}) => (
  <button type="button" className={css['step']} aria-label={props.label} disabled={props.isOff} onClick={props.onPress}>
    {props.sign}
  </button>
);
