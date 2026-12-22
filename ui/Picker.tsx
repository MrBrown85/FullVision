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
}) {
  const choose = (value: string) => {
    const choice = props.choices.find(c => c.id === value);
    if (choice) props.onChoose(choice.id);
  };
  return (
    <select
      className={css['picker']}
      aria-label={props.label}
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
