import css from './Nothing.module.css';

/** What a page says in place of its list: that there is none yet, or that it could not be read, with a way to try. */
export function Nothing(props: {
  readonly title: string;
  readonly hint: string;
  /** Only when the list could not be read: the button's words, and what it does. */
  readonly tryAgain?: { readonly name: string; readonly onPress: () => void } | undefined;
}) {
  const { title, hint, tryAgain } = props;
  return (
    <div className={css['nothing']} role={tryAgain ? 'alert' : undefined}>
      <p className={css['why']}>{title}</p>
      <p>{hint}</p>
      {tryAgain && (
        <button type="button" className={css['button']} onClick={tryAgain.onPress}>
          {tryAgain.name}
        </button>
      )}
    </div>
  );
}
