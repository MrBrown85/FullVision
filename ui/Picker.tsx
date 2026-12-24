import css from './Picker.module.css';

interface Choice<Id extends string> {
  readonly id: Id;
  readonly name: string;
}

interface Group<Id extends string> {
  readonly name: string;
  readonly choices: readonly Choice<Id>[];
}

/** The Picker: one choice from a list, with the system's own menu. */
export function Picker<Id extends string>(props: {
  readonly label: string;
  readonly choices: readonly Choice<Id>[];
  /** More choices after those, each group under its name. */
  readonly groups?: readonly Group<Id>[];
  /** Shown while none is chosen (''). It can't be picked. */
  readonly placeholder?: string;
  readonly isOff?: boolean;
  readonly chosen: Id | '';
  readonly onChoose: (id: Id) => void;
  /** As wide as its longest choice, in smaller words. It fills its space without this. */
  readonly isSmall?: boolean;
  readonly id?: string;
  readonly 'aria-invalid'?: boolean;
  /** The words beside it. */
  readonly 'aria-describedby'?: string | undefined;
}) {
  const choose = (value: string) => {
    const all = [...props.choices, ...(props.groups ?? []).flatMap(group => group.choices)];
    const choice = all.find(c => c.id === value);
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
      disabled={props.isOff}
      value={props.chosen}
      onChange={event => choose(event.target.value)}
    >
      {props.placeholder && (
        <option value="" disabled hidden>
          {props.placeholder}
        </option>
      )}
      {props.choices.map(optionOf)}
      {props.groups?.map(({ name, choices }) => (
        <optgroup key={name} label={name}>
          {choices.map(optionOf)}
        </optgroup>
      ))}
    </select>
  );
}

const optionOf = ({ id, name }: Choice<string>) => (
  <option key={id} value={id}>
    {name}
  </option>
);
