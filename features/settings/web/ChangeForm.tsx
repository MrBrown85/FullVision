import type { ReactNode } from 'react';
import { useId, useState } from 'react';
import type { Answer, FieldName } from '../model/changes.ts';
import css from './Settings.module.css';

/** One thing to change: its name, its fields, its button, and what came of it. */
export function ChangeForm(props: {
  readonly title: string;
  readonly button: string;
  readonly take: () => Promise<Answer>;
  /** The fields, each asking for the problem that is its own. */
  readonly children: (problemAt: (field: FieldName) => string | undefined) => ReactNode;
}) {
  const title = useId();
  const [said, setSaid] = useState<Answer>({});
  const [isBusy, setIsBusy] = useState(false);
  const submit = async () => {
    if (isBusy) return;
    setSaid({});
    setIsBusy(true);
    setSaid(await props.take());
    setIsBusy(false);
  };
  return (
    <form
      className={css['card']}
      aria-labelledby={title}
      onSubmit={event => {
        event.preventDefault();
        submit().catch(reportError);
      }}
    >
      <h2 id={title} className={css['name']}>
        {props.title}
      </h2>
      {props.children(field => (said.at === field ? said.problem : undefined))}
      <Said said={said} />
      {/* Not `disabled`, which would drop the keyboard's place while it waits. */}
      <button type="submit" className={css['button']} aria-disabled={isBusy}>
        {isBusy ? 'Saving…' : props.button}
      </button>
    </form>
  );
}

/** What went wrong or right, unless a field says it. Always here, so a screen reader hears it change. */
export function Said({ said }: { readonly said: Answer }) {
  return (
    <>
      <p role="alert" className={css['problem']}>
        {!said.at && said.problem}
      </p>
      <p role="status" className={css['news']}>
        {said.news}
      </p>
    </>
  );
}
