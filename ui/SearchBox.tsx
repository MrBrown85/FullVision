import css from './SearchBox.module.css';

export function SearchBox(props: {
  readonly label: string;
  readonly text: string;
  readonly onType: (text: string) => void;
}) {
  return (
    <input
      className={css['box']}
      type="text"
      placeholder="Search..."
      aria-label={props.label}
      value={props.text}
      onChange={event => props.onType(event.target.value)}
    />
  );
}
