import type { ComponentProps, ReactNode } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { Field } from '../../../ui/Field.tsx';
import type { Answer, FieldName } from '../model/changes.ts';
import css from './Settings.module.css';

/** One thing to change: its name, its fields, its button, and what came of it. */
export function ChangeForm(props: {
  readonly title: string;
  readonly button: string;
  readonly take: () => Promise<Answer>;
  readonly children: (said: Answer) => ReactNode;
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
      {props.children(said)}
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

/** A field that says what is wrong with it, and takes the cursor when it does. */
export function CheckedField({
  at,
  said,
  ...field
}: ComponentProps<typeof Field> & { readonly at: FieldName; readonly said: Answer }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const problem = said.at === at && said.problem;
  useEffect(() => {
    const input = box.current?.querySelector('input');
    if (!input || !problem) return undefined;
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', id);
    input.focus();
    return () => {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    };
  }, [problem, id]);
  return (
    <div ref={box} className={css['field']}>
      <Field {...field} />
      {problem && (
        <p id={id} className={css['wrong']}>
          {problem}
        </p>
      )}
    </div>
  );
}
