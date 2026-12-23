import css from './Picker.module.css';

interface Choice<Id extends string> {
  readonly id: Id;
  readonly name: string;
}

/** The Picker: one choice from a list, with the system's own menu. */
export function Picker<Id extends string>(props: {
  readonly label: string;
  readonly choices: readonly Choice<Id>[];
  readonly chosen: Id;
  readonly onChoose: (id: Id) => void;
  /** As wide as its longest choice, in smaller words. It fills its space without this. */
  readonly isSmall?: boolean;
  readonly id?: string;
  readonly 'aria-invalid'?: boolean;
  /** The words beside it. */
  readonly 'aria-describedby'?: string | undefined;
}) {
  const choose = (value: string) => {
    const choice = props.choices.find(c => c.id === value);
    if (choice) props.onChoose(choice.id);
  };
  return (
    <select
      id={props.id}
      className={css['picker']}
      data-small={props.isSmall || undefined}
      aria-label={props.label}
      aria-invalid={props['aria-invalid']}
      aria-describedby={props['aria-describedby']}
      value={props.chosen}
      onChange={event => choose(event.target.value)}
    >
      {props.choices.map(choice => (
        <option key={choice.id} value={choice.id}>
          {choice.name}
        </option>
      ))}
    </select>
  );
}
